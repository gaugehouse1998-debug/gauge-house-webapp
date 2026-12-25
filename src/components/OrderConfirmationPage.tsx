import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Printer,
  MessageSquare,
  ArrowRight,
  Package,
  MapPin,
  Phone,
  Mail,
  Building,
  ShieldCheck,
  Truck,
  User,
  CreditCard,
  Banknote,
  Clock
} from 'lucide-react';
import { Order } from '../types';
import { DEFAULT_STORE_SETTINGS } from '../data/defaults';
import { GAUGE_HOUSE_LOGO_DATA_URL } from '../assets/gaugeHouseAssets';
import { useStore } from '../context/StoreContext';
import { AdvancePaymentVerificationBox } from './AdvancePaymentVerificationBox';
import { AdBanner } from './AdBanner';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { formatCountdown, getOrderDeliveryEta } from '../utils/orderTimeline';
import { toGa4Items, trackGa4Event } from '../utils/analytics';

interface OrderConfirmationPageProps {
  order: Order;
  navigate: (route: string) => void;
}

export const OrderConfirmationPage: React.FC<OrderConfirmationPageProps> = ({ order: initialOrder, navigate }) => {
  const { formatPrice, settings } = useStore();
  const [liveOrder, setLiveOrder] = useState<Order>(initialOrder);
  const [now, setNow] = useState(Date.now());
  const order = liveOrder;
  const isParusInvoice = order.gstIncluded === true || order.billingEntity === 'parus_enterprises';
  const fallbackBillingProfile = isParusInvoice
    ? { ...DEFAULT_STORE_SETTINGS.billingProfiles!.parusEnterprises, ...(settings.billingProfiles?.parusEnterprises || {}) }
    : { ...DEFAULT_STORE_SETTINGS.billingProfiles!.gaugeHouse, ...(settings.billingProfiles?.gaugeHouse || {}) };
  const billingName = order.billingBusinessName || fallbackBillingProfile.legalName || (isParusInvoice ? 'Parus Enterprises' : 'Gauge House');
  const billingAddress = order.billingAddress || fallbackBillingProfile.address || '';
  const billingNtn = order.billingNtn || fallbackBillingProfile.ntn || '';
  const billingPhones = order.billingPhones?.length ? order.billingPhones : fallbackBillingProfile.phones;
  const billingEmail = order.billingEmail || fallbackBillingProfile.email || '';

  useEffect(() => {
    setLiveOrder(initialOrder);
  }, [initialOrder]);

  useEffect(() => {
    if (!initialOrder.id) return;
    const unsubscribe = onSnapshot(
      doc(db, 'orders', initialOrder.id),
      (snapshot) => {
        if (snapshot.exists()) setLiveOrder({ id: snapshot.id, ...snapshot.data() } as Order);
      },
      (error) => console.warn('Order tracking listener:', error),
    );
    return () => unsubscribe();
  }, [initialOrder.id]);

  // Record a purchase only after Gauge House verifies the customer's payment.
  // A per-order session marker prevents duplicate purchase events on re-renders or refreshes.
  const purchaseEventSent = useRef(false);
  useEffect(() => {
    if (order.paymentStatus !== 'verified' || !order.id || purchaseEventSent.current) return;

    const storageKey = `gh_ga4_purchase_sent_${order.id}`;
    try {
      if (window.sessionStorage.getItem(storageKey) === '1') {
        purchaseEventSent.current = true;
        return;
      }
      window.sessionStorage.setItem(storageKey, '1');
    } catch {
      // The in-memory ref still prevents duplicates during this page session.
    }

    purchaseEventSent.current = true;
    trackGa4Event('purchase', {
      transaction_id: order.orderNumber || order.id,
      currency: 'PKR',
      value: Math.max(0, Number(order.subtotal) || 0),
      tax: Math.max(0, Number(order.gstAmount) || 0),
      shipping: Math.max(0, Number(order.shipping) || 0),
      payment_method: order.paymentMethod || 'bank_transfer',
      items: toGa4Items(order.items || []),
    });
  }, [order.id, order.orderNumber, order.paymentStatus, order.subtotal, order.gstAmount, order.shipping, order.paymentMethod, order.items]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const deliveryEta = getOrderDeliveryEta(order);
  const deliveryRemaining = deliveryEta ? Math.max(0, deliveryEta.getTime() - now) : null;
  const isPaymentApproved = order.paymentStatus === 'verified';
  const isAwaitingAdminApproval = order.paymentStatus === 'pending_verification';
  const paymentReference = order.paymentReference ||
    `GH-PAY-${(order.orderNumber || order.id).replace(/[^a-z0-9]/gi, '').toUpperCase().slice(-12)}`;

  const handlePrint = () => {
    window.print();
  };

  const isBankTransfer = order.paymentMethod === 'bank_transfer';

  const handleWhatsAppSend = () => {
    const phone = settings.whatsappNumber?.replace(/[^0-9]/g, '') || '923354499186';
    const lines = [
      `*NEW ORDER NOTIFICATION — GAUGE HOUSE*`,
      `*Order ID:* ${order.orderNumber}`,
      `*Customer:* ${order.customer.fullName}`,
      `*Phone:* ${order.customer.phone}`,
      `*City:* ${order.customer.city}`,
      order.customer.companyName ? `*Company:* ${order.customer.companyName}` : '',
      `*Delivery Method:* ${
        order.deliveryMethod === 'self_pickup' || order.deliveryServiceName === 'Self Pickup'
          ? 'Self Pickup from Gauge House (Self Pickup)'
          : order.deliveryMethod === 'local_cargo'
          ? 'Local Cargo Delivery'
          : 'Door-to-Door Delivery'
      } (${order.deliveryServiceName || (order.deliveryMethod === 'self_pickup' ? 'Self Pickup' : order.deliveryMethod === 'local_cargo' ? 'Local Cargo' : 'TCS')})`,
      typeof order.totalWeightKg === 'number' && order.totalWeightKg > 0 ? `*Physical Consignment Weight:* ${order.totalWeightKg.toFixed(2)} KG` : '',
      typeof order.billableWeightKg === 'number' && order.billableWeightKg !== order.totalWeightKg ? `*TCS Billable Weight:* ${order.billableWeightKg.toFixed(2)} KG` : '',
      order.glycerineRequired !== undefined && order.glycerineRequired !== null ? `*Glycerine:* ${order.glycerineRequired ? 'With glycerine' : 'Without glycerine'}` : '',
      typeof order.deliveryRatePerKg === 'number' && order.deliveryRatePerKg > 0 ? `*Delivery Rate:* ${formatPrice(order.deliveryRatePerKg)}/KG` : '',
      order.deliveryTime ? `*Estimated Transit:* ${order.deliveryTime}` : '',
      `*Payment Method:* ${order.gstIncluded ? (order.paymentChannel === 'cheque_deposit' ? 'Cheque Deposit' : 'Online Payment') : 'Advance Bank Transfer (1Link / Raast)'}`,
      order.paymentChannel === 'cheque_deposit' && order.chequeNumber ? `*Cheque Number:* ${order.chequeNumber}` : '',
      `*Unique Payment Reference:* ${paymentReference}`,
      order.transactionId ? `*Bank Transaction ID (TID):* ${order.transactionId}` : '',
      order.paymentStatus ? `*Payment Status:* ${order.paymentStatus}` : '',
      `\n*Items Ordered:*`,
      ...(order.items || []).map((it, idx) => {
        const variantText = it.selectedVariant?.attributes
          ? ` (${Object.entries(it.selectedVariant.attributes).map(([k, v]) => `${k}: ${v}`).join(', ')})`
          : '';
        const weightText = typeof it.weightKg === 'number' && it.weightKg > 0 ? ` [${(it.weightKg * it.quantity).toFixed(2)} KG]` : '';
        return `${idx + 1}. ${it.productTitle}${variantText}${weightText} x ${it.quantity} = ${formatPrice(it.subtotal)}`;
      }),
      `\n*Subtotal:* ${formatPrice(order.subtotal)}`,
      `*Shipping / Cargo:* ${formatPrice(order.shipping)}`,
      '*GST:* ' + (order.gstIncluded ? '18% (' + formatPrice(order.gstAmount || 0) + ')' : 'Not selected'),
      order.glycerineRequired !== undefined && order.glycerineRequired !== null ? '*Glycerine:* ' + (order.glycerineRequired ? 'With glycerine' : 'Without glycerine') : '',
      `*Grand Total:* ${formatPrice(order.total)}`,
      order.notes ? `*Notes:* ${order.notes}` : '',
    ].filter(Boolean).join('\n');

    const url = `https://wa.me/${phone}?text=${encodeURIComponent(lines)}`;
    window.open(url, '_blank');
  };

  return (
    <div className="bg-neutral-50 min-h-screen py-10 print:bg-white print:py-0">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Top Responsive Ad Banner */}
        <AdBanner slotKey="orderConfirmationTop" className="print:hidden mb-6" />

        {/* Success Header Card */}
        <div className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-10 shadow-xs text-center print:hidden">
          <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${
            isPaymentApproved ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-700'
          }`}>
            {isPaymentApproved ? <CheckCircle2 className="w-10 h-10" /> : <Clock className="w-10 h-10" />}
          </div>

          <span className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider inline-block mb-3 ${
            isPaymentApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
          }`}>
            {isPaymentApproved
              ? 'Payment Approved · Order Confirmed'
              : isAwaitingAdminApproval
                ? 'Waiting for Admin Approval'
                : 'Order Received · Payment Awaiting'}
          </span>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight mb-2">
            Thank You, {order.customer.fullName}!
          </h1>

          <p className="text-xs sm:text-sm text-neutral-600 max-w-lg mx-auto leading-relaxed mb-6">
            {isPaymentApproved
              ? 'Your advance payment has been approved by Gauge House. Your order is confirmed and the delivery timeline is now active.'
              : isAwaitingAdminApproval
                ? 'Your payment notification has been submitted. Gauge House accounts staff are checking the bank transfer. Your order will be confirmed as soon as an administrator approves it.'
                : 'Your order details have been saved. Transfer the exact amount using the bank QR or account details below, then press “I Have Sent Payment”. Your order is confirmed only after admin approval.'}
          </p>

          <div className="p-4 rounded-xl bg-neutral-900 text-white inline-block max-w-md w-full mb-6">
            <span className="text-[11px] text-neutral-400 uppercase tracking-widest font-semibold block">
              Official Order Reference Number
            </span>
            <span className="text-2xl sm:text-3xl font-mono font-extrabold text-orange-400">
              {order.orderNumber}
            </span>
            <span className="mt-3 block text-[10px] font-bold uppercase tracking-widest text-neutral-400">Unique Payment Reference</span>
            <span className="mt-1 block font-mono text-lg font-extrabold tracking-wide text-emerald-300">{paymentReference}</span>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3 print:hidden">
            <button
              onClick={handleWhatsAppSend}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-xs transition-all cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Send Order to WhatsApp</span>
            </button>

            <button
              onClick={handlePrint}
              className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-50 text-neutral-800 border border-neutral-300 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Invoice</span>
            </button>

            <button
              onClick={() => navigate('/catalog')}
              className="px-5 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer"
            >
              <span>Continue Shopping</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Advance Payment & Bank Transfer Verification Box */}
        <div className="print:hidden">
          <AdvancePaymentVerificationBox order={order} />
        </div>

        {/* Itemized Order Details & Invoice View */}
        <div className="print-document bg-white rounded-2xl border border-neutral-200 p-6 sm:p-8 shadow-xs space-y-8 print:shadow-none print:border-neutral-300">
          {/* Business-specific invoice identity; natural document flow avoids overlap */}
          <div className="flex flex-col gap-4 border-b-2 border-neutral-900 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              {!isParusInvoice && <img src={GAUGE_HOUSE_LOGO_DATA_URL} alt="Gauge House logo" className="h-20 w-24 shrink-0 object-contain sm:h-24 sm:w-32" />}
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-orange-700">{isParusInvoice ? 'GST Billing Identity' : 'Official Business Identity'}</p>
                <h2 className="mt-1 break-words text-xl font-black text-neutral-950 sm:text-2xl">{billingName}</h2>
                {billingAddress && <p className="mt-1 whitespace-pre-line break-words text-[11px] leading-relaxed text-neutral-600">{billingAddress}</p>}
                {billingNtn && <p className="mt-1 text-[11px] text-neutral-700"><strong>NTN:</strong> {billingNtn}</p>}
                {!!billingPhones.length && <p className="mt-1 break-words text-[11px] text-neutral-700"><strong>Phone:</strong> {billingPhones.join(' · ')}</p>}
                {billingEmail && <p className="break-all text-[11px] text-neutral-700">{billingEmail}</p>}
              </div>
            </div>
            <div className="shrink-0 text-left text-xs sm:text-right">
              <h3 className="text-lg font-black uppercase tracking-wider text-neutral-900">{isParusInvoice ? 'GST Tax Invoice' : 'Sales Invoice'}</h3>
              <p className="mt-1 text-[11px] text-neutral-600">{isParusInvoice ? 'GST included at 18%' : 'Without GST'}</p>
              <p className="mt-1 font-mono font-bold text-neutral-800">{order.orderNumber}</p>
              <p className="text-[11px] text-neutral-500">{new Date(order.createdAt).toLocaleDateString()}</p>
              <p className="mt-1 text-[10px] font-bold uppercase text-orange-700">{order.status}</p>
            </div>
          </div>
          <div className="mt-4 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 print:border print:bg-white">
            <p className="text-xs font-extrabold text-neutral-950">Order and purchase through the Gauge House Android App</p>
            <a href="https://play.google.com/store/apps/details?id=com.gaugehouse.industrial&pcampaignid=web_share" target="_blank" rel="noreferrer" className="mt-1 block break-all text-[11px] font-bold text-orange-800 underline">Download Gauge House App · Google Play</a>
          </div>

          {/* Customer & Shipping Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1.5">
              <h3 className="font-bold text-neutral-900 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <User className="w-4 h-4 text-orange-600" /> Customer Information
              </h3>
              <p><strong>Name:</strong> {order.customer.fullName}</p>
              <p><strong>Phone:</strong> {order.customer.phone}</p>
              <p><strong>Email:</strong> {order.customer.email}</p>
              {order.customer.companyName && (
                <p><strong>Company:</strong> {order.customer.companyName}</p>
              )}
            </div>

            <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1.5">
              <h3 className="font-bold text-neutral-900 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-orange-600" /> Shipping &amp; Payment Details
              </h3>
              <p><strong>Address:</strong> {order.customer.address}</p>
              <p><strong>City:</strong> {order.customer.city}</p>
              <p>
                <strong>Delivery Method:</strong>{' '}
                <span className="font-semibold text-neutral-900">
                  {order.deliveryMethod === 'self_pickup' || order.deliveryServiceName === 'Self Pickup'
                    ? 'Self Pickup from Gauge House'
                    : order.deliveryMethod === 'local_cargo'
                    ? 'Local Cargo Delivery'
                    : 'Door-to-Door Delivery'}
                  {' '}({order.deliveryServiceName || ((order.deliveryMethod === 'self_pickup' || order.deliveryServiceName === 'Self Pickup') ? 'Self Pickup' : order.deliveryMethod === 'local_cargo' ? 'Local Cargo' : 'TCS')})
                </span>
              </p>
              {(order.deliveryMethod === 'self_pickup' || order.deliveryServiceName === 'Self Pickup') && (
                <p className="text-xs text-orange-800 bg-orange-50 border border-orange-200 p-2.5 rounded-lg mt-1 font-medium leading-relaxed">
                  Collect your order from Gauge House. Your parcel will be ready for self-pickup 2 days after payment confirmation. No delivery or waiting charges apply.
                </p>
              )}
              {typeof order.totalWeightKg === 'number' && order.totalWeightKg > 0 && (
                <p>
                  <strong>Physical Consignment Weight:</strong>{' '}
                  <span className="font-mono font-bold text-neutral-900">{order.totalWeightKg.toFixed(2)} KG</span>
                  {order.deliveryTime && <span className="text-neutral-500 font-sans"> • Estimated Transit: {order.deliveryTime}</span>}
                </p>
              )}
              {typeof order.billableWeightKg === 'number' && order.billableWeightKg !== order.totalWeightKg && (
                <p><strong>TCS Billable Weight:</strong> <span className="font-mono font-bold text-cyan-800">{order.billableWeightKg.toFixed(2)} KG</span></p>
              )}
              {order.glycerineRequired !== undefined && order.glycerineRequired !== null && (
                <p><strong>Glycerine Filling:</strong> {order.glycerineRequired ? 'With glycerine' : 'Without glycerine'}</p>
              )}
              <p>
                <strong>Payment Mode:</strong>{' '}
                <span className="font-semibold text-neutral-900">
                  {order.gstIncluded
                    ? (order.paymentChannel === 'cheque_deposit' ? 'Cheque Deposit' : 'Online Payment')
                    : 'Advance Bank Transfer (1Link / Raast)'}
                </span>
              </p>
              {order.paymentChannel === 'cheque_deposit' && order.chequeNumber && (
                <p><strong>Cheque Number:</strong> <span className="font-mono font-extrabold text-orange-800">{order.chequeNumber}</span></p>
              )}
              <p>
                <strong>Unique Payment Reference:</strong>{' '}
                <span className="font-mono font-extrabold text-emerald-800">{paymentReference}</span>
              </p>
              {order.transactionId && (
                <p>
                  <strong>Bank Transaction ID (TID):</strong>{' '}
                  <span className="font-mono font-bold text-neutral-900">{order.transactionId}</span>
                </p>
              )}
              {order.notes && <p><strong>Notes:</strong> {order.notes}</p>}
            </div>
          </div>

          {/* Items Table */}
          <div>
            <h3 className="text-sm font-bold text-neutral-900 uppercase tracking-wider mb-3">
              Itemized Line Items
            </h3>
            <div className="overflow-hidden rounded-xl border border-neutral-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-100 text-neutral-700 font-bold border-b border-neutral-200">
                  <tr>
                    <th className="py-3 px-4">Item & Specifications</th>
                    <th className="py-3 px-4">SKU</th>
                    <th className="py-3 px-4 text-center">Qty</th>
                    <th className="py-3 px-4 text-right">Unit Price</th>
                    <th className="py-3 px-4 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {(order.items || []).map((item) => (
                    <tr key={item.id} className="hover:bg-neutral-50">
                      <td className="py-3 px-4">
                        <p className="font-bold text-neutral-900">{item.productTitle}</p>
                        {item.selectedVariant?.attributes && (
                          <p className="text-[11px] text-orange-700 font-medium">
                            {Object.entries(item.selectedVariant.attributes)
                              .map(([k, v]) => `${k}: ${v}`)
                              .join(' | ')}
                          </p>
                        )}
                        {item.glycerineShippingEligible && order.glycerineRequired !== undefined && order.glycerineRequired !== null && (
                          <p className="text-[10px] text-cyan-700">Glycerine: {order.glycerineRequired ? 'Required' : 'Not required'}</p>
                        )}
                        {/magnehelic/i.test(item.productTitle) && (
                          <p className="text-[10px] text-neutral-500">Glycerine: Not applicable (oil-free)</p>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-neutral-600">{item.sku}</td>
                      <td className="py-3 px-4 text-center font-bold text-neutral-900">{item.quantity}</td>
                      <td className="py-3 px-4 text-right text-neutral-700">
                        {item.hasDiscount && item.regularPrice && (
                          <span className="line-through text-neutral-400 block text-[10px]">{formatPrice(item.regularPrice)}</span>
                        )}
                        <span className="font-semibold">{formatPrice(item.unitPrice)}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-neutral-900">{formatPrice(item.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Total Breakdown */}
          <div className="flex justify-end">
            <div className="w-full sm:w-64 space-y-2 text-xs">
              {order.bulkDiscountAmount ? (
                <>
                  <div className="flex justify-between text-neutral-600">
                    <span>Items Subtotal:</span>
                    <span className="font-bold text-neutral-900">{formatPrice(order.catalogSubtotal || order.subtotal + order.bulkDiscountAmount)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>{order.bulkDiscountLabel || 'Bulk Discount'}:</span>
                    <span className="font-bold">− {formatPrice(order.bulkDiscountAmount)}</span>
                  </div>
                </>
              ) : null}
              <div className="flex justify-between text-neutral-600">
                <span>Discounted Subtotal:</span>
                <span className="font-bold text-neutral-900">{formatPrice(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>Shipping ({order.deliveryServiceName || ((order.deliveryMethod === 'self_pickup' || order.deliveryServiceName === 'Self Pickup') ? 'Self Pickup' : order.deliveryMethod === 'local_cargo' ? 'Cargo' : 'Courier')}):</span>
                <span className="font-bold text-neutral-900">{formatPrice(order.shipping)}</span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>GST (18% on products):</span>
                <span className="font-bold text-neutral-900">{order.gstIncluded ? formatPrice(order.gstAmount || 0) : 'Not selected'}</span>
              </div>
              <div className="border-t border-neutral-200 pt-2 flex justify-between text-sm">
                <span className="font-bold text-neutral-900">Total:</span>
                <span className="font-extrabold text-orange-600 text-base">{formatPrice(order.total)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Delivery / self-pickup countdown appears only after the payment is approved */}
        <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs sm:p-6 print:hidden">
          {isPaymentApproved ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-700">
                  {order.deliveryMethod === 'self_pickup' || order.deliveryServiceName === 'Self Pickup'
                    ? 'Self-pickup readiness timeline'
                    : 'Delivery timeline'}
                </p>
                <h2 className="mt-1 text-base font-extrabold text-neutral-900">Order confirmed — preparation is underway</h2>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-neutral-600">
                  {order.deliveryServiceName || 'Selected delivery'} · {order.deliveryTime || 'Timeline will be confirmed by Gauge House'}
                  {deliveryEta ? ' · Countdown uses the upper end of the configured estimate.' : ''}
                </p>
                {order.verifiedAt && <p className="mt-2 text-[10px] text-neutral-500">Payment approved on {new Date(order.verifiedAt).toLocaleString()}</p>}
              </div>
              {deliveryRemaining !== null ? (
                <div className="min-w-[190px] rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center">
                  <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-emerald-800">
                    {order.deliveryMethod === 'self_pickup' || order.deliveryServiceName === 'Self Pickup' ? 'Ready for collection in' : 'Estimated arrival in'}
                  </span>
                  <strong className="mt-1 block font-mono text-2xl font-black text-emerald-900">{formatCountdown(deliveryRemaining)}</strong>
                  <span className="mt-1 block text-[9px] text-emerald-800">Estimated target · not a live courier scan</span>
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
                  Estimated timeline: {order.deliveryTime || 'Gauge House will contact you with an update.'}
                </div>
              )}
              {deliveryRemaining === 0 && (
                <p className="text-[11px] text-neutral-500 sm:max-w-[180px]">The estimated time has passed. Please contact Gauge House for the latest dispatch or collection update.</p>
              )}
            </div>
          ) : (
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <h2 className="text-sm font-extrabold text-neutral-900">Delivery countdown starts after admin payment approval</h2>
                <p className="mt-1 text-xs leading-relaxed text-neutral-600">Your selected method: {order.deliveryServiceName || 'Delivery'} · {order.deliveryTime || 'Timing will be confirmed'}. Once the bank transfer is verified, this area will show the estimated delivery or self-pickup readiness countdown.</p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
