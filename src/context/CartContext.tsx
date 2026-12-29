import React, { createContext, useContext, useState, useEffect } from 'react';
import { deleteDoc, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { useAuth } from './AuthContext';
import { db } from '../lib/firebase';
import { CartItem, Product, ProductVariant } from '../types';
import { getItemPriceBreakdown, calculateLineSubtotal } from '../utils/pricing';
import { isGlycerineShippingEligible } from '../utils/glycerineShipping';
import { calculateBulkDiscount } from '../utils/bulkDiscount';

interface CartContextType {
  items: CartItem[];
  addItem: (product: Product, quantity: number, variant?: ProductVariant | { attributes: Record<string, string>; price?: number; salePrice?: number; sku?: string; stock?: number; id?: string }) => void;
  addMultipleItems: (selections: Array<{ product: Product; quantity: number; variant?: ProductVariant | { attributes: Record<string, string>; price?: number; salePrice?: number; sku?: string; stock?: number; id?: string } }>) => void;
  updateQuantity: (id: string, qty: number) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
  itemCount: number;
  subtotal: number;
  catalogSubtotal: number;
  bulkDiscountAmount: number;
  bulkDiscountRate: number;
  bulkDiscountLabel: string;
  totalWeight: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = 'gauge_house_cart_v1';

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [cartFollowUpOptIn, setCartFollowUpOptIn] = useState(false);
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (!saved) return [];
      const parsed: CartItem[] = JSON.parse(saved);
      // Ensure all persisted cart items have strictly recalculated subtotals based on selling unitPrice
      return parsed.map((item) => {
        const effectiveUnit = (item.discountPrice && item.discountPrice > 0) ? item.discountPrice : item.unitPrice;
        return {
          ...item,
          weightKg: typeof item.weightKg === 'number' && !isNaN(item.weightKg) ? item.weightKg : 0,
          unitPrice: effectiveUnit,
          subtotal: calculateLineSubtotal(effectiveUnit, item.quantity),
        };
      });
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
      console.warn('Failed to save cart to localStorage', e);
    }
  }, [items]);

  // Cart recovery is opt-in only. The default is off and no cart contents leave the browser without consent.
  useEffect(() => {
    if (!user) { setCartFollowUpOptIn(false); return; }
    return onSnapshot(doc(db, 'users', user.uid), (snapshot) => {
      setCartFollowUpOptIn(Boolean(snapshot.exists() && snapshot.data().cartFollowUpOptIn === true));
    }, (error) => console.warn('Cart follow-up preference could not be read:', error));
  }, [user?.uid]);

  useEffect(() => {
    if (!user || !cartFollowUpOptIn) return;
    const leadRef = doc(db, 'cart_recovery_leads', user.uid);
    if (!items.length) {
      deleteDoc(leadRef).catch((error) => console.warn('Cleared cart lead could not be removed:', error));
      return;
    }
    const timer = window.setTimeout(() => {
      const total = items.reduce((sum, item) => sum + Number(item.subtotal || 0), 0);
      setDoc(leadRef, {
        uid: user.uid,
        customerName: user.displayName || '',
        customerEmail: user.email || '',
        items: items.slice(0, 50).map((item) => ({
          productId: item.productId,
          productTitle: item.productTitle,
          sku: item.sku || '',
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          subtotal: item.subtotal,
        })),
        total,
        status: 'open',
        updatedAt: new Date().toISOString(),
      }, { merge: true }).catch((error) => console.warn('Consented cart snapshot could not be saved:', error));
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [user?.uid, user?.displayName, user?.email, cartFollowUpOptIn, items]);

  const generateCartItemId = (productId: string, attributes?: Record<string, string>): string => {
    if (!attributes || Object.keys(attributes).length === 0) {
      return `${productId}_base`;
    }
    const sortedKeys = Object.keys(attributes).sort();
    const attrString = sortedKeys.map(k => `${k}:${attributes[k]}`).join('|');
    return `${productId}__${attrString}`;
  };

  const addItem = (
    product: Product,
    quantity: number,
    variant?: ProductVariant | { attributes: Record<string, string>; price?: number; salePrice?: number; sku?: string; stock?: number; id?: string }
  ) => {
    if (quantity <= 0) return;

    setItems((prevItems) => {
      const priceInfo = getItemPriceBreakdown(product, variant);
      const unitPrice = priceInfo.sellingPrice; // Discount Price if discount exists, else Regular Price
      const regularPrice = priceInfo.regularPrice;
      const discountPrice = priceInfo.discountPrice;
      const hasDiscount = priceInfo.hasDiscount;

      const sku = variant?.sku || product.sku || 'GH-ITEM';
      const maxStock = variant?.stock ?? product.stock ?? 999;
      const id = generateCartItemId(product.id, variant?.attributes);

      const existingIndex = prevItems.findIndex((item) => item.id === id);

      if (existingIndex > -1) {
        const existing = prevItems[existingIndex];
        const newQty = Math.min(existing.quantity + quantity, maxStock);
        const updated = [...prevItems];
        updated[existingIndex] = {
          ...existing,
          productCategory: product.category,
          productCategoryId: product.categoryId,
          glycerineShippingEligible: isGlycerineShippingEligible(product, variant?.attributes),
          unitPrice,
          regularPrice,
          discountPrice,
          hasDiscount,
          quantity: newQty,
          subtotal: calculateLineSubtotal(unitPrice, newQty),
        };
        return updated;
      } else {
        const finalQty = Math.min(quantity, maxStock);
        const newItem: CartItem = {
          id,
          productId: product.id,
          productTitle: product.title,
          productSlug: product.slug,
          productCategory: product.category,
          productCategoryId: product.categoryId,
          productImage: product.images?.[0] || 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=400&q=80',
          sku,
          selectedVariant: variant?.attributes ? {
            id: variant.id,
            attributes: variant.attributes,
          } : undefined,
          weightKg: typeof product.weightKg === 'number' && !isNaN(product.weightKg) ? product.weightKg : 0,
          glycerineShippingEligible: isGlycerineShippingEligible(product, variant?.attributes),
          unitPrice,
          regularPrice,
          discountPrice,
          hasDiscount,
          quantity: finalQty,
          subtotal: calculateLineSubtotal(unitPrice, finalQty),
          maxStock,
        };
        return [...prevItems, newItem];
      }
    });
  };

  const addMultipleItems = (
    selections: Array<{ product: Product; quantity: number; variant?: ProductVariant | { attributes: Record<string, string>; price?: number; salePrice?: number; sku?: string; stock?: number; id?: string } }>
  ) => {
    selections.forEach(sel => {
      addItem(sel.product, sel.quantity, sel.variant);
    });
  };

  const updateQuantity = (id: string, qty: number) => {
    if (qty <= 0) {
      removeItem(id);
      return;
    }
    setItems((prevItems) =>
      prevItems.map((item) => {
        if (item.id === id) {
          const validatedQty = Math.min(qty, item.maxStock || 999);
          return {
            ...item,
            quantity: validatedQty,
            subtotal: calculateLineSubtotal(item.unitPrice, validatedQty),
          };
        }
        return item;
      })
    );
  };

  const removeItem = (id: string) => {
    setItems((prevItems) => prevItems.filter((item) => item.id !== id));
  };

  const clearCart = () => {
    setItems([]);
  };

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const bulkPricing = calculateBulkDiscount(items);
  const catalogSubtotal = bulkPricing.catalogSubtotal;
  const bulkDiscountAmount = bulkPricing.discountAmount;
  const bulkDiscountRate = bulkPricing.discountRate;
  const bulkDiscountLabel = bulkPricing.discountLabel;
  const subtotal = bulkPricing.discountedSubtotal;
  const totalWeight = Math.round(items.reduce((sum, item) => sum + ((item.weightKg || 0) * item.quantity), 0) * 100) / 100;

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        addMultipleItems,
        updateQuantity,
        removeItem,
        clearCart,
        itemCount,
        subtotal,
        catalogSubtotal,
        bulkDiscountAmount,
        bulkDiscountRate,
        bulkDiscountLabel,
        totalWeight,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
