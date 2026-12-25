type Ga4Item = {
  item_id?: string;
  item_name?: string;
  item_category?: string;
  price?: number;
  quantity?: number;
};

declare global {
  interface Window {
    gtag?: (...args: any[]) => void;
    dataLayer?: Array<Record<string, unknown>>;
  }
}

/**
 * Send a GA4 recommended/custom event without exposing customer PII.
 * The direct GA4 gtag is preferred; dataLayer is the GTM fallback.
 */
export function trackGa4Event(
  eventName: string,
  parameters: Record<string, unknown> = {},
): void {
  if (typeof window === 'undefined' || !eventName.trim()) return;

  if (typeof window.gtag === 'function') {
    window.gtag('event', eventName, parameters);
    return;
  }

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event: eventName, ...parameters });
}

export function toGa4Items(
  items: Array<{
    id?: string;
    productId?: string;
    productTitle?: string;
    productCategory?: string;
    sku?: string;
    unitPrice?: number;
    quantity?: number;
  }> = [],
): Ga4Item[] {
  return items.slice(0, 200).map((item) => ({
    item_id: item.sku || item.productId || item.id || undefined,
    item_name: item.productTitle || 'Gauge House product',
    ...(item.productCategory ? { item_category: item.productCategory } : {}),
    price: Math.max(0, Number(item.unitPrice) || 0),
    quantity: Math.max(1, Number(item.quantity) || 1),
  }));
}
