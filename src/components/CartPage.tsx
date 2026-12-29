import React, { useState, useEffect } from 'react';
import {
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Truck,
  Layers,
  PackageOpen,
  Scale,
  FileText
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import { calculateCartTotalWeight, calculateDeliveryFee, getAvailableDeliveryOptions } from '../utils/delivery';
import { getBillableShippingWeight, isSinglePieceShipment } from '../utils/glycerineShipping';
import { DeliveryMethodType } from '../types';
import { getProductRoute } from '../utils/seo';

interface CartPageProps {
  navigate: (route: string) => void;
}

export const CartPage: React.FC<CartPageProps> = ({ navigate }) => {
  const { items, updateQuantity, removeItem, clearCart, subtotal, catalogSubtotal, bulkDiscountAmount, bulkDiscountRate, bulkDiscountLabel, itemCount, totalWeight: contextTotalWeight } = useCart();
  const { formatPrice, settings } = useStore();
  const { user, loading: authLoading } = useAuth();
  const showGuestGstEstimate = !authLoading && !user;

  const totalWeight = typeof contextTotalWeight === 'number' && contextTotalWeight >= 0
    ? contextTotalWeight
    : calculateCartTotalWeight(items);

  const deliveryOptions = getAvailableDeliveryOptions(settings, totalWeight).map((option) => {
    const billableWeight = getBillableShippingWeight(items, true, option.method);
    return {
      ...option,
      fee: option.method === 'self_pickup' ? 0 : calculateDeliveryFee(billableWeight, option.ratePerKg),
      billableWeightKg: billableWeight,
    };
  });

  const [selectedMethod, setSelectedMethod] = useState<DeliveryMethodType>(() => {
    try {
      const saved = localStorage.getItem('gauge_house_preferred_delivery');
      if (saved === 'local_cargo' || saved === 'door_to_door' || saved === 'self_pickup') {
        return saved;
      }
    } catch {}
    return 'door_to_door';
  });

  const activeOption = deliveryOptions.find((o) => o.method === selectedMethod) || deliveryOptions[0];

  const handleSelectMethod = (m: DeliveryMethodType) => {
    setSelectedMethod(m);
    try {
      localStorage.setItem('gauge_house_preferred_delivery', m);
    } catch {}
  };

  const isFreeShipping = !isSinglePieceShipment(items) && subtotal >= settings.freeShippingThreshold && settings.freeShippingThreshold > 0;
  const isPickupSelected = activeOption?.method === 'self_pickup';
  const shippingFee = items.length === 0 ? 0 : isPickupSelected ? 0 : isFreeShipping ? 0 : (activeOption?.fee ?? 0);
  const guestGstEstimate = showGuestGstEstimate ? Math.round(subtotal * 0.18) : 0;
  const grandTotal = subtotal + shippingFee + guestGstEstimate;

  return (
    <div className="bg-neutral-50 min-h-screen py-8 pb-28 sm:pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
  
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight flex items-center gap-3">
              <ShoppingCart className="w-7 h-7 text-orange-600" />
              Industrial Order Cart
            </h1>
            <p className="text-xs sm:text-sm text-neutral-500 mt-1">
              {itemCount} total item{itemCount !== 1 ? 's' : ''} across {items.length} line{items.length !== 1 ? 's' : ''}
            </p>
          </div>

          {items.length > 0 && (
            <button
              onClick={clearCart}
              className="text-xs text-neutral-500 hover:text-red-600 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Cart</span>
            </button>
          )}
        </div>

        {items.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Items List (8 cols) */}
            <div className="lg:col-span-8 space-y-4">
              <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-xs divide-y divide-neutral-200 overflow-hidden">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                  >
                    {/* Image & Main Info */}
                    <div className="flex items-start gap-4 flex-1">
                      <img
                        src={item.productImage}
                        alt={item.productTitle}
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover bg-neutral-100 border border-neutral-200 shrink-0"
                      />

                      <div className="space-y-1">
                        <button
                          onClick={() => navigate(getProductRoute({ id: item.productId, slug: item.productSlug }))}
                          className="font-bold text-sm sm:text-base text-neutral-900 hover:text-orange-600 transition-colors text-left line-clamp-2"
                        >
                          {item.productTitle}
                        </button>

                        {/* Variant Attributes Badge */}
                        {item.selectedVariant?.attributes && Object.keys(item.selectedVariant.attributes).length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {Object.entries(item.selectedVariant.attributes).map(([attrK, attrV]) => (
                              <span
                                key={attrK}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200/80 text-[11px] font-semibold text-orange-800"
                              >
                                <span className="text-orange-600 font-bold">{attrK}:</span>
                                <span>{attrV}</span>
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="text-xs text-neutral-500 font-mono pt-1 flex items-center gap-2 flex-wrap">
                          <span>SKU: <span className="font-semibold text-neutral-700">{item.sku}</span></span>
                          {typeof item.weightKg === 'number' && item.weightKg > 0 && (
                            <span className="text-neutral-500 font-sans">
                              • Weight: <strong className="text-neutral-700">{item.weightKg.toFixed(2)} KG</strong>/unit
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-neutral-600 font-medium sm:hidden pt-1 flex items-center gap-1.5 flex-wrap">
                          <span>Unit:</span>
                          {item.hasDiscount && item.regularPrice && (
                            <span className="line-through text-neutral-400">{formatPrice(item.regularPrice)}</span>
                          )}
                          <span className="font-bold text-neutral-900">{formatPrice(item.unitPrice)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Quantity & Subtotal Controls */}
                    <div className="flex items-center justify-between sm:justify-end gap-6 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-neutral-100">
                      {/* Quantity Stepper */}
                      <div className="flex items-center border border-neutral-300 rounded-lg bg-white overflow-hidden shadow-2xs">
                        <button
                          onClick={() => updateQuantity(item.id, item.quantity - 1)}
                          className="p-2 hover:bg-neutral-100 transition-colors cursor-pointer text-neutral-600"
                          title="Decrease quantity"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min="1"
                          max={item.maxStock || 999}
                          value={item.quantity}
                          onChange={(e) => {
                            const val = parseInt(e.target.value);
                            if (!isNaN(val) && val >= 1) {
                              updateQuantity(item.id, val);
                            }
                          }}
                          className="w-12 text-center text-xs font-bold text-neutral-900 focus:outline-hidden py-1"
                        />
                        <button
                          onClick={() => updateQuantity(item.id, item.quantity + 1)}
                          disabled={item.quantity >= item.maxStock}
                          className="p-2 hover:bg-neutral-100 disabled:opacity-30 transition-colors cursor-pointer text-neutral-600"
                          title="Increase quantity"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Subtotal */}
                      <div className="text-right min-w-28">
                        <span className="text-sm sm:text-base font-extrabold text-neutral-900 block">
                          {formatPrice(item.subtotal)}
                        </span>
                        <div className="text-[11px] text-neutral-400 hidden sm:flex flex-col items-end">
                          {item.hasDiscount && item.regularPrice && (
                            <span className="line-through text-neutral-400">{formatPrice(item.regularPrice)}</span>
                          )}
                          <span>
                            {item.quantity} × <strong className="text-neutral-700">{formatPrice(item.unitPrice)}</strong>
                          </span>
                        </div>
                      </div>

                      {/* Remove */}
                      <button
                        onClick={() => removeItem(item.id)}
                        className="p-2 text-neutral-400 hover:text-red-600 transition-colors cursor-pointer rounded-lg hover:bg-red-50"
                        title="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Continue Shopping Button */}
              <div className="pt-2">
                <button
                  onClick={() => navigate('/catalog')}
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-neutral-700 hover:text-orange-600 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Continue Browsing Catalog</span>
                </button>
              </div>
            </div>

            {/* Order Summary Sidebar (4 cols) */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-white rounded-2xl border border-neutral-200/90 p-6 shadow-xs space-y-6">
                <h2 className="text-lg font-bold text-neutral-900 border-b border-neutral-100 pb-3">
                  Order Calculation
                </h2>

                <div className="space-y-3 text-sm text-neutral-600">
                  <div className="flex justify-between">
                    <span>Items Subtotal</span>
                    <span className="font-bold text-neutral-900">{formatPrice(catalogSubtotal)}</span>
                  </div>
                  {bulkDiscountAmount > 0 && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-3 text-emerald-800">
                        <span className="font-bold">{bulkDiscountLabel} ({Math.round(bulkDiscountRate * 100)}%)</span>
                        <span className="font-extrabold">− {formatPrice(bulkDiscountAmount)}</span>
                      </div>
                      <p className="text-[10px] text-emerald-700">Automatic quantity discount applied to your products.</p>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-neutral-100 pt-2">
                    <span className="font-semibold">Discounted Subtotal</span>
                    <span className="font-extrabold text-neutral-900">{formatPrice(subtotal)}</span>
                  </div>
                  {showGuestGstEstimate && (
                    <div className="rounded-lg border border-orange-100 bg-orange-50/60 px-3 py-2 text-xs">
                      <div className="flex justify-between font-semibold text-neutral-800">
                        <span>Estimated GST (18%)</span>
                        <span>{formatPrice(guestGstEstimate)}</span>
                      </div>
                      <p className="mt-1 text-[10px] text-neutral-500">Guest price preview includes 18% GST on products. Freight is separate; sign in to choose your final billing type.</p>
                    </div>
                  )}

                  {/* Consignment Total Weight */}
                  <div className="flex justify-between items-center text-xs py-1 border-y border-neutral-100">
                    <span className="flex items-center gap-1.5 text-neutral-600">
                      <Scale className="w-3.5 h-3.5 text-neutral-500" />
                      <span>Total Consignment Weight</span>
                    </span>
                    <span className="font-mono font-bold text-neutral-900 bg-neutral-100 px-2 py-0.5 rounded">
                      {totalWeight > 0 ? `${totalWeight.toFixed(2)} KG` : '0.00 KG'}
                    </span>
                  </div>

                  {/* Delivery Options Selector */}
                  <div className="pt-1">
                    <span className="block text-xs font-bold text-neutral-800 mb-2">
                      Delivery Method &amp; Cargo
                    </span>
                    <div className="space-y-2">
                      {deliveryOptions.map((opt) => (
                        <label
                          key={opt.method}
                          onClick={() => handleSelectMethod(opt.method)}
                          className={`flex items-start justify-between p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                            selectedMethod === opt.method
                              ? 'border-orange-500 bg-orange-50/50 ring-1 ring-orange-500'
                              : 'border-neutral-200 bg-neutral-50/50 hover:bg-neutral-100'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <input
                              type="radio"
                              name="cartDeliveryOption"
                              checked={selectedMethod === opt.method}
                              onChange={() => handleSelectMethod(opt.method)}
                              className="mt-0.5 text-orange-600 focus:ring-orange-500"
                            />
                            <div>
                              <span className="font-bold text-neutral-900 block">
                                {opt.name} ({opt.label})
                              </span>
                              <span className="text-[11px] text-neutral-500 block">
                                {opt.method === 'self_pickup'
                                  ? opt.deliveryTime
                                  : `Rate: ${formatPrice(opt.ratePerKg)}/KG • Transit: ${opt.deliveryTime}`}
                              </span>
                            </div>
                          </div>
                          <span className="font-bold text-neutral-900 shrink-0">
                            {opt.method === 'self_pickup' ? 'FREE' : isFreeShipping ? 'FREE' : formatPrice(opt.fee)}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {activeOption?.method !== 'self_pickup' && (
                    <div className="flex justify-between text-[11px] text-neutral-500">
                      <span>Estimated billable parcel weight</span>
                      <strong className="font-mono text-neutral-700">{(activeOption as any)?.billableWeightKg?.toFixed(2) || totalWeight.toFixed(2)} KG</strong>
                    </div>
                  )}

                  <div className="flex justify-between items-center pt-2">
                    <span>Estimated delivery charge</span>
                    <span className="font-bold text-neutral-900">
                      {isFreeShipping ? (
                        <span className="text-emerald-600 font-extrabold">FREE Delivery</span>
                      ) : (
                        formatPrice(shippingFee)
                      )}
                    </span>
                  </div>

                  <p className="rounded-lg border border-neutral-200 bg-neutral-50 p-2.5 text-[10px] leading-relaxed text-neutral-500">
                    Freight is an estimate based on the selected delivery method and current parcel weight. Checkout recalculates the final billable weight after the glycerine preference and delivery details are confirmed.
                  </p>

                  {settings.freeShippingThreshold > 0 && !isFreeShipping && (
                    <p className="text-[11px] text-neutral-500 bg-orange-50/70 p-2.5 rounded-lg border border-orange-100">
                      Add {formatPrice(settings.freeShippingThreshold - subtotal)} more for free nationwide shipping!
                    </p>
                  )}

                  <div className="border-t border-neutral-200 pt-3 flex justify-between items-baseline">
                    <div>
                      <span className="text-base font-extrabold text-neutral-900 block">{showGuestGstEstimate ? 'Total incl. estimated GST' : 'Total Amount'}</span>
                      <span className="text-[11px] text-neutral-400">{showGuestGstEstimate ? 'Products + 18% GST estimate + cargo' : 'Includes all line variants &amp; cargo'}</span>
                    </div>
                    <span className="text-2xl font-extrabold text-orange-600">
                      {formatPrice(grandTotal)}
                    </span>
                  </div>
                </div>

                {/* Checkout CTA */}
                <button
                  onClick={() => navigate('/checkout')}
                  className="hidden w-full py-3.5 px-6 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm sm:flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  onClick={() => navigate('/request-quotation')}
                  className="w-full py-3 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-900 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Request a Quotation</span>
                  <FileText className="w-4 h-4 text-orange-600" />
                </button>

                {/* Trust Badges */}
                <div className="pt-4 border-t border-neutral-100 space-y-2 text-xs text-neutral-500">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-orange-600 shrink-0" />
                    <span>Official GST/NTN Tax Invoicing Available</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-orange-600 shrink-0" />
                    <span>Secure Packaging & Industrial Transit Insurance</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Empty Cart State */
          <div className="bg-white rounded-2xl border border-neutral-200 p-12 text-center max-w-md mx-auto my-12 shadow-xs">
            <div className="w-16 h-16 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center mx-auto mb-4">
              <ShoppingCart className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-neutral-900 mb-2">Your Cart is Empty</h2>
            <p className="text-xs sm:text-sm text-neutral-500 mb-6 leading-relaxed">
              You have not added any industrial gauges, transmitters, or accessories to your cart yet.
            </p>
            <button
              onClick={() => navigate('/catalog')}
              className="px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs sm:text-sm shadow-xs transition-all cursor-pointer"
            >
              Browse Catalog
            </button>
          </div>
        )}
      </div>

      {items.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur sm:hidden pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex max-w-7xl items-center gap-3 px-3 py-3">
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold text-neutral-500">{itemCount} item{itemCount !== 1 ? 's' : ''} · estimated total</span>
              <strong className="block truncate text-base font-extrabold text-neutral-900">{formatPrice(grandTotal)}</strong>
            </div>
            <button
              type="button"
              onClick={() => navigate('/request-quotation')}
              className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-neutral-300 bg-white px-3 text-[11px] font-bold text-neutral-700"
              aria-label="Request quotation"
            >
              <FileText className="h-4 w-4 text-orange-600" />
              Quote
            </button>
            <button
              type="button"
              onClick={() => navigate('/checkout')}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-3 text-xs font-extrabold text-white shadow-sm hover:bg-orange-700"
            >
              Checkout <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
