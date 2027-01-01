import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Product, Category, Banner, StoreSettings, PaymentAccount } from '../types';
import {
  subscribeToProducts,
  subscribeToCategories,
  subscribeToBanners,
  subscribeToSettings,
  subscribeToPaymentAccounts
} from '../services/firestoreService';
import { DEFAULT_STORE_SETTINGS, OFFICIAL_CATEGORIES, DEFAULT_BANNERS } from '../data/defaults';
import { useAuth } from './AuthContext';

const INITIAL_CATEGORIES: Category[] = OFFICIAL_CATEGORIES.map((c, idx) => ({
  ...c,
  id: `cat-default-${idx + 1}`,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}));

const INITIAL_BANNERS: Banner[] = DEFAULT_BANNERS.map((b, idx) => ({
  ...b,
  id: `banner-default-${idx + 1}`,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}));

interface StoreContextType {
  products: Product[];
  categories: Category[];
  banners: Banner[];
  paymentAccounts: PaymentAccount[];
  activePaymentAccounts: PaymentAccount[];
  defaultPaymentAccount?: PaymentAccount;
  settings: StoreSettings;
  settingsLoaded: boolean;
  loading: boolean;
  publishedProducts: Product[];
  activeCategories: Category[];
  activeBanners: Banner[];
  featuredProducts: Product[];
  formatPrice: (val?: number) => string;
}

const PUBLIC_PRODUCT_CACHE_KEY = 'gauge-house-public-products-v1';
const PUBLIC_PRODUCT_CACHE_TTL_MS = 10 * 60 * 1000;

interface PublicProductCache {
  fetchedAt: number;
  products: Product[];
}

function readPublicProductCache(): { products: Product[]; isFresh: boolean } {
  if (typeof window === 'undefined') return { products: [], isFresh: false };

  try {
    const raw = window.localStorage.getItem(PUBLIC_PRODUCT_CACHE_KEY);
    if (!raw) return { products: [], isFresh: false };

    const cache = JSON.parse(raw) as Partial<PublicProductCache>;
    if (
      typeof cache.fetchedAt !== 'number' ||
      !Array.isArray(cache.products) ||
      !cache.products.every((product) => product && typeof product.id === 'string')
    ) {
      return { products: [], isFresh: false };
    }

    const age = Date.now() - cache.fetchedAt;
    const hasDisplayableProductImages = cache.products.some((product) =>
      Array.isArray(product.images) && product.images.some(
        (image) => typeof image === 'string' && image.trim().length > 0,
      ),
    );
    return {
      products: cache.products,
      // An image-less cache must not suppress the live Firestore listener.
      // That allows product photos to repopulate as soon as Firestore reads recover.
      isFresh: cache.products.length > 0 && hasDisplayableProductImages && age >= 0 && age < PUBLIC_PRODUCT_CACHE_TTL_MS,
    };
  } catch (error) {
    console.warn('Public product cache could not be read:', error);
    return { products: [], isFresh: false };
  }
}

function writePublicProductCache(products: Product[]): void {
  if (typeof window === 'undefined') return;

  // Product photos normally use hosted URLs. Skip embedded data URLs in this
  // cache so large images cannot fill the browser's small localStorage quota.
  const cacheableProducts = products
    .filter((product) => product.published !== false && product.isSample !== true)
    .map((product) => ({
      ...product,
      images: (product.images || []).filter(
        (image) => typeof image === 'string' && !image.startsWith('data:'),
      ),
      variants: product.variants?.map((variant) => ({
        ...variant,
        image: variant.image?.startsWith('data:') ? undefined : variant.image,
      })),
    }));

  try {
    const cache: PublicProductCache = {
      fetchedAt: Date.now(),
      products: cacheableProducts,
    };
    window.localStorage.setItem(PUBLIC_PRODUCT_CACHE_KEY, JSON.stringify(cache));
  } catch (error) {
    // The live catalogue must continue to work even when browser storage is full or blocked.
    console.warn('Public product cache could not be saved:', error);
  }
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [initialProductCache] = useState(() => readPublicProductCache());
  const [products, setProducts] = useState<Product[]>(() => initialProductCache.products);
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [banners, setBanners] = useState<Banner[]>(INITIAL_BANNERS);
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentAccount[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(initialProductCache.products.length === 0);
  const liveProductsReceivedRef = useRef(false);
  const [loadingCategories, setLoadingCategories] = useState(false);

  // A first-time visitor has no local cache yet. Load the public, build-generated
  // catalogue from the same static host before waiting for Firebase Auth/Firestore.
  // The Firestore listener below still refreshes it with the latest live data.
  useEffect(() => {
    if (initialProductCache.products.length > 0) return;

    let cancelled = false;
    const snapshotLink = document.querySelector<HTMLLinkElement>(
      'link[rel="preload"][as="fetch"][href*="catalog-snapshot.json"]',
    );
    // The production static-page generator inserts this versioned preload
    // link on every storefront route. Use it as the canonical snapshot URL.
    if (!snapshotLink?.href) return;

    fetch(snapshotLink.href, { cache: 'force-cache' })
      .then((response) => {
        if (!response.ok) throw new Error(`Catalogue snapshot returned HTTP ${response.status}`);
        return response.json();
      })
      .then((snapshot: { products?: Product[] }) => {
        if (cancelled || liveProductsReceivedRef.current || !Array.isArray(snapshot.products)) return;

        const validProducts = snapshot.products.filter(
          (product) =>
            product &&
            typeof product.id === 'string' &&
            product.published !== false &&
            product.isSample !== true,
        );

        if (validProducts.length === 0) return;

        setProducts((current) => current.length > 0 ? current : validProducts);
        writePublicProductCache(validProducts);
        setLoadingProducts(false);
      })
      .catch((error) => {
        // Firestore remains the fallback if the static snapshot is missing or unavailable.
        console.warn('Static catalogue snapshot could not be loaded; using the live catalogue:', error);
      });

    return () => {
      cancelled = true;
    };
  }, [initialProductCache.products.length]);

  useEffect(() => {
    if (authLoading) return;

    // Public visitors reuse a recently refreshed catalogue instead of
    // consuming another full Firestore collection read on every page visit.
    // Administrators always subscribe so product edits remain immediately live.
    // consuming another full Firestore collection read on every page visit.
    // Administrators always subscribe so product edits remain immediately live.
    if (!isAdmin && initialProductCache.isFresh) {
      setLoadingProducts(false);
      return;
    }

    const unsubProducts = subscribeToProducts(
      (data) => {
        // A first empty snapshot can be Firestore's local cache, not the server.
        // Never let that empty cache erase the published catalogue snapshot.
        if (data.length > 0) {
          liveProductsReceivedRef.current = true;
          setProducts(data);
          writePublicProductCache(data);
        } else {
          setProducts((current) => current.length > 0 ? current : data);
        }
        setLoadingProducts(false);
      },
      (err) => {
        // Keep any cached catalogue visible when Firestore is temporarily unavailable.
        console.warn('Products subscription note:', err);
        setLoadingProducts(false);
      }
    );

    return () => unsubProducts();
  }, [authLoading, isAdmin, initialProductCache.isFresh]);

  useEffect(() => {
    // Subscribe to categories, banners and public settings independently.
    // 1. Subscribe to Categories
    const unsubCategories = subscribeToCategories(
      (data) => {
        setCategories(data);
        setLoadingCategories(false);
      },
      (err) => {
        console.warn('Categories subscription note:', err);
        setLoadingCategories(false);
      }
    );

    // 3. Subscribe to Banners
    const unsubBanners = subscribeToBanners(
      (data) => {
        setBanners(data);
      },
      (err) => {
        console.warn('Banners subscription note:', err);
      }
    );

    // 4. Subscribe to Settings
    const unsubSettings = subscribeToSettings(
      (data) => {
        setSettings(data);
        setSettingsLoaded(true);
      },
      (err) => {
        setSettingsLoaded(true);
        console.warn('Settings subscription note:', err);
      }
    );

    return () => {
      unsubCategories();
      unsubBanners();
      unsubSettings();
    };
  }, []);

  // Bank account documents contain private payment instructions.
  // Subscribe only after Firebase confirms an allowed signed-in session.
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setPaymentAccounts([]);
      return;
    }

    const unsubPayments = subscribeToPaymentAccounts(
      (data) => setPaymentAccounts(data),
      (err) => {
        setPaymentAccounts([]);
        console.warn('Payment accounts subscription note:', err);
      },
    );

    return () => {
      unsubPayments();
    };
  }, [user, authLoading]);

  // Match the production prerender filter: never show seeded sample/demo products in the customer storefront.
  // Keep the full products array intact for admin tools and sample cleanup.
  const publishedProducts = products.filter((p) => p.published !== false && p.isSample !== true);
  const activeCategories = categories.filter((c) => c.active !== false);
  const activeBanners = banners.filter((b) => b.active !== false);
  const featuredProducts = publishedProducts.filter((p) => p.featured === true);
  const activePaymentAccounts = paymentAccounts.filter((a) => a.active !== false);
  const defaultPaymentAccount = activePaymentAccounts.find((a) => a.isDefault) || activePaymentAccounts[0];

  const formatPrice = (val?: number): string => {
    if (val === undefined || val === null || isNaN(val)) return 'Price on Request';
    const symbol = settings.currencySymbol || 'Rs.';
    return `${symbol} ${val.toLocaleString()}`;
  };

  const loading = loadingProducts || loadingCategories;

  return (
    <StoreContext.Provider
      value={{
        products,
        categories,
        banners,
        paymentAccounts,
        activePaymentAccounts,
        defaultPaymentAccount,
        settings,
        settingsLoaded,
        loading,
        publishedProducts,
        activeCategories,
        activeBanners,
        featuredProducts,
        formatPrice,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
};
