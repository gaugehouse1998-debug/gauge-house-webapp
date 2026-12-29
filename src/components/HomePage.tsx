import React, { useState, useEffect, useMemo } from 'react';
import {
  Gauge,
  ShieldCheck,
  Truck,
  Award,
  ArrowRight,
  Phone,
  MessageSquare,
  ChevronRight,
  Layers,
  MapPin,
  Clock,
  Sparkles,
  BookOpen,
  HelpCircle,
  CheckCircle2
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from './ProductCard';
import { SEOHead } from './SEOHead';
import { SEOLink } from './SEOLink';
import { generateLocalBusinessSchema, generateFAQSchema, getStorefrontCategories, BASE_URL } from '../utils/seo';
import { INDUSTRIAL_GUIDES } from '../data/guidesData';
import { AdsterraBanner } from './AdsterraBanner';
import { ScrollBased3DShowcase } from './ScrollBased3DShowcase';

const SHOWROOM_DIRECTIONS_URL = 'https://www.google.com/maps/dir/?api=1&destination=Al-Makkah+Market-3+Dewan+Street+42%2C+Brandreth+Road%2C+Lahore%2C+Pakistan&destination_place_id=ChIJX2SIHgAbGTkRZL6wjHEqt1A';

interface HomePageProps {
  navigate: (route: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ navigate }) => {
  const { publishedProducts, featuredProducts, activeCategories, activeBanners, settings, formatPrice } = useStore();
  const storefrontCategories = useMemo(() => getStorefrontCategories(activeCategories, publishedProducts), [activeCategories, publishedProducts]);
  const [currentBannerIdx, setCurrentBannerIdx] = useState(0);

  // Link the rendered storefront to search-focused landing pages only when
  // the matching product family exists in the current published catalogue.
  const searchLandingPages = useMemo(() => {
    const definitions = [
      {
        slug: 'pressure-gauge-supplier-pakistan',
        title: 'Industrial Pressure Gauges',
        description: 'Browse listed pressure gauge models and review the selection details for your process.',
        pattern: /pressure\s*gau?ge/i,
      },
      {
        slug: 'wika-pressure-gauges-pakistan',
        title: 'WIKA Pressure Gauges',
        description: 'Explore WIKA-branded pressure gauge models currently listed by Gauge House.',
        pattern: /wika/i,
      },
      {
        slug: 'magnehelic-gauges-pakistan',
        title: 'Magnehelic & Differential Pressure Gauges',
        description: 'Find listed differential-pressure models and check their scale and application requirements.',
        pattern: /magnehelic|megnahelic|differential\s*pressure/i,
      },
      {
        slug: 'industrial-gauge-accessories-pakistan',
        title: 'Gauge Accessories & Fittings',
        description: 'Explore gauge fittings and accessories currently listed in the catalogue.',
        pattern: /accessor|fitting|needle\s*valve|syphon|siphon|snubber|gauge\s*cock|connector/i,
      },
    ];

    const publishedCatalog = publishedProducts.filter(
      (product) => product.published !== false && product.isSample !== true,
    );

    return definitions.filter((definition) =>
      publishedCatalog.some((product) => {
        const searchable = [
          product.title,
          product.category,
          product.brand,
          product.slug,
          product.sku,
          ...(product.tags || []),
        ].filter(Boolean).join(' ');
        return definition.pattern.test(searchable);
      }),
    );
  }, [publishedProducts]);

  // Auto-advance banner every 6 seconds if multiple banners exist
  useEffect(() => {
    if (activeBanners.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentBannerIdx((prev) => (prev + 1) % activeBanners.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [activeBanners.length]);

  const activeBanner = activeBanners[currentBannerIdx];

  // Keep the cinematic showcase focused on the two requested real catalogue products.
  const showcaseProducts = useMemo(() => {
    const candidates = [...featuredProducts, ...publishedProducts].filter(
      (product, index, all) =>
        all.findIndex((item) => item.id === product.id) === index &&
        product.published !== false &&
        product.isSample !== true &&
        Boolean(product.images?.[0]),
    );

    const isMagnehelic = (product: (typeof candidates)[number]) => {
      const searchable = [
        product.title,
        product.category,
        product.brand,
        product.slug,
        product.sku,
        ...(product.tags || []),
      ].join(' ').toLowerCase().replace(/\s+/g, '');
      return searchable.includes('magnehelic') || searchable.includes('megnahelic');
    };

    const fourInchPattern = /(?:\\b4\s*-?\s*(?:inches?|in\\.?)\\b|\\b4\s*["″]|\\b100\s*mm\\b)/i;
    const isDialDimension = (key: string) => /dial|face|bezel|diameter/i.test(key) || /^size$/i.test(key);

    const isFourInchDial = (product: (typeof candidates)[number]) => {
      const specificationMatch = Object.entries(product.specifications || {}).some(
        ([key, value]) => isDialDimension(key) && fourInchPattern.test(String(value)),
      );
      const dimensionMatch = (product.variantDimensions || []).some(
        (dimension) =>
          isDialDimension(dimension.name) &&
          dimension.options.some((option) => fourInchPattern.test(option)),
      );
      const variantMatch = (product.variants || []).some(
        (variant) =>
          variant.enabled &&
          Object.entries(variant.attributes || {}).some(
            ([key, value]) => isDialDimension(key) && fourInchPattern.test(value),
          ),
      );
      const titleMatch = fourInchPattern.test(product.title || '');
      return specificationMatch || dimensionMatch || variantMatch || titleMatch;
    };

    const fourInchProduct = candidates.find(
      (product) => !isMagnehelic(product) && isFourInchDial(product),
    );
    const magnehelicProduct = candidates.find(isMagnehelic);

    const fourInchVariant = fourInchProduct?.variants?.find(
      (variant) =>
        variant.enabled &&
        Object.entries(variant.attributes || {}).some(
          ([key, value]) => isDialDimension(key) && fourInchPattern.test(value),
        ),
    );

    // Keep only the 4-inch dial in the 3D homepage showcase.
    // Magnehelic remains available in the normal product catalogue and its product page.
    const selected = fourInchProduct
      ? [
          {
            ...fourInchProduct,
            images: [
              fourInchVariant?.image || fourInchProduct.images[0],
              ...fourInchProduct.images.slice(1),
            ],
          },
        ]
      : [];

    return selected;
  }, [featuredProducts, publishedProducts]);

  const handleWhatsApp = () => {
    const phone = settings.whatsappNumber?.replace(/[^0-9]/g, '') || '923354499186';
    const text = encodeURIComponent('Hello Gauge House, I would like to request an industrial quote for pressure gauges and industrial instruments.');
    window.open(`https://wa.me/${phone}?text=${text}`, '_blank');
  };

  const homeFaqs = useMemo(() => [
    {
      question: 'Where is Gauge House located in Pakistan?',
      answer: 'Gauge House is centrally located in Pakistan’s premier industrial market at Al-Makkah Market-3, Dewan Street #42, Brandreth Road, Lahore. We provide direct showroom collection and nationwide courier dispatch.',
    },
    {
      question: 'Do you deliver pressure gauges and instrumentation across Pakistan?',
      answer: 'Yes, Gauge House delivers industrial instruments nationwide including Karachi, Lahore, Faisalabad, Islamabad, Rawalpindi, Multan, Gujranwala, Sialkot, and Peshawar via TCS express courier and heavy freight cargo.',
    },
    {
      question: 'What types of pressure and temperature gauges do you supply?',
      answer: 'The live catalogue includes industrial pressure gauges, WIKA models, Magnehelic and differential-pressure gauges, bimetallic temperature gauges, electric-contact gauges and related accessories. Check each product listing for its current range, dial size, connection and material.',
    },
    {
      question: 'Can corporate clients get NTN tax invoices and calibration support?',
      answer: 'Yes, Gauge House issues formal computer-generated NTN tax proforma invoices, sales tax invoices, and coordinates manufacturer calibration testing for corporate and industrial EPC clients.',
    },
  ], []);

  const websiteSchema = useMemo(() => ({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Gauge House',
    url: BASE_URL,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${BASE_URL}/#/catalog?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  }), []);

  const localBusinessSchema = useMemo(() => generateLocalBusinessSchema(), []);
  const faqSchema = useMemo(() => generateFAQSchema(homeFaqs), [homeFaqs]);

  const homeSchemas = useMemo(() => [websiteSchema, localBusinessSchema, faqSchema], [websiteSchema, localBusinessSchema, faqSchema]);

  return (
    <div className="bg-neutral-50 min-h-screen">
      <SEOHead
        title="Pressure Gauges & WIKA Instruments Pakistan | Gauge House"
        description="Gauge House, Lahore supplies pressure gauges, WIKA, Magnehelic differential gauges, temperature gauges and listed accessories across Pakistan."
        canonicalPath="/"
        jsonLd={homeSchemas}
      />

      {/* Focused, scroll-driven 4-inch instrument showcase */}
      <ScrollBased3DShowcase
        products={showcaseProducts}
        navigate={navigate}
        formatPrice={formatPrice}
      />

      {/* ========================================================= */}
      {/* 1. HERO SECTION */}
      {/* ========================================================= */}
      <section className="relative bg-neutral-950 text-white overflow-hidden">
        {/* Background gradient & industrial subtle grid texture */}
        <div className="absolute inset-0 bg-[radial-gradient(#ea580c_1px,transparent_1px)] [background-size:24px_24px] opacity-10" />
        <div className="absolute top-0 right-0 w-96 h-96 bg-orange-600/15 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Content (7 cols) */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-orange-400 text-xs font-semibold uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4 text-orange-500" />
                <span>Pakistan's Trusted Industrial Instrumentation Source Since 1998</span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-tight">
                {activeBanner?.title || (
                  <>
                    Precision You Can Trust. <span className="text-orange-500">Industrial Gauges</span> & Automation.
                  </>
                )}
              </h1>

              <p className="text-sm sm:text-base text-neutral-300 max-w-xl leading-relaxed">
                {activeBanner?.subtitle ||
                  'Explore listed pressure gauges, WIKA instruments, Magnehelic differential pressure gauges, temperature gauges, electrical contact gauges and industrial accessories from Gauge House, Lahore.'}
              </p>

              {/* Action CTAs */}
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <SEOLink
                  to="/catalog"
                  navigate={navigate}
                  className="px-6 py-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm flex items-center gap-2 shadow-lg shadow-orange-600/25 transition-all cursor-pointer"
                >
                  <span>{activeBanner?.ctaText || 'Explore Full Catalog'}</span>
                  <ArrowRight className="w-4 h-4" />
                </SEOLink>

                <button
                  onClick={handleWhatsApp}
                  className="px-6 py-3.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 font-bold text-sm flex items-center gap-2 transition-all cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4 text-emerald-400" />
                  <span>Request Instant Quote</span>
                </button>
              </div>

              {/* Quick Trust Highlights */}
              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-neutral-800/80 text-xs">
                <div>
                  <span className="font-extrabold text-orange-400 text-base sm:text-lg block">25+ Years</span>
                  <span className="text-neutral-400">Industry Experience</span>
                </div>
                <div>
                  <span className="font-extrabold text-white text-base sm:text-lg block">Specification Support</span>
                  <span className="text-neutral-400">Product Selection Guidance</span>
                </div>
                <div>
                  <span className="font-extrabold text-orange-400 text-base sm:text-lg block">Ready Stock</span>
                  <span className="text-neutral-400">Nationwide Dispatch</span>
                </div>
              </div>
            </div>

            {/* Right: Featured Hero Visual (5 cols) */}
            <div className="lg:col-span-5 relative">
              <div className="relative aspect-4/3 sm:aspect-square rounded-2xl overflow-hidden border border-neutral-800 bg-neutral-900 shadow-2xl">
                <img
                  src={
                    activeBanner?.imageUrl ||
                    activeBanner?.image ||
                    'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1000&q=80'
                  }
                  alt="Industrial Gauge House"
                  className="w-full h-full object-cover object-center"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-transparent to-transparent opacity-80" />

                <div className="absolute bottom-6 left-6 right-6 p-4 rounded-xl bg-neutral-900/90 backdrop-blur-md border border-neutral-800 text-white">
                  <span className="text-[10px] font-mono text-orange-400 uppercase tracking-widest block font-bold">
                    Official Showroom
                  </span>
                  <p className="text-xs font-semibold text-neutral-200 mt-0.5">
                    Al-Makkah Market-3, Dewan Street #42, Brandreth Road, Lahore
                  </p>
                </div>
              </div>

              {/* Carousel Indicators if multiple banners */}
              {activeBanners.length > 1 && (
                <div className="flex justify-center gap-2 mt-4">
                  {activeBanners.map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => setCurrentBannerIdx(idx)}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        currentBannerIdx === idx ? 'w-8 bg-orange-500' : 'w-2 bg-neutral-700'
                      }`}
                      aria-label={`Slide ${idx + 1}`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>


      {searchLandingPages.length > 0 && (
        <section className="py-10 bg-neutral-950 text-white border-t border-neutral-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl mb-6">
              <span className="text-xs font-bold uppercase tracking-wider text-orange-400">Find the right instrument family</span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">Industrial Gauges & Instrumentation in Pakistan</h2>
              <p className="text-sm text-neutral-300 mt-2 leading-relaxed">Browse current product-family listings, review selection considerations and send your specification for a quotation.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {searchLandingPages.map((page) => (
                <SEOLink
                  key={page.slug}
                  to={`/${page.slug}`}
                  navigate={navigate}
                  className="block rounded-xl border border-neutral-700 bg-neutral-900 hover:border-orange-500 hover:bg-neutral-800 transition-colors p-5"
                >
                  <h3 className="font-bold text-sm text-orange-300 mb-2">{page.title}</h3>
                  <p className="text-xs text-neutral-300 leading-relaxed">{page.description}</p>
                  <span className="inline-block mt-4 text-xs font-bold text-white">Explore listings →</span>
                </SEOLink>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ========================================================= */}
      {/* 2. VALUE PROPOSITIONS / WHY GAUGE HOUSE */}
      {/* ========================================================= */}
      <section id="why-gauge-house" className="py-12 bg-white border-b border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="p-5 rounded-xl bg-neutral-50 border border-neutral-200/80 flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-neutral-900 mb-1">Quality Products</h3>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Precision-engineered gauges tested for accuracy, repeatability, and harsh industrial environments.
                </p>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-neutral-50 border border-neutral-200/80 flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-neutral-900 mb-1">Industrial Expertise</h3>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Decades of specialized technical experience assisting Pakistan's chemical, sugar, textile & power plants.
                </p>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-neutral-50 border border-neutral-200/80 flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                <Truck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-neutral-900 mb-1">Reliable Supply</h3>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Massive ready inventory in Lahore for same-day dispatch via reputable cargo and courier networks.
                </p>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-neutral-50 border border-neutral-200/80 flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                <Gauge className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-neutral-900 mb-1">Import & Export</h3>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Direct international imports of top European and Asian industrial instrumentation brands.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 3. FEATURED CATEGORIES SECTION */}
      {/* ========================================================= */}
      <section className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-orange-600 block mb-1">
                Industrial Catalog
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                Product Categories
              </h2>
            </div>
            <SEOLink
              to="/catalog"
              navigate={navigate}
              className="text-xs sm:text-sm font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 transition-colors"
            >
              <span>View All Categories</span>
              <ChevronRight className="w-4 h-4" />
            </SEOLink>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {storefrontCategories.map((cat) => (
              <SEOLink
                key={cat.id}
                to={`/category/${cat.slug}`}
                navigate={navigate}
                className="group relative bg-white rounded-2xl border border-neutral-200 overflow-hidden shadow-xs hover:shadow-lg hover:border-orange-500 transition-all cursor-pointer flex flex-col justify-between block"
              >
                <div className="aspect-4/3 w-full bg-neutral-100 overflow-hidden relative">
                  <img
                    src={cat.image || 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80'}
                    alt={`${cat.name} - Industrial Gauges Pakistan`}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-neutral-950/70 via-transparent to-transparent" />
                </div>

                <div className="p-4 bg-white flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-sm text-neutral-900 group-hover:text-orange-600 transition-colors">
                      {cat.name}
                    </h3>
                    <p className="text-[11px] text-neutral-500 line-clamp-1 mt-0.5">
                      {cat.description || 'Industrial measurement instruments'}
                    </p>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-neutral-50 group-hover:bg-orange-600 group-hover:text-white flex items-center justify-center text-neutral-400 transition-colors shrink-0">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </div>
              </SEOLink>
            ))}
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 4. FEATURED PRODUCTS SECTION */}
      {/* ========================================================= */}
      {featuredProducts.length > 0 && (
        <section className="py-16 bg-white border-y border-neutral-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-orange-600 block mb-1">
                  High Demand Instruments
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                  Featured Products
                </h2>
              </div>
              <SEOLink
                to="/catalog"
                navigate={navigate}
                className="text-xs sm:text-sm font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 transition-colors"
              >
                <span>Browse Full Catalog</span>
                <ChevronRight className="w-4 h-4" />
              </SEOLink>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
              {featuredProducts.slice(0, 8).map((p, index) => (
                <React.Fragment key={p.id}>
                  <ProductCard product={p} onNavigate={navigate} />
                  {index === 3 && featuredProducts.length > 4 && (
                    <AdsterraBanner className="col-span-2 md:col-span-3 lg:col-span-4 my-2" />
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ========================================================= */}
      {/* 5. TECHNICAL ENGINEERING GUIDES SECTION (SEO & TOPICAL AUTHORITY) */}
      {/* ========================================================= */}
      <section className="py-16 bg-neutral-50 border-b border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-600 mb-1">
                <BookOpen className="w-4 h-4" />
                <span>Technical Knowledge & Selection Standards</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                Industrial Instrumentation Engineering Guides
              </h2>
              <p className="text-xs sm:text-sm text-neutral-500 mt-1 max-w-2xl">
                Written by instrumentation specialists at Brandreth Road, Lahore to help plant engineers, maintenance managers, and procurement officers select the right gauges.
              </p>
            </div>
            <SEOLink
              to="/guides"
              navigate={navigate}
              className="text-xs sm:text-sm font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 transition-colors shrink-0"
            >
              <span>Explore All Guides</span>
              <ChevronRight className="w-4 h-4" />
            </SEOLink>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {INDUSTRIAL_GUIDES.map((guide) => (
              <SEOLink
                key={guide.slug}
                to={`/guides/${guide.slug}`}
                navigate={navigate}
                className="group bg-white rounded-2xl border border-neutral-200/90 overflow-hidden hover:border-orange-500 hover:shadow-lg transition-all flex flex-col justify-between block"
              >
                <div className="p-6">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-orange-600 bg-orange-50 px-2.5 py-1 rounded-md">
                      {guide.category}
                    </span>
                    <span className="text-xs text-neutral-400 font-mono">
                      {guide.readTime}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-neutral-900 group-hover:text-orange-600 transition-colors mb-2 leading-snug">
                    {guide.title}
                  </h3>
                  <p className="text-xs text-neutral-600 line-clamp-3 leading-relaxed">
                    {guide.summary}
                  </p>
                </div>

                <div className="px-6 py-3.5 bg-neutral-50/80 border-t border-neutral-100 flex items-center justify-between text-xs font-bold text-neutral-700 group-hover:text-orange-600 transition-colors">
                  <span>Read Engineering Guide</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </SEOLink>
            ))}
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 6. HOME FREQUENTLY ASKED QUESTIONS (SEARCH-INTENT OPTIMIZED) */}
      {/* ========================================================= */}
      <section className="py-16 bg-white border-b border-neutral-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 border border-orange-200 text-orange-700 text-xs font-bold uppercase tracking-wider mb-2">
              <HelpCircle className="w-4 h-4 text-orange-600" />
              <span>Questions & Answers</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-neutral-900">
              Procurement & Supply Frequently Asked Questions
            </h2>
            <p className="text-xs sm:text-sm text-neutral-500 mt-1">
              Common questions about ordering industrial pressure gauges, WIKA instruments, temperature gauges and accessories across Pakistan.
            </p>
          </div>

          <div className="space-y-4">
            {homeFaqs.map((faq, idx) => (
              <div key={idx} className="bg-neutral-50 rounded-2xl p-5 sm:p-6 border border-neutral-200/80">
                <h3 className="text-sm sm:text-base font-bold text-neutral-900 mb-2 flex items-start gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-orange-600 mt-2 shrink-0" />
                  <span>{faq.question}</span>
                </h3>
                <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed pl-4.5">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 7. SHOWROOM & CONTACT / INQUIRY SECTION */}
      {/* ========================================================= */}
      <section id="contact" className="py-16 bg-neutral-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <span className="text-xs font-bold uppercase tracking-wider text-orange-400">
                Lahore Showroom & Supply Hub
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                Visit Our Brandreth Road Showroom or Request Fast Invoicing
              </h2>
              <p className="text-sm text-neutral-300 leading-relaxed">
                Whether you need bulk calibration certificates, specialized flange mountings, or immediate stock delivery for an industrial emergency, our technical engineering team is ready.
              </p>

              <div className="space-y-3 text-xs sm:text-sm text-neutral-300">
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-orange-500 shrink-0 mt-0.5" />
                  <span>{settings.address}</span>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="w-5 h-5 text-orange-500 shrink-0 mt-0.5" />
                  <div className="flex flex-wrap gap-x-4 gap-y-1 font-semibold text-white">
                    {(settings.phones || []).map((ph, i) => (
                      <span key={i}>{ph}</span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Clock className="w-5 h-5 text-neutral-400 shrink-0" />
                  <span>Monday–Thursday & Saturday: 10:30 AM – 7:30 PM · Friday: 10:30 AM – 1:00 PM and 2:00 PM – 7:30 PM · Sunday: Closed</span>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap gap-4">
                <button
                  onClick={handleWhatsApp}
                  className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-lg transition-all cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Chat on WhatsApp</span>
                </button>
                <a
                  href={`tel:${settings.phones?.[0]?.replace(/[^0-9]/g, '') || '03354499186'}`}
                  className="px-6 py-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-all"
                >
                  <Phone className="w-4 h-4 text-orange-400" />
                  <span>Call {settings.phones?.[0] || '0335-4499186'}</span>
                </a>
                <a
                  href={SHOWROOM_DIRECTIONS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-lg transition-all"
                  aria-label="Get Google Maps directions to the Gauge House Lahore showroom"
                >
                  <MapPin className="w-4 h-4" />
                  <span>Get Directions</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>

            {/* Right Card */}
            <div className="lg:col-span-5 bg-neutral-950 p-6 sm:p-8 rounded-2xl border border-neutral-800 space-y-4">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-orange-500" />
                Specialized Bulk & Export Inquiries
              </h3>
              <p className="text-xs text-neutral-400 leading-relaxed">
                We supply government tenders, petrochemical refineries, sugar mills, and industrial EPC contractors with formal proforma invoices, GST/NTN documentation, and standard warranties.
              </p>
              <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800/80 space-y-2 text-xs">
                <p className="text-neutral-400">Official Tender & NTN Inquiries:</p>
                <p className="text-white font-mono font-bold">{settings.emails?.[0] || 'gaugehouse1998@gmail.com'}</p>
                {settings.emails?.[1] && (
                  <p className="text-neutral-400 font-mono">{settings.emails[1]}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
