import { CartItem } from '../types';

export interface BulkDiscountBreakdown {
  catalogSubtotal: number;
  discountAmount: number;
  discountRate: number;
  discountLabel: string;
  discountedSubtotal: number;
  totalQuantity: number;
  distinctProducts: number;
}

/**
 * Bulk pricing policy:
 * - One product type: 16–24 units = 5%; 25+ = 10%.
 * - Mixed product types: 16–24 total units = 2%; 25+ = 3%.
 * Thresholds count total pieces, while product diversity counts unique product IDs.
 */
export function calculateBulkDiscount(items: CartItem[]): BulkDiscountBreakdown {
  const catalogSubtotal = items.reduce((sum, item) => sum + (Number(item.subtotal) || 0), 0);
  const totalQuantity = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const distinctProducts = new Set(items.map((item) => item.productId)).size;

  let discountRate = 0;
  let discountLabel = '';

  if (totalQuantity > 15 && distinctProducts > 0) {
    if (distinctProducts === 1) {
      discountRate = totalQuantity >= 25 ? 0.10 : 0.05;
      discountLabel = totalQuantity >= 25 ? '10% single-product bulk discount' : '5% single-product bulk discount';
    } else {
      discountRate = totalQuantity >= 25 ? 0.03 : 0.02;
      discountLabel = totalQuantity >= 25 ? '3% mixed-products discount' : '2% mixed-products discount';
    }
  }

  const discountAmount = Math.round(catalogSubtotal * discountRate);
  return {
    catalogSubtotal,
    discountAmount,
    discountRate,
    discountLabel,
    discountedSubtotal: Math.max(0, catalogSubtotal - discountAmount),
    totalQuantity,
    distinctProducts,
  };
}
