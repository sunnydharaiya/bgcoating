import { getApiBaseUrl } from '../utils/api';

export const DEFAULT_PAINT_PRODUCTS = [
  {
    id: 'default-1',
    manufacturer: 'Jotun',
    name: 'Jotamastic 90',
    volume_solids_pct: 80.0,
    specific_gravity: 1.45,
    default_dft_microns: 150,
    description: 'Two-component polyamine cured epoxy mastic coating, surface tolerant and abrasion resistant.',
    order: 1,
  },
  {
    id: 'default-2',
    manufacturer: 'Jotun',
    name: 'Penguard Primer',
    volume_solids_pct: 51.0,
    specific_gravity: 1.4,
    default_dft_microns: 75,
    description: 'Two-component polyamide cured high molecular weight epoxy primer.',
    order: 2,
  },
  {
    id: 'default-3',
    manufacturer: 'Jotun',
    name: 'Hardtop XP',
    volume_solids_pct: 63.0,
    specific_gravity: 1.3,
    default_dft_microns: 60,
    description: 'Two-component aliphatic acrylic polyurethane topcoat.',
    order: 3,
  },
  {
    id: 'default-4',
    manufacturer: 'Hempel',
    name: 'Hempadur 15570',
    volume_solids_pct: 54.0,
    specific_gravity: 1.4,
    default_dft_microns: 100,
    description: 'Two-component polyamide adduct cured epoxy primer/intermediate coat.',
    order: 4,
  },
  {
    id: 'default-5',
    manufacturer: 'Hempel',
    name: 'Hempathane HS 55610',
    volume_solids_pct: 65.0,
    specific_gravity: 1.35,
    default_dft_microns: 60,
    description: 'High-solids two-component aliphatic polyurethane topcoat.',
    order: 5,
  },
  {
    id: 'default-6',
    manufacturer: 'International',
    name: 'Interzinc 52',
    volume_solids_pct: 59.0,
    specific_gravity: 2.25,
    default_dft_microns: 75,
    description: 'Two-component metallic zinc-rich epoxy primer (SSPC-Paint 20 Level 2).',
    order: 6,
  },
  {
    id: 'default-7',
    manufacturer: 'International',
    name: 'Intergard 475HS',
    volume_solids_pct: 80.0,
    specific_gravity: 1.55,
    default_dft_microns: 150,
    description: 'Low VOC, high-solids two-component epoxy barrier build coat.',
    order: 7,
  },
  {
    id: 'default-8',
    manufacturer: 'International',
    name: 'Interthane 990',
    volume_solids_pct: 57.0,
    specific_gravity: 1.25,
    default_dft_microns: 50,
    description: 'Two-component acrylic polyurethane finish coat.',
    order: 8,
  },
  {
    id: 'default-9',
    manufacturer: 'Carboline',
    name: 'Carbozinc 11',
    volume_solids_pct: 65.0,
    specific_gravity: 2.3,
    default_dft_microns: 75,
    description: 'Inorganic ethyl silicate zinc-rich primer for severe environments.',
    order: 9,
  },
  {
    id: 'default-10',
    manufacturer: 'Carboline',
    name: 'Carboguard 890',
    volume_solids_pct: 75.0,
    specific_gravity: 1.45,
    default_dft_microns: 125,
    description: 'Self-priming, high-build cycloaliphatic amine epoxy.',
    order: 10,
  },
  {
    id: 'default-11',
    manufacturer: 'Asian Paints',
    name: 'Apcodur CF600',
    volume_solids_pct: 55.0,
    specific_gravity: 1.4,
    default_dft_microns: 100,
    description: 'Two-component polyamide cured epoxy high-build primer/intermediate.',
    order: 11,
  },
];

/**
 * Fetch industrial paint products from the backend catalog API.
 * Handles both paginated `{ results: [...] }` and plain array responses,
 * falling back gracefully to DEFAULT_PAINT_PRODUCTS if offline or empty.
 */
export async function fetchPaintProducts() {
  try {
    const baseUrl = getApiBaseUrl();
    const res = await fetch(`${baseUrl}/api/v1/calculator/products/`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      return DEFAULT_PAINT_PRODUCTS;
    }

    const data = await res.json();
    const items = Array.isArray(data)
      ? data
      : Array.isArray(data?.results)
        ? data.results
        : [];

    return items.length > 0 ? items : DEFAULT_PAINT_PRODUCTS;
  } catch (err) {
    console.warn('[paintProductService] Falling back to static default catalog:', err);
    return DEFAULT_PAINT_PRODUCTS;
  }
}

export const paintProductService = {
  fetchPaintProducts,
  DEFAULT_PAINT_PRODUCTS,
};

export default paintProductService;
