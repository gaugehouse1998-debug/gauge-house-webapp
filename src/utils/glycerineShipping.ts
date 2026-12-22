import { CartItem, DeliveryMethodType, Product } from '../types';

/**
 * Shipping-weight concession for non-glycerine gauges:
 * - All 2.5-inch / 63 mm gauges.
 * - 4-inch / 100 mm all-stainless-steel and SS-brass gauges.
 * Magnehelic gauges are oil-free and are never included.
 */
export function isGlycerineShippingEligible(
  product: Partial<Product>,
  variantAttributes?: Record<string, string>,
): boolean {
  const specificationText = Object.entries(product.specifications || {})
    .flatMap(([key, value]) => [key, value])
    .join(' ');
  const variantText = Object.entries(variantAttributes || {})
    .flatMap(([key, value]) => [key, value])
    .join(' ');
  const text = [
    product.title || '',
    product.category || '',
    product.brand || '',
    product.sku || '',
    ...(product.tags || []),
    specificationText,
    variantText,
  ].join(' ').toLowerCase();

  // These product families are never supplied with glycerine, regardless of dial-size/spec text.
  const categoryText = [String(product.category || ''), String((product as any).categoryId || '')].join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const excludedCategories = [
    'magnehelic',
    'megnahelic',
    'diaphragm all ss',
    'accessories for gauges',
    'gauges fitting',
  ];
  if (excludedCategories.some((category) => categoryText.includes(category)) ||
      /magnehelic|megnahelic|diaphragm all ss|accessories for gauges|gauges fitting/i.test(text)) {
    return false;
  }

  const isTwoPointFiveInch =
    /(?:^|[^0-9])2\.5\s*(?:inch(?:es)?|in\b|["″])/i.test(text) ||
    /\b63\s*mm\b/i.test(text);
  if (isTwoPointFiveInch) return true;

  const isFourInch =
    /(?:^|[^0-9])4\s*(?:inch(?:es)?|in\b|["″])/i.test(text) ||
    /\b100\s*mm\b/i.test(text);
  const isAllStainless =
    /\ball\s*(?:ss|stainless(?:\s*steel)?)\b/i.test(text);
  const isSsBrass =
    /\bss\s*brass\b|\bstainless(?:\s*steel)?\s*brass\b|\bbrass\s*ss\b/i.test(text);

  return isFourInch && (isAllStainless || isSsBrass);
}

export function isCartItemGlycerineShippingEligible(item: CartItem): boolean {
  if (typeof item.glycerineShippingEligible === 'boolean') {
    return item.glycerineShippingEligible;
  }
  return isGlycerineShippingEligible(
    { title: item.productTitle, sku: item.sku, category: item.productCategory },
    item.selectedVariant?.attributes,
  );
}

export function isSinglePieceShipment(items: CartItem[]): boolean {
  if (!Array.isArray(items) || items.length === 0) return false;

  // Cart quantities can be restored from persisted browser state; normalize them
  // and classify by the total number of physical units in the parcel.
  const totalPieces = items.reduce((sum, item) => {
    const quantity = Number(item?.quantity ?? 0);
    return sum + (Number.isFinite(quantity) && quantity > 0 ? quantity : 0);
  }, 0);

  return Math.abs(totalPieces - 1) < 1e-9;
}

export function getBillableShippingWeight(
  items: CartItem[],
  glycerineRequired: boolean,
  deliveryMethod: DeliveryMethodType,
): number {
  const actualWeight = items.reduce(
    (sum, item) => sum + Math.max(0, Number(item.weightKg) || 0) * Math.max(0, Number(item.quantity) || 0),
    0,
  );

  // Self Pickup has no courier charge and does not need a minimum billable weight.
  if (deliveryMethod === 'self_pickup') {
    return Math.round(actualWeight * 100) / 100;
  }

  // A single physical piece is billed at a minimum of 1.00 kg for either courier
  // (Door-to-Door/TCS/Leopard) or Local Cargo, regardless of glycerine selection.
  // If the actual parcel weighs more than 1.00 kg, bill the actual weight.
  if (isSinglePieceShipment(items)) {
    return Math.round(Math.max(actualWeight, 1) * 100) / 100;
  }

  // The glycerine concession is specific to door-to-door courier/TCS, not local cargo or pickup.
  if (glycerineRequired || deliveryMethod !== 'door_to_door') {
    return Math.round(actualWeight * 100) / 100;
  }

  const eligibleWeight = items.reduce((sum, item) => {
    if (!isCartItemGlycerineShippingEligible(item)) return sum;
    return sum + Math.max(0, Number(item.weightKg) || 0) * Math.max(0, Number(item.quantity) || 0);
  }, 0);

  return Math.round(Math.max(0, actualWeight - eligibleWeight * 0.5) * 100) / 100;
}
