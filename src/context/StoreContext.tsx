import React, { createContext, useContext, useState, useEffect } from 'react';
import { Product, Category, Banner, StoreSettings, PaymentAccount } from '../types';
import {
  subscribeToProducts,
  subscribeToCategories,
  subscribeToBanners,
  subscribeToSettings,
  subscribeToPaymentAccounts
} from '../services/firestoreService';
import { DEFAULT_STORE_SETTINGS } from '../data/defaults';

const STOREFRONT_CACHE_KEY = 'gh_storefront_snapshot_v1';

interface StorefrontSnapshot {
  products: Product[];
  categories: Category[];
  banners: Banner[];
  settings: StoreSettings;
}

function readStorefrontCache(): StorefrontSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STOREFRONT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !Array.isArray(parsed.products) ||
      !Array.isArray(parsed.categories) ||
      !Array.isArray(parsed.banners)
    ) {
      return null;
    }
    return {
      products: parsed.products,
      categories: parsed.categories,
      banners: parsed.banners,
      settings: { ...DEFAULT_STORE_SETTINGS, ...(parsed.settings || {}) },
    };
  } catch {
    return null;
  }
}

function writeStorefrontCache(snapshot: StorefrontSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STOREFRONT_CACHE_KEY, JSON.stringify(snapshot));
  } catch (error) {
    // A full or disabled browser storage must never prevent the live store from loading.
    console.warn('Storefront cache could not be saved:', error);
  }
}

interface StoreContextType {
  products: Product[];
  categories: Category[];
  banners: Banner[];
  paymentAccounts: PaymentAccount[];
  activePaymentAccounts: PaymentAccount[];
  defaultPaymentAccount?: PaymentAccount;
  settings: StoreSettings;
  loading: boolean;
  publishedProducts: Product[];
  activeCategories: Category[];
  activeBanners: Banner[];
  featuredProducts: Product[];
  formatPrice: (val?: number) => string;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [bootstrapCache] = useState<StorefrontSnapshot | null>(() => readStorefrontCache());
  const [products, setProducts] = useState<Product[]>(() => bootstrapCache?.products || []);
  const [categories, setCategories] = useState<Category[]>(() => bootstrapCache?.categories || []);
  const [banners, setBanners] = useState<Banner[]>(() => bootstrapCache?.banners || []);
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentAccount[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(() => bootstrapCache?.settings || DEFAULT_STORE_SETTINGS);
  const [loadingProducts, setLoadingProducts] = useState<boolean>(() => !bootstrapCache);

  useEffect(() => {
    let active = true;
    let currentSnapshot: StorefrontSnapshot = bootstrapCache || {
      products: [],
      categories: [],
      banners: [],
      settings: DEFAULT_STORE_SETTINGS,
    };

    // Each Firestore collection wins over the static snapshot as soon as its live listener responds.
    let liveProductsReceived = false;
    let liveCategoriesReceived = false;
    let liveBannersReceived = false;
    let liveSettingsReceived = false;

    const saveSnapshot = () => writeStorefrontCache(currentSnapshot);

    // Fast shared CDN snapshot: populated by the GitHub Pages build from public Firestore data.
    // It gives first-time visitors real uploaded products before the realtime listener completes.
    try {
      const snapshotUrl = new URL('storefront-data.json', document.baseURI).toString();
      fetch(snapshotUrl, { cache: 'no-cache' })
        .then((response) => {
          if (!response.ok) return null;
          return response.json();
        })
        .then((data) => {
          if (!active || !data || data.version !== 1) return;

          if (!liveProductsReceived && Array.isArray(data.products)) {
            currentSnapshot = { ...currentSnapshot, products: data.products };
            setProducts(data.products);
            setLoadingProducts(false);
          }
          if (!liveCategoriesReceived && Array.isArray(data.categories)) {
            currentSnapshot = { ...currentSnapshot, categories: data.categories };
            setCategories(data.categories);
          }
          if (!liveBannersReceived && Array.isArray(data.banners)) {
            currentSnapshot = { ...currentSnapshot, banners: data.banners };
            setBanners(data.banners);
          }
          if (!liveSettingsReceived && data.settings && typeof data.settings === 'object') {
            const nextSettings = { ...DEFAULT_STORE_SETTINGS, ...data.settings };
            currentSnapshot = { ...currentSnapshot, settings: nextSettings };
            setSettings(nextSettings);
          }
          saveSnapshot();
        })
        .catch((error) => {
          console.warn('Static storefront snapshot is unavailable; using browser cache and Firestore.', error);
        });
    } catch (error) {
      console.warn('Static storefront snapshot could not be requested:', error);
    }

    // 1. Realtime Products
    const unsubProducts = subscribeToProducts(
      (data) => {
        if (!active) return;
        liveProductsReceived = true;
        currentSnapshot = { ...currentSnapshot, products: data };
        setProducts(data);
        setLoadingProducts(false);
        saveSnapshot();
      },
      (err) => {
        console.warn('Products subscription note:', err);
        if (active) setLoadingProducts(false);
      }
    );

    // 2. Realtime Categories
    const unsubCategories = subscribeToCategories(
      (data) => {
        if (!active) return;
        liveCategoriesReceived = true;
        currentSnapshot = { ...currentSnapshot, categories: data };
        setCategories(data);
        saveSnapshot();
      },
      (err) => {
        console.warn('Categories subscription note:', err);
      }
    );

    // 3. Realtime Banners
    const unsubBanners = subscribeToBanners(
      (data) => {
        if (!active) return;
        liveBannersReceived = true;
        currentSnapshot = { ...currentSnapshot, banners: data };
        setBanners(data);
        saveSnapshot();
      },
      (err) => {
        console.warn('Banners subscription note:', err);
      }
    );

    // 4. Realtime Store Settings
    const unsubSettings = subscribeToSettings(
      (data) => {
        if (!active) return;
        liveSettingsReceived = true;
        currentSnapshot = { ...currentSnapshot, settings: data };
        setSettings(data);
        saveSnapshot();
      },
      (err) => {
        console.warn('Settings subscription note:', err);
      }
    );

    // 5. Payment Accounts stay live-only; they are not included in the public storefront cache.
    const unsubPayments = subscribeToPaymentAccounts(
      (data) => {
        if (active) setPaymentAccounts(data);
      },
      (err) => {
        console.warn('Payment accounts subscription note:', err);
      }
    );

    return () => {
      active = false;
      unsubProducts();
      unsubCategories();
      unsubBanners();
      unsubSettings();
      unsubPayments();
    };
  }, [bootstrapCache]);

  const publishedProducts = products.filter((p) => p.published !== false);
  const activeCategories = categories.filter((c) => c.active !== false);
  const activeBanners = banners.filter((b) => b.active !== false);
  const featuredProducts = publishedProducts.filter((p) => p.featured === true);
  const activePaymentAccounts = paymentAccounts.filter((a) => a.active !== false);
  const defaultPaymentAccount = activePaymentAccounts.find((a) => a.isDefault) || activePaymentAccounts[0];

  const formatPrice = (val?: number): string => {
    if (val === undefined || val === null || isNaN(val)) return 'Price on Request';
    const symbol = settings.currencySymbol || 'Rs.';
    return symbol + ' ' + val.toLocaleString();
  };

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
        loading: loadingProducts,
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
