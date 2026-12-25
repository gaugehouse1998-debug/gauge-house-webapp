import { Product, Category } from '../types';

export const SITE_NAME = 'Gauge House';
export const SITE_TAGLINE = 'Industrial Pressure Gauges, WIKA Instruments & Measurement Equipment';
// Vite exposes the deployed base path at build time (for this GitHub Pages
// repository that is /gauge-house-webapp/). The optional access also keeps
// this module safe to import from the Node-based static-page generator.
const viteBaseUrl = (import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
export const BASE_PATH = viteBaseUrl === '/'
  ? ''
  : '/' + viteBaseUrl.split('/').filter(Boolean).join('/');
const DEFAULT_SITE_ORIGIN = 'https://gaugehouse1998-debug.github.io';
const SITE_ORIGIN = typeof window !== 'undefined' ? window.location.origin : DEFAULT_SITE_ORIGIN;
export const BASE_URL = `${SITE_ORIGIN}${BASE_PATH}`;

/**
 * Builds a product URL that remains unique even when multiple products share a title-based slug.
 * The product document ID is stable and lets the detail-page resolver select the exact item.
 */
export function getProductRoute(product: Pick<Product, 'id' | 'slug'>): string {
  return `/product/${encodeURIComponent(product.slug || 'product')}~${encodeURIComponent(product.id)}`;
}

export const VERIFIED_BUSINESS = {
  name: 'Gauge House',
  legalName: 'Gauge House',
  email: 'gaugehouse1998@gmail.com',
  phone: '03354499186',
  intlPhone: '+923354499186',
  website: `${BASE_URL}/`,
  instagram: 'https://www.instagram.com/gaugehouse/',
  googleBusiness: 'https://share.google/vF3mPKSlCp18rInyh',
  country: 'Pakistan',
  defaultCurrency: 'PKR',
};

/**
 * Normalizes a relative route to an absolute canonical URL
 */
export function getCanonicalUrl(route: string): string {
  let clean = (route || '').trim();
  clean = clean.replace(/^#+/, '');
  clean = clean.split('?')[0];

  if (clean.startsWith('/gauge-house-webapp/')) {
    clean = clean.replace('/gauge-house-webapp', '');
  } else if (clean === '/gauge-house-webapp') {
    clean = '';
  }

  clean = clean.replace(/^\/+/, '');
  if (!clean) {
    return `${BASE_URL}/`;
  }
  clean = clean.replace(/\/+$/, '');
  return `${BASE_URL}/${clean}/`;
}

/**
 * Creates a clean SEO-friendly slug
 */
export function slugify(text: string): string {
  return (text || '')
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/&/g, '-and-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

/**
 * Keep public category navigation grounded in the real published catalogue.
 * Match stable category IDs first, then normalized names and slugs.
 * Magnehelic/Megnahelic spelling variants belong to the same category family.
 */
export function productBelongsToCategory(product: Product, category: Category): boolean {
  if (product.categoryId && category.id && String(product.categoryId) === String(category.id)) {
    return true;
  }

  const productName = String(product.category || '').trim().toLowerCase();
  const categoryName = String(category.name || '').trim().toLowerCase();
  if (productName && productName === categoryName) return true;

  const productSlug = slugify(product.category || '');
  const categorySlug = slugify(category.slug || category.name || '');
  if (productSlug && productSlug === categorySlug) return true;

  const isMagnehelicFamily = (value: string) => /magnehelic|megnahelic/.test(slugify(value));
  return isMagnehelicFamily(product.category || '') && isMagnehelicFamily(`${category.name} ${category.slug}`);
}

export function getStorefrontCategories(categories: Category[], products: Product[]): Category[] {
  return categories
    .filter((category) => category.active !== false)
    .filter((category) => products.some((product) =>
      product.published !== false &&
      product.isSample !== true &&
      productBelongsToCategory(product, category),
    ));
}

function shortenSeoText(value: unknown, maxLength: number): string {
  const normalized = String(value || '').trim();
  if (normalized.length <= maxLength) return normalized;
  const shortened = normalized.slice(0, Math.max(1, maxLength - 1));
  const boundary = shortened.lastIndexOf(' ');
  const safe = boundary >= Math.floor(maxLength * 0.6) ? shortened.slice(0, boundary) : shortened;
  return safe.trim() + '…';
}

function buildProductSeoCategoryLabel(value: unknown): string {
  const category = String(value || '').trim();

  // Use concise model/category identifiers to distinguish otherwise identical
  // gauge ranges sold in different case, dial or connection variants.
  const brassVariant = category.match(/^(\\d+(?:\\.\\d+)?["”]?)\\s*SS\\s*Brass\\s*(BK|BT)$/i);
  if (brassVariant) return `${brassVariant[1]} ${brassVariant[2].toUpperCase()}`;

  const allStainless = category.match(/^ALL\\s*SS\\s*(\\d+(?:\\.\\d+)?["”]?)(?:\\s*WIKA)?$/i);
  if (allStainless) return `${allStainless[1]} SS`;

  const stainlessBrass = category.match(/^SS\\s*Brass\\s*(\\d+(?:\\.\\d+)?["”]?)$/i);
  if (stainlessBrass) return `${stainlessBrass[1]} SS Brass`;

  if (/magnehelic|megnahelic/i.test(category)) return 'Magnehelic';
  if (/accessor/i.test(category)) return 'Accessories';
  if (/fitting/i.test(category)) return 'Fittings';
  if (/diaphragm/i.test(category)) return 'Diaphragm';

  return shortenSeoText(category || 'Instruments', 12);
}

export function buildProductSeoTitle(
  product: Pick<Product, 'title' | 'brand' | 'category'>
): string {
  const brand = product.brand && product.brand !== 'Gauge House'
    ? shortenSeoText(product.brand, 10)
    : '';
  const category = buildProductSeoCategoryLabel(product.category);
  const identity = [brand, category].filter(Boolean);
  const suffix = identity.length
    ? ' | ' + identity.join(' · ') + ' | Gauge House'
    : ' | Gauge House';

  return shortenSeoText(
    product.title || 'Industrial Instrument',
    Math.max(8, 60 - suffix.length)
  ) + suffix;
}

export function buildProductSeoDescription(product: Pick<Product, 'title' | 'brand' | 'sku' | 'category'>): string {
  const name = shortenSeoText(product.title || 'Industrial instrument', 42);
  const brand = product.brand && product.brand !== 'Gauge House' ? shortenSeoText(product.brand, 12) : '';
  const sku = product.sku ? 'SKU ' + shortenSeoText(product.sku, 14) : '';
  const identity = [brand, sku].filter(Boolean).join(', ');
  const category = shortenSeoText(product.category || 'industrial instruments', 20);
  const identityText = identity ? ' (' + identity + ')' : '';
  return shortenSeoText('Gauge House lists ' + name + identityText + ' in ' + category + ' in Pakistan. Sign in for full product specifications.', 160);
}

/**
 * Generates dynamic SEO metadata for any catalog product
 */
export function generateProductSEO(product: Product) {
  const title = buildProductSeoTitle(product);
  const description = buildProductSeoDescription(product);
  const canonicalUrl = getCanonicalUrl(getProductRoute(product));
  const imageUrl = product.images && product.images.length > 0 ? product.images[0] : '';

  return {
    title,
    description,
    canonicalUrl,
    imageUrl,
    brand: product.brand || 'Gauge House',
    category: product.category,
    price: product.salePrice || product.price,
    inStock: product.stock > 0,
    sku: product.sku,
  };
}

/**
 * Builds Schema.org Product JSON-LD for an individual product
 */
export function generateProductSchema(product: Product) {
  const seo = generateProductSEO(product);
  const effectivePrice = product.salePrice || product.price;

  const schema: Record<string, any> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    image: product.images && product.images.length > 0 ? product.images : undefined,
    description: product.description || `${product.title} from Gauge House Pakistan.`,
    sku: product.sku || `GH-${product.id}`,
    url: seo.canonicalUrl,
    brand: {
      '@type': 'Brand',
      name: product.brand || 'Gauge House',
    },
    category: product.category,
    offers: {
      '@type': 'Offer',
      price: effectivePrice,
      priceCurrency: 'PKR',
      priceValidUntil: '2027-12-31',
      availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      url: seo.canonicalUrl,
      seller: {
        '@type': 'Organization',
        name: VERIFIED_BUSINESS.name,
        url: VERIFIED_BUSINESS.website,
      },
    },
  };

  // Add specifications as additionalProperty
  if (product.specifications && Object.keys(product.specifications).length > 0) {
    schema.additionalProperty = Object.entries(product.specifications).map(([key, val]) => ({
      '@type': 'PropertyValue',
      name: key,
      value: String(val),
    }));
  }

  return schema;
}

/**
 * Builds Schema.org Organization structured data using verified information
 */
export function generateOrganizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: VERIFIED_BUSINESS.name,
    legalName: VERIFIED_BUSINESS.legalName,
    url: VERIFIED_BUSINESS.website,
    email: VERIFIED_BUSINESS.email,
    telephone: VERIFIED_BUSINESS.phone,
    sameAs: [
      VERIFIED_BUSINESS.instagram,
      VERIFIED_BUSINESS.googleBusiness,
    ],
    areaServed: {
      '@type': 'Country',
      name: VERIFIED_BUSINESS.country,
    },
    description: 'Gauge House supplies industrial pressure gauges, WIKA instruments, Magnehelic differential pressure gauges, temperature gauges and accessories in Pakistan.',
  };
}

/**
 * Builds Schema.org LocalBusiness structured data using verified information only
 */
export function generateLocalBusinessSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: VERIFIED_BUSINESS.name,
    legalName: VERIFIED_BUSINESS.legalName,
    url: VERIFIED_BUSINESS.website,
    telephone: VERIFIED_BUSINESS.phone,
    email: VERIFIED_BUSINESS.email,
    sameAs: [
      VERIFIED_BUSINESS.instagram,
      VERIFIED_BUSINESS.googleBusiness,
    ],
    priceRange: 'PKR',
    areaServed: {
      '@type': 'Country',
      name: VERIFIED_BUSINESS.country,
    },
  };
}

/**
 * Builds Schema.org WebSite structured data with search action
 */
export function generateWebSiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: VERIFIED_BUSINESS.name,
    url: VERIFIED_BUSINESS.website,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${BASE_URL}/catalog?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

/**
 * Builds Schema.org BreadcrumbList structured data
 */
export function generateBreadcrumbSchema(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url.startsWith('http') ? item.url : getCanonicalUrl(item.url),
    })),
  };
}

/**
 * Builds Schema.org FAQPage structured data
 */
export function generateFAQSchema(faqs: { question: string; answer: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}
