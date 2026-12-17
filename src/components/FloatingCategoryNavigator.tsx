import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, FolderOpen, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

interface FloatingCategoryNavigatorProps {
  currentRoute: string;
  navigate: (route: string) => void;
}

export const FloatingCategoryNavigator: React.FC<FloatingCategoryNavigatorProps> = ({
  currentRoute,
  navigate,
}) => {
  const { activeCategories } = useStore();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const canBrowseCategories = !['/admin', '/cart', '/checkout', '/account'].some((route) => currentRoute === route || currentRoute.startsWith(route + '/'));

  useEffect(() => {
    setDismissed(false);
    const isProductDiscoveryRoute =
      currentRoute === '/catalog' ||
      currentRoute.startsWith('/catalog?') ||
      currentRoute.startsWith('/category/') ||
      currentRoute.startsWith('/product/');

    if (isProductDiscoveryRoute) {
      setOpen(true);
    } else {
      setOpen(false);
    }
  }, [currentRoute]);

  useEffect(() => {
    const handleScroll = () => {
      if (dismissed || !canBrowseCategories) return;
      if (window.scrollY > 260) setOpen(true);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [dismissed, canBrowseCategories]);

  if (!activeCategories.length) return null;

  const openCategory = (slug: string) => {
    setOpen(false);
    navigate(`/category/${slug}`);
  };

  return (
    <div className="fixed bottom-5 left-4 sm:left-6 z-[45] print:hidden">
      {open ? (
        <section
          aria-label="Product category navigator"
          className="w-[min(19rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-neutral-200 bg-white/95 shadow-2xl shadow-neutral-950/15 backdrop-blur-xl animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <div className="flex items-center justify-between gap-3 border-b border-neutral-100 bg-neutral-50/90 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
                <FolderOpen className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-xs font-extrabold text-neutral-900">Aap ko kaunsi product chahiye?</h2>
                <p className="text-[10px] text-neutral-500">Choose a category to browse</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => { setOpen(false); setDismissed(true); }}
              aria-label="Close category navigator"
              className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-neutral-200 hover:text-neutral-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-64 overflow-y-auto p-2">
            {activeCategories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => openCategory(category.slug)}
                className={`group flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors hover:bg-orange-50 hover:text-orange-700 ${
                  currentRoute === `/category/${category.slug}`
                    ? 'bg-orange-50 text-orange-700'
                    : 'text-neutral-700'
                }`}
              >
                <span>{category.name}</span>
                <span className="text-[10px] text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:text-orange-600">View →</span>
              </button>
            ))}
          </div>

          <div className="border-t border-neutral-100 px-3 py-2">
            <button
              type="button"
              onClick={() => { setOpen(false); navigate('/catalog'); }}
              className="w-full rounded-lg bg-neutral-900 px-3 py-2 text-[11px] font-bold text-white transition-colors hover:bg-neutral-800"
            >
              View All Products
            </button>
          </div>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => { setDismissed(false); setOpen(true); }}
          aria-label="Open product categories"
          className="flex items-center gap-2 rounded-full border border-neutral-200 bg-white/95 px-4 py-3 text-xs font-bold text-neutral-800 shadow-xl shadow-neutral-950/10 backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:text-orange-700"
        >
          <FolderOpen className="h-4 w-4 text-orange-600" />
          <span>Find a Product</span>
          <ChevronUp className="h-3.5 w-3.5 text-neutral-400" />
        </button>
      )}
    </div>
  );
};
