import React, { useState, useMemo, useEffect } from 'react';
import {
  Filter,
  Search,
  SlidersHorizontal,
  X,
  ChevronDown,
  RotateCcw,
  Check,
  PackageOpen,
  ArrowUpDown,
  FolderTree,
  Gauge,
  ArrowRight,
  HelpCircle,
  ShieldCheck,
  Truck,
  GitCompare,
  WandSparkles
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from './ProductCard';
import { SEOHead } from './SEOHead';
import { SEOLink } from './SEOLink';
import { generateBreadcrumbSchema, generateFAQSchema, getStorefrontCategories, productBelongsToCategory, slugify, BASE_URL, getProductRoute } from '../utils/seo';
import { AdsterraBanner } from './AdsterraBanner';
import { useCart } from '../context/CartContext';
import { Product } from '../types';

interface CatalogPageProps {
  navigate: (route: string) => void;
  initialCategorySlug?: string;
  initialSearchQuery?: string;
}

export const CatalogPage: React.FC<CatalogPageProps> = ({
  navigate,
  initialCategorySlug,
  initialSearchQuery = '',
}) => {
  const { publishedProducts, activeCategories, formatPrice } = useStore();
  const { addMultipleItems } = useCart();
  const storefrontCategories = useMemo(() => getStorefrontCategories(activeCategories, publishedProducts), [activeCategories, publishedProducts]);

  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [selectedCategory, setSelectedCategory] = useState<string>(() => {
    if (initialCategorySlug && storefrontCategories.length > 0) {
      const match = storefrontCategories.find((c) => c.slug === initialCategorySlug);
      return match ? match.name : 'all';
    }
    return 'all';
  });
  const [selectedBrand, setSelectedBrand] = useState<string>('all');
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'newest' | 'price-asc' | 'price-desc' | 'name-asc'>('newest');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [selectedSpecFilters, setSelectedSpecFilters] = useState<Record<string, string>>({});
  const [finderOpen, setFinderOpen] = useState(false);
  const [finderCategory, setFinderCategory] = useState('all');
  const [finderSelections, setFinderSelections] = useState<Record<string, string>>({});
  const [searchFocused, setSearchFocused] = useState(false);
  const [comparisonIds, setComparisonIds] = useState<string[]>([]);
  const [comparisonOpen, setComparisonOpen] = useState(false);

  // Synchronize category selection when URL route or storefrontCategories load
  useEffect(() => {
    if (initialCategorySlug) {
      const match = storefrontCategories.find((c) => c.slug === initialCategorySlug);
      if (match) {
        setSelectedCategory(match.name);
      }
    } else {
      setSelectedCategory('all');
    }
  }, [initialCategorySlug, storefrontCategories]);

  // Handle selecting a category cleanly
  const handleSelectCategory = (catName: string, catSlug?: string) => {
    setSelectedCategory(catName);
    if (catName === 'all') {
      navigate('/catalog');
    } else if (catSlug) {
      navigate(`/category/${catSlug}`);
    } else {
      const match = storefrontCategories.find((c) => c.name === catName);
      if (match) {
        navigate(`/category/${match.slug}`);
      } else {
        navigate('/catalog');
      }
    }
  };

  // Extract unique brands from published products
  const availableBrands = useMemo(() => {
    const set = new Set<string>();
    publishedProducts.forEach((p) => {
      if (p.brand) set.add(p.brand);
    });
    return Array.from(set).sort();
  }, [publishedProducts]);

  // Build filters from the current published catalogue and configured variant values.
  const availableSpecFilters = useMemo(() => {
    const preferredKeys = [
      'Dial Size', 'Pressure Range', 'Connection', 'Connection Size',
      'Case Material', 'Wetted Parts', 'Accuracy', 'Mounting', 'Filling',
    ];
    const keys = new Set<string>();
    publishedProducts.forEach((product) => {
      Object.keys(product.specifications || {}).forEach((key) => keys.add(key));
      (product.variantDimensions || []).forEach((dimension) => keys.add(dimension.name));
      (product.variants || []).forEach((variant) => Object.keys(variant.attributes || {}).forEach((key) => keys.add(key)));
    });

    return Array.from(keys)
      .map((key) => {
        const values = new Set<string>();
        publishedProducts.forEach((product) => {
          const specValue = product.specifications?.[key];
          if (specValue && String(specValue).trim()) values.add(String(specValue).trim());
          (product.variants || []).forEach((variant) => {
            const value = variant.attributes?.[key];
            if (value && String(value).trim()) values.add(String(value).trim());
          });
          (product.variantDimensions || []).forEach((dimension) => {
            if (dimension.name === key) (dimension.options || []).forEach((value) => {
              if (value && String(value).trim()) values.add(String(value).trim());
            });
          });
        });
        return { key, values: Array.from(values).sort((a, b) => a.localeCompare(b)) };
      })
      .filter((filter) => filter.values.length > 1)
      .sort((a, b) => {
        const aRank = preferredKeys.indexOf(a.key);
        const bRank = preferredKeys.indexOf(b.key);
        if (aRank === -1 && bRank === -1) return a.key.localeCompare(b.key);
        if (aRank === -1) return 1;
        if (bRank === -1) return -1;
        return aRank - bRank;
      })
      .slice(0, 5);
  }, [publishedProducts]);

  const searchSuggestions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (query.length < 2) return [];
    return publishedProducts.filter((product) => {
      const searchable = [
        product.title, product.sku, product.brand, product.category,
        ...(product.tags || []),
        ...Object.entries(product.specifications || {}).flatMap(([key, value]) => [key, String(value)]),
        ...(product.variants || []).flatMap((variant) => [variant.sku, ...Object.values(variant.attributes || {})]),
      ].join(' ').toLowerCase();
      return searchable.includes(query);
    }).slice(0, 6);
  }, [publishedProducts, searchQuery]);

  // Filter and sort products
  const filteredProducts = useMemo(() => {
    return publishedProducts.filter((p) => {
      // Category filter
      if (selectedCategory !== 'all') {
        const categoryToFilter = storefrontCategories.find((category) => category.name === selectedCategory);
        if (categoryToFilter ? !productBelongsToCategory(p, categoryToFilter) : p.category !== selectedCategory) {
          return false;
        }
      }

      // Brand filter
      if (selectedBrand !== 'all' && p.brand !== selectedBrand) {
        return false;
      }

      // In-stock filter
      if (inStockOnly && p.stock <= 0) {
        return false;
      }

      for (const [specKey, selectedValue] of Object.entries(selectedSpecFilters)) {
        if (!selectedValue) continue;
        const productValues = [
          p.specifications?.[specKey],
          ...(p.variants || []).map((variant) => variant.attributes?.[specKey]),
          ...(p.variantDimensions || []).filter((dimension) => dimension.name === specKey).flatMap((dimension) => dimension.options || []),
        ].filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
        if (!productValues.some((value) => value.toLowerCase() === selectedValue.toLowerCase())) return false;
      }

      // Search query filter (search across title, sku, brand, category, tags, specs)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const inTitle = p.title.toLowerCase().includes(q);
        const inSku = p.sku?.toLowerCase().includes(q);
        const inBrand = p.brand?.toLowerCase().includes(q);
        const inCategory = p.category?.toLowerCase().includes(q);
        const inTags = p.tags?.some((t) => t.toLowerCase().includes(q));
        const inSpecs = Object.values(p.specifications || {}).some((v) =>
          String(v).toLowerCase().includes(q)
        );

        if (!inTitle && !inSku && !inBrand && !inCategory && !inTags && !inSpecs) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'price-asc') {
        const pA = a.salePrice || a.price;
        const pB = b.salePrice || b.price;
        return pA - pB;
      }
      if (sortBy === 'price-desc') {
        const pA = a.salePrice || a.price;
        const pB = b.salePrice || b.price;
        return pB - pA;
      }
      if (sortBy === 'name-asc') {
        return a.title.localeCompare(b.title);
      }
      // default newest
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }, [publishedProducts, storefrontCategories, selectedCategory, selectedBrand, inStockOnly, selectedSpecFilters, searchQuery, sortBy]);

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedBrand('all');
    setInStockOnly(false);
    setSelectedSpecFilters({});
    setFinderSelections({});
    setSortBy('newest');
  };

  const hasActiveFilters =
    searchQuery !== '' ||
    selectedCategory !== 'all' ||
    selectedBrand !== 'all' ||
    inStockOnly ||
    Object.values(selectedSpecFilters).some(Boolean);

  // Active category object and SEO data
  const currentCategoryObj = useMemo(() => {
    if (selectedCategory === 'all') return null;
    return storefrontCategories.find((c) => c.name === selectedCategory) || null;
  }, [selectedCategory, storefrontCategories]);

  const activeCategorySlug = currentCategoryObj?.slug || slugify(selectedCategory);

  const comparisonProducts = useMemo(
    () => comparisonIds.map((id) => publishedProducts.find((product) => product.id === id)).filter((product): product is Product => Boolean(product)),
    [comparisonIds, publishedProducts]
  );

  const comparisonFields = useMemo(() => {
    const specificationKeys = new Set<string>();
    comparisonProducts.forEach((product) => Object.keys(product.specifications || {}).forEach((key) => specificationKeys.add(key)));
    return ['Category', 'Brand', 'SKU', 'Price', 'Availability', ...Array.from(specificationKeys).sort().slice(0, 12)];
  }, [comparisonProducts]);

  const getComparisonValue = (product: Product, field: string): string => {
    if (field === 'Category') return product.category || '—';
    if (field === 'Brand') return product.brand || '—';
    if (field === 'SKU') return product.sku || '—';
    if (field === 'Price') return formatPrice(product.salePrice && product.salePrice > 0 ? product.salePrice : product.price);
    if (field === 'Availability') return product.stock > 0 ? `In stock (${product.stock})` : 'Out of stock';
    const direct = product.specifications?.[field];
    if (direct) return String(direct);
    const variantValues = Array.from(new Set((product.variants || []).map((variant) => variant.attributes?.[field]).filter(Boolean)));
    if (variantValues.length > 0) return variantValues.join(', ');
    const dimension = product.variantDimensions?.find((item) => item.name === field);
    return dimension?.options?.join(', ') || '—';
  };

  const toggleComparison = (product: Product) => {
    setComparisonIds((current) => {
      if (current.includes(product.id)) return current.filter((id) => id !== product.id);
      if (current.length >= 3) return current;
      return [...current, product.id];
    });
  };

  const handleApplyFinder = () => {
    setSelectedSpecFilters(Object.fromEntries(Object.entries(finderSelections).filter(([, value]) => Boolean(value))));
    if (finderCategory === 'all') {
      setSelectedCategory('all');
      navigate('/catalog');
    } else {
      handleSelectCategory(finderCategory);
    }
    setFinderOpen(false);
  };

  const handleCreateBulkQuotation = () => {
    const selections = comparisonProducts.flatMap((product) => {
      if (product.stock <= 0) return [];
      if (product.variants?.length) {
        const availableVariant = product.variants.find((variant) => variant.enabled !== false && variant.stock > 0);
        return availableVariant ? [{ product, quantity: 1, variant: availableVariant }] : [];
      }
      if (product.variantDimensions?.length) return [];
      return [{ product, quantity: 1 }];
    });
    if (selections.length === 0) {
      window.alert('The selected products are out of stock or require variant selection first. Open each product, choose its options, and add it to your cart before requesting a quotation.');
      return;
    }
    if (selections.length < comparisonProducts.length) {
      window.alert('Some selected products are out of stock or require variant selection and were not added. Available products have been added to your quotation cart.');
    }
    addMultipleItems(selections);
    setComparisonOpen(false);
    navigate('/request-quotation');
  };

  const categorySEO = useMemo(() => {
    if (selectedCategory !== 'all') {
      return {
        title: `${selectedCategory} Supplier in Pakistan | Gauge House`,
        description: selectedCategory === 'Pressure Transmitters'
          ? 'Pressure transmitters are not currently listed in the live online catalog. Contact Gauge House to confirm availability of any unlisted instrument.'
          : `Explore currently listed ${selectedCategory.toLowerCase()} from Gauge House, Lahore, Pakistan. View model specifications and request a quotation for nationwide supply.`,
        canonicalPath: `/category/${activeCategorySlug}`,
      };
    }
    return {
      title: 'Industrial Instrument Catalog | Gauge House Pakistan',
      description: `Browse ${publishedProducts.length} listed industrial products, including pressure gauges, WIKA instruments, Magnehelic gauges, temperature gauges and accessories. Nationwide supply from Lahore.`,
      canonicalPath: '/catalog',
    };
  }, [selectedCategory, activeCategorySlug, publishedProducts.length]);

  const breadcrumbsList = useMemo(() => {
    const list = [
      { name: 'Home', url: '/' },
      { name: 'Catalog', url: '/catalog' },
    ];
    if (selectedCategory !== 'all') {
      list.push({ name: selectedCategory, url: `/category/${activeCategorySlug}` });
    }
    return list;
  }, [selectedCategory, activeCategorySlug]);

  const breadcrumbSchema = useMemo(() => generateBreadcrumbSchema(breadcrumbsList), [breadcrumbsList]);

  const categoryFaqs = useMemo(() => {
    if (selectedCategory === 'Pressure Gauges') {
      return [
        {
          question: 'What dial sizes and ranges of pressure gauges does Gauge House stock in Pakistan?',
          answer: 'We stock standard 2.5 inch (63mm), 4 inch (100mm), and 6 inch (150mm) dial sizes from compound vacuum (-1 to 0 bar) up to 1000 bar (15,000 PSI) with SS304/SS316 wetted parts.',
        },
        {
          question: 'Are glycerin filled pressure gauges available?',
          answer: 'Yes, we supply glycerin filled and silicone filled pressure gauges for pumps, compressors, and high vibration lines, as well as dry gauges for standard service.',
        },
        {
          question: 'How are orders dispatched to Karachi, Multan, or Faisalabad?',
          answer: 'Orders are packed securely and dispatched same-day via TCS courier (2–3 days) or local cargo services (2–5 days) with complete tracking.',
        },
      ];
    } else if (selectedCategory === 'Pressure Transmitters') {
      return [
        {
          question: 'Are pressure transmitters currently listed in the Gauge House online catalog?',
          answer: 'Pressure transmitters are not currently listed among the published online products. Contact Gauge House to confirm availability before placing an order.',
        },
      ];
    }
    return [
      {
        question: 'Does Gauge House provide GST invoices and NTN tax compliance for industrial orders?',
        answer: 'Yes, Gauge House provides verified commercial proforma invoices, sales tax/GST receipts, and technical datasheets for all corporate purchases.',
      },
      {
        question: 'How do I place an order or request an industrial quotation?',
        answer: 'You can order directly online through our cart, or message our technical engineering team on WhatsApp (0335-4499186) for instant proforma quotes.',
      },
    ];
  }, [selectedCategory]);

  const faqSchema = useMemo(() => generateFAQSchema(categoryFaqs), [categoryFaqs]);

  const collectionSchema = useMemo(() => ({
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: categorySEO.title,
    description: categorySEO.description,
    url: `${BASE_URL}${categorySEO.canonicalPath}`,
    numberOfItems: filteredProducts.length,
  }), [categorySEO, filteredProducts.length]);

  const combinedSchemas = useMemo(() => [breadcrumbSchema, faqSchema, collectionSchema], [breadcrumbSchema, faqSchema, collectionSchema]);

  return (
    <div className="bg-neutral-50 min-h-screen py-8">
      <SEOHead
        title={categorySEO.title}
        description={categorySEO.description}
        canonicalPath={categorySEO.canonicalPath}
        jsonLd={combinedSchemas}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Responsive Ad Banner */}
        {filteredProducts.length < 6 && <AdsterraBanner className="mb-4" />}

        {/* Header Title & Breadcrumb */}
        <div className="mb-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <nav className="flex items-center gap-2 text-xs font-semibold text-neutral-500 mb-1" aria-label="Breadcrumb">
                <SEOLink
                  to="/catalog"
                  navigate={() => handleSelectCategory('all')}
                  className="hover:text-orange-600 transition-colors"
                >
                  All Products
                </SEOLink>
                {selectedCategory !== 'all' && (
                  <>
                    <span>/</span>
                    <span className="text-orange-600 font-bold">{selectedCategory}</span>
                  </>
                )}
              </nav>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                {selectedCategory !== 'all' ? selectedCategory : 'All Industrial Products'}
              </h1>
              <p className="text-xs sm:text-sm text-neutral-500 mt-0.5">
                Showing {filteredProducts.length} of {publishedProducts.length} certified instruments
              </p>
            </div>

            {/* Mobile Filter Toggle Button */}
            <div className="flex items-center gap-2 lg:hidden">
              <button
                onClick={() => setMobileFiltersOpen(true)}
                className="flex-1 sm:flex-none px-4 py-2.5 bg-white border border-neutral-300 rounded-xl text-xs font-bold text-neutral-800 flex items-center justify-center gap-2 shadow-2xs cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4 text-orange-600" />
                <span>Filters {hasActiveFilters && '•'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* VISIBLE CATEGORIES NAVIGATION SECTION */}
        {/* ========================================================= */}
        <div className="mb-6 bg-white rounded-2xl border border-neutral-200/90 p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <FolderTree className="w-4 h-4 text-orange-600" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-800">
                Browse Categories
              </h2>
              <span className="text-[11px] font-semibold bg-neutral-100 text-neutral-600 px-2 py-0.5 rounded-full">
                {storefrontCategories.length}
              </span>
            </div>

            {selectedCategory !== 'all' && (
              <button
                onClick={() => handleSelectCategory('all')}
                className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Return to All Products</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Horizontally scrollable category pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1.5 pt-0.5 scrollbar-thin scrollbar-thumb-neutral-200">
            {/* All Products pill */}
            <button
              onClick={() => handleSelectCategory('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-neutral-900 text-white shadow-xs ring-2 ring-neutral-900/20'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200/80 hover:text-neutral-900'
              }`}
            >
              <span>All Products</span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  selectedCategory === 'all'
                    ? 'bg-neutral-800 text-orange-400'
                    : 'bg-neutral-200 text-neutral-600'
                }`}
              >
                {publishedProducts.length}
              </span>
            </button>

            {/* Dynamic categories from Firestore */}
            {storefrontCategories.map((cat) => {
              const isSelected = selectedCategory === cat.name;
              const count = publishedProducts.filter((p) => productBelongsToCategory(p, cat)).length;
              return (
                <button
                  key={cat.id}
                  onClick={() => handleSelectCategory(cat.name, cat.slug)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
                    isSelected
                      ? 'bg-orange-600 text-white shadow-md shadow-orange-600/20 ring-2 ring-orange-600/30'
                      : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200/80 hover:text-neutral-900'
                  }`}
                >
                  <span>{cat.name}</span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                      isSelected
                        ? 'bg-orange-700 text-white'
                        : 'bg-neutral-200 text-neutral-600'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}

            {storefrontCategories.length === 0 && (
              <span className="text-xs text-neutral-400 py-1.5 px-2">
                No categories available in database.
              </span>
            )}
          </div>
        </div>

        {/* Selected Category Highlight Banner */}
        {selectedCategory !== 'all' && (
          <div className="mb-6 p-4 rounded-xl bg-orange-50/90 border border-orange-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Gauge className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-700">
                  Filtered by Category
                </span>
                <h3 className="font-extrabold text-base sm:text-lg text-neutral-900">
                  {selectedCategory}
                </h3>
              </div>
            </div>

            <button
              onClick={() => handleSelectCategory('all')}
              className="px-3.5 py-2 rounded-lg bg-white border border-neutral-300 hover:border-orange-500 hover:text-orange-600 text-neutral-700 text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto transition-colors cursor-pointer shadow-2xs"
            >
              <X className="w-3.5 h-3.5 text-neutral-500" />
              <span>Show All Products</span>
            </button>
          </div>
        )}

        {/* Top Control Bar: Search & Sort */}
        <div className="bg-white rounded-xl border border-neutral-200/80 p-3 sm:p-4 mb-6 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
          {/* Search Bar */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, SKU, brand, range..."
              onFocus={() => setSearchFocused(true)}
              onBlur={() => window.setTimeout(() => setSearchFocused(false), 160)}
              autoComplete="off"
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
            />
            {searchFocused && searchSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xl">
                {searchSuggestions.map((product) => (
                  <button
                    type="button"
                    key={product.id}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setSearchFocused(false);
                      navigate(getProductRoute(product));
                    }}
                    className="flex w-full items-center gap-3 border-b border-neutral-100 px-3 py-2.5 text-left last:border-b-0 hover:bg-orange-50"
                  >
                    <img src={product.images?.[0] || ''} alt="" className="h-9 w-9 rounded-md bg-neutral-100 object-cover" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold text-neutral-900">{product.title}</span>
                      <span className="block truncate text-[10px] text-neutral-500">{product.sku} · {product.brand || product.category}</span>
                    </span>
                    <span className="shrink-0 text-[10px] font-bold text-orange-700">{formatPrice(product.salePrice || product.price)}</span>
                  </button>
                ))}
              </div>
            )}
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Quick Active Filter Pills & Sort Dropdown */}
          <div className="flex items-center justify-between md:justify-end gap-3 w-full md:w-auto">
            {hasActiveFilters && (
              <button
                onClick={resetFilters}
                className="text-xs font-semibold text-orange-600 hover:text-orange-700 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}

            <div className="flex items-center gap-2">
              <span className="text-xs text-neutral-500 font-medium hidden sm:inline">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="text-xs font-semibold bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2 text-neutral-800 focus:ring-2 focus:ring-orange-500 focus:outline-hidden cursor-pointer"
              >
                <option value="newest">Newest Arrivals</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="name-asc">Name: A to Z</option>
              </select>
            </div>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold text-neutral-900">Need help choosing an instrument?</p>
            <p className="text-[11px] text-neutral-500">Use the product finder to narrow the live catalogue by product family and technical requirements.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFinderCategory(selectedCategory);
              setFinderSelections(selectedSpecFilters);
              setFinderOpen((open) => !open);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs font-extrabold text-orange-800 hover:bg-orange-100"
          >
            <WandSparkles className="h-4 w-4" />
            {finderOpen ? 'Close Product Finder' : 'Find My Right Gauge'}
          </button>
        </div>

        {finderOpen && (
          <section className="mb-5 rounded-2xl border border-orange-200 bg-white p-4 sm:p-5 shadow-2xs">
            <div className="mb-3 flex items-start gap-2">
              <WandSparkles className="mt-0.5 h-4 w-4 text-orange-600" />
              <div>
                <h2 className="text-sm font-extrabold text-neutral-900">Find My Right Gauge</h2>
                <p className="mt-0.5 text-[11px] text-neutral-500">Choose only specifications you know. Results match published product and variant data.</p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-[11px] font-bold text-neutral-700">
                Product family
                <select value={finderCategory} onChange={(event) => setFinderCategory(event.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-xs font-medium">
                  <option value="all">All product families</option>
                  {storefrontCategories.map((category) => <option key={category.id} value={category.name}>{category.name}</option>)}
                </select>
              </label>
              {availableSpecFilters.slice(0, 3).map((filter) => (
                <label key={filter.key} className="text-[11px] font-bold text-neutral-700">
                  {filter.key}
                  <select
                    value={finderSelections[filter.key] || ''}
                    onChange={(event) => setFinderSelections((previous) => ({ ...previous, [filter.key]: event.target.value }))}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-xs font-medium"
                  >
                    <option value="">Any {filter.key.toLowerCase()}</option>
                    {filter.values.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" onClick={handleApplyFinder} className="rounded-lg bg-orange-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-orange-700">Show matching products</button>
              <button type="button" onClick={() => { setFinderSelections({}); setFinderCategory('all'); setSelectedSpecFilters({}); handleSelectCategory('all'); }} className="rounded-lg border border-neutral-300 px-4 py-2.5 text-xs font-bold text-neutral-700">Clear finder</button>
            </div>
          </section>
        )}

        {availableSpecFilters.length > 0 && (
          <section className="mb-6 rounded-xl border border-neutral-200 bg-white p-3 sm:p-4">
            <div className="mb-3 flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-orange-600" />
              <h2 className="text-xs font-extrabold uppercase tracking-wide text-neutral-800">Technical specification filters</h2>
              <span className="text-[10px] text-neutral-400">From live catalogue data</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {availableSpecFilters.map((filter) => (
                <label key={filter.key} className="text-[10px] font-bold text-neutral-600">
                  {filter.key}
                  <select
                    value={selectedSpecFilters[filter.key] || ''}
                    onChange={(event) => setSelectedSpecFilters((previous) => ({ ...previous, [filter.key]: event.target.value }))}
                    className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-2 text-xs font-medium text-neutral-800"
                  >
                    <option value="">Any {filter.key.toLowerCase()}</option>
                    {filter.values.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
              ))}
            </div>
            {Object.values(selectedSpecFilters).some(Boolean) && (
              <button type="button" onClick={() => setSelectedSpecFilters({})} className="mt-2 text-[10px] font-bold text-orange-700 hover:underline">Clear technical filters</button>
            )}
          </section>
        )}

        {/* Main Grid with Sidebar Filter Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Desktop Left Filter Sidebar */}
          <div className="hidden lg:block space-y-6">
            <div className="bg-white rounded-xl border border-neutral-200/80 p-5 shadow-2xs space-y-6">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <h3 className="font-bold text-sm text-neutral-900 flex items-center gap-2">
                  <Filter className="w-4 h-4 text-orange-600" />
                  Filter Catalog
                </h3>
                {hasActiveFilters && (
                  <button
                    onClick={resetFilters}
                    className="text-xs text-orange-600 hover:underline font-semibold"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {/* In-Stock Toggle */}
              <div>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="rounded border-neutral-300 text-orange-600 focus:ring-orange-500 w-4 h-4"
                  />
                  <span className="text-xs font-bold text-neutral-800">In Stock Ready for Dispatch</span>
                </label>
              </div>

              {/* Categories Filter */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">
                  Categories
                </h4>
                <div className="space-y-1">
                  <button
                    onClick={() => handleSelectCategory('all')}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center justify-between cursor-pointer ${
                      selectedCategory === 'all'
                        ? 'bg-orange-50 text-orange-700 font-bold'
                        : 'text-neutral-700 hover:bg-neutral-50'
                    }`}
                  >
                    <span>All Categories</span>
                    <span className="text-[11px] text-neutral-400">({publishedProducts.length})</span>
                  </button>

                  {storefrontCategories.map((cat) => {
                    const count = publishedProducts.filter((p) => productBelongsToCategory(p, cat)).length;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => handleSelectCategory(cat.name, cat.slug)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center justify-between cursor-pointer ${
                          selectedCategory === cat.name
                            ? 'bg-orange-50 text-orange-700 font-bold'
                            : 'text-neutral-700 hover:bg-neutral-50'
                        }`}
                      >
                        <span className="truncate">{cat.name}</span>
                        <span className="text-[11px] text-neutral-400">({count})</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Brands Filter */}
              {availableBrands.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">
                    Brands
                  </h4>
                  <div className="space-y-1">
                    <button
                      onClick={() => setSelectedBrand('all')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center justify-between cursor-pointer ${
                        selectedBrand === 'all'
                          ? 'bg-orange-50 text-orange-700 font-bold'
                          : 'text-neutral-700 hover:bg-neutral-50'
                      }`}
                    >
                      <span>All Brands</span>
                    </button>
                    {availableBrands.map((brand) => {
                      const count = publishedProducts.filter((p) => p.brand === brand).length;
                      return (
                        <button
                          key={brand}
                          onClick={() => setSelectedBrand(brand)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center justify-between cursor-pointer ${
                            selectedBrand === brand
                              ? 'bg-orange-50 text-orange-700 font-bold'
                              : 'text-neutral-700 hover:bg-neutral-50'
                          }`}
                        >
                          <span className="truncate">{brand}</span>
                          <span className="text-[11px] text-neutral-400">({count})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Product Grid (3 cols on desktop) */}
          <div className="lg:col-span-3">
            {filteredProducts.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-3 gap-4 sm:gap-6">
                {filteredProducts.map((product, index) => (
                  <React.Fragment key={product.id}>
                    <ProductCard
                      product={product}
                      onNavigate={navigate}
                      onCompareToggle={toggleComparison}
                      isCompared={comparisonIds.includes(product.id)}
                      compareDisabled={comparisonIds.length >= 3}
                    />
                    {index === 5 && (
                      <AdsterraBanner className="col-span-2 md:col-span-3 my-2" />
                    )}
                  </React.Fragment>
                ))}
              </div>
            ) : (
              /* Professional Empty State */
              <div className="bg-white rounded-2xl border border-neutral-200 p-12 text-center max-w-lg mx-auto my-8 shadow-2xs">
                <div className="w-16 h-16 rounded-full bg-neutral-100 text-neutral-400 flex items-center justify-center mx-auto mb-4">
                  <PackageOpen className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-neutral-900 mb-1">
                  {selectedCategory !== 'all'
                    ? `No Products in "${selectedCategory}"`
                    : 'No Products Found'}
                </h3>
                <p className="text-xs sm:text-sm text-neutral-500 mb-6 leading-relaxed">
                  {selectedCategory !== 'all'
                    ? 'There are currently no certified industrial instruments published under this category.'
                    : hasActiveFilters
                    ? 'No products matched your specific search or filter criteria. Try adjusting or clearing your filters.'
                    : 'The Gauge House catalog is currently being prepared with certified instrumentation. Contact our Lahore office for custom inquiries.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {selectedCategory !== 'all' && (
                    <button
                      onClick={() => handleSelectCategory('all')}
                      className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                    >
                      Return to All Products
                    </button>
                  )}
                  {hasActiveFilters && (
                    <button
                      onClick={resetFilters}
                      className="px-5 py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-bold transition-all cursor-pointer"
                    >
                      Reset All Filters
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ========================================================= */}
        {/* CATEGORY TECHNICAL SEO SECTION & FAQ ACCORDION */}
        {/* ========================================================= */}
        <div className="mt-16 pt-10 border-t border-neutral-200">
          <div className="bg-white rounded-2xl border border-neutral-200/90 p-6 sm:p-10 shadow-xs">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-6 space-y-4">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 border border-orange-200 text-orange-700 text-xs font-bold uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4 text-orange-600" />
                  <span>Industrial Instrumentation Authority</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-neutral-900 leading-tight">
                  {selectedCategory !== 'all'
                    ? `${selectedCategory} in Pakistan — Technical Supply & Distribution`
                    : 'Precision Process Instrumentation & Gauges in Pakistan'}
                </h2>
                <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                  {selectedCategory !== 'all'
                    ? `Gauge House supplies precision-engineered ${selectedCategory.toLowerCase()} to industrial process plants, textile mills, fertilizer complexes, and petrochemical refineries across Pakistan. All units undergo stringent pressure and calibration testing before dispatch from our Brandreth Road, Lahore hub.`
                    : 'Since 1998, Gauge House has served as Pakistan’s premier supply center for industrial pressure gauges, vacuum indicators, digital transmitters, and temperature sensors. We maintain direct ex-stock availability of German WIKA instruments alongside heavy-duty stainless steel industrial accessories.'}
                </p>

                <div className="grid grid-cols-2 gap-3 pt-2 text-xs text-neutral-700">
                  <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/60">
                    <span className="font-bold text-neutral-900 block mb-0.5">Nationwide Express</span>
                    <span>Direct TCS & Cargo delivery to Karachi, Lahore, Faisalabad, and Multan.</span>
                  </div>
                  <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/60">
                    <span className="font-bold text-neutral-900 block mb-0.5">Verified Quality</span>
                    <span>100% genuine industrial wetted parts (SS304 / SS316) and calibration.</span>
                  </div>
                </div>
              </div>

              {/* Category FAQs */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-600 mb-2">
                  <HelpCircle className="w-4 h-4" />
                  <span>Frequently Asked Questions</span>
                </div>
                {categoryFaqs.map((faq, idx) => (
                  <div key={idx} className="bg-neutral-50 rounded-xl p-4 border border-neutral-200/80">
                    <h3 className="text-xs sm:text-sm font-bold text-neutral-900 mb-1">
                      {faq.question}
                    </h3>
                    <p className="text-xs text-neutral-600 leading-relaxed">
                      {faq.answer}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {comparisonIds.length > 0 && (
        <div className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-3 shadow-2xl">
          <div className="flex items-center gap-2 text-xs font-bold text-neutral-800">
            <GitCompare className="h-4 w-4 text-orange-600" />
            {comparisonIds.length} of 3 products selected
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setComparisonOpen(true)} disabled={comparisonIds.length < 2} className="rounded-lg bg-neutral-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Compare products</button>
            <button type="button" onClick={handleCreateBulkQuotation} className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white hover:bg-orange-700">Create bulk quotation</button>
            <button type="button" onClick={() => { setComparisonIds([]); setComparisonOpen(false); }} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-bold text-neutral-600">Clear</button>
          </div>
        </div>
      )}

      {comparisonOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-neutral-950/70 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="compare-products-title">
          <div className="max-h-[90vh] w-full max-w-6xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-200 p-4 sm:p-5">
              <div>
                <h2 id="compare-products-title" className="text-base font-extrabold text-neutral-900">Compare industrial instruments</h2>
                <p className="text-[11px] text-neutral-500">Compare published specifications, live price and stock information.</p>
              </div>
              <button type="button" onClick={() => setComparisonOpen(false)} className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100" aria-label="Close comparison"><X className="h-5 w-5" /></button>
            </div>
            <div className="max-h-[72vh] overflow-auto p-3 sm:p-5">
              <table className="min-w-[680px] w-full border-collapse text-left text-xs">
                <thead>
                  <tr>
                    <th className="sticky left-0 bg-neutral-100 p-3 font-bold text-neutral-700">Specification</th>
                    {comparisonProducts.map((product) => (
                      <th key={product.id} className="min-w-48 border-l border-neutral-200 bg-neutral-50 p-3 align-top">
                        <img src={product.images?.[0] || ''} alt={product.title} className="mb-2 h-20 w-20 rounded-lg bg-neutral-100 object-cover" />
                        <span className="block font-extrabold text-neutral-900">{product.title}</span>
                        <button type="button" onClick={() => toggleComparison(product)} className="mt-2 text-[10px] font-bold text-red-600 hover:underline">Remove</button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {comparisonFields.map((field) => (
                    <tr key={field} className="border-t border-neutral-200">
                      <th className="sticky left-0 bg-white p-3 font-bold text-neutral-700">{field}</th>
                      {comparisonProducts.map((product) => (
                        <td key={product.id} className="border-l border-neutral-200 p-3 text-neutral-700">{getComparisonValue(product, field)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-[10px] text-neutral-500">Only specifications saved in the current catalogue are shown. Confirm critical process requirements with Gauge House before ordering.</p>
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-neutral-200 p-4">
              <button type="button" onClick={handleCreateBulkQuotation} className="rounded-lg bg-orange-600 px-4 py-2.5 text-xs font-extrabold text-white">Create bulk quotation from selected products</button>
              <button type="button" onClick={() => setComparisonOpen(false)} className="rounded-lg border border-neutral-300 px-4 py-2.5 text-xs font-bold text-neutral-700">Done</button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Filters Slide-over Modal */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-neutral-900/60 backdrop-blur-xs">
          <div className="ml-auto w-full max-w-xs bg-white h-full p-5 overflow-y-auto flex flex-col justify-between shadow-2xl">
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
                <h3 className="font-bold text-base text-neutral-900">Filters</h3>
                <button
                  onClick={() => setMobileFiltersOpen(false)}
                  className="p-1 rounded-lg text-neutral-500 hover:bg-neutral-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* In-Stock Toggle */}
              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="rounded border-neutral-300 text-orange-600 focus:ring-orange-500 w-4 h-4"
                  />
                  <span className="text-xs font-bold text-neutral-800">In Stock Ready</span>
                </label>
              </div>

              {/* Categories */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 mb-2">
                  Category
                </h4>
                <div className="space-y-1">
                  <button
                    onClick={() => {
                      handleSelectCategory('all');
                      setMobileFiltersOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                      selectedCategory === 'all' ? 'bg-orange-50 text-orange-600 font-bold' : 'text-neutral-700'
                    }`}
                  >
                    All Categories
                  </button>
                  {storefrontCategories.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => {
                        handleSelectCategory(cat.name, cat.slug);
                        setMobileFiltersOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                        selectedCategory === cat.name ? 'bg-orange-50 text-orange-600 font-bold' : 'text-neutral-700'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Brands */}
              {availableBrands.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 mb-2">
                    Brand
                  </h4>
                  <div className="space-y-1">
                    <button
                      onClick={() => setSelectedBrand('all')}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium ${
                        selectedBrand === 'all' ? 'bg-orange-50 text-orange-600 font-bold' : 'text-neutral-700'
                      }`}
                    >
                      All Brands
                    </button>
                    {availableBrands.map((brand) => (
                      <button
                        key={brand}
                        onClick={() => setSelectedBrand(brand)}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium ${
                          selectedBrand === brand ? 'bg-orange-50 text-orange-600 font-bold' : 'text-neutral-700'
                        }`}
                      >
                        {brand}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-neutral-200 flex gap-2">
              <button
                onClick={() => {
                  resetFilters();
                  setMobileFiltersOpen(false);
                }}
                className="flex-1 py-2.5 rounded-xl border border-neutral-300 text-xs font-bold text-neutral-700"
              >
                Reset
              </button>
              <button
                onClick={() => setMobileFiltersOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold shadow-xs"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
