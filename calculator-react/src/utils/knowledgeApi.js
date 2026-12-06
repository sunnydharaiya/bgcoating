import { getApiBaseUrl } from './api';

export const STATIC_STANDARDS = [
  {
    code: 'ISO 12944-5:2018',
    cat: 'coating_systems',
    title: 'Paints and Varnishes — Corrosion Protection of Steel Structures by Protective Paint Systems',
    desc: 'Global benchmark standard defining environmental corrosivity classifications (C1 to CX, Im1 to Im4) and durability life regimes (Low, Medium, High, Very High >25 years).',
    tags: ['ISO 12944', 'Corrosivity', 'Durability', 'Paint Systems'],
  },
  {
    code: 'ISO 8501-1:2007',
    cat: 'surface_prep',
    title: 'Preparation of Steel Substrates Before Application of Paints — Visual Assessment of Surface Cleanliness',
    desc: 'Standard visual pictorial standards for initial rust grades (A, B, C, D) and blast-cleaning grades (Sa 1, Sa 2, Sa 2.5, Sa 3, St 2, St 3).',
    tags: ['ISO 8501', 'Sa 2.5', 'Sa 3.0', 'Visual Blast'],
  },
  {
    code: 'SSPC-PA 2 / AMPP',
    cat: 'qa_inspection',
    title: 'Procedure for Determining Conformance to Dry Coating Thickness Requirements',
    desc: 'Gage calibration protocols, spot measurement definitions (5 spots per 10 m² area), and 80/120% acceptance tolerance rules across 5 restriction levels.',
    tags: ['SSPC-PA 2', 'DFT', 'Magnetic Gage', 'AMPP'],
  },
  {
    code: 'ISO 19840:2012',
    cat: 'qa_inspection',
    title: 'Measurement and Acceptance Criteria for DFT on Rough Blast-Cleaned Surfaces',
    desc: 'Defines nominal thickness (NDFT), profile Correction Values (CV: 10, 25, 40 µm subtraction), and the 80/20 non-destructive measurement rule.',
    tags: ['ISO 19840', 'NDFT', 'Correction Value CV', '80/20 Rule'],
  },
  {
    code: 'ISO 8502-9 / 8502-6',
    cat: 'surface_prep',
    title: 'Field Method for the Conductometric Determination of Water-Soluble Salts (Bresle Method)',
    desc: 'Extraction of non-visible soluble chloride and sulfate surface salts using flexible adhesive Bresle patches with temperature conductivity correction factor.',
    tags: ['Bresle Method', 'Salt Contamination', 'Conductivity', 'mg/m²'],
  },
  {
    code: 'NACE SP0188 / ASTM G62',
    cat: 'qa_inspection',
    title: 'Discontinuity (Holiday) Testing of New Protective Coatings on Conductive Substrates',
    desc: 'High-voltage spark and low-voltage wet-sponge dielectric pinhole inspection rules for tanks, pipelines, and submerged structures.',
    tags: ['Holiday Test', 'NACE SP0188', 'Spark Voltage', 'ASTM G62'],
  },
  {
    code: 'ASTM D4541 / ISO 4624',
    cat: 'qa_inspection',
    title: 'Standard Test Method for Pull-Off Strength of Coatings Using Portable Adhesion Testers',
    desc: 'Tensile dolly adhesion pull-off testing (hydraulic / mechanical) assessing cohesive and adhesive interfacial failure modes (MPa / psi).',
    tags: ['Adhesion', 'Pull-Off', 'ASTM D4541', 'Dolly Test'],
  },
  {
    code: 'ISO 2063:2015',
    cat: 'coating_systems',
    title: 'Thermal Spraying — Metallic and Other Inorganic Coatings — Zinc, Aluminium and Their Alloys',
    desc: 'Engineering standards for Twin-Wire Arc Spray (TWAS) pure Aluminium (Al 99.5%) and Zinc-Aluminium (85:15) thermal spray coatings.',
    tags: ['TSA', 'Thermal Spray', 'ISO 2063', 'Aluminium'],
  },
];

export const STATIC_ARTICLES = [
  {
    id: 'static-1',
    title: 'Surface Preparation & Blast Profile Control for Industrial Coatings',
    slug: 'surface-preparation-blast-profile-control',
    category_name: 'Surface Preparation',
    formatted_date: 'REFERENCE GUIDE',
    read_time_minutes: 6,
    excerpt: 'Key inspection checkpoints for abrasive blasting cleanliness (Sa 2.5 / Sa 3), anchor profile measurement, and soluble salt testing.',
    external_url: 'https://bgcoating.com/#blog',
    search_keywords: 'surface preparation blast profile ISO 8501 Bresle',
    is_featured: true,
  },
  {
    id: 'static-2',
    title: 'Understanding ISO 12944 Corrosivity Categories & Coating System Selection',
    slug: 'understanding-iso-12944-corrosivity-categories',
    category_name: 'Coating Systems',
    formatted_date: 'REFERENCE GUIDE',
    read_time_minutes: 8,
    excerpt: 'How C1–CX atmospheric and Im1–Im4 immersion environments determine NDFT, primer chemistry, and expected durability.',
    external_url: 'https://bgcoating.com/#blog',
    search_keywords: 'ISO 12944 corrosivity C5 CX durability coating system',
    is_featured: false,
  },
  {
    id: 'static-3',
    title: 'SSPC-PA 2 vs ISO 19840: Dry Film Thickness Acceptance Rules Explained',
    slug: 'sspc-pa2-vs-iso-19840-dft-rules',
    category_name: 'QA/QC & Inspection',
    formatted_date: 'REFERENCE GUIDE',
    read_time_minutes: 5,
    excerpt: 'Practical comparison of spot measurements, correction values on blast-cleaned steel, and 80/20 compliance thresholds.',
    external_url: 'https://bgcoating.com/#blog',
    search_keywords: 'DFT SSPC-PA 2 ISO 19840 dry film thickness inspection',
    is_featured: false,
  },
];

/**
 * Extract an array from either a DRF paginated `{ results: [...] }` payload or a plain `[...]` array.
 */
export function extractListResponse(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.results)) return payload.results;
  return [];
}

function inferStandardCategory(item) {
  const text = `${item.code || ''} ${item.name || ''} ${item.description || ''}`.toLowerCase();
  if (/8501|8502|8503|4417|blast|salt|bresle|cleanliness|surface prep|profile/.test(text)) {
    return 'surface_prep';
  }
  if (/safety|voc|environment|hazard|osha|hse|emission/.test(text)) {
    return 'safety';
  }
  if (/pa 2|pa2|19840|4541|4624|sp0188|g62|dft|holiday|adhesion|inspect|qa|qc|gage|gauge/.test(text)) {
    return 'qa_inspection';
  }
  return 'coating_systems';
}

function normalizeCodeKey(code) {
  return String(code || '')
    .toLowerCase()
    .replace(/[:\s/_-]+/g, '')
    .trim();
}

function normalizeStandard(item) {
  const code = item.code || item.name || 'STANDARD';
  const staticMatch = STATIC_STANDARDS.find((s) => {
    const sk = normalizeCodeKey(s.code);
    const ik = normalizeCodeKey(code);
    return sk === ik || sk.startsWith(ik) || ik.startsWith(sk);
  });

  const tags = staticMatch?.tags
    ? staticMatch.tags
    : [code, ...(item.name ? [item.name.split(/[—\-–]/)[0].trim()] : [])].filter(Boolean).slice(0, 4);

  return {
    id: item.id,
    code,
    cat: staticMatch?.cat || inferStandardCategory(item),
    title: item.name || staticMatch?.title || code,
    desc: item.description || staticMatch?.desc || '',
    tags,
    badge_icon: item.badge_icon || null,
    isLive: true,
  };
}

/**
 * Merge live backend standards with static fallback standards without duplicating matching codes.
 */
export function mergeStandards(liveItems) {
  if (!Array.isArray(liveItems) || liveItems.length === 0) {
    return STATIC_STANDARDS;
  }

  const normalizedLive = liveItems.map(normalizeStandard);
  const liveKeys = normalizedLive.map((s) => normalizeCodeKey(s.code));

  const remainingStatic = STATIC_STANDARDS.filter((s) => {
    const sk = normalizeCodeKey(s.code);
    return !liveKeys.some((lk) => lk === sk || lk.startsWith(sk) || sk.startsWith(lk));
  });

  return [...normalizedLive, ...remainingStatic];
}

function normalizeArticle(item) {
  return {
    id: item.id ?? item.slug,
    title: item.title || 'Technical Article',
    slug: item.slug || '',
    category_name: item.category_name || 'Technical Guide',
    publish_date: item.publish_date || '',
    formatted_date: item.formatted_date || item.publish_date || '',
    read_time_minutes: item.read_time_minutes || 5,
    excerpt: item.excerpt || '',
    content: item.content || '',
    featured_image: item.featured_image || null,
    search_keywords: item.search_keywords || '',
    external_url: item.external_url || (item.slug ? `https://bgcoating.com/#blog` : 'https://bgcoating.com/#blog'),
    is_featured: Boolean(item.is_featured),
    isLive: true,
  };
}

/**
 * Merge live backend blog posts with static fallback articles, falling back to static if empty/offline.
 */
export function mergeArticles(liveItems) {
  if (!Array.isArray(liveItems) || liveItems.length === 0) {
    return STATIC_ARTICLES;
  }
  return liveItems.map(normalizeArticle);
}

/**
 * Fetch live standards and blog posts from Django API, gracefully falling back to static data.
 */
export async function fetchKnowledgeData(signal) {
  const baseUrl = getApiBaseUrl();

  const [standardsRes, articlesRes] = await Promise.allSettled([
    fetch(`${baseUrl}/api/v1/standards/`, {
      headers: { Accept: 'application/json' },
      signal,
    }).then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`)))),
    fetch(`${baseUrl}/api/v1/blog-posts/`, {
      headers: { Accept: 'application/json' },
      signal,
    }).then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`)))),
  ]);

  const liveStandards =
    standardsRes.status === 'fulfilled' ? extractListResponse(standardsRes.value) : [];
  const liveArticles =
    articlesRes.status === 'fulfilled' ? extractListResponse(articlesRes.value) : [];

  return {
    standards: mergeStandards(liveStandards),
    articles: mergeArticles(liveArticles),
    hasLiveStandards: liveStandards.length > 0,
    hasLiveArticles: liveArticles.length > 0,
  };
}
