import React, { useState, useEffect, useRef } from 'react';
import { ShieldAlert } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { CartProvider } from './context/CartContext';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { HomePage } from './components/HomePage';
import { CatalogPage } from './components/CatalogPage';
import { ProductDetailPage } from './components/ProductDetailPage';
import { CartPage } from './components/CartPage';
import { CheckoutPage } from './components/CheckoutPage';
import { QuotationRequestPage } from './components/QuotationRequestPage';
import { OrderConfirmationPage } from './components/OrderConfirmationPage';
import { AccountPage } from './components/AccountPage';
import { SuspendedAccountScreen } from './components/SuspendedAccountScreen';
import { AdminPortal } from './components/admin/AdminPortal';
import { GuidesPage } from './components/GuidesPage';
import { GuideDetailPage } from './components/GuideDetailPage';
import { BlogPage } from './components/BlogPage';
import { SocialLinksPage } from './components/SocialLinksPage';
import { PrivacyPolicyPage } from './components/PrivacyPolicyPage';
import { CustomerPortalPage } from './components/CustomerPortalPage';
import { IndustrialToolsPage } from './components/IndustrialToolsPage';
import { BusinessOperationsPage } from './components/BusinessOperationsPage';
import { INDUSTRIAL_GUIDES } from './data/guidesData';
import { BLOG_POSTS } from './data/blogData';
import { SearchModal } from './components/SearchModal';
import { QuickViewModal } from './components/QuickViewModal';
import { GoogleReviewNudge } from './components/GoogleReviewNudge';
import { Product, Order } from './types';
import { recordWebsitePageView, recordWebsiteLivePresence, seedDefaultCategories, saveStoreSettingsInFirestore } from './services/firestoreService';
import { AnalyticsConsentBanner } from './components/AnalyticsConsentBanner';
import { FloatingCategoryNavigator } from './components/FloatingCategoryNavigator';
import { AppDownloadPopup } from './components/AppDownloadPopup';
import { AdsterraBanner } from './components/AdsterraBanner';
import { AdsterraSideRails } from './components/AdsterraSideRails';
import { trackGa4Event } from './utils/analytics';

const SHIPPING_POLICY_VERSION = 'gh-shipping-policy-v1-2026-12-23';

function MainApp() {
  const { publishedProducts, categories, loading, settings, settingsLoaded } = useStore();
  const { user, isAdmin, loading: authLoading, isSuspended, suspensionLoading, signOut } = useAuth();
  const [analyticsConsent, setAnalyticsConsent] = useState<'unset' | 'accepted' | 'rejected'>(() => {
    try {
      const saved = window.localStorage.getItem('gh_analytics_consent');
      return saved === 'accepted' || saved === 'rejected' ? saved : 'unset';
    } catch {
      return 'unset';
    }
  });
  const analyticsSessionId = useRef('');
  const lastTrackedRoute = useRef('');
  const shippingMigrationStarted = useRef(false);

  // Persist the approved delivery policy once after the administrator's settings load.
  useEffect(() => {
    if (!isAdmin || authLoading || !settingsLoaded || shippingMigrationStarted.current) return;
    if (settings.shippingPolicyVersion === SHIPPING_POLICY_VERSION) return;

    shippingMigrationStarted.current = true;
    saveStoreSettingsInFirestore({
      shippingFlatRate: 650,
      freeShippingThreshold: 0,
      doorToDoorRatePerKg: 650,
      localCargoRatePerKg: 300,
      shippingPolicyVersion: SHIPPING_POLICY_VERSION,
    }).catch((error) => {
      console.error('Gauge House shipping settings migration failed:', error);
    });
  }, [isAdmin, authLoading, settingsLoaded, settings.shippingPolicyVersion]);

  const chooseAnalyticsConsent = (choice: 'accepted' | 'rejected') => {
    try {
      window.localStorage.setItem('gh_analytics_consent', choice);
    } catch {
      // The consent choice remains active for the current app session.
    }
    setAnalyticsConsent(choice);
  };

  // Track clicks to the official Google Play app listing from every storefront page.
  useEffect(() => {
    const handleAppStoreClick = (event: MouseEvent) => {
      const clicked = event.target;
      if (!(clicked instanceof Element)) return;
      const link = clicked.closest('a[href]') as HTMLAnchorElement | null;
      if (!link) return;

      try {
        const url = new URL(link.href, window.location.href);
        if (
          url.hostname === 'play.google.com' &&
          url.pathname === '/store/apps/details' &&
          url.searchParams.get('id') === 'com.gaugehouse.industrial'
        ) {
          trackGa4Event('app_download_click', {
            app_name: 'Gauge House Android',
            app_package: 'com.gaugehouse.industrial',
            link_url: url.href,
            page_location: window.location.href,
          });
        }
      } catch {
        // Ignore malformed external links.
      }
    };

    document.addEventListener('click', handleAppStoreClick, true);
    return () => document.removeEventListener('click', handleAppStoreClick, true);
  }, []);

  const normalizeRoute = (rawRoute: string): string => {
    let route = (rawRoute || '').trim();
    // Strip leading hashes
    route = route.replace(/^#+/, '');
    
    // Ignore pure anchor hashes like why-gauge-house or contact
    if (route === 'why-gauge-house' || route === 'contact') {
      return '/';
    }

    // Dynamically strip GitHub Pages repo path if hosted on *.github.io
    if (typeof window !== 'undefined' && window.location.hostname.includes('github.io')) {
      const segments = window.location.pathname.split('/').filter(Boolean);
      if (segments.length > 0) {
        const repoPrefix = '/' + segments[0];
        if (route.startsWith(repoPrefix + '/')) {
          route = route.slice(repoPrefix.length);
        } else if (route === repoPrefix) {
          route = '/';
        } else if (route.startsWith(segments[0] + '/')) {
          route = '/' + route.slice(segments[0].length + 1);
        } else if (route === segments[0]) {
          route = '/';
        }
      }
    }

    // Strip known hardcoded repo variations
    if (route.startsWith('/gauge-house-webapp/')) {
      route = route.slice('/gauge-house-webapp/'.length - 1);
    } else if (route === '/gauge-house-webapp') {
      route = '/';
    } else if (route.startsWith('gauge-house-webapp/')) {
      route = '/' + route.slice('gauge-house-webapp/'.length);
    } else if (route === 'gauge-house-webapp') {
      route = '/';
    }

    // Strip query params for route matching
    const baseRoute = route.split('?')[0];

    // Ensure single leading slash and clean path
    const finalRoute = '/' + baseRoute.replace(/^\/+|\/+$/g, '');
    return finalRoute || '/';
  };

  // Navigation route state
  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    const hash = window.location.hash;
    if (hash && hash !== '#') {
      return normalizeRoute(hash);
    }
    return normalizeRoute(window.location.pathname || '/');
  });

  // Record consented anonymous page views and maintain live presence with a heartbeat.
  // Presence refreshes every 15 seconds; the CRM hides sessions after 45 seconds without a heartbeat.
  useEffect(() => {
    const isAdminPage = currentRoute === '/admin' || currentRoute.startsWith('/admin/');
    if (analyticsConsent !== 'accepted' || isAdminPage || authLoading) return;

    const safePath = currentRoute.split('?')[0] || '/';
    try {
      if (!analyticsSessionId.current) {
        const storedSession = window.sessionStorage.getItem('gh_analytics_session');
        analyticsSessionId.current = storedSession || window.crypto.randomUUID();
        window.sessionStorage.setItem('gh_analytics_session', analyticsSessionId.current);
      }

      if (lastTrackedRoute.current !== safePath) {
        lastTrackedRoute.current = safePath;
        const now = new Date();
        const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        void recordWebsitePageView({
          id: window.crypto.randomUUID(),
          month,
          sessionId: analyticsSessionId.current,
          pagePath: safePath,
        });
      }
    } catch (error) {
      console.warn('Anonymous analytics could not start in this browser:', error);
      return;
    }

    const sendPresence = () => {
      if (document.visibilityState === 'hidden') return;
      void recordWebsiteLivePresence({
        sessionId: analyticsSessionId.current,
        pagePath: safePath,
      });
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') sendPresence();
    };

    sendPresence();
    const heartbeat = window.setInterval(sendPresence, 15_000);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', sendPresence);

    return () => {
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', sendPresence);
    };
  }, [analyticsConsent, currentRoute, authLoading]);

  // Modals & temporary views state
  const [searchOpen, setSearchOpen] = useState(false);
  const [appDownloadPopupOpen, setAppDownloadPopupOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [lastPlacedOrder, setLastPlacedOrder] = useState<Order | null>(() => {
    try {
      const saved = sessionStorage.getItem('gh_last_order');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Auto-seed default official categories only if admin and Firestore has none yet
  useEffect(() => {
    if (isAdmin && !loading && categories.length === 0) {
      seedDefaultCategories().catch((e) => console.log('Auto-seed check note:', e));
    }
  }, [isAdmin, loading, categories.length]);

  // Sync route on popstate and hashchange
  useEffect(() => {
    const handleLocationChange = () => {
      const hash = window.location.hash;
      const rawRoute = (hash && hash !== '#') ? hash : (window.location.pathname || '/');
      setCurrentRoute(normalizeRoute(rawRoute));
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, []);

  // Global Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const navigate = (route: string) => {
    // Handle anchor links like /#why-gauge-house or #contact
    if (route.startsWith('/#') || route.startsWith('#')) {
      const elementId = route.replace(/^\/?#/, '');
      const el = document.getElementById(elementId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        return;
      }
      // If not on homepage, navigate to homepage first then scroll
      setCurrentRoute('/');
      window.location.hash = '/';
      setTimeout(() => {
        const elDelayed = document.getElementById(elementId);
        if (elDelayed) elDelayed.scrollIntoView({ behavior: 'smooth' });
      }, 100);
      return;
    }

    const cleanRoute = route.startsWith('/') ? route : '/' + route;
    window.location.hash = cleanRoute;
    setCurrentRoute(cleanRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOrderSuccess = (order: Order) => {
    setLastPlacedOrder(order);
    try {
      sessionStorage.setItem('gh_last_order', JSON.stringify(order));
    } catch (e) {
      console.warn('Session save note:', e);
    }
    navigate('/order-confirmation');
  };

  // Full product information is available only after a customer or admin is signed in.
  // Keep the requested route so successful registration/sign-in returns here automatically.
  const renderProductPage = (product: Product, requestedRoute: string) => {
    if (authLoading) {
      return (
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-orange-600 border-t-transparent rounded-full animate-spin" />
        </div>
      );
    }

    if (!user) {
      return (
        <AccountPage
          navigate={navigate}
          returnTo={requestedRoute}
          initialAuthMode="register"
          productAccessPrompt
        />
      );
    }

    return <ProductDetailPage product={product} navigate={navigate} />;
  };

  // Route matching logic
  const renderRouteContent = () => {
    if (user && !isAdmin && suspensionLoading) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-orange-600 border-t-transparent" />
        </div>
      );
    }

    if (user && !isAdmin && isSuspended) {
      return <SuspendedAccountScreen onSignOut={signOut} />;
    }

    // 1. Admin Portal
    if (currentRoute === '/admin' || currentRoute.startsWith('/admin/')) {
      if (user && !isAdmin && !authLoading) {
        return (
          <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center bg-neutral-50 py-16">
            <div className="max-w-md w-full bg-white rounded-3xl border border-neutral-200 p-8 shadow-xs">
              <div className="w-16 h-16 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-black text-neutral-900 mb-2">Access Denied</h2>
              <p className="text-neutral-600 text-xs sm:text-sm mb-6 leading-relaxed">
                The Administration Portal is restricted to authorized Gauge House management. Your account does not have administrator privileges.
              </p>
              <button
                onClick={() => navigate('/')}
                className="w-full px-6 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Return to Storefront
              </button>
            </div>
          </div>
        );
      }
      return <AdminPortal navigate={navigate} />;
    }

    // 2. Product Detail Page: /product/:slug
    if (currentRoute.startsWith('/product/')) {
      const routeKey = currentRoute.replace('/product/', '').split('?')[0];
      const idSeparator = routeKey.lastIndexOf('~');
      let productId = '';
      if (idSeparator >= 0) {
        try {
          productId = decodeURIComponent(routeKey.slice(idSeparator + 1));
        } catch {
          productId = '';
        }
      }
      // New product links include the Firestore ID so duplicate title-based slugs stay distinct.
      // Keep legacy /product/:slug links working for older bookmarks and search results.
      const product = idSeparator >= 0
        ? publishedProducts.find((p) => p.id === productId)
        : publishedProducts.find((p) => p.slug === routeKey);

      if (product) {
        return renderProductPage(product, currentRoute);
      }

      if (loading) {
        return (
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-orange-600 border-t-transparent rounded-full animate-spin" />
          </div>
        );
      }

      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Product Not Found</h2>
          <p className="text-neutral-500 text-xs sm:text-sm mb-6 max-w-sm">
            The requested industrial product may have been updated or moved.
          </p>
          <button
            onClick={() => navigate('/catalog')}
            className="px-6 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold"
          >
            Browse All Products
          </button>
        </div>
      );
    }

    // 3. Category Catalog: /category/:slug
    if (currentRoute.startsWith('/category/')) {
      const catSlug = currentRoute.replace('/category/', '').split('?')[0];
      return <CatalogPage navigate={navigate} initialCategorySlug={catSlug} />;
    }

    // 4. Catalog Page: /catalog
    if (currentRoute.startsWith('/catalog')) {
      const urlParams = new URLSearchParams(currentRoute.includes('?') ? currentRoute.split('?')[1] : '');
      const q = urlParams.get('q') || '';
      return <CatalogPage navigate={navigate} initialSearchQuery={q} />;
    }

    // 5. Cart Page: /cart
    if (currentRoute === '/cart') {
      return <CartPage navigate={navigate} />;
    }

    // 6. Quotation Request Page: /request-quotation
    if (currentRoute === '/request-quotation' || currentRoute === '/quotation-request') {
      return <QuotationRequestPage navigate={navigate} />;
    }

    // 7. Checkout Page: /checkout
    if (currentRoute === '/checkout') {
      return <CheckoutPage navigate={navigate} onOrderSuccess={handleOrderSuccess} />;
    }

    // 7. Order Confirmation Page: /order-confirmation
    if (currentRoute === '/order-confirmation') {
      if (lastPlacedOrder) {
        return <OrderConfirmationPage order={lastPlacedOrder} navigate={navigate} />;
      }
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
          <h2 className="text-xl font-bold text-neutral-900 mb-2">No Active Order Selected</h2>
          <p className="text-neutral-500 text-xs sm:text-sm mb-6">
            View your placed orders in your customer account or browse the catalog.
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => navigate('/account')}
              className="px-5 py-2.5 bg-neutral-900 text-white rounded-xl text-xs font-bold"
            >
              Customer Account
            </button>
            <button
              onClick={() => navigate('/catalog')}
              className="px-5 py-2.5 bg-orange-600 text-white rounded-xl text-xs font-bold"
            >
              Browse Catalog
            </button>
          </div>
        </div>
      );
    }

    // 8. Account / Orders: /account
    if (currentRoute === '/account') {
      return (
        <AccountPage
          navigate={navigate}
          onSelectOrder={(order) => {
            setLastPlacedOrder(order);
            navigate('/order-confirmation');
          }}
        />
      );
    }

    // Business customer portal: saved profiles, quote tracking, PO and service requests.
    if (currentRoute === '/portal' || currentRoute === '/portal/') {
      if (!user) return <AccountPage navigate={navigate} returnTo="/portal" initialAuthMode="signin" />;
      return <CustomerPortalPage navigate={navigate} />;
    }

    // Signed-in industrial procurement workspace and direct customer-service tabs.
    if (currentRoute === '/business-services' || currentRoute.startsWith('/business-services/')) {
      if (!user) return <AccountPage navigate={navigate} returnTo={currentRoute} initialAuthMode="signin" />;
      const requestedTab = currentRoute.split('/')[2] || 'orders';
      const tabByRoute: Record<string, 'orders' | 'bulk' | 'support' | 'source' | 'callback' | 'addresses' | 'reminders' | 'reviews' | 'pricing'> = {
        orders: 'orders',
        bulk: 'bulk',
        support: 'support',
        source: 'source',
        callback: 'callback',
        addresses: 'addresses',
        reminders: 'reminders',
        reviews: 'reviews',
        pricing: 'pricing',
      };
      return <BusinessOperationsPage navigate={navigate} initialTab={tabByRoute[requestedTab] || 'orders'} />;
    }

    // Free pressure conversion and catalogue-based instrument selection tools.
    if (currentRoute === '/industrial-tools' || currentRoute === '/industrial-tools/') {
      return <IndustrialToolsPage navigate={navigate} />;
    }

    // 9. Technical Guides Hub: /guides
    if (currentRoute === '/guides' || currentRoute === '/guides/') {
      return <GuidesPage navigate={navigate} />;
    }

    // 10. Technical Guide Detail: /guides/:slug
    if (currentRoute.startsWith('/guides/')) {
      const guideSlug = currentRoute.replace('/guides/', '').split('?')[0].replace(/\/+$/, '');
      const guide = INDUSTRIAL_GUIDES.find((g) => g.slug === guideSlug);
      if (guide) {
        return <GuideDetailPage guide={guide} navigate={navigate} />;
      }
      return <GuidesPage navigate={navigate} />;
    }

    // 9. Industry Blog Hub and Article Detail: /blog and /blog/:slug
    if (currentRoute === '/blog' || currentRoute === '/blog/') {
      return <BlogPage navigate={navigate} />;
    }

    if (currentRoute.startsWith('/blog/')) {
      const postSlug = currentRoute.replace('/blog/', '').split('?')[0].replace(/\/+$/, '');
      const post = BLOG_POSTS.find((item) => item.slug === postSlug);
      if (post) {
        return <BlogPage post={post} navigate={navigate} />;
      }
      return <BlogPage navigate={navigate} />;
    }

    // Social Channels Hub: /socials
    if (currentRoute === '/socials' || currentRoute === '/socials/') {
      return <SocialLinksPage />;
    }

    // 11. Privacy Policy Page: /privacy-policy
    if (
      currentRoute === '/privacy-policy' ||
      currentRoute === '/privacy-policy/' ||
      currentRoute === '/privacy' ||
      currentRoute === '/privacy/'
    ) {
      return <PrivacyPolicyPage navigate={navigate} />;
    }

    // 12. SEO product-family landing URLs must also resolve inside the SPA.
    // GitHub Pages serves their pre-rendered HTML, but the React app takes over
    // after startup; map each public landing slug to the matching live catalogue search.
    const familyLandingSearchQueries: Record<string, string> = {
      '/pressure-gauge-supplier-pakistan': 'pressure gauge',
      '/wika-pressure-gauges-pakistan': 'WIKA',
      '/magnehelic-gauges-pakistan': 'magnehelic',
      '/industrial-temperature-gauges-pakistan': 'temperature',
      '/electrical-contact-pressure-gauges-pakistan': 'contact',
      '/industrial-gauge-accessories-pakistan': 'access',
    };
    let normalizedFamilyRoute = currentRoute;
    while (normalizedFamilyRoute.length > 1 && normalizedFamilyRoute.endsWith('/')) {
      normalizedFamilyRoute = normalizedFamilyRoute.slice(0, -1);
    }
    const familySearchQuery = familyLandingSearchQueries[normalizedFamilyRoute];
    if (familySearchQuery) {
      return <CatalogPage navigate={navigate} initialSearchQuery={familySearchQuery} />;
    }

    // 12. Clean Category alias (e.g. /pressure-gauges)
    const cleanSlug = currentRoute.replace(/^\/+/, '').split('?')[0].replace(/\/+$/, '');
    const matchedCategory = categories.find((c) => c.slug === cleanSlug);
    if (matchedCategory) {
      return <CatalogPage navigate={navigate} initialCategorySlug={matchedCategory.slug} />;
    }

    // 12. Nested category product alias (e.g. /pressure-gauges/100mm-pressure-gauge-bottom-connection)
    if (cleanSlug.includes('/')) {
      const parts = cleanSlug.split('/');
      const potentialProductSlug = parts[parts.length - 1];
      const matchedProduct = publishedProducts.find((p) => p.slug === potentialProductSlug);
      if (matchedProduct) {
        return renderProductPage(matchedProduct, currentRoute);
      }
    }

    // 13. Homepage
    if (currentRoute === '/' || currentRoute === '') {
      return <HomePage navigate={navigate} />;
    }

    // 14. Real 404 Page (Avoid soft 404)
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 py-16 text-center bg-white">
        <div className="max-w-md w-full p-8 rounded-3xl border border-neutral-200 shadow-xs">
          <span className="text-4xl font-extrabold text-orange-600 block mb-2 font-mono">404</span>
          <h1 className="text-2xl font-black text-neutral-900 mb-2">Page Not Found</h1>
          <p className="text-neutral-500 text-xs sm:text-sm mb-6 leading-relaxed">
            The requested industrial product or specification page does not exist or has been relocated in our catalog.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={() => navigate('/catalog')}
              className="px-6 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              Browse Complete Catalog
            </button>
            <button
              onClick={() => navigate('/')}
              className="px-6 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  };

  const isAdminRoute = currentRoute === '/admin' || currentRoute.startsWith('/admin/');
  const isRestrictedCustomer = !!user && !isAdmin && (isSuspended || suspensionLoading);
  const adFreeRoutePrefixes = ['/cart', '/checkout', '/account', '/portal', '/business-services', '/request-quotation', '/quotation-request', '/order-confirmation', '/privacy-policy', '/socials'];
  const isAdEligibleRoute = !isAdminRoute && !isRestrictedCustomer && !adFreeRoutePrefixes.some((route) => currentRoute === route || currentRoute.startsWith(`${route}/`));
  const isAppPopupDisabled =
    isAdminRoute ||
    ['/cart', '/checkout', '/account', '/portal', '/business-services', '/request-quotation', '/quotation-request', '/order-confirmation', '/socials'].includes(currentRoute);

  return (
    <div className="min-h-screen flex flex-col bg-neutral-50 font-sans text-neutral-900 antialiased selection:bg-orange-500 selection:text-white">
      {/* Customer Header (hidden on Admin route) */}
      {!isAdminRoute && !isRestrictedCustomer && (
        <Header
          currentRoute={currentRoute}
          navigate={navigate}
          onOpenSearch={() => setSearchOpen(true)}
        />
      )}

      {/* New vertical Adsterra units stay in desktop side rails, outside the content width. */}
      {isAdEligibleRoute && <AdsterraSideRails />}

      {/* Distinct banner placement below navigation, separate from menu links. */}
      {isAdEligibleRoute && <AdsterraBanner placement="header" className="bg-neutral-50 py-1" />}

      {/* Main Page View */}
      <main className="flex-1">
        {renderRouteContent()}
      </main>

      {!isAdminRoute && !isRestrictedCustomer && (
        <FloatingCategoryNavigator currentRoute={currentRoute} navigate={navigate} />
      )}

      {/* Distinct banner placement immediately above the customer footer. */}
      {isAdEligibleRoute && <AdsterraBanner placement="footer" className="bg-neutral-50 py-1" />}

      {/* Customer Footer (hidden on Admin route) */}
      {!isAdminRoute && !isRestrictedCustomer && <Footer navigate={navigate} />}

      {/* Anonymous traffic measurement is opt-in and excludes email/password details. */}
      {!isAdminRoute && !isRestrictedCustomer && analyticsConsent === 'unset' && (
        <AnalyticsConsentBanner onChoose={chooseAnalyticsConsent} />
      )}

      {/* Google review reminder for storefront visitors */}
      {!isAdminRoute && !isRestrictedCustomer && <GoogleReviewNudge paused={appDownloadPopupOpen} />}

      {/* Instant Search Overlay */}
      {!isRestrictedCustomer && (
        <>
          <SearchModal
            isOpen={searchOpen}
            onClose={() => setSearchOpen(false)}
            navigate={navigate}
          />

          {/* Quick View Modal */}
          <QuickViewModal
            product={quickViewProduct}
            isOpen={!!quickViewProduct}
            onClose={() => setQuickViewProduct(null)}
            navigate={navigate}
          />
        </>
      )}

      {/* Promote the official Android app without interrupting admin or checkout flows. */}
      {!isRestrictedCustomer && <AppDownloadPopup disabled={isAppPopupDisabled} onVisibilityChange={setAppDownloadPopupOpen} />}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <StoreProvider>
        <CartProvider>
          <MainApp />
        </CartProvider>
      </StoreProvider>
    </AuthProvider>
  );
}
