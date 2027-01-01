import fs from 'fs';
import path from 'path';
import { gunzipSync } from 'zlib';
import { fileURLToPath } from 'url';
import { deleteApp, initializeApp } from 'firebase/app';
import { collection, getDocs, getFirestore, limit, query, startAfter, terminate } from 'firebase/firestore';
import { OFFICIAL_CATEGORIES, DEFAULT_STORE_SETTINGS } from '../src/data/defaults.js';
import { INDUSTRIAL_GUIDES } from '../src/data/guidesData.js';
import { BLOG_POSTS } from '../src/data/blogData.js';
import { buildProductSeoDescription, buildProductSeoTitle, slugify } from '../src/utils/seo.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isSubpathDeploy = Boolean(
  process.env.VITE_BASE_PATH &&
  process.env.VITE_BASE_PATH !== '/' &&
  process.env.VITE_BASE_PATH !== '' &&
  process.env.VITE_BASE_PATH !== './'
);

const BASE_PATH = isSubpathDeploy
  ? process.env.VITE_BASE_PATH!.replace(/\/$/, '')
  : '';

const BASE_URL = isSubpathDeploy
  ? (process.env.VITE_BASE_URL || `https://gaugehouse1998-debug.github.io${BASE_PATH}`)
  : 'https://gaugehouse1998-debug.github.io';

const VERIFIED_ORG = {
  name: 'Gauge House',
  url: `${BASE_URL}/`,
  email: 'gaugehouse1998@gmail.com',
  phone: '03354499186',
  instagram: 'https://www.instagram.com/gaugehouse/',
  googleBusiness: 'https://share.google/vF3mPKSlCp18rInyh',
  socialProfiles: [
    'https://www.instagram.com/gaugehouse/',
    'https://x.com/gaugehouselahor',
    'https://www.youtube.com/@moizkijourney',
    'https://www.reddit.com/user/Gaugehouse1998/',
    'https://share.google/vF3mPKSlCp18rInyh',
  ],
  country: 'Pakistan',
};

const APP_DOWNLOAD_URL = 'https://play.google.com/store/apps/details?id=com.gaugehouse.industrial';
const SHOWROOM_DIRECTIONS_URL = 'https://www.google.com/maps/dir/?api=1&destination=Al-Makkah+Market-3+Dewan+Street+42%2C+Brandreth+Road%2C+Lahore%2C+Pakistan&destination_place_id=ChIJX2SIHgAbGTkRZL6wjHEqt1A';
const BUILD_VERSION = new Date().toISOString().replace(/[^0-9]/g, '');

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function escapeHtml(text: string): string {
  return (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}


async function fetchPublicFirestoreCollection(db: any, collectionName: string): Promise<Record<string, any>[]> {
  // Use the Firebase Web SDK so public reads are evaluated by the deployed
  // Firestore Security Rules, just like reads made by the live website.
  const collectionRef = collection(db, collectionName);
  const documents: Record<string, any>[] = [];
  const pageSize = 100;
  let cursor: any = null;

  while (true) {
    const pageQuery = cursor
      ? query(collectionRef, startAfter(cursor), limit(pageSize))
      : query(collectionRef, limit(pageSize));
    const snapshot = await getDocs(pageQuery);

    for (const document of snapshot.docs) {
      const data = document.data();
      documents.push({ ...data, id: data.id || document.id });
    }

    if (snapshot.size < pageSize) break;
    cursor = snapshot.docs[snapshot.docs.length - 1];
  }

  return documents;
}

async function loadLiveCatalog(): Promise<{ seoProducts: any[]; seoCategories: any[] }> {
  const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error('firebase-applet-config.json is missing; refusing to generate sample-only SEO pages.');
  }
  const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  if (!config.projectId || !config.firestoreDatabaseId || !config.apiKey) {
    throw new Error('Firebase public configuration is incomplete; refusing to generate sample-only SEO pages.');
  }

  // Product documents are required for accurate SEO pages. Categories are optional.
  // Initialize the Firebase client SDK so public collection reads use Firestore
  // Security Rules instead of the server REST documents.list endpoint.
  const app = initializeApp(config, 'seo-static-prerender');
  const db = getFirestore(app, config.firestoreDatabaseId);
  let allProducts: Record<string, any>[] = [];
  let allCategories: Record<string, any>[] = [];

  try {
    allProducts = await fetchPublicFirestoreCollection(db, 'products');
    try {
      allCategories = await fetchPublicFirestoreCollection(db, 'categories');
    } catch (error) {
      console.warn(
        'Could not read the public Firestore categories collection; deriving SEO categories from published product records and the approved category defaults.',
        error
      );
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not read the public Firestore catalogue through the Firebase SDK: ${detail}`);
  } finally {
    await terminate(db);
    await deleteApp(app);
  }

  const seoProducts: any[] = allProducts
    .filter((product) => product && product.published !== false && product.isSample !== true)
    .filter((product) => Boolean(product.slug || product.title))
    .map((product) => ({
      ...product,
      slug: String(product.slug || slugify(product.title || 'product')),
      title: String(product.title || 'Industrial Instrument'),
      category: String(product.category || 'Industrial Instruments'),
      brand: String(product.brand || 'Gauge House'),
      sku: String(product.sku || ''),
      description: String(product.description || ''),
      // Spark-plan product photos are often stored as optimized data URLs.
      // Keep those values here; the static build writes them as separate image files.
      images: Array.isArray(product.images)
        ? product.images.filter((image: any) =>
            typeof image === 'string' &&
            (/^https?:\/\//i.test(image) || /^data:image\/(?:jpeg|png|webp|gif|svg\+xml);base64,/i.test(image))
          )
        : [],
      specifications: product.specifications && typeof product.specifications === 'object'
        ? product.specifications
        : {},
      price: Number(product.price) || 0,
      salePrice: Number(product.salePrice) || undefined,
      stock: Number(product.stock) || 0,
    }));

  if (seoProducts.length === 0) {
    throw new Error('Firestore returned no published non-sample products; stopping build to prevent demo pages replacing the live SEO catalogue.');
  }

  const candidates: any[] = [
    ...allCategories.filter((category) => category && category.active !== false),
    ...OFFICIAL_CATEGORIES,
  ];
  const categoryBySlug = new Map<string, any>();
  for (const category of candidates) {
    const slug = slugify(category.slug || category.name || '');
    if (slug && !categoryBySlug.has(slug)) {
      categoryBySlug.set(slug, {
        ...category,
        id: category.id || slug,
        slug,
        name: String(category.name || slug.replace(/-/g, ' ')),
        description: String(category.description || ''),
      });
    }
  }

  for (const product of seoProducts) {
    const slug = slugify(product.category);
    if (slug && !categoryBySlug.has(slug)) {
      categoryBySlug.set(slug, {
        id: product.categoryId || slug,
        slug,
        name: product.category,
        description: `Industrial ${product.category.toLowerCase()} available from Gauge House, Lahore, Pakistan.`,
        active: true,
        displayOrder: 999,
      });
    }
  }

  const seoCategories = Array.from(categoryBySlug.values())
    .filter((category) => category.active !== false)
    .filter((category) => seoProducts.some((product) => {
      const productSlug = slugify(product.category);
      return (
        (product.categoryId && category.id && String(product.categoryId) === String(category.id)) ||
        (productSlug && productSlug === category.slug)
      );
    }))
    .sort((left, right) => (Number(left.displayOrder) || 0) - (Number(right.displayOrder) || 0));

  console.log(
    `Loaded ${seoProducts.length} published products and ${seoCategories.length} active product categories from Firestore for SEO prerendering.`
  );
  return { seoProducts, seoCategories };
}

function getAssetTags(htmlContent: string, distDir?: string) {
  const scriptRegex = /<script\b[^>]*src="[^"]*"[^>]*><\/script>/gi;
  const linkCssRegex = /<link\b[^>]*rel="stylesheet"[^>]*>/gi;

  let scripts: string[] = (htmlContent.match(scriptRegex) || []).filter(
    (tag) => !tag.includes('/src/main.tsx') && !tag.includes('pagead2') && !tag.includes('adsbygoogle')
  );
  let styles: string[] = Array.from(htmlContent.match(linkCssRegex) || []);

  // Fallback: If no script tags found in raw HTML, inspect dist/assets directly
  if (distDir) {
    const assetsDir = path.join(distDir, 'assets');
    if (fs.existsSync(assetsDir)) {
      const assetFiles = fs.readdirSync(assetsDir);
      if (scripts.length === 0) {
        const jsFiles = assetFiles.filter(
          (f) => f.endsWith('.js') && (f.startsWith('index-') || f.startsWith('main-') || f.includes('index'))
        );
        if (jsFiles.length > 0) {
          scripts = jsFiles.map(
            (f) => `<script type="module" crossorigin src="${BASE_PATH}/assets/${f}"></script>`
          );
        }
      }
      if (styles.length === 0) {
        const cssFiles = assetFiles.filter(
          (f) => f.endsWith('.css') && (f.startsWith('index-') || f.startsWith('main-') || f.includes('index'))
        );
        if (cssFiles.length > 0) {
          styles = cssFiles.map(
            (f) => `<link rel="stylesheet" crossorigin href="${BASE_PATH}/assets/${f}">`
          );
        }
      }
    }
  }

  return {
    scriptsHtml: scripts.join('\n    '),
    stylesHtml: styles.join('\n    '),
  };
}

function buildHeaderHtml(activeTab = '') {
  return `
  <header style="padding: 1.25rem; border-bottom: 1px solid #262626; background-color: #0a0a0a; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem;">
    <div>
      <a href="${BASE_PATH}/" style="color: #ffffff; text-decoration: none; font-weight: 800; font-size: 1.25rem;">Gauge House</a>
      <p style="color: #a3a3a3; font-size: 0.75rem; margin: 0;">Precision You Can Trust — Industrial Instrumentation Pakistan</p>
    </div>
    <nav style="display: flex; gap: 1rem; font-size: 0.875rem; flex-wrap: wrap;">
      <a href="${BASE_PATH}/catalog/" style="color: ${activeTab === 'catalog' ? '#f97316' : '#e5e5e5'}; text-decoration: none; font-weight: 700;">Catalog</a>
      <a href="${BASE_PATH}/category/pressure-gauges/" style="color: ${activeTab === 'pressure-gauges' ? '#f97316' : '#e5e5e5'}; text-decoration: none;">Pressure Gauges</a>
      <a href="${BASE_PATH}/wika-pressure-gauges-pakistan/" style="color: ${activeTab === 'wika' ? '#f97316' : '#e5e5e5'}; text-decoration: none;">WIKA</a>
      <a href="${BASE_PATH}/magnehelic-gauges-pakistan/" style="color: ${activeTab === 'magnehelic' ? '#f97316' : '#e5e5e5'}; text-decoration: none;">Magnehelic</a>
      <a href="${BASE_PATH}/blog/" style="color: ${activeTab === 'blog' ? '#f97316' : '#e5e5e5'}; text-decoration: none;">Blog</a>
      <a href="${BASE_PATH}/guides/" style="color: ${activeTab === 'guides' ? '#f97316' : '#e5e5e5'}; text-decoration: none;">Guides</a>
      <a href="${BASE_PATH}/industrial-tools/" style="color: ${activeTab === 'tools' ? '#f97316' : '#e5e5e5'}; text-decoration: none;">Instrument Tools</a>
      <a href="${BASE_PATH}/android-app/" style="color: ${activeTab === 'app' ? '#f97316' : '#e5e5e5'}; text-decoration: none;">Android App</a>
      <a href="${BASE_PATH}/socials/" style="color: ${activeTab === 'socials' ? '#f97316' : '#e5e5e5'}; text-decoration: none;">Connect</a>
    </nav>
  </header>`;
}

function buildFooterHtml() {
  return `
  <footer style="padding: 2.5rem 1.25rem; border-top: 1px solid #262626; background-color: #0a0a0a; font-size: 0.875rem; color: #a3a3a3; margin-top: 3rem;">
    <div style="max-width: 1200px; margin: 0 auto; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 2rem; margin-bottom: 2rem;">
      <div>
        <h2 style="color: #ffffff; font-weight: 700; margin-bottom: 0.75rem;">Gauge House</h2>
        <p style="font-size: 0.8125rem; line-height: 1.6; color: #737373;">
          Supplying industrial pressure gauges, WIKA instruments, Magnehelic gauges, temperature gauges and accessories across Pakistan since 1998.
        </p>
        <p style="font-size: 0.8125rem; color: #737373; margin-top: 0.5rem;">
          Nationwide delivery via TCS Door-to-Door courier & Local Cargo.
        </p>
      </div>
      <div>
        <h2 style="color: #ffffff; font-weight: 700; margin-bottom: 0.75rem;">Product Categories</h2>
        <ul style="list-style: none; padding: 0; margin: 0; line-height: 2; font-size: 0.8125rem;">
          <li><a href="${BASE_PATH}/pressure-gauge-supplier-pakistan/" style="color: #a3a3a3; text-decoration: none;">Pressure Gauges</a></li>
          <li><a href="${BASE_PATH}/wika-pressure-gauges-pakistan/" style="color: #a3a3a3; text-decoration: none;">WIKA Pressure Gauges</a></li>
          <li><a href="${BASE_PATH}/magnehelic-gauges-pakistan/" style="color: #a3a3a3; text-decoration: none;">Magnehelic & Differential Pressure</a></li>
          <li><a href="${BASE_PATH}/industrial-gauge-accessories-pakistan/" style="color: #a3a3a3; text-decoration: none;">Gauge Accessories & Fittings</a></li>
        </ul>
      </div>
      <div>
        <h2 style="color: #ffffff; font-weight: 700; margin-bottom: 0.75rem;">Engineering Guides</h2>
        <ul style="list-style: none; padding: 0; margin: 0; line-height: 2; font-size: 0.8125rem;">
          <li><a href="${BASE_PATH}/guides/" style="color: #a3a3a3; text-decoration: none;">Technical Knowledge Base</a></li>
          <li><a href="${BASE_PATH}/industrial-tools/" style="color: #a3a3a3; text-decoration: none;">Industrial Instrument Tools</a></li>
          <li><a href="${BASE_PATH}/guides/how-to-select-a-pressure-gauge" style="color: #a3a3a3; text-decoration: none;">Pressure Gauge Selection</a></li>
          <li><a href="${BASE_PATH}/blog/" style="color: #a3a3a3; text-decoration: none;">Industry Blog</a></li>
          <li><a href="${BASE_PATH}/android-app/" style="color: #a3a3a3; text-decoration: none;">Official Android App</a></li>
          <li><a href="${BASE_PATH}/socials/" style="color: #a3a3a3; text-decoration: none;">Connect With Us</a></li>
        </ul>
      </div>
      <div>
        <h2 style="color: #ffffff; font-weight: 700; margin-bottom: 0.75rem;">Verified Contact Details</h2>
        <p style="font-size: 0.8125rem; line-height: 1.8; margin: 0;">
          <strong>Email:</strong> <a href="mailto:${VERIFIED_ORG.email}" style="color: #ea580c;">${VERIFIED_ORG.email}</a><br>
          <strong>Phone:</strong> <a href="tel:${VERIFIED_ORG.phone}" style="color: #ea580c;">${VERIFIED_ORG.phone}</a><br>
          <strong>Instagram:</strong> <a href="${VERIFIED_ORG.instagram}" target="_blank" rel="noopener noreferrer" style="color: #ea580c;">@gaugehouse</a><br>
          <strong>Google Business:</strong> <a href="${VERIFIED_ORG.googleBusiness}" target="_blank" rel="noopener noreferrer" style="color: #ea580c;">Gauge House Profile</a><br>
          <a href="${SHOWROOM_DIRECTIONS_URL}" target="_blank" rel="noopener noreferrer" style="display: inline-block; margin-top: 0.75rem; background-color: #ea580c; color: #ffffff; padding: 0.6rem 1rem; border-radius: 0.5rem; text-decoration: none; font-weight: 700;">Get Directions to Showroom ↗</a>
        </p>
      </div>
    </div>
    <div style="border-top: 1px solid #1f1f1f; padding-top: 1.5rem; text-align: center; font-size: 0.75rem; color: #525252; display: flex; justify-content: center; align-items: center; gap: 1rem; flex-wrap: wrap;">
      <span>© 2026 Gauge House. Precision You Can Trust. Industrial Equipment Supplier, Importer & Exporter in Pakistan.</span>
      <a href="${BASE_PATH}/privacy-policy/" style="color: #ea580c; text-decoration: underline;">Privacy Policy</a>
    </div>
  </footer>`;
}

function generateHtmlPage({
  title,
  description,
  canonicalUrl,
  imageUrl,
  schemas = [],
  bodyContent,
  assetTags,
}: {
  title: string;
  description: string;
  canonicalUrl: string;
  imageUrl?: string;
  schemas?: Record<string, any>[];
  bodyContent: string;
  assetTags: { scriptsHtml: string; stylesHtml: string };
}) {
  const schemaScripts = schemas
    .map(
      (s) =>
        `    <script type="application/ld+json">\n${JSON.stringify(s, null, 2)}\n    </script>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
  <head>
    <!-- Google Tag Manager -->
    <script>
      (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
      new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
      j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
      'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
      })(window,document,'script','dataLayer','GTM-NJBNZC64');
    </script>
    <!-- End Google Tag Manager -->
    <!-- Google Analytics 4: Gauge House Website -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-TRECMKKMRM"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', 'G-TRECMKKMRM');
    </script>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="google-site-verification" content="myCxPKceZJIGg-cDOsQobFXDc2TLj08B0hlQfF_n69c" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <link rel="canonical" href="${canonicalUrl}" />
    <link rel="preload" href="${BASE_PATH}/catalog-snapshot.json?v=${BUILD_VERSION}" as="fetch" crossorigin />

    <!-- Open Graph / Facebook -->
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${canonicalUrl}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:site_name" content="Gauge House" />

    <!-- Twitter -->
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:url" content="${canonicalUrl}" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />

${schemaScripts}
    <!-- Google AdSense Verification -->
    <meta name="google-adsense-account" content="ca-pub-4720077339963302">
    <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4720077339963302" crossorigin="anonymous"></script>

    <!-- Monetag Verification -->
    <meta name="monetag" content="26ce85877cb93c0c85ccba2b016eddb1">
    ${assetTags.stylesHtml}
  </head>
  <body class="bg-neutral-950 text-neutral-100 antialiased">
    <!-- Google Tag Manager (noscript) -->
    <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-NJBNZC64"
      height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
    <!-- End Google Tag Manager (noscript) -->
    <div id="root">
${bodyContent}
    </div>
    ${assetTags.scriptsHtml}
  </body>
</html>`;
}

export async function generateAllStaticPages() {
  const distDir = path.resolve(__dirname, '..', 'dist');
  const indexHtmlPath = path.join(distDir, 'index.html');

  if (!fs.existsSync(indexHtmlPath)) {
    console.error('Error: dist/index.html does not exist. Run vite build first.');
    process.exit(1);
  }

  const rawIndexHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
  const assetTags = getAssetTags(rawIndexHtml, distDir);
  let SEO_PRODUCTS: any[] = [];
  let SEO_CATEGORIES: any[] = [];
  try {
    const liveCatalog = await loadLiveCatalog();
    SEO_PRODUCTS = liveCatalog.seoProducts;
    SEO_CATEGORIES = liveCatalog.seoCategories;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    const cachedSnapshotPath = path.resolve(__dirname, '..', 'public', 'catalog-snapshot.json');
    let recoveredFromCache = false;

    // Firestore Spark quotas can temporarily prevent build-time reads. Keep the
    // last verified public catalogue available without exposing customer data.
    if (fs.existsSync(cachedSnapshotPath)) {
      try {
        const cachedFile = JSON.parse(fs.readFileSync(cachedSnapshotPath, 'utf-8'));
        const cachedSnapshot = cachedFile?.encoding === 'gzip+base64' && typeof cachedFile.data === 'string'
          ? JSON.parse(gunzipSync(Buffer.from(cachedFile.data, 'base64')).toString('utf-8'))
          : cachedFile;
        const cachedProducts = Array.isArray(cachedSnapshot.products)
          ? cachedSnapshot.products
              .filter((product: any) =>
                product &&
                typeof product.id === 'string' &&
                product.published !== false &&
                product.isSample !== true
              )
              .map((product: any) => ({
                ...product,
                title: String(product.title || 'Industrial Instrument'),
                slug: String(product.slug || slugify(product.title || 'product')),
                category: String(product.category || 'Industrial Instruments'),
                brand: String(product.brand || 'Gauge House'),
                sku: String(product.sku || ''),
                description: String(product.description || ''),
                images: Array.isArray(product.images) ? product.images : [],
                specifications: product.specifications && typeof product.specifications === 'object'
                  ? product.specifications
                  : {},
                price: Number(product.price) || 0,
                salePrice: Number(product.salePrice) || undefined,
                stock: Number(product.stock) || 0,
              }))
          : [];

        if (cachedProducts.length > 0) {
          SEO_PRODUCTS = cachedProducts;
          SEO_CATEGORIES = Array.isArray(cachedSnapshot.categories) ? cachedSnapshot.categories : [];
          recoveredFromCache = true;
          console.warn(
            `Firestore catalogue read failed; restored ${cachedProducts.length} published products from the last verified public snapshot.`,
            detail
          );
        }
      } catch (cacheError) {
        console.error('The saved public catalogue snapshot could not be parsed:', cacheError);
      }
    }

    if (!recoveredFromCache) {
      console.error(
        'Firestore catalogue prerendering failed and no valid public catalogue backup was available. Refusing to deploy an empty catalogue.',
        detail
      );
      throw error;
    }
  }
  // Public catalogue product images may be embedded data URLs on the Firebase Spark plan.
  // Extract those images into normal static files so they display on the website without
  // asking every visitor to download a huge inline JSON payload.
  let materializedProductImages = 0;
  const publicProductImageDir = path.join(distDir, 'assets', 'catalog-products');
  for (const product of SEO_PRODUCTS) {
    const toPublicImageUrl = (value: any, productId: string, imageKey: string): string | undefined => {
      if (typeof value !== 'string' || !value.trim()) return undefined;
      const imageValue = value.trim();
      if (/^https?:\/\//i.test(imageValue) || imageValue.startsWith('/')) return imageValue;

      const match = imageValue.match(/^data:(image\/(?:jpeg|png|webp|gif|svg\+xml));base64,([A-Za-z0-9+/=\\s]+)$/i);
      if (!match) return undefined;

      const mimeType = match[1].toLowerCase();
      const imageBuffer = Buffer.from(match[2].replace(/\\s/g, ''), 'base64');
      if (!imageBuffer.length) return undefined;

      const extensionByMime: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif',
        'image/svg+xml': 'svg',
      };
      const extension = extensionByMime[mimeType];
      if (!extension) return undefined;

      fs.mkdirSync(publicProductImageDir, { recursive: true });
      const safeProductId = productId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const safeImageKey = imageKey.replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `${safeProductId}-${safeImageKey}.${extension}`;
      fs.writeFileSync(path.join(publicProductImageDir, fileName), imageBuffer);
      materializedProductImages += 1;
      return `${BASE_PATH}/assets/catalog-products/${fileName}`;
    };

    const productId = String(product.id || 'product');
    product.images = Array.isArray(product.images)
      ? product.images
          .map((image: any, index: number) => toPublicImageUrl(image, productId, `image-${index + 1}`))
          .filter((image: string | undefined): image is string => Boolean(image))
      : [];
    if (Array.isArray(product.variants)) {
      product.variants = product.variants.map((variant: any, index: number) => ({
        ...variant,
        image: variant?.image
          ? toPublicImageUrl(variant.image, productId, `variant-${index + 1}`)
          : undefined,
      }));
    }
  }

  // Publish a compact, public-only catalogue JSON alongside the static pages.
  // This lets the storefront paint products immediately on first visit, while
  // Firestore continues to refresh it with the latest available data.
  if (SEO_PRODUCTS.length > 0) {
    const snapshotProducts = SEO_PRODUCTS.map((product: any) => {
      const asNumber = (value: any) => {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : 0;
      };
      const asDateString = (value: any) => {
        if (typeof value === 'string') return value;
        if (value instanceof Date) return value.toISOString();
        if (value && typeof value.toDate === 'function') {
          try { return value.toDate().toISOString(); } catch { return ''; }
        }
        return '';
      };
      const asTextMap = (value: any) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
        return Object.fromEntries(
          Object.entries(value)
            .filter(([key, item]) => key && ['string', 'number', 'boolean'].includes(typeof item))
            .map(([key, item]) => [key, String(item)]),
        );
      };
      const safeImages = (value: any) =>
        Array.isArray(value)
          ? value.filter((image: any) =>
              typeof image === 'string' &&
              (/^https?:\/\//i.test(image) || image.startsWith('/'))
            )
          : [];

      return {
        id: String(product.id || ''),
        title: String(product.title || 'Industrial Instrument'),
        slug: String(product.slug || ''),
        category: String(product.category || 'Industrial Instruments'),
        categoryId: String(product.categoryId || ''),
        brand: String(product.brand || 'Gauge House'),
        sku: String(product.sku || ''),
        description: String(product.description || ''),
        images: safeImages(product.images),
        price: asNumber(product.price),
        salePrice: asNumber(product.salePrice) > 0 ? asNumber(product.salePrice) : undefined,
        stock: asNumber(product.stock),
        unit: typeof product.unit === 'string' ? product.unit : undefined,
        specifications: asTextMap(product.specifications),
        tags: Array.isArray(product.tags) ? product.tags.map((tag: any) => String(tag)).filter(Boolean) : [],
        weightKg: Number.isFinite(Number(product.weightKg)) ? Number(product.weightKg) : undefined,
        featured: product.featured === true,
        published: product.published !== false,
        isSample: false,
        variantDimensions: Array.isArray(product.variantDimensions)
          ? product.variantDimensions
              .filter((dimension: any) => dimension && typeof dimension.name === 'string')
              .map((dimension: any) => ({
                name: dimension.name,
                options: Array.isArray(dimension.options)
                  ? dimension.options.map((option: any) => String(option)).filter(Boolean)
                  : [],
              }))
          : undefined,
        variants: Array.isArray(product.variants)
          ? product.variants
              .filter((variant: any) => variant && variant.id)
              .map((variant: any) => ({
                id: String(variant.id),
                attributes: asTextMap(variant.attributes),
                sku: String(variant.sku || ''),
                price: asNumber(variant.price),
                salePrice: asNumber(variant.salePrice) > 0 ? asNumber(variant.salePrice) : undefined,
                stock: asNumber(variant.stock),
                image: safeImages([variant.image])[0],
                enabled: variant.enabled === true,
              }))
          : undefined,
        createdAt: asDateString(product.createdAt),
        updatedAt: asDateString(product.updatedAt),
      };
    }).filter((product: any) => product.id && product.published);

    const snapshotJson = JSON.stringify({
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      products: snapshotProducts,
    });
    fs.writeFileSync(path.join(distDir, 'catalog-snapshot.json'), snapshotJson, 'utf-8');
    console.log(`Generated public catalogue snapshot: ${snapshotProducts.length} products, ${materializedProductImages} embedded product images materialized, ${Buffer.byteLength(snapshotJson)} bytes.`);
  }

  const buildDate = new Date().toISOString().slice(0, 10);

  type FamilyLandingDefinition = {
    slug: string;
    title: string;
    description: string;
    heading: string;
    intro: string;
    selectionHeading: string;
    selectionText: string;
    selectionPoints: string[];
    faqs: { question: string; answer: string }[];
    matches: (product: any) => boolean;
  };

  // Search-focused landing pages are generated only when matching published
  // products exist in the live catalogue.
  const familyLandingDefinitions: FamilyLandingDefinition[] = [
    {
      slug: 'pressure-gauge-supplier-pakistan',
      title: 'Pressure Gauge Supplier in Pakistan | Gauge House',
      description: 'Explore listed industrial pressure gauges from Gauge House, Lahore. Compare available ranges and variants, then request a quotation for your application.',
      heading: 'Industrial Pressure Gauge Supplier in Pakistan',
      intro: 'Gauge House is a Lahore-based industrial instrumentation supplier. Browse the pressure-gauge models currently listed in our catalogue, including different pressure ranges and construction variants. Product availability, configuration and final suitability should be confirmed against your actual process before ordering.',
      selectionHeading: 'How to choose the right industrial pressure gauge',
      selectionText: 'A pressure gauge should be selected for the process conditions, not just the connection size or price. Share the details below so the correct model can be reviewed.',
      selectionPoints: [
        'Normal operating pressure, maximum pressure and any pressure pulsation or surge.',
        'Required measurement range, scale unit and dial diameter.',
        'Process medium and compatibility requirements for the wetted parts.',
        'Connection size, thread form, entry position and mounting arrangement.',
        'Ambient and process temperature, vibration, outdoor exposure and accuracy requirements.'
      ],
      faqs: [
        { question: 'What details should I share for a pressure-gauge quotation?', answer: 'Share the normal and maximum pressure, required range and unit, dial size, process medium, connection thread, mounting, quantity and delivery city.' },
        { question: 'Can I order a pressure gauge by range alone?', answer: 'Range is only one part of the specification. The process medium, wetted material, connection, temperature, vibration and installation details should also be checked.' }
      ],
      matches: (product) => /pressure\s*gau?ge/i.test(String(product.title || ''))
    },
    {
      slug: 'wika-pressure-gauges-pakistan',
      title: 'WIKA Pressure Gauges in Pakistan | Gauge House',
      description: 'Browse WIKA-branded pressure gauge models listed by Gauge House in Lahore, Pakistan. Check model, range, dial, connection and current availability.',
      heading: 'WIKA Pressure Gauges in Pakistan',
      intro: 'Explore WIKA-branded pressure gauge models currently listed in the Gauge House catalogue. Product variants may differ by pressure range, dial size, connection and construction. Confirm the exact model code and application requirements with our team before placing an order.',
      selectionHeading: 'What to confirm before selecting a WIKA gauge',
      selectionText: 'Use the model datasheet and installation conditions to verify that the instrument is suitable for the application.',
      selectionPoints: [
        'Exact WIKA model designation and required pressure range.',
        'Dial diameter, scale unit and required accuracy class.',
        'Case and process-wetted material requirements.',
        'Connection size, thread form, entry position and mounting.',
        'Process medium, operating temperature and vibration or pulsation.'
      ],
      faqs: [
        { question: 'Does Gauge House list WIKA pressure gauges?', answer: 'WIKA-branded pressure gauge models are present in the current online catalogue. Contact Gauge House to confirm the exact model and current availability.' },
        { question: 'What should I verify before ordering a WIKA pressure gauge?', answer: 'Verify the model code, range, dial, connection, scale, material details and operating conditions against the manufacturer documentation and your process requirements.' }
      ],
      matches: (product) => /wika/i.test(String(product.brand || '') + ' ' + String(product.title || '') + ' ' + String(product.category || ''))
    },
    {
      slug: 'magnehelic-gauges-pakistan',
      title: 'Magnehelic Gauge Pakistan | Gauge House',
      description: 'Explore listed Magnehelic and differential-pressure gauges from Gauge House. Check the scale, measuring range and application before requesting a quote.',
      heading: 'Magnehelic Differential Pressure Gauges in Pakistan',
      intro: 'Magnehelic gauges measure a pressure difference between two points and are commonly used for suitable low-pressure air and gas monitoring duties, including filter and ventilation checks. Gauge House lists Magnehelic or similarly named differential-pressure models; confirm the exact model, scale and range shown in the catalogue before selection.',
      selectionHeading: 'Selecting a differential-pressure gauge',
      selectionText: 'The correct differential-pressure instrument depends on the expected pressure difference and the installation. Do not choose a model from dial appearance alone.',
      selectionPoints: [
        'Expected differential-pressure range and scale unit, such as Pa or inches of water column.',
        'Media compatibility and whether the duty is clean, dry air or another compatible gas.',
        'High-side and low-side connection arrangement and installation orientation.',
        'Filter, HVAC, cleanroom or other application requirements.',
        'Required accuracy, operating environment and maintenance access.'
      ],
      faqs: [
        { question: 'What does a Magnehelic gauge measure?', answer: 'It indicates differential pressure: the difference between pressure at its two sensing connections. Check the model range and application limits before use.' },
        { question: 'What information is needed for a Magnehelic quotation?', answer: 'Share the expected differential-pressure range, scale unit, application, connection arrangement, media and quantity.' }
      ],
      matches: (product) => /magnehelic|megnahelic|differential\s*pressure/i.test(String(product.title || '') + ' ' + String(product.category || '') + ' ' + String(product.brand || ''))
    },
    {
      slug: 'industrial-temperature-gauges-pakistan',
      title: 'Industrial Temperature Gauges in Pakistan | Gauge House',
      description: 'Explore industrial temperature gauges listed by Gauge House in Pakistan. Confirm temperature range, stem length, connection and installation requirements.',
      heading: 'Industrial Temperature Gauges in Pakistan',
      intro: 'Industrial temperature instruments must match the process temperature and installation geometry. Browse the temperature-gauge products currently listed by Gauge House and confirm the full model specification before ordering.',
      selectionHeading: 'How to specify an industrial temperature gauge',
      selectionText: 'Provide enough information to check the instrument against the process and the point where the temperature will be measured.',
      selectionPoints: [
        'Normal and maximum process temperature and the required scale range.',
        'Dial size, stem length, stem diameter and immersion requirement.',
        'Process connection, thread, mounting and viewing position.',
        'Process medium, thermowell requirement and material compatibility.',
        'Ambient conditions, vibration and any documentation requirements.'
      ],
      faqs: [
        { question: 'What details are important when selecting a temperature gauge?', answer: 'Confirm the process range, stem dimensions, connection, immersion depth, process medium, mounting and operating environment.' },
        { question: 'Can a temperature gauge be selected by range only?', answer: 'No. Stem length, connection and installation geometry are also important to ensure the sensing element is positioned correctly.' }
      ],
      matches: (product) => /temperature\s*gau?ge|thermometer/i.test(String(product.title || '') + ' ' + String(product.category || ''))
    },
    {
      slug: 'electrical-contact-pressure-gauges-pakistan',
      title: 'Electrical Contact Pressure Gauges Pakistan | Gauge House',
      description: 'Browse electrical-contact pressure gauges listed by Gauge House. Confirm pressure range, contact arrangement and electrical rating for your system.',
      heading: 'Electrical Contact Pressure Gauges in Pakistan',
      intro: 'Electrical-contact pressure gauges combine pressure indication with an electrical switching function. The selected instrument must match the pressure range and the control-system requirements. Review the currently listed models and confirm all electrical and mechanical details before ordering.',
      selectionHeading: 'What to verify for an electrical-contact gauge',
      selectionText: 'The pressure specification and switching requirements should be checked together.',
      selectionPoints: [
        'Normal and maximum process pressure and the required scale range.',
        'Required contact arrangement, set points and switching sequence.',
        'Electrical rating, supply and compatibility with the connected control circuit.',
        'Process medium, wetted materials, connection and mounting.',
        'Ambient temperature, vibration and enclosure or protection requirements.'
      ],
      faqs: [
        { question: 'What is an electrical-contact pressure gauge used for?', answer: 'It provides a local pressure indication and can operate electrical contacts at configured pressure points. The switching duty and electrical rating must be checked for the specific model.' },
        { question: 'Can I connect the gauge directly to any controller?', answer: 'Do not assume compatibility. Verify the contact type, electrical rating, wiring arrangement and the controller input before installation.' }
      ],
      matches: (product) => /electric(?:al)?[-\s]*contact|contact\s*pressure\s*gau?ge/i.test(String(product.title || '') + ' ' + String(product.category || ''))
    },
    {
      slug: 'industrial-gauge-accessories-pakistan',
      title: 'Industrial Gauge Accessories in Pakistan | Gauge House',
      description: 'Explore listed gauge fittings and accessories from Gauge House. Confirm thread, size, pressure, temperature and process compatibility before ordering.',
      heading: 'Industrial Gauge Accessories and Fittings in Pakistan',
      intro: 'The right fitting or accessory helps an instrument connect correctly to the process and installation. Browse the accessories and fitting products currently listed by Gauge House, then confirm dimensions and service conditions with the product details or our team.',
      selectionHeading: 'How to specify a gauge fitting or accessory',
      selectionText: 'A visually similar accessory may use a different connection or pressure rating. Verify the details before ordering.',
      selectionPoints: [
        'Connection size, thread form, gender and end configuration.',
        'Pressure and temperature conditions at the installation point.',
        'Process medium and material compatibility.',
        'Required installation orientation, clearance and maintenance access.',
        'Quantity, model reference and any drawing or datasheet requirement.'
      ],
      faqs: [
        { question: 'What details should I send when asking for a gauge accessory?', answer: 'Share the fitting or accessory type, connection size and thread, material requirement, operating pressure and temperature, quantity and a photo or drawing if available.' },
        { question: 'Are BSP and NPT threads interchangeable?', answer: 'No. Confirm the exact thread form and size; do not force a fitting that appears close but does not match the connection.' }
      ],
      matches: (product) => /accessor|fitting|needle\s*valve|syphon|siphon|snubber|gauge\s*cock|connector/i.test(String(product.title || '') + ' ' + String(product.category || ''))
    }
  ];

  const familyLandingPages = familyLandingDefinitions
    .map((definition) => ({
      ...definition,
      products: SEO_PRODUCTS.filter((product: any) => definition.matches(product))
    }))
    .filter((family) => family.products.length > 0);

  const familyLandingCardsHtml = familyLandingPages.map((family) =>
    '<article style="background:#171717;border:1px solid #333;border-radius:.9rem;padding:1.25rem;">' +
      '<h3 style="margin:0 0 .5rem;font-size:1.05rem;font-weight:800;color:#fff;"><a href="' + BASE_PATH + '/' + family.slug + '/" style="color:#fb923c;text-decoration:none;">' + escapeHtml(family.heading) + '</a></h3>' +
      '<p style="margin:0;color:#a3a3a3;font-size:.875rem;line-height:1.7;">' + escapeHtml(family.description) + '</p>' +
    '</article>'
  ).join('\n');

  const homeFamilySectionHtml = familyLandingCardsHtml
    ? '<section style="margin:0 0 3.5rem;">' +
        '<h2 style="font-size:1.5rem;font-weight:800;color:#fff;margin:0 0 .75rem;">Browse Industrial Instruments by Type</h2>' +
        '<p style="color:#a3a3a3;line-height:1.7;margin:0 0 1.25rem;">Find the instrument family you need, review current catalogue listings and share your application for a quotation.</p>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:1rem;">' + familyLandingCardsHtml + '</div>' +
      '</section>'
    : '';

  const catalogFamilySectionHtml = familyLandingCardsHtml
    ? '<section style="margin:0 0 2rem;">' +
        '<h2 style="font-size:1.4rem;font-weight:800;color:#fff;margin:0 0 1rem;">Browse by Instrument Type</h2>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:1rem;">' + familyLandingCardsHtml + '</div>' +
      '</section>'
    : '';

  console.log('Generating pre-rendered static HTML pages for GitHub Pages...');

  const sitemapUrls: { loc: string; lastmod: string; changefreq: string; priority: string }[] = [];

  // 1. Organization Schema
  const organizationSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: VERIFIED_ORG.name,
    url: VERIFIED_ORG.url,
    email: VERIFIED_ORG.email,
    telephone: VERIFIED_ORG.phone,
    sameAs: VERIFIED_ORG.socialProfiles,
    areaServed: {
      '@type': 'Country',
      name: VERIFIED_ORG.country,
    },
    description:
      'Gauge House supplies industrial pressure gauges, WIKA instruments, Magnehelic differential pressure gauges, temperature gauges and industrial accessories in Pakistan.',
  };

  // 2. HOMEPAGE
  const homeCanonical = `${BASE_URL}/`;
  sitemapUrls.push({
    loc: homeCanonical,
    lastmod: buildDate,
    changefreq: 'daily',
    priority: '1.0',
  });

  const homeCategoriesHtml = SEO_CATEGORIES.length
    ? SEO_CATEGORIES.map(
        (cat) => `
          <div style="background-color: #171717; padding: 1.25rem; border-radius: 0.75rem; border: 1px solid #262626;">
            <h3 style="font-size: 1.125rem; font-weight: 700; color: #ffffff; margin-bottom: 0.5rem;">
              <a href="${BASE_PATH}/category/${cat.slug}/" style="color: #ea580c; text-decoration: none;">${escapeHtml(cat.name)}</a>
            </h3>
            <p style="color: #a3a3a3; font-size: 0.875rem; line-height: 1.5;">${escapeHtml(cat.description)}</p>
          </div>`
      ).join('\\n')
    : '<p style="color:#a3a3a3;line-height:1.7;">Explore the live catalogue for current instrument categories and availability.</p>';

  const homeFeaturedProductsHtml = SEO_PRODUCTS.length
    ? SEO_PRODUCTS.slice(0, 6).map(
        (prod) => `
          <div style="background-color: #171717; padding: 1.25rem; border-radius: 0.75rem; border: 1px solid #262626;">
            <a href="${BASE_PATH}/product/${encodeURIComponent(prod.slug)}~${encodeURIComponent(String(prod.id))}/" style="text-decoration: none;">
              ${prod.images[0] ? `<img src="${prod.images[0]}" alt="${escapeHtml(prod.title)}" style="width: 100%; height: 180px; object-fit: cover; border-radius: 0.5rem; margin-bottom: 0.75rem;" loading="lazy" />` : ''}
              <h2 style="font-size: 1rem; font-weight: 700; color: #ffffff; margin-bottom: 0.25rem;">${escapeHtml(prod.title)}</h2>
            </a>
            <p style="color: #ea580c; font-weight: 700; font-size: 1.125rem; margin: 0.25rem 0;">Rs. ${(prod.salePrice || prod.price).toLocaleString()}</p>
            <p style="color: #737373; font-size: 0.75rem; margin: 0;">Brand: ${escapeHtml(prod.brand)} | SKU: ${escapeHtml(prod.sku)}</p>
          </div>`
      ).join('\\n')
    : '<p style="color:#a3a3a3;line-height:1.7;">View live product details and availability in the Gauge House catalogue.</p>';

  const homeBody = `
    ${buildHeaderHtml()}
    <main style="max-width: 1200px; margin: 0 auto; padding: 2.5rem 1.25rem;">
      <section style="margin-bottom: 3.5rem;">
        <h1 style="font-size: 2.5rem; font-weight: 900; color: #ffffff; margin-bottom: 1rem; line-height: 1.2;">
          Gauge House — Precision Industrial Gauges & Process Instrumentation
        </h1>
        <p style="font-size: 1.125rem; color: #d4d4d4; line-height: 1.7; max-width: 850px; margin-bottom: 1.5rem;">
          Gauge House is an industrial instrumentation supplier based in Lahore, Pakistan. Our listed range includes pressure gauges, WIKA instruments, Magnehelic differential pressure gauges, industrial temperature gauges, electrical contact gauges and related accessories.
        </p>
        <div style="display: flex; gap: 1rem; flex-wrap: wrap;">
          <a href="${BASE_PATH}/catalog/" style="background-color: #ea580c; color: #ffffff; padding: 0.875rem 1.75rem; border-radius: 0.5rem; text-decoration: none; font-weight: 700;">Explore Industrial Catalog</a>
          <a href="${BASE_PATH}/guides/" style="background-color: #262626; color: #ffffff; padding: 0.875rem 1.75rem; border-radius: 0.5rem; text-decoration: none; font-weight: 700;">Technical Engineering Guides</a>
          <a href="${APP_DOWNLOAD_URL}" target="_blank" rel="noopener noreferrer" style="background-color: #172b46; color: #ffffff; padding: 0.875rem 1.75rem; border-radius: 0.5rem; text-decoration: none; font-weight: 700;">Get Android App</a>
          <a href="${SHOWROOM_DIRECTIONS_URL}" target="_blank" rel="noopener noreferrer" style="background-color: #ea580c; color: #ffffff; padding: 0.875rem 1.75rem; border-radius: 0.5rem; text-decoration: none; font-weight: 700;">Get Directions</a>
        </div>
      </section>

      ${homeFamilySectionHtml}

      <section style="margin-bottom: 3.5rem;">
        <h2 style="font-size: 1.5rem; font-weight: 700; color: #ffffff; margin-bottom: 1.25rem;">Industrial Equipment Categories</h2>
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.5rem;">
          ${homeCategoriesHtml}
        </div>
      </section>

      <section style="margin-bottom: 3.5rem;">
        <h2 style="font-size: 1.5rem; font-weight: 700; color: #ffffff; margin-bottom: 1.25rem;">Featured Process Instruments</h2>
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.5rem;">
          ${homeFeaturedProductsHtml}
        </div>
      </section>

      <section style="margin-bottom: 3.5rem; background-color: #171717; padding: 2rem; border-radius: 0.75rem; border: 1px solid #262626;">
        <h2 style="font-size: 1.5rem; font-weight: 700; color: #ffffff; margin-bottom: 1rem;">Procurement & Delivery Nationwide in Pakistan</h2>
        <p style="color: #d4d4d4; font-size: 0.95rem; line-height: 1.7; margin-bottom: 1rem;">
          We serve textile mills, chemical refineries, cement plants, sugar mills, and pharmaceutical manufacturing facilities across Pakistan with door-to-door courier delivery (TCS) and reliable Local Cargo shipping.
        </p>
        <p style="color: #a3a3a3; font-size: 0.875rem; margin: 0;">
          Direct procurement inquiries: <a href="mailto:${VERIFIED_ORG.email}" style="color: #ea580c;">${VERIFIED_ORG.email}</a> | Phone / WhatsApp: <a href="tel:${VERIFIED_ORG.phone}" style="color: #ea580c;">${VERIFIED_ORG.phone}</a>
        </p>
      </section>
    </main>
    ${buildFooterHtml()}`;

  const homeHtml = generateHtmlPage({
    title: 'Pressure Gauges & WIKA Instruments Pakistan | Gauge House',
    description:
      'Gauge House industrial instrumentation catalog in Pakistan: pressure gauges, WIKA instruments, Magnehelic gauges, temperature gauges and accessories.',
    canonicalUrl: homeCanonical,
    schemas: [
      organizationSchema,
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'Gauge House',
        url: homeCanonical,
        potentialAction: {
          '@type': 'SearchAction',
          target: `${BASE_URL}/catalog?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
    bodyContent: homeBody,
    assetTags,
  });

  fs.writeFileSync(indexHtmlPath, homeHtml, 'utf-8');

  // 3. CATALOG PAGE
  const catalogCanonical = `${BASE_URL}/catalog/`;
  sitemapUrls.push({
    loc: catalogCanonical,
    lastmod: buildDate,
    changefreq: 'daily',
    priority: '0.9',
  });

  const catalogProductsHtml = SEO_PRODUCTS.length
    ? SEO_PRODUCTS.map(
        (prod) => `
          <div style="background-color: #171717; padding: 1.25rem; border-radius: 0.75rem; border: 1px solid #262626;">
            <a href="${BASE_PATH}/product/${encodeURIComponent(prod.slug)}~${encodeURIComponent(String(prod.id))}/" style="text-decoration: none;">
              ${prod.images[0] ? `<img src="${prod.images[0]}" alt="${escapeHtml(prod.title)}" style="width: 100%; height: 200px; object-fit: cover; border-radius: 0.5rem; margin-bottom: 0.75rem;" loading="lazy" />` : ''}
              <h3 style="font-size: 1.05rem; font-weight: 700; color: #ffffff; margin-bottom: 0.25rem;">${escapeHtml(prod.title)}</h3>
            </a>
            <p style="color: #ea580c; font-weight: 700; font-size: 1.15rem; margin: 0.25rem 0;">Rs. ${(prod.salePrice || prod.price).toLocaleString()}</p>
            <p style="color: #a3a3a3; font-size: 0.8125rem; margin-bottom: 0.5rem;">Category: <a href="${BASE_PATH}/category/${slugify(prod.category)}/" style="color: #ea580c; text-decoration: none;">${escapeHtml(prod.category)}</a> | Brand: ${escapeHtml(prod.brand)}</p>
            <a href="${BASE_PATH}/product/${encodeURIComponent(prod.slug)}~${encodeURIComponent(String(prod.id))}/" style="display: inline-block; background-color: #262626; color: #ffffff; padding: 0.5rem 1rem; border-radius: 0.375rem; text-decoration: none; font-size: 0.8125rem; font-weight: 700;">View Specifications</a>
          </div>`
      ).join('\\n')
    : '<p style="color:#a3a3a3;line-height:1.7;">The live product catalogue is available in the interactive Gauge House website. Open the catalogue to see current listings and availability.</p>';

  const catalogBody = `
    ${buildHeaderHtml('catalog')}
    <main style="max-width: 1200px; margin: 0 auto; padding: 2.5rem 1.25rem;">
      <nav aria-label="Breadcrumb" style="font-size: 0.8125rem; color: #a3a3a3; margin-bottom: 1.5rem;">
        <a href="${BASE_PATH}/" style="color: #a3a3a3; text-decoration: none;">Home</a> / <span style="color: #ffffff;">Industrial Catalog</span>
      </nav>
      <h1 style="font-size: 2.25rem; font-weight: 900; color: #ffffff; margin-bottom: 0.75rem;">
        Complete Industrial Equipment Catalog
      </h1>
      <p style="font-size: 1rem; color: #a3a3a3; margin-bottom: 2rem; max-width: 800px; line-height: 1.6;">
        Browse currently listed pressure gauges, WIKA instruments, Magnehelic differential pressure gauges, industrial temperature gauges, electrical contact gauges and accessories, with nationwide delivery across Pakistan.
      </p>
      ${catalogFamilySectionHtml}
      <h2 style="font-size:1.35rem;font-weight:800;color:#fff;margin:0 0 1.25rem;">Current Catalogue Listings</h2>
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.5rem;">
        ${catalogProductsHtml}
      </div>
    </main>
    ${buildFooterHtml()}`;

  const catalogHtml = generateHtmlPage({
    title: 'Industrial Gauge Catalog Pakistan | Gauge House',
    description:
      'Browse Gauge House industrial pressure gauges, WIKA instruments, Magnehelic gauges, temperature gauges and accessories in Pakistan.',
    canonicalUrl: catalogCanonical,
    schemas: [
      organizationSchema,
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: homeCanonical },
          { '@type': 'ListItem', position: 2, name: 'Catalog', item: catalogCanonical },
        ],
      },
    ],
    bodyContent: catalogBody,
    assetTags,
  });

  const catalogDir = path.join(distDir, 'catalog');
  ensureDir(catalogDir);
  fs.writeFileSync(path.join(catalogDir, 'index.html'), catalogHtml, 'utf-8');

  // 4. CATEGORY PAGES
  for (const cat of SEO_CATEGORIES) {
    const catCanonical = `${BASE_URL}/category/${cat.slug}/`;
    sitemapUrls.push({
      loc: catCanonical,
      lastmod: buildDate,
      changefreq: 'weekly',
      priority: '0.85',
    });

    const matchingProducts = SEO_PRODUCTS.filter(
      (p) => slugify(p.category) === cat.slug || p.category.toLowerCase() === cat.name.toLowerCase()
    );

    const catProductsHtml =
      matchingProducts.length > 0
        ? matchingProducts
            .map(
              (prod) => `
        <div style="background-color: #171717; padding: 1.25rem; border-radius: 0.75rem; border: 1px solid #262626;">
          <a href="${BASE_PATH}/product/${encodeURIComponent(prod.slug)}~${encodeURIComponent(String(prod.id))}/" style="text-decoration: none;">
            ${prod.images[0] ? `<img src="${prod.images[0]}" alt="${escapeHtml(prod.title)}" style="width: 100%; height: 200px; object-fit: cover; border-radius: 0.5rem; margin-bottom: 0.75rem;" loading="lazy" />` : ''}
            <h3 style="font-size: 1.05rem; font-weight: 700; color: #ffffff; margin-bottom: 0.25rem;">${escapeHtml(prod.title)}</h3>
          </a>
          <p style="color: #ea580c; font-weight: 700; font-size: 1.15rem; margin: 0.25rem 0;">Rs. ${(prod.salePrice || prod.price).toLocaleString()}</p>
          <p style="color: #737373; font-size: 0.8125rem; margin-bottom: 0.5rem;">Brand: ${escapeHtml(prod.brand)} | SKU: ${escapeHtml(prod.sku)}</p>
          <a href="${BASE_PATH}/product/${encodeURIComponent(prod.slug)}~${encodeURIComponent(String(prod.id))}/" style="display: inline-block; background-color: #ea580c; color: #ffffff; padding: 0.5rem 1rem; border-radius: 0.375rem; text-decoration: none; font-size: 0.8125rem; font-weight: 700;">View Product Details</a>
        </div>`
            )
            .join('\n')
        : `<p style="color: #a3a3a3;">Contact our sales desk for specialized inquiries in ${escapeHtml(cat.name)}: <a href="mailto:${VERIFIED_ORG.email}" style="color: #ea580c;">${VERIFIED_ORG.email}</a>.</p>`;

    const catBody = `
      ${buildHeaderHtml(cat.slug)}
      <main style="max-width: 1200px; margin: 0 auto; padding: 2.5rem 1.25rem;">
        <nav aria-label="Breadcrumb" style="font-size: 0.8125rem; color: #a3a3a3; margin-bottom: 1.5rem;">
          <a href="${BASE_PATH}/" style="color: #a3a3a3; text-decoration: none;">Home</a> /
          <a href="${BASE_PATH}/catalog/" style="color: #a3a3a3; text-decoration: none;">Catalog</a> /
          <span style="color: #ffffff;">${escapeHtml(cat.name)}</span>
        </nav>
        <h1 style="font-size: 2.25rem; font-weight: 900; color: #ffffff; margin-bottom: 0.75rem;">
          ${escapeHtml(cat.name)} in Pakistan — Gauge House
        </h1>
        <p style="font-size: 1rem; color: #a3a3a3; margin-bottom: 2rem; max-width: 800px; line-height: 1.6;">
          ${escapeHtml(cat.description)} View available models, specifications and request a quotation from Gauge House.
        </p>
        <h2 style="font-size:1.35rem;font-weight:800;color:#fff;margin:0 0 1.25rem;">Currently Listed ${escapeHtml(cat.name)} Models</h2>
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.5rem;">
          ${catProductsHtml}
        </div>
      </main>
      ${buildFooterHtml()}`;

    const catHtml = generateHtmlPage({
      title: `${cat.name} in Pakistan | Gauge House`,
      description: `Explore listed ${cat.name} models from Gauge House, Lahore. Review catalogue entries and request product information for delivery across Pakistan.`.slice(0, 160),
      canonicalUrl: catCanonical,
      schemas: [
        organizationSchema,
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: homeCanonical },
            { '@type': 'ListItem', position: 2, name: 'Catalog', item: catalogCanonical },
            { '@type': 'ListItem', position: 3, name: cat.name, item: catCanonical },
          ],
        },
      ],
      bodyContent: catBody,
      assetTags,
    });

    // Write to /category/[slug]/index.html
    const catDirPath = path.join(distDir, 'category', cat.slug);
    ensureDir(catDirPath);
    fs.writeFileSync(path.join(catDirPath, 'index.html'), catHtml, 'utf-8');

    // Also write alias to /[slug]/index.html for clean direct crawlable URLs
    const directCatDirPath = path.join(distDir, cat.slug);
    ensureDir(directCatDirPath);
    fs.writeFileSync(path.join(directCatDirPath, 'index.html'), catHtml, 'utf-8');
  }



  // 4b. Stable umbrella category for all listed industrial pressure gauges.
  // Firestore uses commercial sub-category slugs (e.g. 2.5-inch SS brass BT),
  // so the public pressure-gauges route is built as a real aggregated landing page.
  const pressureGaugeProducts = SEO_PRODUCTS.filter((product: any) =>
    /pressure\s*gau?ge/i.test(String(product.title || ''))
  );
  const pressureGaugeCanonical = BASE_URL + '/category/pressure-gauges/';
  sitemapUrls.push({
    loc: pressureGaugeCanonical,
    lastmod: buildDate,
    changefreq: 'weekly',
    priority: '0.9',
  });

  const pressureGaugeCardsHtml = pressureGaugeProducts.length > 0
    ? pressureGaugeProducts.map((prod: any) => {
        const productRoute = BASE_PATH + '/product/' +
          encodeURIComponent(prod.slug) + '~' +
          encodeURIComponent(String(prod.id)) + '/';
        const price = Number(prod.salePrice || prod.price || 0);
        return '<article style="background:#171717;border:1px solid #333;border-radius:.9rem;padding:1.25rem;">' +
          '<a href="' + productRoute + '" style="color:#fff;text-decoration:none;">' +
            (prod.images[0]
              ? '<img src="' + escapeHtml(prod.images[0]) + '" alt="' + escapeHtml(prod.title) + '" style="width:100%;height:190px;object-fit:contain;background:#fff;border-radius:.6rem;margin-bottom:.8rem;" loading="lazy" />'
              : '') +
            '<h2 style="margin:0 0 .5rem;font-size:1.05rem;font-weight:800;line-height:1.5;">' + escapeHtml(prod.title) + '</h2>' +
          '</a>' +
          '<p style="margin:0 0 .35rem;color:#a3a3a3;font-size:.82rem;">Brand: ' + escapeHtml(prod.brand || 'Gauge House') +
            (prod.sku ? ' · SKU: ' + escapeHtml(prod.sku) : '') + '</p>' +
          (price > 0
            ? '<p style="margin:0 0 .8rem;color:#fb923c;font-weight:800;">Rs. ' + price.toLocaleString() + '</p>'
            : '<p style="margin:0 0 .8rem;color:#fb923c;font-weight:800;">Request current price</p>') +
          '<a href="' + productRoute + '" style="color:#fb923c;font-weight:800;text-decoration:none;font-size:.85rem;">View product listing</a>' +
        '</article>';
      }).join('\n')
    : '<p style="color:#a3a3a3;line-height:1.8;">Contact Gauge House with your required pressure range, dial size, connection and quantity for current product availability and a quotation.</p>';

  const pressureGaugeBody = [
    buildHeaderHtml('pressure-gauges'),
    '<main style="max-width:1200px;margin:0 auto;padding:2.5rem 1.25rem;">',
    '<nav aria-label="Breadcrumb" style="font-size:.8125rem;color:#a3a3a3;margin-bottom:1.5rem;">' +
      '<a href="' + BASE_PATH + '/" style="color:#a3a3a3;text-decoration:none;">Home</a> / ' +
      '<a href="' + BASE_PATH + '/catalog/" style="color:#a3a3a3;text-decoration:none;">Catalog</a> / ' +
      '<span style="color:#fff;">Pressure Gauges</span></nav>',
    '<section style="margin-bottom:2rem;">' +
      '<p style="margin:0 0 .6rem;color:#fb923c;font-size:.75rem;font-weight:900;letter-spacing:.12em;text-transform:uppercase;">Gauge House · Lahore, Pakistan</p>' +
      '<h1 style="font-size:clamp(2rem,5vw,2.7rem);font-weight:900;line-height:1.2;color:#fff;margin:0 0 1rem;">Industrial Pressure Gauges in Pakistan</h1>' +
      '<p style="max-width:900px;color:#d4d4d4;font-size:1rem;line-height:1.85;margin:0;">Browse pressure-gauge models currently listed by Gauge House, including WIKA models and different dial sizes, pressure ranges, connection styles and case constructions. Compare the listed product information and contact our Lahore team to confirm the exact model, current availability and delivered quotation for your application.</p>' +
    '</section>',
    '<section style="margin-bottom:2.5rem;">' +
      '<h2 style="font-size:1.5rem;font-weight:800;color:#fff;margin:0 0 1rem;">Currently Listed Pressure Gauge Models</h2>' +
      '<p style="color:#a3a3a3;line-height:1.7;margin:0 0 1.25rem;">The products shown below are drawn from the published Gauge House catalogue. Confirm the required range, dial, material, connection, quantity and delivery city before ordering.</p>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(245px,1fr));gap:1rem;">' +
      pressureGaugeCardsHtml + '</div></section>',
    '<section style="max-width:900px;margin-bottom:2.5rem;">' +
      '<h2 style="font-size:1.4rem;font-weight:800;color:#fff;margin:0 0 .75rem;">How to Specify a Pressure Gauge</h2>' +
      '<ul style="color:#cbd5e1;line-height:1.9;padding-left:1.25rem;margin:0;">' +
      '<li>Normal operating pressure, maximum pressure and required measuring range.</li>' +
      '<li>Dial diameter and scale unit, such as bar, psi or another specified unit.</li>' +
      '<li>Case and process-wetted material requirements for the medium.</li>' +
      '<li>Connection size, thread form, entry position and mounting arrangement.</li>' +
      '<li>Process temperature, vibration, pulsation and required accuracy.</li>' +
      '</ul></section>',
    '<section style="max-width:900px;margin-bottom:2rem;">' +
      '<h2 style="font-size:1.4rem;font-weight:800;color:#fff;margin:0 0 .75rem;">Pressure Gauge Price and Quotations</h2>' +
      '<p style="color:#d4d4d4;line-height:1.8;margin:0 0 .75rem;">A pressure gauge price depends on its range, dial size, construction, connection, brand and quantity. Use the product listing as a reference and contact Gauge House to confirm current availability, taxes, freight and the final quotation.</p>' +
      '<p style="color:#d4d4d4;line-height:1.8;margin:0;">For a quotation, share the product or model reference, range, dial size, connection, required quantity and delivery city.</p>' +
    '</section>',
    '<section style="padding:1.5rem;border:1px solid #7c2d12;background:#21170f;border-radius:1rem;">' +
      '<h2 style="font-size:1.25rem;font-weight:900;color:#fff;margin:0 0 .5rem;">Need help selecting a pressure gauge?</h2>' +
      '<p style="color:#d4d4d4;line-height:1.7;margin:0 0 1rem;">Send your application details and Gauge House can review the listed models with you.</p>' +
      '<a href="https://wa.me/923354499186" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#ea580c;color:#fff;padding:.8rem 1.2rem;border-radius:.5rem;text-decoration:none;font-weight:800;margin-right:.5rem;">Request a WhatsApp quotation</a>' +
      '<a href="' + BASE_PATH + '/catalog/" style="display:inline-block;color:#fb923c;font-weight:800;text-decoration:none;padding:.8rem .5rem;">Browse full catalogue</a>' +
    '</section></main>',
    buildFooterHtml(),
  ].join('\n');

  const pressureGaugeItemList = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Industrial Pressure Gauges listed by Gauge House',
    itemListElement: pressureGaugeProducts.slice(0, 50).map((prod: any, index: number) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: prod.title,
      url: BASE_URL + '/product/' + encodeURIComponent(prod.slug) + '~' + encodeURIComponent(String(prod.id)) + '/',
    })),
  };

  const pressureGaugePageHtml = generateHtmlPage({
    title: 'Industrial Pressure Gauges in Pakistan | Gauge House',
    description: 'Browse listed industrial pressure gauges from Gauge House, Lahore. Compare pressure ranges, dial sizes and models, then request a current quotation.',
    canonicalUrl: pressureGaugeCanonical,
    schemas: [
      organizationSchema,
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Industrial Pressure Gauges in Pakistan',
        description: 'Pressure-gauge models currently listed by Gauge House in Lahore, Pakistan.',
        url: pressureGaugeCanonical,
        mainEntity: pressureGaugeItemList,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: homeCanonical },
          { '@type': 'ListItem', position: 2, name: 'Catalog', item: catalogCanonical },
          { '@type': 'ListItem', position: 3, name: 'Pressure Gauges', item: pressureGaugeCanonical },
        ],
      },
    ],
    bodyContent: pressureGaugeBody,
    assetTags,
  });

  const pressureGaugeDir = path.join(distDir, 'category', 'pressure-gauges');
  ensureDir(pressureGaugeDir);
  fs.writeFileSync(path.join(pressureGaugeDir, 'index.html'), pressureGaugePageHtml, 'utf-8');
  console.log('Generated stable /category/pressure-gauges/ landing page with ' + pressureGaugeProducts.length + ' listed products.');

  // 5. SEARCH-FOCUSED PRODUCT FAMILY LANDING PAGES
  for (const family of familyLandingPages) {
    const familyCanonical = BASE_URL + '/' + family.slug + '/';
    sitemapUrls.push({
      loc: familyCanonical,
      lastmod: buildDate,
      changefreq: 'weekly',
      priority: '0.9',
    });

    const familyProductCards = family.products.map((prod: any) => {
      const productPath = BASE_PATH + '/product/' + encodeURIComponent(prod.slug) + '~' + encodeURIComponent(String(prod.id)) + '/';
      const imageHtml = prod.images[0]
        ? '<img src="' + escapeHtml(prod.images[0]) + '" alt="' + escapeHtml(prod.title) + '" style="width:100%;height:190px;object-fit:contain;background:#fff;border-radius:.6rem;margin-bottom:.8rem;" loading="lazy" />'
        : '';
      const skuHtml = prod.sku ? ' · SKU: ' + escapeHtml(prod.sku) : '';
      return '<article style="background:#171717;border:1px solid #333;border-radius:.9rem;padding:1.25rem;">' +
        '<a href="' + productPath + '" style="color:#fff;text-decoration:none;">' + imageHtml +
          '<h3 style="margin:0 0 .5rem;font-size:1.05rem;font-weight:800;line-height:1.5;">' + escapeHtml(prod.title) + '</h3></a>' +
        '<p style="margin:0 0 .35rem;color:#a3a3a3;font-size:.82rem;">Brand: ' + escapeHtml(prod.brand) + skuHtml + '</p>' +
        '<p style="margin:0 0 .8rem;color:#fb923c;font-weight:800;">Rs. ' + (prod.salePrice || prod.price || 0).toLocaleString() + '</p>' +
        '<a href="' + productPath + '" style="color:#fb923c;font-weight:800;text-decoration:none;font-size:.85rem;">View listing and sign in for details →</a>' +
      '</article>';
    }).join('\n');

    const familyFaqHtml = family.faqs.map((faq: any) =>
      '<div style="margin:0 0 1rem;">' +
        '<h3 style="font-size:1rem;font-weight:800;color:#fff;margin:0 0 .35rem;">' + escapeHtml(faq.question) + '</h3>' +
        '<p style="color:#cbd5e1;font-size:.9rem;line-height:1.8;margin:0;">' + escapeHtml(faq.answer) + '</p>' +
      '</div>'
    ).join('\n');

    const familyFaqSchema = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: family.faqs.map((faq: any) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: { '@type': 'Answer', text: faq.answer },
      })),
    };

    const familyItemListSchema = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: family.heading,
      itemListElement: family.products.slice(0, 50).map((prod: any, index: number) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: prod.title,
        url: BASE_URL + '/product/' + encodeURIComponent(prod.slug) + '~' + encodeURIComponent(String(prod.id)) + '/',
      })),
    };

    const familyBody =
      buildHeaderHtml() +
      '<main style="max-width:1200px;margin:0 auto;padding:2.5rem 1.25rem;">' +
        '<nav aria-label="Breadcrumb" style="font-size:.8125rem;color:#a3a3a3;margin-bottom:1.5rem;">' +
          '<a href="' + BASE_PATH + '/" style="color:#a3a3a3;text-decoration:none;">Home</a> / ' +
          '<a href="' + BASE_PATH + '/catalog/" style="color:#a3a3a3;text-decoration:none;">Catalog</a> / ' +
          '<span style="color:#fff;">' + escapeHtml(family.heading) + '</span>' +
        '</nav>' +
        '<section style="margin-bottom:2.5rem;">' +
          '<p style="margin:0 0 .6rem;color:#fb923c;font-size:.75rem;font-weight:900;letter-spacing:.12em;text-transform:uppercase;">Gauge House · Lahore, Pakistan</p>' +
          '<h1 style="font-size:clamp(2rem,5vw,2.7rem);font-weight:900;line-height:1.2;color:#fff;margin:0 0 1rem;">' + escapeHtml(family.heading) + '</h1>' +
          '<p style="max-width:900px;color:#d4d4d4;font-size:1rem;line-height:1.85;margin:0;">' + escapeHtml(family.intro) + '</p>' +
        '</section>' +
        '<section style="margin-bottom:2.5rem;">' +
          '<h2 style="font-size:1.5rem;font-weight:800;color:#fff;margin:0 0 1rem;">Currently Listed Products</h2>' +
          '<p style="color:#a3a3a3;line-height:1.7;margin:0 0 1.25rem;">The products below are drawn from the live published catalogue. Please confirm current availability, the exact model and final specification with Gauge House before ordering.</p>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:1rem;">' + familyProductCards + '</div>' +
        '</section>' +
        '<section style="max-width:900px;margin-bottom:2.5rem;">' +
          '<h2 style="font-size:1.45rem;font-weight:800;color:#fff;margin:0 0 .75rem;">' + escapeHtml(family.selectionHeading) + '</h2>' +
          '<p style="color:#d4d4d4;line-height:1.8;margin:0 0 .8rem;">' + escapeHtml(family.selectionText) + '</p>' +
          '<ul style="color:#cbd5e1;line-height:1.9;padding-left:1.25rem;margin:0;">' +
            family.selectionPoints.map((point: string) => '<li>' + escapeHtml(point) + '</li>').join('') +
          '</ul>' +
        '</section>' +
        '<section style="max-width:900px;margin-bottom:2.5rem;">' +
          '<h2 style="font-size:1.45rem;font-weight:800;color:#fff;margin:0 0 1rem;">Frequently Asked Questions</h2>' +
          familyFaqHtml +
        '</section>' +
        '<section style="padding:1.5rem;border:1px solid #7c2d12;background:#21170f;border-radius:1rem;">' +
          '<h2 style="font-size:1.25rem;font-weight:900;color:#fff;margin:0 0 .5rem;">Need help confirming the right instrument?</h2>' +
          '<p style="color:#d4d4d4;line-height:1.7;margin:0 0 1rem;">Send the required range, application, connection, quantity and delivery city. Our team can review the listed model and prepare a quotation request.</p>' +
          '<a href="https://wa.me/923354499186" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#ea580c;color:#fff;padding:.8rem 1.2rem;border-radius:.5rem;text-decoration:none;font-weight:800;margin-right:.5rem;">Ask Gauge House on WhatsApp</a>' +
          '<a href="' + BASE_PATH + '/catalog/" style="display:inline-block;color:#fb923c;font-weight:800;text-decoration:none;padding:.8rem .5rem;">Browse full catalogue</a>' +
        '</section>' +
      '</main>' +
      buildFooterHtml();

    const familyHtml = generateHtmlPage({
      title: family.title,
      description: family.description,
      canonicalUrl: familyCanonical,
      schemas: [
        organizationSchema,
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: family.heading,
          description: family.description,
          url: familyCanonical,
          mainEntity: familyItemListSchema,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: homeCanonical },
            { '@type': 'ListItem', position: 2, name: 'Catalog', item: catalogCanonical },
            { '@type': 'ListItem', position: 3, name: family.heading, item: familyCanonical },
          ],
        },
        familyFaqSchema,
      ],
      bodyContent: familyBody,
      assetTags,
    });

    const familyDir = path.join(distDir, family.slug);
    ensureDir(familyDir);
    fs.writeFileSync(path.join(familyDir, 'index.html'), familyHtml, 'utf-8');
  }

  // 6. PRODUCT PAGES
  for (const prod of SEO_PRODUCTS) {
    const productRouteKey = `${encodeURIComponent(prod.slug)}~${encodeURIComponent(String(prod.id))}`;
    const prodCanonical = `${BASE_URL}/product/${productRouteKey}/`;
    sitemapUrls.push({
      loc: prodCanonical,
      lastmod: buildDate,
      changefreq: 'weekly',
      priority: '0.8',
    });

    const effectivePrice = prod.salePrice || prod.price || 0;
    const catSlug = slugify(prod.category);

    // Keep product detail routes crawlable, but do not expose the full specification
    // table or description in the pre-rendered HTML before the customer signs in.
    const productAccessDescription = buildProductSeoDescription(prod);
    const productMetaTitle = buildProductSeoTitle(prod);

    const productSchema: Record<string, any> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: prod.title,
      image: prod.images.length > 0 ? [prod.images[0]] : undefined,
      description: productAccessDescription,
      sku: prod.sku,
      url: prodCanonical,
      brand: {
        '@type': 'Brand',
        name: prod.brand || 'Gauge House',
      },
      category: prod.category,
      offers: {
        '@type': 'Offer',
        price: effectivePrice,
        priceCurrency: 'PKR',
        priceValidUntil: '2027-12-31',
        availability: prod.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        itemCondition: 'https://schema.org/NewCondition',
        url: prodCanonical,
        seller: {
          '@type': 'Organization',
          name: VERIFIED_ORG.name,
          url: VERIFIED_ORG.url,
        },
      },
    };

    const prodBody = `
      ${buildHeaderHtml(catSlug)}
      <main style="max-width: 760px; margin: 0 auto; min-height: 65vh; padding: 4rem 1.25rem; display: flex; align-items: center;">
        <section style="width: 100%; background-color: #171717; border: 1px solid #404040; border-radius: 1.25rem; padding: 2rem; text-align: center;">
          <div style="width: 3.5rem; height: 3.5rem; margin: 0 auto 1.25rem; border-radius: 1rem; background-color: #ea580c20; color: #fb923c; display: flex; align-items: center; justify-content: center; font-size: 1.75rem;">🔒</div>
          <p style="color: #fb923c; font-size: 0.75rem; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; margin-bottom: 0.75rem;">${escapeHtml(prod.category)}</p>
          <h1 style="font-size: 1.8rem; font-weight: 900; color: #ffffff; line-height: 1.25; margin-bottom: 1rem;">${escapeHtml(prod.title)}</h1>
          <h2 style="font-size: 1.2rem; font-weight: 800; color: #ffffff; margin-bottom: 0.75rem;">Sign up to unlock full product details</h2>
          <p style="color: #d4d4d4; font-size: 0.9rem; line-height: 1.7; margin: 0 0 0.45rem;">
            <strong>Brand:</strong> ${escapeHtml(prod.brand)} &nbsp; | &nbsp; <strong>Category:</strong> ${escapeHtml(prod.category)}
          </p>
          <p style="color: #a3a3a3; font-size: 0.85rem; line-height: 1.7; margin: 0 0 1.25rem;">
            <strong>Product code:</strong> ${escapeHtml(prod.sku || 'Available after sign-in')}
          </p>
          <p style="color: #a3a3a3; font-size: 0.95rem; line-height: 1.7; margin-bottom: 1.5rem;">
            ${escapeHtml(productAccessDescription)} Complete technical specifications, product images, available variants and ordering options are shown after customer sign-in.
          </p>
          <a href="${BASE_PATH}/#/account" style="display: inline-block; background-color: #ea580c; color: #ffffff; padding: 0.9rem 1.5rem; border-radius: 0.65rem; text-decoration: none; font-weight: 800; margin: 0.25rem;">Create Account / Sign In</a>
          <a href="${BASE_PATH}/catalog/" style="display: inline-block; background-color: #262626; color: #ffffff; padding: 0.9rem 1.5rem; border-radius: 0.65rem; text-decoration: none; font-weight: 700; margin: 0.25rem;">Browse Other Products</a>
        </section>
      </main>
      ${buildFooterHtml()}`;

    const prodHtml = generateHtmlPage({
      title: productMetaTitle,
      description: productAccessDescription,
      canonicalUrl: prodCanonical,
      imageUrl: prod.images[0] || undefined,
      schemas: [
        productSchema,
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: homeCanonical },
            { '@type': 'ListItem', position: 2, name: 'Catalog', item: catalogCanonical },
            { '@type': 'ListItem', position: 3, name: prod.category, item: `${BASE_URL}/category/${catSlug}/` },
            { '@type': 'ListItem', position: 4, name: prod.title, item: prodCanonical },
          ],
        },
      ],
      bodyContent: prodBody,
      assetTags,
    });

    // Write /product/[slug]/index.html
    const prodDirPath = path.join(distDir, 'product', productRouteKey);
    ensureDir(prodDirPath);
    fs.writeFileSync(path.join(prodDirPath, 'index.html'), prodHtml, 'utf-8');

    // Also write nested /[category-slug]/[slug]/index.html
    const nestedDirPath = path.join(distDir, catSlug, productRouteKey);
    ensureDir(nestedDirPath);
    fs.writeFileSync(path.join(nestedDirPath, 'index.html'), prodHtml, 'utf-8');
  }

  // 6. TECHNICAL GUIDES HUB
  const guidesCanonical = `${BASE_URL}/guides/`;
  sitemapUrls.push({
    loc: guidesCanonical,
    lastmod: buildDate,
    changefreq: 'weekly',
    priority: '0.85',
  });

  const guidesListHtml = INDUSTRIAL_GUIDES.map(
    (g) => `
    <article style="background-color: #171717; padding: 1.5rem; border-radius: 0.75rem; border: 1px solid #262626;">
      <span style="font-size: 0.75rem; font-weight: 700; color: #ea580c; text-transform: uppercase;">${escapeHtml(g.category)} • ${escapeHtml(g.readTime)}</span>
      <h3 style="font-size: 1.25rem; font-weight: 700; color: #ffffff; margin: 0.5rem 0;">
        <a href="${BASE_PATH}/guides/${g.slug}/" style="color: #ffffff; text-decoration: none;">${escapeHtml(g.title)}</a>
      </h3>
      <p style="color: #a3a3a3; font-size: 0.875rem; line-height: 1.6; margin-bottom: 1rem;">${escapeHtml(g.summary)}</p>
      <a href="${BASE_PATH}/guides/${g.slug}/" style="color: #ea580c; font-weight: 700; font-size: 0.875rem; text-decoration: none;">Read Engineering Guide →</a>
    </article>`
  ).join('\n');

  const guidesBody = `
    ${buildHeaderHtml('guides')}
    <main style="max-width: 1200px; margin: 0 auto; padding: 2.5rem 1.25rem;">
      <nav aria-label="Breadcrumb" style="font-size: 0.8125rem; color: #a3a3a3; margin-bottom: 1.5rem;">
        <a href="${BASE_PATH}/" style="color: #a3a3a3; text-decoration: none;">Home</a> / <span style="color: #ffffff;">Technical Guides</span>
      </nav>
      <h1 style="font-size: 2.25rem; font-weight: 900; color: #ffffff; margin-bottom: 0.75rem;">
        Process Instrumentation & Pressure Engineering Guides
      </h1>
      <p style="font-size: 1rem; color: #a3a3a3; margin-bottom: 2rem; max-width: 800px; line-height: 1.6;">
        Practical explainers for plant engineers, maintenance teams and industrial procurement professionals. Learn how to select, read and check gauges, understand pressure units and specify suitable instruments for your process.
      </p>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1.5rem;">
        ${guidesListHtml}
      </div>
    </main>
    ${buildFooterHtml()}`;

  const guidesHtml = generateHtmlPage({
    title: 'Industrial Pressure Gauge Guides | Gauge House',
    description:
      'Industrial pressure gauge guides covering how gauges work, how to read and test them, range selection, pressure-unit conversion and instrument maintenance in Pakistan.',
    canonicalUrl: guidesCanonical,
    schemas: [
      organizationSchema,
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: homeCanonical },
          { '@type': 'ListItem', position: 2, name: 'Technical Guides', item: guidesCanonical },
        ],
      },
    ],
    bodyContent: guidesBody,
    assetTags,
  });

  const guidesDir = path.join(distDir, 'guides');
  ensureDir(guidesDir);
  fs.writeFileSync(path.join(guidesDir, 'index.html'), guidesHtml, 'utf-8');

  // 7. INDIVIDUAL GUIDE DETAIL PAGES
  for (const guide of INDUSTRIAL_GUIDES) {
    const guideCanonical = `${BASE_URL}/guides/${guide.slug}/`;
    sitemapUrls.push({
      loc: guideCanonical,
      lastmod: buildDate,
      changefreq: 'monthly',
      priority: '0.8',
    });

    const sectionsHtml = guide.sections
      .map(
        (sec) => `
      <section style="margin-bottom: 2rem;">
        <h2 style="font-size: 1.35rem; font-weight: 700; color: #ffffff; margin-bottom: 0.75rem;">${escapeHtml(sec.heading)}</h2>
        <p style="color: #d4d4d4; font-size: 0.95rem; line-height: 1.7; margin-bottom: 0.75rem;">${escapeHtml(sec.content)}</p>
        ${
          sec.keyPoints && sec.keyPoints.length > 0
            ? `<ul style="color: #a3a3a3; font-size: 0.875rem; line-height: 1.6; padding-left: 1.25rem;">${sec.keyPoints.map((kp) => `<li>${escapeHtml(kp)}</li>`).join('')}</ul>`
            : ''
        }
      </section>`
      )
      .join('\n');

    const guideFaqsHtml = guide.faqs
      .map(
        (f) => `
      <div style="background-color: #171717; padding: 1.25rem; border-radius: 0.5rem; border: 1px solid #262626; margin-bottom: 1rem;">
        <h3 style="font-size: 1.05rem; font-weight: 700; color: #ffffff; margin-bottom: 0.5rem;">${escapeHtml(f.question)}</h3>
        <p style="color: #d4d4d4; font-size: 0.875rem; line-height: 1.6; margin: 0;">${escapeHtml(f.answer)}</p>
      </div>`
      )
      .join('\n');

    const guideSourcesHtml = guide.sources?.length
      ? `
        <section style="margin-bottom:3rem;padding-top:1.5rem;border-top:1px solid #404040;">
          <h2 style="font-size:1.25rem;font-weight:800;color:#fff;margin:0 0 1rem;">Technical Sources &amp; Further Reading</h2>
          <ul style="color:#d4d4d4;font-size:.9rem;line-height:1.9;padding-left:1.25rem;">
            ${guide.sources.map((source) => `<li><a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer" style="color:#fb923c;text-decoration:underline;text-underline-offset:3px;">${escapeHtml(source.label)}</a></li>`).join('')}
          </ul>
        </section>`
      : '';

    const guideFaqSchema = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: guide.faqs.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.answer,
        },
      })),
    };

    const guideBody = `
      ${buildHeaderHtml('guides')}
      <main style="max-width: 900px; margin: 0 auto; padding: 2.5rem 1.25rem;">
        <nav aria-label="Breadcrumb" style="font-size: 0.8125rem; color: #a3a3a3; margin-bottom: 1.5rem;">
          <a href="${BASE_PATH}/" style="color: #a3a3a3; text-decoration: none;">Home</a> /
          <a href="${BASE_PATH}/guides/" style="color: #a3a3a3; text-decoration: none;">Guides</a> /
          <span style="color: #ffffff;">${escapeHtml(guide.title)}</span>
        </nav>
        <span style="font-size: 0.75rem; font-weight: 700; color: #ea580c; text-transform: uppercase;">
          ${escapeHtml(guide.category)} • Published ${escapeHtml(guide.publishedDate)} • ${escapeHtml(guide.readTime)}
        </span>
        <h1 style="font-size: 2.25rem; font-weight: 900; color: #ffffff; margin: 0.75rem 0 1.5rem; line-height: 1.3;">
          ${escapeHtml(guide.h1 || guide.title)}
        </h1>
        <div style="background-color: #171717; padding: 1.5rem; border-radius: 0.5rem; border-left: 4px solid #ea580c; margin-bottom: 2.5rem;">
          <p style="font-size: 1.05rem; color: #e5e5e5; line-height: 1.6; margin: 0;">
            ${escapeHtml(guide.summary)}
          </p>
        </div>

        <article style="margin-bottom: 3.5rem;">
          ${sectionsHtml}
        </article>

        <section style="margin-bottom: 3.5rem;">
          <h2 style="font-size: 1.5rem; font-weight: 700; color: #ffffff; margin-bottom: 1.25rem;">
            Frequently Asked Engineering Questions
          </h2>
          ${guideFaqsHtml}
        </section>

        ${guideSourcesHtml}

        <div style="background-color: #171717; padding: 2rem; border-radius: 0.75rem; border: 1px solid #262626; text-align: center;">
          <h3 style="color: #ffffff; font-size: 1.25rem; font-weight: 700; margin-bottom: 0.5rem;">Need Technical Instrumentation Assistance?</h3>
          <p style="color: #a3a3a3; font-size: 0.875rem; margin-bottom: 1rem;">
            We can help review your application against currently listed pressure, temperature, differential-pressure and electrical-contact gauges and related accessories.
          </p>
          <a href="${BASE_PATH}/catalog/" style="background-color: #ea580c; color: #ffffff; padding: 0.75rem 1.5rem; border-radius: 0.375rem; text-decoration: none; font-weight: 700; font-size: 0.875rem;">Explore Matching Products</a>
        </div>
      </main>
      ${buildFooterHtml()}`;

    const guideHtml = generateHtmlPage({
      title: `${guide.title} | Gauge House Pakistan`,
      description: guide.metaDescription,
      canonicalUrl: guideCanonical,
      schemas: [
        organizationSchema,
        {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: guide.title,
          description: guide.metaDescription,
          datePublished: guide.publishedDate,
          author: {
            '@type': 'Organization',
            name: VERIFIED_ORG.name,
            url: VERIFIED_ORG.url,
          },
          publisher: {
            '@type': 'Organization',
            name: VERIFIED_ORG.name,
          },
          citation: guide.sources?.map((source) => source.url),
        },
        guideFaqSchema,
      ],
      bodyContent: guideBody,
      assetTags,
    });

    const guideDetailPageDir = path.join(distDir, 'guides', guide.slug);
    ensureDir(guideDetailPageDir);
    fs.writeFileSync(path.join(guideDetailPageDir, 'index.html'), guideHtml, 'utf-8');
  }



  // 7b. INDUSTRY BLOG HUB AND ARTICLE PAGES
  const blogCanonical = `${BASE_URL}/blog/`;
  sitemapUrls.push({
    loc: blogCanonical,
    lastmod: buildDate,
    changefreq: 'weekly',
    priority: '0.85',
  });

  const blogCardsHtml = BLOG_POSTS.map((post) => `
    <article style="background:#171717;border:1px solid #262626;border-radius:0.9rem;padding:1.5rem;">
      <p style="margin:0 0 .65rem;color:#fb923c;font-size:.75rem;font-weight:800;text-transform:uppercase;letter-spacing:.08em;">${escapeHtml(post.category)} · ${escapeHtml(post.readTime)}</p>
      <h2 style="margin:0 0 .75rem;font-size:1.25rem;line-height:1.4;color:#fff;">
        <a href="${BASE_PATH}/blog/${post.slug}/" style="color:#fff;text-decoration:none;">${escapeHtml(post.title)}</a>
      </h2>
      <p style="margin:0 0 1.1rem;color:#a3a3a3;font-size:.9rem;line-height:1.7;">${escapeHtml(post.summary)}</p>
      <a href="${BASE_PATH}/blog/${post.slug}/" style="color:#fb923c;font-size:.85rem;font-weight:800;text-decoration:none;">Read article →</a>
    </article>
  `).join('\\n');

  const blogBody = `
    ${buildHeaderHtml('blog')}
    <main style="max-width:1200px;margin:0 auto;padding:2.5rem 1.25rem;">
      <nav aria-label="Breadcrumb" style="font-size:.8125rem;color:#a3a3a3;margin-bottom:1.5rem;">
        <a href="${BASE_PATH}/" style="color:#a3a3a3;text-decoration:none;">Home</a> / <span style="color:#fff;">Industry Blog</span>
      </nav>
      <section style="background:#0a0a0a;border:1px solid #262626;border-radius:1rem;padding:2.5rem;margin-bottom:2rem;">
        <p style="margin:0 0 .8rem;color:#fb923c;font-size:.75rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase;">Gauge House Knowledge</p>
        <h1 style="margin:0 0 1rem;color:#fff;font-size:clamp(2rem,5vw,3rem);line-height:1.15;font-weight:900;">Industrial Instrumentation Insights</h1>
        <p style="max-width:780px;margin:0;color:#d4d4d4;font-size:1rem;line-height:1.8;">Practical articles for engineers, maintenance teams and procurement professionals. Explore selection checklists, application guidance and material considerations before specifying an instrument.</p>
      </section>
      <h2 style="color:#fff;font-size:1.5rem;font-weight:800;margin:0 0 1.25rem;">Latest articles</h2>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:1.25rem;">${blogCardsHtml}</div>
      <section style="margin-top:2.5rem;padding:1.75rem;border:1px solid #262626;border-radius:.9rem;background:#171717;">
        <h2 style="color:#fff;font-size:1.3rem;font-weight:800;margin:0 0 .5rem;">Looking for an industrial instrument?</h2>
        <p style="color:#a3a3a3;font-size:.9rem;line-height:1.7;margin:0 0 1rem;">Browse the Gauge House catalogue or explore our technical guides for more detailed engineering topics.</p>
        <a href="${BASE_PATH}/catalog/" style="display:inline-block;background:#ea580c;color:#fff;padding:.8rem 1.25rem;border-radius:.5rem;text-decoration:none;font-weight:800;font-size:.85rem;">Browse catalogue</a>
      </section>
    </main>
    ${buildFooterHtml()}`;

  const blogHtml = generateHtmlPage({
    title: 'Industrial Measurement & Safety Blog | Gauge House Pakistan',
    description: 'Read Gauge House articles on industrial measurement, Pakistan factory safety lessons, pressure systems, fire readiness, structural risk and worker heat exposure.',
    canonicalUrl: blogCanonical,
    schemas: [
      organizationSchema,
      {
        '@context': 'https://schema.org',
        '@type': 'Blog',
        name: 'Gauge House Industrial Measurement & Safety Blog',
        description: 'Practical industrial measurement guidance and researched workplace-safety lessons for engineers, maintenance teams and factory leaders in Pakistan.',
        url: blogCanonical,
        publisher: { '@type': 'Organization', name: VERIFIED_ORG.name, url: VERIFIED_ORG.url },
      },
    ],
    bodyContent: blogBody,
    assetTags,
  });
  const blogDir = path.join(distDir, 'blog');
  ensureDir(blogDir);
  fs.writeFileSync(path.join(blogDir, 'index.html'), blogHtml, 'utf-8');

  // 7c. INDIVIDUAL BLOG ARTICLES
  for (const post of BLOG_POSTS) {
    const postCanonical = `${BASE_URL}/blog/${post.slug}/`;
    sitemapUrls.push({
      loc: postCanonical,
      lastmod: buildDate,
      changefreq: 'monthly',
      priority: '0.8',
    });

    const postSectionsHtml = post.sections.map((section) => `
      <section style="margin-bottom:2rem;">
        <h2 style="font-size:1.35rem;font-weight:800;color:#fff;margin:0 0 .75rem;">${escapeHtml(section.heading)}</h2>
        ${section.paragraphs.map((paragraph) => `<p style="color:#d4d4d4;font-size:.95rem;line-height:1.8;margin:0 0 .8rem;">${escapeHtml(paragraph)}</p>`).join('')}
        ${section.keyPoints?.length ? `<ul style="color:#a3a3a3;font-size:.9rem;line-height:1.8;padding-left:1.25rem;">${section.keyPoints.map((point) => `<li>${escapeHtml(point)}</li>`).join('')}</ul>` : ''}
      </section>
    `).join('\\n');

    const postSourcesHtml = post.sources?.length ? `
      <section style="margin-top:2rem;padding-top:1.5rem;border-top:1px solid #404040;">
        <h2 style="font-size:1rem;font-weight:800;color:#fff;margin:0 0 .75rem;">Sources &amp; further reading</h2>
        <ul style="color:#d4d4d4;font-size:.875rem;line-height:1.8;padding-left:1.25rem;">
          ${post.sources.map((source) => `<li><a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer" style="color:#fb923c;text-decoration:underline;text-underline-offset:3px;">${escapeHtml(source.label)}</a></li>`).join('')}
        </ul>
      </section>
    ` : '';

    const postBody = `
      ${buildHeaderHtml('blog')}
      <main style="max-width:900px;margin:0 auto;padding:2.5rem 1.25rem;">
        <nav aria-label="Breadcrumb" style="font-size:.8125rem;color:#a3a3a3;margin-bottom:1.5rem;line-height:1.8;">
          <a href="${BASE_PATH}/" style="color:#a3a3a3;text-decoration:none;">Home</a> /
          <a href="${BASE_PATH}/blog/" style="color:#a3a3a3;text-decoration:none;">Industry Blog</a> /
          <span style="color:#fff;">${escapeHtml(post.h1)}</span>
        </nav>
        <article style="background:#171717;border:1px solid #262626;border-radius:1rem;padding:clamp(1.25rem,4vw,2.5rem);">
          <p style="margin:0 0 .8rem;color:#fb923c;font-size:.75rem;font-weight:800;text-transform:uppercase;letter-spacing:.08em;">${escapeHtml(post.category)} · ${escapeHtml(post.publishedDate)} · ${escapeHtml(post.readTime)}</p>
          <h1 style="font-size:clamp(2rem,5vw,2.6rem);line-height:1.2;font-weight:900;color:#fff;margin:0 0 1.25rem;">${escapeHtml(post.h1)}</h1>
          <p style="background:#262626;border-left:4px solid #ea580c;border-radius:.5rem;padding:1.1rem;color:#e5e5e5;font-size:1rem;line-height:1.8;margin:0 0 2rem;">${escapeHtml(post.summary)}</p>
          ${postSectionsHtml}
          ${postSourcesHtml}
          <section style="margin-top:2rem;padding:1.25rem;border:1px solid #7c2d12;background:#27170f;border-radius:.75rem;">
            <h2 style="font-size:1.1rem;font-weight:800;color:#fff;margin:0 0 .5rem;">Key takeaway</h2>
            <p style="margin:0;color:#e5e5e5;font-size:.95rem;line-height:1.8;">${escapeHtml(post.keyTakeaway)}</p>
          </section>
          <section style="margin-top:2rem;padding:1.5rem;border:1px solid #262626;border-radius:.75rem;text-align:center;">
            <h2 style="font-size:1.2rem;font-weight:800;color:#fff;margin:0 0 .5rem;">Need help specifying an industrial instrument?</h2>
            <p style="font-size:.9rem;color:#a3a3a3;line-height:1.7;margin:0 0 1rem;">Share your required range, dial size, process connection, wetted material and quantity with our team.</p>
            <a href="https://wa.me/923354499186" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#ea580c;color:#fff;padding:.8rem 1.25rem;border-radius:.5rem;text-decoration:none;font-weight:800;font-size:.85rem;">Discuss your requirement</a>
          </section>
        </article>
        <p style="text-align:center;margin:1.5rem 0 0;"><a href="${BASE_PATH}/blog/" style="color:#fb923c;font-weight:800;text-decoration:none;">← Back to all blog articles</a></p>
      </main>
      ${buildFooterHtml()}`;

    const postHtml = generateHtmlPage({
      title: `${post.title} | Gauge House Pakistan`,
      description: post.metaDescription,
      canonicalUrl: postCanonical,
      schemas: [
        organizationSchema,
        {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: post.title,
          description: post.metaDescription,
          datePublished: post.publishedDate,
          dateModified: post.publishedDate,
          author: { '@type': 'Organization', name: 'Gauge House Editorial Team', url: VERIFIED_ORG.url },
          publisher: { '@type': 'Organization', name: VERIFIED_ORG.name, url: VERIFIED_ORG.url },
          mainEntityOfPage: { '@type': 'WebPage', '@id': postCanonical },
        },
      ],
      bodyContent: postBody,
      assetTags,
    });

    const postDir = path.join(distDir, 'blog', post.slug);
    ensureDir(postDir);
    fs.writeFileSync(path.join(postDir, 'index.html'), postHtml, 'utf-8');
  }

  // 8. PRIVACY POLICY PAGE (Google Play & Android App Compliant)
  const privacyCanonical = `${BASE_URL}/privacy-policy/`;
  sitemapUrls.push({
    loc: privacyCanonical,
    lastmod: buildDate,
    changefreq: 'monthly',
    priority: '0.6',
  });

  const privacyBody = `
    ${buildHeaderHtml()}
    <main style="max-width: 900px; margin: 0 auto; padding: 2.5rem 1.25rem;">
      <nav aria-label="Breadcrumb" style="font-size: 0.8125rem; color: #a3a3a3; margin-bottom: 1.5rem;">
        <a href="${BASE_PATH}/" style="color: #a3a3a3; text-decoration: none;">Home</a> /
        <span style="color: #ffffff;">Privacy Policy</span>
      </nav>
      <span style="font-size: 0.75rem; font-weight: 700; color: #ea580c; text-transform: uppercase;">
        Official Legal Documentation • Effective September 20, 2026
      </span>
      <h1 style="font-size: 2.25rem; font-weight: 900; color: #ffffff; margin: 0.75rem 0 1.5rem; line-height: 1.3;">
        Gauge House Privacy Policy
      </h1>
      <div style="background-color: #171717; padding: 1.5rem; border-radius: 0.5rem; border-left: 4px solid #ea580c; margin-bottom: 2.5rem;">
        <p style="font-size: 1.05rem; color: #e5e5e5; line-height: 1.6; margin: 0;">
          This Privacy Policy explains how Gauge House (&ldquo;we&rdquo;, &ldquo;us&rdquo;, or &ldquo;our&rdquo;), operating in Pakistan as an established industrial instrumentation supplier, importer, and exporter (est. 1998), collects, uses, stores, and protects personal information when you use our web application and Android mobile application.
        </p>
      </div>

      <article style="color: #d4d4d4; font-size: 0.95rem; line-height: 1.7;">
        <section style="margin-bottom: 2rem;">
          <h2 style="font-size: 1.35rem; font-weight: 700; color: #ffffff; margin-bottom: 0.75rem;">1. Information We Collect</h2>
          <p style="margin-bottom: 0.5rem;">We collect only the essential personal information required to authenticate customer accounts, fulfill physical industrial shipments across Pakistan, and provide technical assistance:</p>
          <ul style="color: #a3a3a3; font-size: 0.875rem; line-height: 1.8; padding-left: 1.25rem;">
            <li><strong>Account & Profile Data:</strong> Full Name, Email Address, Contact/WhatsApp Phone Number, City, and Complete Physical Delivery Address.</li>
            <li><strong>Authentication Data:</strong> User account credentials securely encrypted and authenticated via Google Firebase Authentication.</li>
            <li><strong>Orders & Cart:</strong> Selected industrial instruments, quantities, order status, total amount in PKR, payment preference, and order history.</li>
            <li><strong>Communications:</strong> Customer support requests, RFQs, and inquiries sent via email or WhatsApp.</li>
          </ul>
        </section>

        <section style="margin-bottom: 2rem;">
          <h2 style="font-size: 1.35rem; font-weight: 700; color: #ffffff; margin-bottom: 0.75rem;">2. Third-Party Services & Firebase Infrastructure</h2>
          <p style="margin-bottom: 0.5rem;">Our application utilizes Google Cloud and Firebase services to provide reliable, enterprise-grade data management:</p>
          <ul style="color: #a3a3a3; font-size: 0.875rem; line-height: 1.8; padding-left: 1.25rem;">
            <li><strong>Google Firebase Authentication:</strong> Manages secure customer login, registration, and encrypted session tokens.</li>
            <li><strong>Google Firebase Firestore:</strong> Cloud database storing product catalog specifications, customer orders, and customer accounts under strict role-based access rules.</li>
            <li><strong>Google Firebase Cloud Storage:</strong> Stores product datasheets, catalog imagery, and optional payment deposit receipts.</li>
            <li><strong>Logistics Partners:</strong> Delivery details (name, phone, address) are shared with verified couriers (such as TCS or local cargo networks) solely for parcel delivery.</li>
          </ul>
        </section>

        <section style="margin-bottom: 2rem;">
          <h2 style="font-size: 1.35rem; font-weight: 700; color: #ffffff; margin-bottom: 0.75rem;">3. How We Use Collected Data</h2>
          <p>Personal data is used exclusively to fulfill customer orders, coordinate delivery or self-pickup from Gauge House, maintain account order histories, communicate shipping tracking, and satisfy commercial accounting obligations. We do not sell, rent, or trade personal data to third parties.</p>
        </section>

        <section style="margin-bottom: 2rem;">
          <h2 style="font-size: 1.35rem; font-weight: 700; color: #ffffff; margin-bottom: 0.75rem;">4. Data Security & Storage</h2>
          <p>All communication is encrypted in transit using industry-standard TLS/SSL (HTTPS). Firestore and Firebase Storage utilize server-side AES-256 encryption at rest. Customer order records are restricted so that each customer can access only their own orders.</p>
        </section>

        <section style="margin-bottom: 2rem;">
          <h2 style="font-size: 1.35rem; font-weight: 700; color: #ffffff; margin-bottom: 0.75rem;">5. Account & Data Deletion Requests</h2>
          <p style="margin-bottom: 0.5rem;">In accordance with Google Play Developer policies, users have full rights to delete their account and associated personal data:</p>
          <ul style="color: #a3a3a3; font-size: 0.875rem; line-height: 1.8; padding-left: 1.25rem;">
            <li><strong>In-App Deletion:</strong> Log into your account &gt; Customer Account &gt; Profile & Settings &gt; Click &ldquo;Delete Account&rdquo;.</li>
            <li><strong>Email Request:</strong> Send an email to <a href="mailto:gaugehouse1998@gmail.com" style="color: #ea580c;">gaugehouse1998@gmail.com</a> with the subject line &ldquo;Account / Data Deletion Request&rdquo; including your registered email and phone number. Requests are processed within 30 days.</li>
          </ul>
        </section>

        <section style="margin-bottom: 2rem;">
          <h2 style="font-size: 1.35rem; font-weight: 700; color: #ffffff; margin-bottom: 0.75rem;">6. Children's Privacy</h2>
          <p>Our application is intended for industrial professionals, engineers, and businesses (18+). We do not knowingly collect personal information from children under 13.</p>
        </section>

        <section style="margin-bottom: 2rem;">
          <h2 style="font-size: 1.35rem; font-weight: 700; color: #ffffff; margin-bottom: 0.75rem;">7. Contact Information</h2>
          <p>For any privacy inquiries or data requests, contact us at:</p>
          <p style="color: #e5e5e5; margin-top: 0.5rem;">
            <strong>Gauge House</strong><br>
            Email: <a href="mailto:gaugehouse1998@gmail.com" style="color: #ea580c;">gaugehouse1998@gmail.com</a><br>
            Phone / WhatsApp: <a href="tel:03354499186" style="color: #ea580c;">0335-4499186</a><br>
            Pakistan
          </p>
        </section>
      </article>

      <div style="background-color: #171717; padding: 2rem; border-radius: 0.75rem; border: 1px solid #262626; text-align: center; margin-top: 2.5rem;">
        <a href="${BASE_PATH}/" style="background-color: #ea580c; color: #ffffff; padding: 0.75rem 1.5rem; border-radius: 0.375rem; text-decoration: none; font-weight: 700; font-size: 0.875rem;">Return to Homepage</a>
      </div>
    </main>
    ${buildFooterHtml()}`;

  const privacyHtml = generateHtmlPage({
    title: 'Privacy Policy | Gauge House Pakistan',
    description: 'Privacy Policy for Gauge House industrial equipment application and web portal. Learn how personal data, customer accounts, and order records are protected.',
    canonicalUrl: privacyCanonical,
    schemas: [organizationSchema],
    bodyContent: privacyBody,
    assetTags,
  });

  const privacyDir = path.join(distDir, 'privacy-policy');
  ensureDir(privacyDir);
  fs.writeFileSync(path.join(privacyDir, 'index.html'), privacyHtml, 'utf-8');


  // 9. OFFICIAL SOCIAL CHANNELS PAGE
  const socialsCanonical = `${BASE_URL}/socials/`;
  sitemapUrls.push({
    loc: socialsCanonical,
    lastmod: buildDate,
    changefreq: 'weekly',
    priority: '0.75',
  });

  const officialSocialLinks = [
    { name: 'Instagram', handle: '@gaugehouse', url: 'https://www.instagram.com/gaugehouse/', description: 'Product highlights, updates and Gauge House news.' },
    { name: 'X', handle: '@gaugehouselahor', url: 'https://x.com/gaugehouselahor', description: 'Company updates and conversations from Gauge House.' },
    { name: 'YouTube', handle: '@moizkijourney', url: 'https://www.youtube.com/@moizkijourney', description: 'Videos, explainers and updates from our channel.' },
    { name: 'Reddit', handle: 'u/Gaugehouse1998', url: 'https://www.reddit.com/user/Gaugehouse1998/', description: 'Join the discussion and follow our posts.' },
    { name: 'Google Business Profile', handle: 'Gauge House', url: VERIFIED_ORG.googleBusiness, description: 'Find our business profile, location and reviews.' },
    { name: 'WhatsApp', handle: '+92 335 4499186', url: 'https://wa.me/923354499186', description: 'Contact our team directly for product inquiries.' },
  ];

  const socialCardsHtml = officialSocialLinks.map((profile) => `
    <a href="${profile.url}" target="_blank" rel="noopener noreferrer" style="display: block; padding: 1.25rem; border: 1px solid #404040; border-radius: 1rem; background: #171717; color: #fff; text-decoration: none;">
      <span style="display: inline-block; color: #fb923c; font-size: 0.7rem; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase;">Official Channel</span>
      <h2 style="margin: 0.65rem 0 0.2rem; font-size: 1.15rem; font-weight: 800; color: #fff;">${escapeHtml(profile.name)}</h2>
      <p style="margin: 0 0 0.55rem; color: #fb923c; font-size: 0.82rem; font-weight: 700;">${escapeHtml(profile.handle)}</p>
      <p style="margin: 0; color: #a3a3a3; font-size: 0.82rem; line-height: 1.6;">${escapeHtml(profile.description)}</p>
    </a>`).join('');

  const appDownloadUrl = APP_DOWNLOAD_URL;
  const socialsBody = `
    ${buildHeaderHtml('socials')}
    <main style="max-width: 1200px; margin: 0 auto; padding: 2.5rem 1.25rem;">
      <nav aria-label="Breadcrumb" style="font-size: 0.8125rem; color: #a3a3a3; margin-bottom: 1.5rem;">
        <a href="${BASE_PATH}/" style="color: #a3a3a3; text-decoration: none;">Home</a> /
        <span style="color: #ffffff;">Connect With Us</span>
      </nav>
      <section style="margin-bottom: 2.5rem;">
        <p style="color: #fb923c; font-size: 0.75rem; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase;">Official Gauge House Channels</p>
        <h1 style="font-size: clamp(2rem, 5vw, 3rem); font-weight: 900; color: #ffffff; margin: 0.75rem 0; line-height: 1.15;">Connect with Gauge House.</h1>
        <p style="max-width: 760px; color: #a3a3a3; line-height: 1.75;">Follow our official channels for industrial product updates, practical information, videos and company news. Our Android app is the quickest way to explore products and place orders.</p>
      </section>
      <section style="margin-bottom: 3rem; padding: 1.75rem; border-radius: 1.25rem; background: linear-gradient(135deg, #262626, #171717); border: 1px solid #9a3412;">
        <span style="display: inline-block; padding: 0.4rem 0.7rem; border-radius: 999px; background: #ea580c; color: #fff; font-size: 0.68rem; font-weight: 900; letter-spacing: 0.12em; text-transform: uppercase;">Official Android App</span>
        <h2 style="font-size: 1.75rem; font-weight: 900; color: #fff; margin: 1rem 0 0.6rem;">Shop and manage orders in our app.</h2>
        <p style="max-width: 760px; color: #d4d4d4; line-height: 1.7;">Browse pressure gauges, temperature instruments and other industrial products. View product details, manage your cart and place orders through the official Gauge House Android app.</p>
        <a href="${appDownloadUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; margin-top: 1rem; padding: 0.85rem 1.3rem; border-radius: 0.65rem; background: #ea580c; color: #fff; text-decoration: none; font-size: 0.9rem; font-weight: 800;">Install on Google Play ↗</a>
      </section>
      <section>
        <h2 style="font-size: 1.5rem; font-weight: 800; color: #fff; margin-bottom: 1.25rem;">Our Official Channels</h2>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 1rem;">
          ${socialCardsHtml}
        </div>
      </section>
      <section style="margin-top: 2.5rem; padding: 1.5rem; border: 1px solid #404040; border-radius: 1rem; background: #171717;">
        <h2 style="font-size: 1.15rem; font-weight: 800; color: #fff; margin: 0 0 0.5rem;">Need help choosing an instrument?</h2>
        <p style="color: #a3a3a3; line-height: 1.65;">Contact Gauge House for product information, quotations and procurement inquiries.</p>
        <p style="margin-top: 0.75rem; font-size: 0.9rem;">
          <a href="https://wa.me/923354499186" style="color: #fb923c;">WhatsApp</a>
          <span style="color: #737373;"> · </span>
          <a href="mailto:${VERIFIED_ORG.email}" style="color: #fb923c;">Email Gauge House</a>
        </p>
      </section>
    </main>
    ${buildFooterHtml()}`;

  const socialsHtml = generateHtmlPage({
    title: 'Connect With Gauge House | Official Social Media & Android App',
    description: 'Official Gauge House Android app, Instagram, X, YouTube, Reddit, Google Business Profile and WhatsApp contact links.',
    canonicalUrl: socialsCanonical,
    schemas: [
      organizationSchema,
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Connect With Gauge House',
        url: socialsCanonical,
        description: 'Official Gauge House app and social channel links.',
      },
    ],
    bodyContent: socialsBody,
    assetTags,
  });

  const socialsDir = path.join(distDir, 'socials');
  ensureDir(socialsDir);
  fs.writeFileSync(path.join(socialsDir, 'index.html'), socialsHtml, 'utf-8');


  // 9a. INDUSTRIAL INSTRUMENT TOOLS LANDING PAGE
  const toolsCanonical = `${BASE_URL}/industrial-tools/`;
  sitemapUrls.push({
    loc: toolsCanonical,
    lastmod: buildDate,
    changefreq: 'monthly',
    priority: '0.8',
  });
  const toolsDescription = 'Free pressure unit converter, catalogue instrument finder and preliminary specification matching tools from Gauge House Pakistan.';
  const toolsBody = `
    ${buildHeaderHtml('tools')}
    <main style="max-width: 1100px; margin: 0 auto; padding: 2.5rem 1.25rem;">
      <nav aria-label="Breadcrumb" style="font-size: 0.8125rem; color: #a3a3a3; margin-bottom: 1.5rem;">
        <a href="${BASE_PATH}/" style="color: #a3a3a3; text-decoration: none;">Home</a> /
        <span style="color: #ffffff;">Industrial Instrument Tools</span>
      </nav>
      <section style="padding: clamp(1.5rem, 5vw, 3rem); border-radius: 1.25rem; background: linear-gradient(135deg, #172b46, #0a0a0a); border: 1px solid #34445b;">
        <p style="color: #fdba74; font-size: 0.75rem; font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase;">Engineering Toolkit</p>
        <h1 style="font-size: clamp(2rem, 5vw, 3rem); font-weight: 900; color: #fff; margin: 0.75rem 0 1rem;">Industrial Instrument Tools</h1>
        <p style="max-width: 800px; color: #e5e7eb; line-height: 1.8;">Use our pressure unit converter, explore published instruments by their listed range and dial size, and create a preliminary shortlist using catalogue description terms.</p>
        <a href="#root" style="display: inline-block; margin-top: 1.25rem; padding: 0.85rem 1.2rem; border-radius: 0.65rem; background: #f28c28; color: #172b46; text-decoration: none; font-weight: 900;">Open interactive tools</a>
      </section>
      <section style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1rem; margin-top: 1.5rem;">
        <article style="padding: 1.25rem; border: 1px solid #404040; border-radius: 1rem; background: #171717;">
          <h2 style="color: #fff; font-size: 1.15rem; font-weight: 800;">Pressure Unit Converter</h2>
          <p style="color: #a3a3a3; line-height: 1.7;">Convert between bar, PSI, kPa, MPa, kg/cm² and inches of water column using reference conversion factors.</p>
        </article>
        <article style="padding: 1.25rem; border: 1px solid #404040; border-radius: 1rem; background: #171717;">
          <h2 style="color: #fff; font-size: 1.15rem; font-weight: 800;">Instrument Selection Assistant</h2>
          <p style="color: #a3a3a3; line-height: 1.7;">Filter the current published Gauge House catalogue by instrument family, pressure range and dial size.</p>
        </article>
        <article style="padding: 1.25rem; border: 1px solid #404040; border-radius: 1rem; background: #171717;">
          <h2 style="color: #fff; font-size: 1.15rem; font-weight: 800;">Preliminary Specification Matching</h2>
          <p style="color: #a3a3a3; line-height: 1.7;">Search catalogue descriptions by process medium, application and material keywords, then request engineering confirmation.</p>
        </article>
      </section>
      <p style="margin-top: 1.5rem; padding: 1rem; border: 1px solid #92400e; border-radius: 0.75rem; background: #451a03; color: #fed7aa; font-size: 0.85rem; line-height: 1.7;"><strong>Engineering notice:</strong> Catalogue keyword matches are not a certified compatibility assessment or engineering approval. Confirm operating pressure, temperature, process medium, wetted materials and applicable standards with Gauge House before selecting an instrument.</p>
      <p style="margin-top: 1.25rem; color: #a3a3a3; line-height: 1.7;">Need assistance? <a href="https://wa.me/923354499186" style="color: #fb923c;">Contact Gauge House on WhatsApp</a> or <a href="mailto:${VERIFIED_ORG.email}" style="color: #fb923c;">email our team</a>.</p>
    </main>
    ${buildFooterHtml()}`;
  const toolsHtml = generateHtmlPage({
    title: 'Industrial Instrument Tools & Pressure Converter | Gauge House',
    description: toolsDescription,
    canonicalUrl: toolsCanonical,
    schemas: [
      organizationSchema,
      { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Industrial Instrument Tools', url: toolsCanonical, description: toolsDescription },
    ],
    bodyContent: toolsBody,
    assetTags,
  });
  const toolsDir = path.join(distDir, 'industrial-tools');
  ensureDir(toolsDir);
  fs.writeFileSync(path.join(toolsDir, 'index.html'), toolsHtml, 'utf-8');

  // 9b. OFFICIAL ANDROID APP LANDING PAGE
  const appCanonical = `${BASE_URL}/android-app/`;
  sitemapUrls.push({
    loc: appCanonical,
    lastmod: buildDate,
    changefreq: 'weekly',
    priority: '0.9',
  });

  const appDescription =
    'Install the official Gauge House Android app to browse industrial gauges, request quotations, place orders and review order updates in Pakistan.';
  const appSchema = {
    '@context': 'https://schema.org',
    '@type': 'MobileApplication',
    name: 'Gauge House',
    operatingSystem: 'Android',
    applicationCategory: 'ShoppingApplication',
    url: appCanonical,
    downloadUrl: APP_DOWNLOAD_URL,
    description: appDescription,
    publisher: {
      '@type': 'Organization',
      name: VERIFIED_ORG.name,
      url: VERIFIED_ORG.url,
    },
  };

  const appBody = `
    ${buildHeaderHtml('app')}
    <main style="max-width: 1000px; margin: 0 auto; padding: 2.5rem 1.25rem;">
      <nav aria-label="Breadcrumb" style="font-size: 0.8125rem; color: #a3a3a3; margin-bottom: 1.5rem;">
        <a href="${BASE_PATH}/" style="color: #a3a3a3; text-decoration: none;">Home</a> /
        <span style="color: #ffffff;">Android App</span>
      </nav>
      <section style="background: linear-gradient(135deg, #172b46, #0a0a0a); border: 1px solid #34445b; border-radius: 1.25rem; padding: clamp(1.5rem, 5vw, 3rem); margin-bottom: 2rem;">
        <p style="color: #fdba74; font-size: 0.75rem; font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase;">Official Gauge House App</p>
        <h1 style="font-size: clamp(2rem, 5vw, 3rem); font-weight: 900; color: #ffffff; line-height: 1.15; margin: 0.75rem 0 1rem;">Industrial Gauges and Orders on Android</h1>
        <p style="color: #e5e7eb; font-size: 1rem; line-height: 1.8; max-width: 760px;">Use the Gauge House Android app to browse the live catalogue of industrial measurement instruments, review product information, request quotations and manage orders from your phone.</p>
        <a href="${APP_DOWNLOAD_URL}" target="_blank" rel="noopener noreferrer" style="display: inline-block; margin-top: 1.25rem; padding: 0.9rem 1.4rem; border-radius: 0.65rem; background: #f28c28; color: #172b46; text-decoration: none; font-weight: 900;">Install Gauge House on Google Play</a>
      </section>
      <section style="background: #171717; border: 1px solid #262626; border-radius: 1rem; padding: 1.5rem; margin-bottom: 2rem;">
        <h2 style="font-size: 1.4rem; color: #ffffff; font-weight: 800; margin: 0 0 1rem;">What you can do in the app</h2>
        <ul style="color: #d4d4d4; line-height: 1.9; padding-left: 1.25rem; margin: 0;">
          <li>Browse the live catalogue of pressure gauges, WIKA instruments, Magnehelic and differential pressure gauges, temperature gauges, electric-contact gauges and listed accessories.</li>
          <li>Search products and explore categories, product information and available specifications.</li>
          <li>Add products to your cart and place orders using a customer account.</li>
          <li>Submit quotation requests and review available quotation and order history.</li>
          <li>Check order status and available payment and delivery information.</li>
          <li>Access supported GST and non-GST billing and PDF quotations or invoices.</li>
        </ul>
      </section>
      <section style="border: 1px solid #262626; border-radius: 1rem; padding: 1.5rem; background: #0a0a0a;">
        <h2 style="font-size: 1.25rem; color: #ffffff; font-weight: 800; margin: 0 0 0.5rem;">Gauge House — Lahore, Pakistan</h2>
        <p style="color: #a3a3a3; line-height: 1.7; margin: 0;">The app connects to the live Gauge House catalogue. Product availability, specifications, prices, payment methods and delivery options may change as the catalogue is updated. For assistance, email <a href="mailto:${VERIFIED_ORG.email}" style="color: #fb923c;">${VERIFIED_ORG.email}</a>.</p>
        <a href="${APP_DOWNLOAD_URL}" target="_blank" rel="noopener noreferrer" style="display: inline-block; margin-top: 1rem; color: #fb923c; font-weight: 800;">Open Gauge House on Google Play ↗</a>
      </section>
    </main>
    ${buildFooterHtml()}`;

  const appHtml = generateHtmlPage({
    title: 'Gauge House Android App | Industrial Instruments Pakistan',
    description: appDescription,
    canonicalUrl: appCanonical,
    schemas: [organizationSchema, appSchema],
    bodyContent: appBody,
    assetTags,
  });
  const appDir = path.join(distDir, 'android-app');
  ensureDir(appDir);
  fs.writeFileSync(path.join(appDir, 'index.html'), appHtml, 'utf-8');

  // 10. 404 NOT FOUND PAGE (GitHub Pages standard)
  const notFoundBody = `
    ${buildHeaderHtml()}
    <main style="min-height: 60vh; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 3rem 1.25rem; text-align: center;">
      <div style="max-width: 500px; background-color: #171717; padding: 2.5rem; border-radius: 1rem; border: 1px solid #262626;">
        <span style="font-size: 3rem; font-weight: 900; color: #ea580c; font-family: monospace;">404</span>
        <h1 style="font-size: 1.5rem; font-weight: 800; color: #ffffff; margin: 0.5rem 0 1rem;">Page Not Found</h1>
        <p style="color: #a3a3a3; font-size: 0.875rem; line-height: 1.6; margin-bottom: 1.5rem;">
          The requested product, category, or engineering guide does not exist or has been relocated.
        </p>
        <div style="display: flex; gap: 0.75rem; justify-content: center; flex-wrap: wrap;">
          <a href="${BASE_PATH}/catalog/" style="background-color: #ea580c; color: #ffffff; padding: 0.625rem 1.25rem; border-radius: 0.375rem; text-decoration: none; font-size: 0.875rem; font-weight: 700;">Browse Catalog</a>
          <a href="${BASE_PATH}/" style="background-color: #262626; color: #ffffff; padding: 0.625rem 1.25rem; border-radius: 0.375rem; text-decoration: none; font-size: 0.875rem; font-weight: 700;">Back to Homepage</a>
        </div>
      </div>
    </main>
    ${buildFooterHtml()}`;

  const notFoundHtml = generateHtmlPage({
    title: '404 — Page Not Found | Gauge House',
    description: 'The requested page could not be found on Gauge House. Browse our industrial catalog for pressure gauges, vacuum gauges, and instrumentation.',
    canonicalUrl: `${BASE_URL}/404.html`,
    schemas: [organizationSchema],
    bodyContent: notFoundBody,
    assetTags,
  });

  fs.writeFileSync(path.join(distDir, '404.html'), notFoundHtml, 'utf-8');

  // 9. SITEMAP.XML
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls
  .map(
    (item) => `  <url>
    <loc>${item.loc}</loc>
    <lastmod>${item.lastmod}</lastmod>
    <changefreq>${item.changefreq}</changefreq>
    <priority>${item.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

  fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf-8');
  // Also keep in public for source control
  const publicDir = path.resolve(__dirname, '..', 'public');
  fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml, 'utf-8');

  // 10. ROBOTS.TXT
  const robotsTxt = `User-agent: *
Allow: /
Allow: /catalog
Allow: /category/
Allow: /product/
Allow: /guides/
Allow: /industrial-tools/
Allow: /blog/
Allow: /socials/
Allow: /assets/
Allow: /gauge-house-webapp/
Allow: /gauge-house-webapp/catalog
Allow: /gauge-house-webapp/category/
Allow: /gauge-house-webapp/product/
Allow: /gauge-house-webapp/guides/
Allow: /gauge-house-webapp/industrial-tools/
Allow: /gauge-house-webapp/blog/
Allow: /gauge-house-webapp/socials/
Allow: /gauge-house-webapp/assets/
Disallow: /admin/
Disallow: /checkout
Disallow: /cart
Disallow: /account
Disallow: /portal
Disallow: /order-confirmation
Disallow: /gauge-house-webapp/admin/
Disallow: /gauge-house-webapp/checkout
Disallow: /gauge-house-webapp/cart
Disallow: /gauge-house-webapp/account
Disallow: /gauge-house-webapp/portal
Disallow: /gauge-house-webapp/order-confirmation

# Googlebot specific rules
User-agent: Googlebot
Allow: /

User-agent: Googlebot-Image
Allow: /assets/
Allow: /gauge-house-webapp/assets/
Allow: /

# Google AdSense Crawlers (Explicitly Allowed)
User-agent: Mediapartners-Google
Allow: /

User-agent: Google-Display-Ads-Bot
Allow: /

Sitemap: ${BASE_URL}/sitemap.xml
`;

  fs.writeFileSync(path.join(distDir, 'robots.txt'), robotsTxt, 'utf-8');
  fs.writeFileSync(path.join(publicDir, 'robots.txt'), robotsTxt, 'utf-8');

  // 10b. ADS.TXT
  const adsTxt = `google.com, pub-4720077339963302, DIRECT, f08c47fec0942fa0\n`;
  const rootDir = path.resolve(__dirname, '..');
  fs.writeFileSync(path.join(distDir, 'ads.txt'), adsTxt, 'utf-8');
  fs.writeFileSync(path.join(publicDir, 'ads.txt'), adsTxt, 'utf-8');
  fs.writeFileSync(path.join(rootDir, 'ads.txt'), adsTxt, 'utf-8');

  // 10c. APP-ADS.TXT (AdMob Authorized Digital Sellers for Android Apps)
  const appAdsTxt = `google.com, pub-4720077339963302, DIRECT, f08c47fec0942fa0\n`;
  fs.writeFileSync(path.join(distDir, 'app-ads.txt'), appAdsTxt, 'utf-8');
  fs.writeFileSync(path.join(publicDir, 'app-ads.txt'), appAdsTxt, 'utf-8');

  // 11. GITHUB PAGES BRANCH DEPLOYMENT COMPATIBILITY & .nojekyll
  // Ensure .nojekyll exists in dist/ and root to prevent Jekyll from skipping asset files
  fs.writeFileSync(path.join(distDir, '.nojekyll'), '', 'utf-8');
  fs.writeFileSync(path.join(rootDir, '.nojekyll'), '', 'utf-8');

  // Copy compiled dist/assets into root assets/ directory for static asset availability
  const rootAssetsDir = path.join(rootDir, 'assets');
  ensureDir(rootAssetsDir);
  const distAssetsDir = path.join(distDir, 'assets');
  if (fs.existsSync(distAssetsDir)) {
    const files = fs.readdirSync(distAssetsDir);
    for (const file of files) {
      const srcFile = path.join(distAssetsDir, file);
      const destFile = path.join(rootAssetsDir, file);
      if (fs.statSync(srcFile).isFile()) {
        fs.copyFileSync(srcFile, destFile);
      }
    }
  }

  console.log(`Generated ${sitemapUrls.length} static public URLs and synchronized production assets successfully!`);
}

generateAllStaticPages().catch((err) => {
  console.error('Failed to generate static pages:', err);
  process.exit(1);
});
