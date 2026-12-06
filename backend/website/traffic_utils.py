import re
from urllib.parse import urlparse

TRAFFIC_SCOPE_WEBSITE = 'website'
TRAFFIC_SCOPE_CALCULATOR = 'calculator'

# Ordered from most specific aliases to shorter ones.
CALCULATOR_MODULE_ALIASES = (
    ('dashboard', ('dashboard',)),
    ('coating-calculator', ('coating-calculator', 'calc')),
    ('specification-reading', ('specification-reading', 'design')),
    ('coating-procedure', ('coating-procedure', 'procedure')),
    ('unit-rate-estimation', ('unit-rate-estimation', 'cost-estimation')),
    ('manpower-estimation', ('manpower-estimation',)),
    ('blaster-qualification', ('blaster-qualification', 'blaster')),
    (
        'painter-qualification',
        ('spray-painter-qualification', 'painter-qualification', 'spray-painter', 'painter'),
    ),
    ('tsa-qualification', ('tsa-qualification', 'tsa')),
    ('inspection-reporting', ('inspection-reporting', 'qa-qc-inspection')),
    ('contractor-management', ('contractor-management', 'contractor')),
    ('academy-lms', ('academy-lms',)),
    ('knowledge', ('knowledge',)),
    ('support', ('support',)),
    ('settings', ('settings',)),
)

# Legacy substring re_path routes defined in website/urls.py.
LEGACY_SHORTHAND_MODULES = (
    ('specification-reading', 'specification-reading'),
    ('coating-procedure', 'coating-procedure'),
    ('unit-rate-estimation', 'unit-rate-estimation'),
    ('cost-estimation', 'unit-rate-estimation'),
    ('manpower-estimation', 'manpower-estimation'),
    ('blaster-qualification', 'blaster-qualification'),
    ('blaster', 'blaster-qualification'),
    ('painter-qualification', 'painter-qualification'),
    ('painter', 'painter-qualification'),
    ('tsa-qualification', 'tsa-qualification'),
    ('inspection-reporting', 'inspection-reporting'),
    ('qa-qc-inspection', 'inspection-reporting'),
    ('contractor-management', 'contractor-management'),
)

# Public website and system prefixes that take precedence over legacy shorthand substrings.
NON_CALCULATOR_PREFIXES = (
    '/admin',
    '/api',
    '/static',
    '/media',
    '/services',
    '/blog',
    '/about',
    '/gallery',
    '/contact',
    '/thank-you',
    '/thankyou',
    '/board',
)


def _normalize_path(page_url):
    """Normalize a full URL or relative path into a lowercase path with leading slash."""
    if not page_url or not isinstance(page_url, str):
        return '/'
    parsed = urlparse(page_url.strip())
    raw_path = parsed.path or '/'
    normalized = re.sub(r'/+', '/', raw_path).lower()
    if not normalized.startswith('/'):
        normalized = f'/{normalized}'
    return normalized


def _is_non_calculator_prefix(path):
    for prefix in NON_CALCULATOR_PREFIXES:
        if path == prefix or path.startswith(f'{prefix}/') or path.startswith(f'{prefix}.') or path.startswith(f'{prefix}-'):
            # Allow /board-frame* and /board_frame* as website routes too.
            return True
    if path.startswith('/board_frame'):
        return True
    return False


def classify_page_traffic(page_url):
    """
    Classify a page URL or path into `(traffic_scope, calculator_module)`.

    Returns `('calculator', '<canonical-module>')` for CoatingOS / calculator routes
    (including `/calculator/...` and root shorthand aliases from `website/urls.py`)
    and `('website', '')` for marketing website or system routes.
    """
    path = _normalize_path(page_url)

    if path in ('/calculator', '/calculator/', '/calculator.html'):
        return TRAFFIC_SCOPE_CALCULATOR, 'dashboard'

    under_calculator = path.startswith('/calculator/')
    if not under_calculator and _is_non_calculator_prefix(path):
        return TRAFFIC_SCOPE_WEBSITE, ''

    candidate = path[len('/calculator'):] if under_calculator else path

    for module_slug, aliases in CALCULATOR_MODULE_ALIASES:
        for alias in aliases:
            if (
                candidate == f'/{alias}'
                or candidate == f'/{alias}.html'
                or candidate.startswith(f'/{alias}/')
            ):
                return TRAFFIC_SCOPE_CALCULATOR, module_slug

    if under_calculator:
        for module_slug, aliases in CALCULATOR_MODULE_ALIASES:
            if any(alias in candidate for alias in aliases):
                return TRAFFIC_SCOPE_CALCULATOR, module_slug
        return TRAFFIC_SCOPE_CALCULATOR, ''

    for substring, module_slug in LEGACY_SHORTHAND_MODULES:
        if substring in path:
            return TRAFFIC_SCOPE_CALCULATOR, module_slug

    return TRAFFIC_SCOPE_WEBSITE, ''


def is_calculator_path(page_url):
    """Return True when the given page URL resolves to calculator traffic."""
    scope, _ = classify_page_traffic(page_url)
    return scope == TRAFFIC_SCOPE_CALCULATOR


CANONICAL_CALCULATOR_MODULES = tuple(slug for slug, _ in CALCULATOR_MODULE_ALIASES)
CANONICAL_CALCULATOR_MODULE_SET = set(CANONICAL_CALCULATOR_MODULES)


def normalize_calculator_module(module_hint):
    """Resolve a canonical module slug or known alias to its canonical calculator module slug."""
    raw = str(module_hint or '').strip().lower().strip('/')
    if not raw:
        return ''
    if raw in CANONICAL_CALCULATOR_MODULE_SET:
        return raw
    _, resolved = classify_page_traffic(f'/calculator/{raw}')
    return resolved


def resolve_traffic_classification(page_url, traffic_scope_hint='', calculator_module_hint=''):
    """
    Classify `page_url` via `classify_page_traffic`, using optional explicit
    `traffic_scope` / `calculator_module` hints when `page_url` is generic or SPA-routed.
    Always prefers valid calculator classification.
    """
    url_scope, url_module = classify_page_traffic(page_url)
    scope_hint = str(traffic_scope_hint or '').strip().lower()
    module_hint = normalize_calculator_module(calculator_module_hint)

    if url_scope == TRAFFIC_SCOPE_CALCULATOR:
        if url_module and (url_module != 'dashboard' or not module_hint):
            return TRAFFIC_SCOPE_CALCULATOR, url_module
        if module_hint:
            return TRAFFIC_SCOPE_CALCULATOR, module_hint
        return TRAFFIC_SCOPE_CALCULATOR, url_module

    if module_hint:
        return TRAFFIC_SCOPE_CALCULATOR, module_hint

    if scope_hint == TRAFFIC_SCOPE_CALCULATOR:
        return TRAFFIC_SCOPE_CALCULATOR, ''

    return TRAFFIC_SCOPE_WEBSITE, ''
