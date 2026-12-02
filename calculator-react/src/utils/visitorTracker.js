// calculator-react/src/utils/visitorTracker.js
import { useEffect, useRef } from 'react';
import { API_BASE_URL, getAuthToken } from './api';
import { getUrlFor } from './router';

// Canonical module aliases aligned with backend/website/traffic_utils.py
const CALCULATOR_MODULE_ALIASES = [
  ['dashboard', ['dashboard']],
  ['coating-calculator', ['coating-calculator', 'calc']],
  ['specification-reading', ['specification-reading', 'design']],
  ['coating-procedure', ['coating-procedure', 'procedure']],
  ['unit-rate-estimation', ['unit-rate-estimation', 'cost-estimation']],
  ['manpower-estimation', ['manpower-estimation']],
  ['blaster-qualification', ['blaster-qualification', 'blaster']],
  [
    'painter-qualification',
    ['spray-painter-qualification', 'painter-qualification', 'spray-painter', 'painter'],
  ],
  ['tsa-qualification', ['tsa-qualification', 'tsa']],
  ['inspection-reporting', ['inspection-reporting', 'qa-qc-inspection']],
  ['contractor-management', ['contractor-management', 'contractor']],
  ['academy-lms', ['academy-lms']],
  ['knowledge', ['knowledge']],
  ['support', ['support']],
  ['settings', ['settings']],
];

// In-memory tracker state
let currentRoute = '';
let currentModule = '';
let currentSubTool = '';
let currentVisitHash = '';
let currentStartTime = 0;
let lastReportedSec = 0;
let heartbeatInterval = null;
let isListenersAttached = false;

/**
 * Safely retrieve optional DRF auth token from localStorage
 */
function getOptionalAuthToken() {
  if (typeof window === 'undefined') return '';
  try {
    return String(getAuthToken() || '').trim();
  } catch (e) {
    return '';
  }
}

/**
 * Normalize a route string to a lowercase path without query/hash
 */
function normalizeRoutePath(routePath) {
  const raw = String(routePath || '').split('?')[0].split('#')[0].trim().toLowerCase();
  if (!raw) return '/';
  const collapsed = raw.replace(/\/+/g, '/');
  return collapsed.startsWith('/') ? collapsed : `/${collapsed}`;
}

/**
 * Normalize an explicit module slug or alias to its canonical calculator module slug
 */
export function normalizeCalculatorModule(moduleHint) {
  const raw = String(moduleHint || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (!raw) return '';
  for (const [canonical, aliases] of CALCULATOR_MODULE_ALIASES) {
    if (canonical === raw || aliases.includes(raw)) {
      return canonical;
    }
  }
  return '';
}

/**
 * Derive the canonical calculator_module slug from a route path and optional activePage hint
 */
export function resolveCalculatorModule(routePath, activePage = '') {
  const path = normalizeRoutePath(routePath);
  const pageModule = normalizeCalculatorModule(activePage);

  if (path === '/' || path === '/calculator' || path === '/calculator/' || path === '/calculator.html') {
    return pageModule || 'dashboard';
  }

  const underCalculator = path.startsWith('/calculator/');
  const candidate = underCalculator ? path.slice('/calculator'.length) : path;

  for (const [canonical, aliases] of CALCULATOR_MODULE_ALIASES) {
    for (const alias of aliases) {
      if (
        candidate === `/${alias}` ||
        candidate === `/${alias}.html` ||
        candidate.startsWith(`/${alias}/`)
      ) {
        return canonical;
      }
    }
  }

  return pageModule || '';
}

/**
 * Derive a clean sub_tool slug from a route path and optional activeSubTool hint
 */
function resolveSubTool(routePath, activeSubTool = '') {
  const path = normalizeRoutePath(routePath);
  const underCalculator = path.startsWith('/calculator/');
  const candidate = underCalculator ? path.slice('/calculator'.length) : path;

  for (const [, aliases] of CALCULATOR_MODULE_ALIASES) {
    for (const alias of aliases) {
      if (candidate.startsWith(`/${alias}/`)) {
        const rest = candidate.slice(`/${alias}/`.length).replace(/\/+$/, '');
        if (rest) {
          const segments = rest.split('/').filter(Boolean);
          return segments[segments.length - 1].slice(0, 120);
        }
      }
    }
  }

  const hint = String(activeSubTool || '').trim();
  if (hint && hint !== 'hub' && hint !== 'home') {
    return hint.slice(0, 120);
  }
  return '';
}

/**
 * Send JSON tracking payload via sendBeacon (guest unloads) or fetch with optional Token auth
 */
function sendTrackingPayload(endpoint, data, { useBeacon = false, keepalive = false } = {}) {
  if (typeof window === 'undefined') return;

  const payload = JSON.stringify(data);
  const authToken = getOptionalAuthToken();

  // navigator.sendBeacon cannot attach Authorization headers, so only use it for unauthenticated unload beacons.
  if (useBeacon && !authToken && typeof navigator !== 'undefined' && navigator.sendBeacon) {
    try {
      const blob = new Blob([payload], { type: 'application/json' });
      const ok = navigator.sendBeacon(endpoint, blob);
      if (ok) return;
    } catch (e) {
      // Fallback to fetch keepalive
    }
  }

  const headers = {
    'Content-Type': 'application/json',
  };
  if (authToken) {
    headers['Authorization'] = `Token ${authToken}`;
  }

  try {
    fetch(endpoint, {
      method: 'POST',
      headers,
      body: payload,
      keepalive: Boolean(useBeacon || keepalive),
      credentials: 'include',
    }).catch(() => {});
  } catch (e) {}
}

/**
 * Retrieve or generate persistent unique visitor hash (SHA-style random device identifier)
 */
export function getOrCreateVisitorHash() {
  if (typeof window === 'undefined') return '';

  try {
    let vh = localStorage.getItem('bg_visitor_hash');
    if (vh && vh.trim()) return vh.trim();

    const match = document.cookie.match(/(?:^|;\s*)bg_visitor_hash=([^;]+)/);
    if (match && match[1]) {
      const decoded = decodeURIComponent(match[1]);
      localStorage.setItem('bg_visitor_hash', decoded);
      return decoded;
    }

    // Generate new persistent visitor identifier
    vh = 'vh_v_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
    localStorage.setItem('bg_visitor_hash', vh);
    document.cookie = `bg_visitor_hash=${encodeURIComponent(vh)}; path=/; max-age=31536000; SameSite=Lax`;
    return vh;
  } catch (e) {
    return 'vh_anon_' + Date.now().toString(36);
  }
}

/**
 * Send duration heartbeat or final beacon to backend
 */
export function sendDurationHeartbeat(isFinal = false) {
  if (typeof window === 'undefined' || !currentVisitHash || !currentRoute) return;

  const elapsedSec = Math.max(1, Math.round((Date.now() - currentStartTime) / 1000));
  if (!isFinal && elapsedSec <= lastReportedSec) return;
  lastReportedSec = elapsedSec;

  const visitorHash = getOrCreateVisitorHash();
  const endpoint = `${API_BASE_URL}/api/v1/visitors/duration/`;
  const calculatorModule = currentModule || resolveCalculatorModule(currentRoute);

  sendTrackingPayload(
    endpoint,
    {
      visit_hash: currentVisitHash,
      visitor_hash: visitorHash,
      duration: elapsedSec,
      page_url: currentRoute,
      traffic_scope: 'calculator',
      calculator_module: calculatorModule,
    },
    { useBeacon: Boolean(isFinal), keepalive: Boolean(isFinal) }
  );
}

/**
 * Post a calculator activity event to /api/v1/calculator/events/
 */
function postCalculatorEvent({ actionType, moduleSlug, subTool, pageUrl, metadata = {}, useBeacon = false }) {
  if (typeof window === 'undefined') return;

  const cleanAction = String(actionType || '').trim().slice(0, 64);
  if (!cleanAction) return;

  const safeMetadata =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};

  const endpoint = `${API_BASE_URL}/api/v1/calculator/events/`;
  sendTrackingPayload(
    endpoint,
    {
      visitor_hash: getOrCreateVisitorHash(),
      visit_hash: currentVisitHash,
      module_slug: String(moduleSlug || '').trim().slice(0, 80),
      sub_tool: String(subTool || '').trim().slice(0, 120),
      action_type: cleanAction,
      page_url: String(pageUrl || '').trim().slice(0, 255),
      metadata: safeMetadata,
    },
    { useBeacon, keepalive: true }
  );
}

/**
 * Initialize global browser listeners (visibility change, page unload)
 */
function attachWindowListenersOnce() {
  if (typeof window === 'undefined' || isListenersAttached) return;
  isListenersAttached = true;

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      sendDurationHeartbeat(true);
    }
  });

  window.addEventListener('pagehide', () => {
    sendDurationHeartbeat(true);
  });

  window.addEventListener('beforeunload', () => {
    sendDurationHeartbeat(true);
  });
}

/**
 * Switch tracking to a new route / tool view
 */
export function trackRouteView(routePath, options = {}) {
  if (typeof window === 'undefined') return;
  attachWindowListenersOnce();

  const cleanPath = (routePath || window.location.pathname || '/calculator').split('?')[0];

  // If already tracking this exact route, don't restart session
  if (currentRoute === cleanPath && currentVisitHash) return;

  // Finalize previous route if active
  if (currentVisitHash && currentRoute) {
    sendDurationHeartbeat(true);
  }

  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }

  // Setup new session for this route
  currentRoute = cleanPath;
  currentModule = resolveCalculatorModule(cleanPath, options?.activePage);
  currentSubTool = resolveSubTool(cleanPath, options?.activeSubTool);
  currentVisitHash = 'hit_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
  currentStartTime = Date.now();
  lastReportedSec = 0;

  // Initial immediate registration ping (1 second stay registered on entry)
  sendDurationHeartbeat(false);

  // Record lightweight module_open event when switching to a calculator route/tool
  if (currentModule) {
    const openMetadata = { source: 'spa_navigation' };
    if (options?.activePage) openMetadata.page = options.activePage;
    if (options?.activeSubTool && options.activeSubTool !== 'hub') {
      openMetadata.tool_id = options.activeSubTool;
    }
    postCalculatorEvent({
      actionType: 'module_open',
      moduleSlug: currentModule,
      subTool: currentSubTool,
      pageUrl: currentRoute,
      metadata: openMetadata,
    });
  }

  // 15-second heartbeat interval
  heartbeatInterval = setInterval(() => {
    sendDurationHeartbeat(false);
  }, 15000);
}

/**
 * Stop active tracking
 */
export function stopTracking() {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
  if (currentVisitHash) {
    sendDurationHeartbeat(true);
  }
}

/**
 * Helper to record user actions (like applying a preset, exporting, or submitting)
 * Silently touches duration heartbeat, posts to /api/v1/calculator/events/, and dispatches CustomEvent
 */
export function trackCalculatorApply(actionName = 'apply', details = {}) {
  try {
    sendDurationHeartbeat(false);

    const safeDetails =
      details && typeof details === 'object' && !Array.isArray(details)
        ? details
        : details !== undefined && details !== null
          ? { value: details }
          : {};

    const cleanAction = String(actionName || 'apply').trim().slice(0, 64) || 'apply';
    const pageUrl =
      (typeof safeDetails.page_url === 'string' && safeDetails.page_url.trim()) ||
      currentRoute ||
      (typeof window !== 'undefined' ? window.location.pathname : '');

    const explicitModule = safeDetails.module_slug || safeDetails.calculator_module || '';
    const moduleSlug =
      normalizeCalculatorModule(explicitModule) ||
      (explicitModule ? String(explicitModule).trim().toLowerCase().slice(0, 80) : '') ||
      currentModule ||
      resolveCalculatorModule(pageUrl);

    const explicitSubTool =
      safeDetails.sub_tool || safeDetails.subTool || safeDetails.tool_id || safeDetails.toolId || '';
    const subTool = String(
      explicitSubTool || currentSubTool || resolveSubTool(pageUrl)
    ).trim().slice(0, 120);

    postCalculatorEvent({
      actionType: cleanAction,
      moduleSlug,
      subTool,
      pageUrl,
      metadata: safeDetails,
      useBeacon: Boolean(safeDetails.useBeacon),
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bg_calculator_action', {
        detail: { action: cleanAction, route: pageUrl, details: safeDetails, timestamp: Date.now() }
      }));
    }
  } catch (e) {}
}

/**
 * React Hook for silent, automatic visitor & duration tracking
 */
export function useVisitorTracker(activePage, activeSubTool) {
  const lastTrackedPathRef = useRef('');

  useEffect(() => {
    const routePath = getUrlFor(activePage, activeSubTool);
    if (routePath !== lastTrackedPathRef.current) {
      lastTrackedPathRef.current = routePath;
      trackRouteView(routePath, { activePage, activeSubTool });
    }
  }, [activePage, activeSubTool]);

  useEffect(() => {
    return () => {
      stopTracking();
    };
  }, []);
}
