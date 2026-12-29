import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc, collection, doc, onSnapshot, query, setDoc, updateDoc, where,
} from 'firebase/firestore';
import {
  Building2, CalendarClock, CheckCircle2, ClipboardList, Copy, ExternalLink, FileSpreadsheet, Headphones,
  MapPin, Package, PhoneCall, Repeat2, Send, ShieldCheck, Star, Truck, Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useStore } from '../context/StoreContext';
import { db } from '../lib/firebase';
import { subscribeToUserOrders } from '../services/firestoreService';
import { Order, Product, ProductVariant } from '../types';

type HubTab = 'orders' | 'bulk' | 'support' | 'source' | 'callback' | 'addresses' | 'reminders' | 'reviews' | 'pricing';
interface RequestRow { id: string; uid: string; status: string; createdAt: string; updatedAt?: string; [key: string]: any; }
interface DeliveryAddress { id: string; label: string; recipient: string; phone: string; address: string; city: string; }
interface RfqLine { productName: string; sku: string; quantity: number; specifications: string; }
const inputClass = 'mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100';
const labelClass = 'block text-xs font-bold text-neutral-700';
const cardClass = 'rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6';
const emptyRows = (name: string) => 'No ' + name + ' submitted yet.';
const GOOGLE_REVIEW_URL = 'https://www.google.com/maps/search/?api=1&query=Gauge%20House%2C%20Lahore&query_place_id=ChIJX2SIHgAbGTkRZL6wjHEqt1A';
const dateLabel = (value?: string) => {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? 'Date pending' : date.toLocaleDateString();
};
const safeStatus = (value: unknown) => String(value || 'new').replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const parseCsv = (source: string): RfqLine[] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '"' && quoted && source[index + 1] === '"') { cell += '"'; index += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { row.push(cell.trim()); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      row.push(cell.trim()); cell = '';
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += char;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  if (!rows.length) return [];
  const first = rows[0].map((value) => value.toLowerCase());
  const hasHeader = first.some((value) => ['product', 'product name', 'model', 'sku', 'quantity', 'qty'].includes(value));
  const headers = hasHeader ? first : [];
  const body = hasHeader ? rows.slice(1) : rows;
  const indexOf = (names: string[], fallback: number) => {
    const found = headers.findIndex((value) => names.includes(value));
    return found >= 0 ? found : fallback;
  };
  const productIndex = indexOf(['product', 'product name', 'model', 'description'], 0);
  const skuIndex = indexOf(['sku', 'part number', 'part no'], 1);
  const qtyIndex = indexOf(['quantity', 'qty', 'amount'], 2);
  const specIndex = indexOf(['specification', 'specifications', 'range', 'notes'], 3);
  return body.map((values) => ({
    productName: String(values[productIndex] || values[0] || '').trim().slice(0, 180),
    sku: String(values[skuIndex] || '').trim().slice(0, 80),
    quantity: Math.max(1, Math.min(100000, Number(values[qtyIndex] || 1) || 1)),
    specifications: String(values[specIndex] || '').trim().slice(0, 500),
  })).filter((item) => item.productName || item.sku).slice(0, 100);
};

export const BusinessOperationsPage: React.FC<{
  navigate: (route: string) => void;
  initialTab?: HubTab;
}> = ({ navigate, initialTab = 'orders' }) => {
  const { user, customerProfile } = useAuth();
  const { publishedProducts, formatPrice } = useStore();
  const { addItem } = useCart();
  const [tab, setTab] = useState<HubTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [quotes, setQuotes] = useState<RequestRow[]>([]);
  const [tickets, setTickets] = useState<RequestRow[]>([]);
  const [sourceRequests, setSourceRequests] = useState<RequestRow[]>([]);
  const [callbackRequests, setCallbackRequests] = useState<RequestRow[]>([]);
  const [bulkRequests, setBulkRequests] = useState<RequestRow[]>([]);
  const [priceRequests, setPriceRequests] = useState<RequestRow[]>([]);
  const [reminders, setReminders] = useState<RequestRow[]>([]);
  const [reviews, setReviews] = useState<RequestRow[]>([]);
  const [addresses, setAddresses] = useState<DeliveryAddress[]>([]);
  const [cartFollowUp, setCartFollowUp] = useState(false);
  const [recentViewed, setRecentViewed] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [quoteNotes, setQuoteNotes] = useState<Record<string, string>>({});
  const [addressForm, setAddressForm] = useState({ label: '', recipient: '', phone: '', address: '', city: '' });
  const [reviewChoice, setReviewChoice] = useState('');
  const [reviewRating, setReviewRating] = useState('5');
  const [reviewText, setReviewText] = useState('');
  const [lastSubmittedReview, setLastSubmittedReview] = useState('');
  const [googleReviewCopied, setGoogleReviewCopied] = useState(false);

  const [supportForm, setSupportForm] = useState({ subject: '', category: 'Order / Delivery', description: '' });
  const [sourceForm, setSourceForm] = useState({ productName: '', brand: '', model: '', quantity: '1', specifications: '' });
  const [callbackForm, setCallbackForm] = useState({ phone: customerProfile?.phone || '', preferredTime: 'Business hours', reason: 'Product enquiry' });
  const [reminderForm, setReminderForm] = useState({ instrument: '', serial: '', dueDate: '', notes: '' });
  const [pricingForm, setPricingForm] = useState({ company: customerProfile?.companyName || '', skus: '', notes: '' });

  useEffect(() => {
    if (!user) return;
    const stop = [
      subscribeToUserOrders(user.uid, setOrders, (err) => console.warn('Business hub orders:', err)),
      onSnapshot(query(collection(db, 'quotation_requests'), where('customerUid', '==', user.uid)), (snap) => setQuotes(snap.docs.map((item) => ({ id: item.id, ...item.data() } as RequestRow))), (err) => console.warn('Business hub quotations:', err)),
      onSnapshot(query(collection(db, 'support_tickets'), where('uid', '==', user.uid)), (snap) => setTickets(snap.docs.map((item) => ({ id: item.id, ...item.data() } as RequestRow))), (err) => console.warn('Support tickets:', err)),
      onSnapshot(query(collection(db, 'product_sourcing_requests'), where('uid', '==', user.uid)), (snap) => setSourceRequests(snap.docs.map((item) => ({ id: item.id, ...item.data() } as RequestRow))), (err) => console.warn('Product sourcing:', err)),
      onSnapshot(query(collection(db, 'callback_requests'), where('uid', '==', user.uid)), (snap) => setCallbackRequests(snap.docs.map((item) => ({ id: item.id, ...item.data() } as RequestRow))), (err) => console.warn('Callback requests:', err)),
      onSnapshot(query(collection(db, 'bulk_rfq_requests'), where('uid', '==', user.uid)), (snap) => setBulkRequests(snap.docs.map((item) => ({ id: item.id, ...item.data() } as RequestRow))), (err) => console.warn('Bulk RFQs:', err)),
      onSnapshot(query(collection(db, 'custom_pricing_requests'), where('uid', '==', user.uid)), (snap) => setPriceRequests(snap.docs.map((item) => ({ id: item.id, ...item.data() } as RequestRow))), (err) => console.warn('Pricing requests:', err)),
      onSnapshot(query(collection(db, 'calibration_reminders'), where('uid', '==', user.uid)), (snap) => setReminders(snap.docs.map((item) => ({ id: item.id, ...item.data() } as RequestRow))), (err) => console.warn('Calibration reminders:', err)),
      onSnapshot(query(collection(db, 'product_reviews'), where('uid', '==', user.uid)), (snap) => setReviews(snap.docs.map((item) => ({ id: item.id, ...item.data() } as RequestRow))), (err) => console.warn('Product reviews:', err)),
      onSnapshot(doc(db, 'users', user.uid), (snap) => {
        const data = snap.exists() ? snap.data() : {};
        setAddresses(Array.isArray(data.savedDeliveryAddresses) ? data.savedDeliveryAddresses as DeliveryAddress[] : []);
        setCartFollowUp(data.cartFollowUpOptIn === true);
      }, (err) => console.warn('Business preferences:', err)),
    ];
    return () => stop.forEach((unsubscribe) => unsubscribe());
  }, [user]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('gh_recently_viewed_products') || '[]');
      setRecentViewed(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string').slice(0, 12) : []);
    } catch { setRecentViewed([]); }
  }, []);

  const reorderOutstanding = useMemo(() => orders.filter((order) => !['verified', 'paid'].includes(String(order.paymentStatus || '').toLowerCase()) && !['cancelled'].includes(String(order.status || '').toLowerCase())), [orders]);
  const awaitingAmount = reorderOutstanding.reduce((sum, order) => sum + Math.max(0, Number(order.total || 0) - Number(order.paidAmount || 0)), 0);
  const reviewOptions = orders.flatMap((order) => (order.items || []).map((line) => ({
    value: order.id + '|' + line.productId,
    label: (order.orderNumber || order.id) + ' — ' + line.productTitle,
    orderId: order.id,
    orderNumber: order.orderNumber,
    productId: line.productId,
    productTitle: line.productTitle,
  })));
  const selectedReviewOption = reviewOptions.find((option) => option.value === reviewChoice);

  const submit = async (collectionName: string, data: Record<string, unknown>, success: string) => {
    if (!user) return;
    setBusy(true); setNotice(''); setError('');
    try {
      const now = new Date().toISOString();
      await addDoc(collection(db, collectionName), {
        ...data,
        uid: user.uid,
        customerName: customerProfile?.name || user.displayName || '',
        customerEmail: user.email || '',
        companyName: customerProfile?.companyName || '',
        status: 'new',
        createdAt: now,
        updatedAt: now,
      });
      setNotice(success);
    } catch (err) {
      console.error(collectionName + ' submission failed:', err);
      setError(err instanceof Error ? err.message : 'Your request could not be submitted.');
    } finally { setBusy(false); }
  };

  const reorder = (order: Order) => {
    let added = 0;
    let skipped = 0;
    (order.items || []).forEach((line) => {
      const product = publishedProducts.find((item) => item.id === line.productId && item.published && item.stock > 0);
      if (!product) { skipped += 1; return; }
      const attrs = line.selectedVariant?.attributes || {};
      let variant: ProductVariant | undefined;
      if (Object.keys(attrs).length) {
        variant = product.variants?.find((item) => item.enabled && item.stock > 0 && Object.entries(attrs).every(([key, value]) => item.attributes?.[key] === value));
        if (!variant) { skipped += 1; return; }
      }
      addItem(product, Math.max(1, line.quantity), variant); added += 1;
    });
    if (added) {
      if (skipped) setNotice(added + ' line(s) restored at current catalogue prices. ' + skipped + ' unavailable line(s) were skipped. Review your cart before ordering.');
      navigate('/cart');
    } else setError('No items in this old order are currently available. Send a product sourcing request instead.');
  };

  const saveAddress = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !addressForm.label.trim() || !addressForm.address.trim() || !addressForm.city.trim()) { setError('Enter an address label, complete address and city.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const next = [...addresses, { ...addressForm, id: 'addr_' + Date.now() }];
      await setDoc(doc(db, 'users', user.uid), { savedDeliveryAddresses: next }, { merge: true });
      setAddressForm({ label: '', recipient: '', phone: '', address: '', city: '' });
      setNotice('Delivery address saved to your business profile.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Address could not be saved.'); }
    finally { setBusy(false); }
  };

  const removeAddress = async (id: string) => {
    if (!user) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'users', user.uid), { savedDeliveryAddresses: addresses.filter((item) => item.id !== id) }, { merge: true });
      setNotice('Saved delivery address removed.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not remove the address.'); }
    finally { setBusy(false); }
  };

  const decideQuote = async (quote: RequestRow, decision: 'accepted' | 'rejected' | 'revision_requested') => {
    if (!user) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await updateDoc(doc(db, 'quotation_requests', quote.id), {
        customerDecision: decision,
        customerDecisionAt: new Date().toISOString(),
        customerDecisionNotes: String(quoteNotes[quote.id] || '').trim().slice(0, 500),
      });
      setNotice('Your quotation decision was sent to Gauge House.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send quotation decision.'); }
    finally { setBusy(false); }
  };

  const submitCsv = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!csvFile) { setError('Choose a CSV file first.'); return; }
    if (csvFile.size > 250 * 1024) { setError('CSV file must be 250 KB or smaller.'); return; }
    try {
      const lines = parseCsv(await csvFile.text());
      if (!lines.length) { setError('No usable product rows found. Include product name or SKU and quantity.'); return; }
      await submit('bulk_rfq_requests', { fileName: csvFile.name, items: lines, itemCount: lines.length, notes: 'CSV uploaded by customer.' }, 'Bulk RFQ submitted with ' + lines.length + ' line(s).');
      setCsvFile(null);
      const input = document.getElementById('gh-bulk-rfq-file') as HTMLInputElement | null;
      if (input) input.value = '';
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not read this CSV file.'); }
  };

  const submitReview = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !selectedReviewOption || !reviewText.trim()) { setError('Select a purchased product and write a review.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const now = new Date().toISOString();
      const submittedText = reviewText.trim().slice(0, 1000);
      await addDoc(collection(db, 'product_reviews'), {
        uid: user.uid, customerName: customerProfile?.name || user.displayName || 'Verified customer',
        orderId: selectedReviewOption.orderId, orderNumber: selectedReviewOption.orderNumber,
        productId: selectedReviewOption.productId, productTitle: selectedReviewOption.productTitle,
        rating: Number(reviewRating), review: submittedText,
        status: 'pending_review', createdAt: now, updatedAt: now,
      });
      setLastSubmittedReview(submittedText);
      setGoogleReviewCopied(false);
      setNotice('Your verified-purchase review has been submitted to Gauge House. To also publish it on Google Maps, open the Google listing below and submit the review yourself while signed into your Google account.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not submit review.'); }
    finally { setBusy(false); }
  };

  const toggleCartFollowUp = async (enabled: boolean) => {
    if (!user) return;
    setCartFollowUp(enabled);
    try {
      await setDoc(doc(db, 'users', user.uid), { cartFollowUpOptIn: enabled }, { merge: true });
      setNotice(enabled ? 'You opted in to a follow-up about an unfinished cart.' : 'Cart follow-up consent has been turned off.');
    } catch (err) { setCartFollowUp(!enabled); setError(err instanceof Error ? err.message : 'Preference could not be saved.'); }
  };

  const tabs: Array<{ id: HubTab; name: string; icon: React.ElementType }> = [
    { id: 'orders', name: 'Orders & Quotes', icon: Truck },
    { id: 'bulk', name: 'Bulk RFQ', icon: FileSpreadsheet },
    { id: 'support', name: 'Support Desk', icon: Headphones },
    { id: 'source', name: 'Find a Product', icon: Package },
    { id: 'callback', name: 'Callback', icon: PhoneCall },
    { id: 'addresses', name: 'Delivery Addresses', icon: MapPin },
    { id: 'reminders', name: 'Calibration Reminders', icon: CalendarClock },
    { id: 'reviews', name: 'Product Reviews', icon: Star },
    { id: 'pricing', name: 'Business Pricing', icon: Building2 },
  ];

  const recentProducts = recentViewed.map((id) => publishedProducts.find((item) => item.id === id)).filter((item): item is Product => Boolean(item));
  const recommendations = publishedProducts.filter((item) => item.published && item.stock > 0 && (recentProducts[0] ? item.categoryId === recentProducts[0].categoryId : item.featured)).filter((item) => !recentViewed.includes(item.id)).slice(0, 4);

  return (
    <div className="min-h-screen bg-neutral-50 py-8">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <section className="mb-6 rounded-3xl bg-neutral-900 p-6 text-white sm:p-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-300"><Building2 className="h-4 w-4" /> Business operations workspace</p>
              <h1 className="text-2xl font-black sm:text-3xl">Industrial Procurement Hub</h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-300">Track purchases, approve quotations, upload bulk RFQs, request support and manage your factory delivery details from one place.</p>
            </div>
            <button onClick={() => navigate('/portal')} className="rounded-xl border border-neutral-600 px-4 py-2.5 text-xs font-bold hover:bg-neutral-800">Open Business Portal</button>
          </div>
        </section>

        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className={cardClass}><p className="text-xs font-semibold text-neutral-500">Orders</p><p className="mt-2 text-2xl font-black">{orders.length}</p></div>
          <div className={cardClass}><p className="text-xs font-semibold text-neutral-500">Quotations</p><p className="mt-2 text-2xl font-black">{quotes.length}</p></div>
          <div className={cardClass}><p className="text-xs font-semibold text-neutral-500">Open support tickets</p><p className="mt-2 text-2xl font-black">{tickets.filter((item) => !['closed', 'resolved'].includes(item.status)).length}</p></div>
          <div className={cardClass}><p className="text-xs font-semibold text-neutral-500">Awaiting payment / verification</p><p className="mt-2 text-xl font-black text-orange-700">{formatPrice(awaitingAmount)}</p></div>
        </div>

        <nav className="mb-5 flex gap-2 overflow-x-auto rounded-2xl border border-neutral-200 bg-white p-2">
          {tabs.map((item) => { const Icon = item.icon; return <button key={item.id} onClick={() => { setTab(item.id); setNotice(''); setError(''); }} className={'flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold ' + (tab === item.id ? 'bg-orange-600 text-white' : 'text-neutral-600 hover:bg-neutral-100')}><Icon className="h-4 w-4" />{item.name}</button>; })}
        </nav>

        {notice && <div role="status" className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="h-4 w-4 shrink-0" />{notice}</div>}
        {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

        {tab === 'orders' && <div className="space-y-5">
          <section className={cardClass}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-extrabold">Live Order Tracking</h2><p className="mt-1 text-xs text-neutral-500">Status is updated by Gauge House. Courier scan events are shown only when a tracking reference has been entered.</p></div><button onClick={() => navigate('/account')} className="rounded-lg border border-neutral-300 px-3 py-2 text-xs font-bold">Full order history</button></div>
            <div className="space-y-4">{orders.map((order) => {
              const status = String(order.status || order.orderStatus || 'new').toLowerCase();
              const stages = ['payment_pending', 'confirmed', 'processing', 'shipped', 'completed'];
              const stageIndex = status.includes('payment') ? 0 : status === 'new' ? 0 : stages.indexOf(status);
              const trackingNumber = String((order as any).trackingNumber || '');
              return <article key={order.id} className="rounded-xl border border-neutral-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-extrabold">{order.orderNumber}</h3><p className="mt-1 text-xs text-neutral-500">{dateLabel(order.createdAt)} · {order.items.length} item line(s)</p></div><div className="text-right"><span className="rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-bold text-orange-800">{safeStatus(status)}</span><p className="mt-2 text-sm font-extrabold">{formatPrice(order.total || 0)}</p></div></div>
                <div className="mt-4 grid grid-cols-5 gap-1">{['Placed', 'Confirmed', 'Processing', 'Dispatched', 'Delivered'].map((label, index) => <div key={label}><div className={'h-1.5 rounded-full ' + (stageIndex >= index ? 'bg-orange-500' : 'bg-neutral-200')} /><p className="mt-1 text-[9px] font-semibold text-neutral-500 sm:text-[10px]">{label}</p></div>)}</div>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-neutral-600">{order.deliveryEtaAt && <span>Estimated delivery / pickup: <strong>{dateLabel(order.deliveryEtaAt)}</strong></span>}{trackingNumber && <span>Tracking reference: <strong>{trackingNumber}</strong></span>}{(order as any).deliveryServiceName && <span>Service: <strong>{String((order as any).deliveryServiceName)}</strong></span>}</div>
                <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-neutral-100 pt-3"><span className="text-xs text-neutral-500">{order.paymentStatus === 'verified' ? 'Payment verified' : 'Payment status: ' + safeStatus(order.paymentStatus)}</span><button onClick={() => reorder(order)} className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-2 text-xs font-bold text-white"><Repeat2 className="h-3.5 w-3.5" /> Reorder at current prices</button></div>
              </article>;
            })}{!orders.length && <p className="text-sm text-neutral-500">{emptyRows('orders')}</p>}</div>
          </section>
          <section className={cardClass}>
            <h2 className="mb-3 text-lg font-extrabold">Quotation Approval</h2>
            <div className="space-y-3">{quotes.map((quote) => <article key={quote.id} className="rounded-xl border border-neutral-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><div><strong className="text-sm">{String(quote.quotationNumber || quote.id)}</strong><p className="mt-1 text-xs text-neutral-500">{dateLabel(quote.createdAt)}</p></div><span className="rounded-full bg-neutral-100 px-2 py-1 text-[10px] font-bold">{safeStatus(quote.status)}</span></div>
              <p className="mt-2 text-xs text-neutral-600">{(quote.items || []).length} requested line(s) · {formatPrice(Number(quote.total || 0))}</p>
              {quote.adminNotes && <p className="mt-2 rounded-lg bg-neutral-50 p-3 text-xs text-neutral-700">Gauge House: {String(quote.adminNotes)}</p>}
              {quote.customerDecision && <p className="mt-2 text-xs font-semibold text-orange-700">Your latest decision: {safeStatus(quote.customerDecision)}</p>}
              {['sent', 'follow_up', 'revise'].includes(String(quote.status)) && !quote.customerDecision && <div className="mt-3 space-y-2"><textarea rows={2} value={quoteNotes[quote.id] || ''} onChange={(event) => setQuoteNotes({ ...quoteNotes, [quote.id]: event.target.value })} placeholder="Optional note for Gauge House" className={inputClass} /><div className="flex flex-wrap gap-2"><button disabled={busy} onClick={() => decideQuote(quote, 'accepted')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white">Accept quotation</button><button disabled={busy} onClick={() => decideQuote(quote, 'revision_requested')} className="rounded-lg border border-orange-300 px-3 py-2 text-xs font-bold text-orange-800">Request revision</button><button disabled={busy} onClick={() => decideQuote(quote, 'rejected')} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">Decline</button></div></div>}
            </article>)}{!quotes.length && <p className="text-sm text-neutral-500">No quotations linked to this account yet.</p>}</div>
          </section>
          <section className={cardClass}>
            <h2 className="mb-3 text-lg font-extrabold">Recently Viewed & Recommended</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[...recentProducts, ...recommendations].slice(0, 8).map((product) => <div key={product.id} className="rounded-xl border border-neutral-200 p-3"><button onClick={() => navigate('/product/' + product.slug + '~' + encodeURIComponent(product.id))} className="w-full text-left"><img src={product.images?.[0]} alt={product.title} className="mb-2 h-24 w-full rounded-lg bg-neutral-100 object-contain" /><strong className="line-clamp-2 text-xs">{product.title}</strong><span className="mt-1 block text-xs font-bold text-orange-700">{formatPrice(product.salePrice || product.price)}</span><span className="text-[10px] text-neutral-500">{product.stock > 0 ? 'In stock — confirm availability' : 'Availability on request'}</span></button></div>)}</div>
            {!recentProducts.length && !recommendations.length && <p className="text-sm text-neutral-500">Your recently viewed and recommended products will appear here.</p>}
          </section>
        </div>}

        {tab === 'bulk' && <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={submitCsv} className={cardClass}><h2 className="text-lg font-extrabold">Bulk RFQ — Upload CSV</h2><p className="mt-1 text-sm text-neutral-500">Prepare one row per required instrument. Suggested columns: Product Name, SKU, Quantity, Specifications. Up to 100 lines and 250 KB.</p><label className={labelClass + ' mt-4'}>CSV file<input id="gh-bulk-rfq-file" type="file" accept=".csv,text/csv" onChange={(event) => setCsvFile(event.target.files?.[0] || null)} required className={inputClass} /></label>{csvFile && <p className="mt-2 text-xs text-neutral-500">{csvFile.name} · {(csvFile.size / 1024).toFixed(1)} KB</p>}<button disabled={busy} className="mt-4 w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Submitting…' : 'Submit Bulk RFQ'}</button><p className="mt-3 text-[11px] text-neutral-500">The uploaded CSV is parsed into quotation lines; the file itself is not permanently stored.</p></form>
          <section className={cardClass}><h2 className="mb-4 text-lg font-extrabold">Submitted Bulk Requests</h2><div className="space-y-3">{bulkRequests.map((item) => <article key={item.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{String(item.fileName || 'Bulk RFQ')}</strong><span className="rounded-full bg-neutral-100 px-2 py-1 text-[10px] font-bold">{safeStatus(item.status)}</span></div><p className="mt-1 text-xs text-neutral-500">{Number(item.itemCount || item.items?.length || 0)} line(s) · {dateLabel(item.createdAt)}</p></article>)}{!bulkRequests.length && <p className="text-sm text-neutral-500">{emptyRows('bulk RFQs')}</p>}</div></section>
        </div>}

        {tab === 'support' && <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={(event) => { event.preventDefault(); if (supportForm.subject.trim() && supportForm.description.trim()) { submit('support_tickets', supportForm, 'Support ticket submitted. You can track it below.'); setSupportForm({ subject: '', category: 'Order / Delivery', description: '' }); } }} className={cardClass}><h2 className="text-lg font-extrabold">Create Support Ticket</h2><p className="mt-1 text-sm text-neutral-500">Report an order, delivery, payment, account or technical issue.</p><label className={labelClass + ' mt-4'}>Category<select value={supportForm.category} onChange={(e) => setSupportForm({ ...supportForm, category: e.target.value })} className={inputClass}><option>Order / Delivery</option><option>Payment / Invoice</option><option>Product / Specification</option><option>Account / Website</option><option>Warranty / Service</option><option>Other</option></select></label><label className={labelClass + ' mt-3'}>Subject<input required maxLength={140} value={supportForm.subject} onChange={(e) => setSupportForm({ ...supportForm, subject: e.target.value })} className={inputClass} /></label><label className={labelClass + ' mt-3'}>Details<textarea required rows={4} maxLength={1500} value={supportForm.description} onChange={(e) => setSupportForm({ ...supportForm, description: e.target.value })} className={inputClass} /></label><button disabled={busy} className="mt-4 w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">Submit Ticket</button></form>
          <section className={cardClass}><h2 className="mb-4 text-lg font-extrabold">Your Support Tickets</h2><div className="space-y-3">{tickets.map((item) => <article key={item.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{String(item.subject || 'Support ticket')}</strong><span className="rounded-full bg-neutral-100 px-2 py-1 text-[10px] font-bold">{safeStatus(item.status)}</span></div><p className="mt-1 text-xs text-neutral-500">{String(item.category || '')} · {dateLabel(item.createdAt)}</p>{item.adminReply && <p className="mt-2 rounded-lg bg-blue-50 p-2 text-xs text-blue-900">Gauge House: {String(item.adminReply)}</p>}</article>)}{!tickets.length && <p className="text-sm text-neutral-500">{emptyRows('support tickets')}</p>}</div></section>
        </div>}

        {tab === 'source' && <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={(event) => { event.preventDefault(); if (sourceForm.productName.trim()) { submit('product_sourcing_requests', { ...sourceForm, quantity: Math.max(1, Number(sourceForm.quantity) || 1) }, 'Product request submitted. The sales team will review sourcing availability.'); setSourceForm({ productName: '', brand: '', model: '', quantity: '1', specifications: '' }); } }} className={cardClass}><h2 className="text-lg font-extrabold">Request a Product Not in the Catalogue</h2><label className={labelClass + ' mt-4'}>Required Product<input required value={sourceForm.productName} onChange={(e) => setSourceForm({ ...sourceForm, productName: e.target.value })} className={inputClass} placeholder="Instrument or accessory name" /></label><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className={labelClass}>Preferred Brand<input value={sourceForm.brand} onChange={(e) => setSourceForm({ ...sourceForm, brand: e.target.value })} className={inputClass} /></label><label className={labelClass}>Model / Part No.<input value={sourceForm.model} onChange={(e) => setSourceForm({ ...sourceForm, model: e.target.value })} className={inputClass} /></label></div><label className={labelClass + ' mt-3'}>Quantity<input type="number" min="1" max="100000" value={sourceForm.quantity} onChange={(e) => setSourceForm({ ...sourceForm, quantity: e.target.value })} className={inputClass} /></label><label className={labelClass + ' mt-3'}>Required Specification<textarea rows={3} value={sourceForm.specifications} onChange={(e) => setSourceForm({ ...sourceForm, specifications: e.target.value })} className={inputClass} /></label><button disabled={busy} className="mt-4 w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white">Send Product Request</button></form>
          <section className={cardClass}><h2 className="mb-4 text-lg font-extrabold">Your Product Requests</h2><div className="space-y-3">{sourceRequests.map((item) => <article key={item.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{String(item.productName)}</strong><span className="rounded-full bg-neutral-100 px-2 py-1 text-[10px] font-bold">{safeStatus(item.status)}</span></div><p className="mt-1 text-xs text-neutral-500">{String(item.brand || 'Any brand')} · {String(item.model || 'Model not specified')} · Qty {String(item.quantity || 1)}</p></article>)}{!sourceRequests.length && <p className="text-sm text-neutral-500">{emptyRows('product requests')}</p>}</div></section>
        </div>}

        {tab === 'callback' && <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={(event) => { event.preventDefault(); if (callbackForm.phone.trim()) { submit('callback_requests', callbackForm, 'Callback request submitted. Our team will contact you during your selected window.'); } }} className={cardClass}><h2 className="text-lg font-extrabold">Request a Callback</h2><p className="mt-1 text-sm text-neutral-500">Choose a contact number and the best time for our team to reach you.</p><label className={labelClass + ' mt-4'}>Phone Number<input required value={callbackForm.phone} onChange={(e) => setCallbackForm({ ...callbackForm, phone: e.target.value })} className={inputClass} /></label><label className={labelClass + ' mt-3'}>Preferred Time<select value={callbackForm.preferredTime} onChange={(e) => setCallbackForm({ ...callbackForm, preferredTime: e.target.value })} className={inputClass}><option>Business hours</option><option>Morning</option><option>Afternoon</option><option>Evening</option></select></label><label className={labelClass + ' mt-3'}>Reason<select value={callbackForm.reason} onChange={(e) => setCallbackForm({ ...callbackForm, reason: e.target.value })} className={inputClass}><option>Product enquiry</option><option>Quotation follow-up</option><option>Order support</option><option>Technical assistance</option></select></label><button disabled={busy} className="mt-4 w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white">Request Callback</button></form>
          <section className={cardClass}><h2 className="mb-4 text-lg font-extrabold">Callback Requests</h2><div className="space-y-3">{callbackRequests.map((item) => <article key={item.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{String(item.reason || 'Callback')}</strong><span className="rounded-full bg-neutral-100 px-2 py-1 text-[10px] font-bold">{safeStatus(item.status)}</span></div><p className="mt-1 text-xs text-neutral-500">{String(item.phone)} · {String(item.preferredTime)} · {dateLabel(item.createdAt)}</p></article>)}{!callbackRequests.length && <p className="text-sm text-neutral-500">{emptyRows('callback requests')}</p>}</div></section>
        </div>}

        {tab === 'addresses' && <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={saveAddress} className={cardClass}><h2 className="text-lg font-extrabold">Save Factory / Delivery Address</h2><p className="mt-1 text-sm text-neutral-500">Keep separate addresses for your head office, factory and warehouse. These are saved to your account for future order and quotation use.</p><label className={labelClass + ' mt-4'}>Address Label<input required value={addressForm.label} onChange={(e) => setAddressForm({ ...addressForm, label: e.target.value })} className={inputClass} placeholder="e.g. Lahore Factory" /></label><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className={labelClass}>Receiving Contact<input value={addressForm.recipient} onChange={(e) => setAddressForm({ ...addressForm, recipient: e.target.value })} className={inputClass} /></label><label className={labelClass}>Phone<input value={addressForm.phone} onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })} className={inputClass} /></label></div><label className={labelClass + ' mt-3'}>Complete Address<textarea required rows={3} value={addressForm.address} onChange={(e) => setAddressForm({ ...addressForm, address: e.target.value })} className={inputClass} /></label><label className={labelClass + ' mt-3'}>City<input required value={addressForm.city} onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })} className={inputClass} /></label><button disabled={busy} className="mt-4 w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white">Save Address</button></form>
          <section className={cardClass}><h2 className="mb-4 text-lg font-extrabold">Saved Addresses ({addresses.length})</h2><div className="space-y-3">{addresses.map((item) => <article key={item.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{item.label}</strong><button onClick={() => removeAddress(item.id)} className="text-xs font-bold text-red-700">Remove</button></div><p className="mt-1 text-xs text-neutral-600">{item.recipient} · {item.phone}</p><p className="mt-1 whitespace-pre-line text-xs text-neutral-500">{item.address}, {item.city}</p></article>)}{!addresses.length && <p className="text-sm text-neutral-500">No delivery addresses saved yet.</p>}</div></section>
        </div>}

        {tab === 'reminders' && <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={(event) => { event.preventDefault(); if (reminderForm.instrument.trim() && reminderForm.dueDate) { submit('calibration_reminders', reminderForm, 'Calibration reminder saved in your portal.'); setReminderForm({ instrument: '', serial: '', dueDate: '', notes: '' }); } }} className={cardClass}><h2 className="text-lg font-extrabold">Add Calibration Due Reminder</h2><p className="mt-1 text-sm text-neutral-500">Record your instrument's next due date. This is an on-site portal reminder, not an automatic email or SMS notification.</p><label className={labelClass + ' mt-4'}>Instrument / Model<input required value={reminderForm.instrument} onChange={(e) => setReminderForm({ ...reminderForm, instrument: e.target.value })} className={inputClass} /></label><label className={labelClass + ' mt-3'}>Serial Number<input value={reminderForm.serial} onChange={(e) => setReminderForm({ ...reminderForm, serial: e.target.value })} className={inputClass} /></label><label className={labelClass + ' mt-3'}>Next Calibration Due<input required type="date" min="2000-01-01" value={reminderForm.dueDate} onChange={(e) => setReminderForm({ ...reminderForm, dueDate: e.target.value })} className={inputClass} /></label><label className={labelClass + ' mt-3'}>Notes<textarea rows={2} value={reminderForm.notes} onChange={(e) => setReminderForm({ ...reminderForm, notes: e.target.value })} className={inputClass} /></label><button disabled={busy} className="mt-4 w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white">Save Reminder</button></form>
          <section className={cardClass}><h2 className="mb-4 text-lg font-extrabold">Your Calibration Schedule</h2><div className="space-y-3">{reminders.map((item) => { const due = new Date(String(item.dueDate || '') + 'T00:00:00'); const overdue = !Number.isNaN(due.getTime()) && due.getTime() < new Date(new Date().toDateString()).getTime(); return <article key={item.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{String(item.instrument)}</strong><span className={'rounded-full px-2 py-1 text-[10px] font-bold ' + (overdue ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800')}>{overdue ? 'Overdue' : 'Scheduled'}</span></div><p className="mt-1 text-xs text-neutral-500">Serial: {String(item.serial || 'Not supplied')} · Due: {dateLabel(item.dueDate)}</p><button onClick={() => submit('calibration_requests', { productName: String(item.instrument), serialNumber: String(item.serial || ''), serviceType: 'Calibration', pressureRange: '', location: '', notes: 'Reminder follow-up. ' + String(item.notes || '') }, 'Calibration service request submitted.')} className="mt-2 text-xs font-bold text-orange-700">Request calibration</button></article>; })}{!reminders.length && <p className="text-sm text-neutral-500">No calibration reminders saved.</p>}</div></section>
        </div>}

        {tab === 'reviews' && <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-4">
            <form onSubmit={submitReview} className={cardClass}>
              <h2 className="text-lg font-extrabold">Verified Purchase Review</h2>
              <p className="mt-1 text-sm text-neutral-500">Only items found in your own order history can be reviewed. This sends feedback to Gauge House for moderation on our website.</p>
              <label className={labelClass + ' mt-4'}>Purchased Product<select required value={reviewChoice} onChange={(e) => setReviewChoice(e.target.value)} className={inputClass}><option value="">Select an order item</option>{reviewOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
              <label className={labelClass + ' mt-3'}>Rating<select value={reviewRating} onChange={(e) => setReviewRating(e.target.value)} className={inputClass}><option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Average</option><option value="2">2 — Poor</option><option value="1">1 — Very poor</option></select></label>
              <label className={labelClass + ' mt-3'}>Your Review<textarea required maxLength={1000} rows={4} value={reviewText} onChange={(e) => setReviewText(e.target.value)} className={inputClass} /></label>
              <button disabled={busy} className="mt-4 w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white">Submit Website Review</button>
            </form>
            {lastSubmittedReview && <section className={cardClass}>
              <h2 className="text-lg font-extrabold">Also Review Gauge House on Google Maps</h2>
              <p className="mt-1 text-sm text-neutral-600">Your website review has been saved. Google requires customers to submit Google Maps reviews themselves from their own Google account; this website cannot post as your Gmail account.</p>
              <label className={labelClass + ' mt-4'}>Copy your review for Google<textarea readOnly rows={4} value={lastSubmittedReview} className={inputClass + ' bg-neutral-50'} /></label>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <button type="button" onClick={async () => {
                  try {
                    if (navigator.clipboard?.writeText) {
                      await navigator.clipboard.writeText(lastSubmittedReview);
                    } else {
                      const field = document.createElement('textarea');
                      field.value = lastSubmittedReview;
                      field.style.position = 'fixed';
                      field.style.opacity = '0';
                      document.body.appendChild(field);
                      field.select();
                      const copied = document.execCommand('copy');
                      document.body.removeChild(field);
                      if (!copied) throw new Error('Copy was not available in this browser.');
                    }
                    setGoogleReviewCopied(true);
                  } catch {
                    setError('Could not copy automatically. Please select the review text and copy it manually.');
                  }
                }} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-neutral-300 px-4 py-3 text-sm font-bold text-neutral-800 hover:bg-neutral-50">
                  <Copy className="h-4 w-4" />{googleReviewCopied ? 'Copied' : 'Copy Review Text'}
                </button>
                <a href={GOOGLE_REVIEW_URL} target="_blank" rel="noopener noreferrer" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white hover:bg-orange-700">
                  <ExternalLink className="h-4 w-4" />Open Google Maps
                </a>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-neutral-500">On Google Maps, choose “Write a review”, paste your text, select your honest rating and press Post. You can use any Google account you choose. No reward or discount is offered for reviews.</p>
            </section>}
          </div>
          <section className={cardClass}><h2 className="mb-4 text-lg font-extrabold">Your Submitted Reviews</h2><div className="space-y-3">{reviews.map((item) => <article key={item.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{String(item.productTitle || 'Product review')}</strong><span className="rounded-full bg-neutral-100 px-2 py-1 text-[10px] font-bold">{safeStatus(item.status)}</span></div><p className="mt-1 text-xs text-neutral-500">{'★'.repeat(Math.max(1, Math.min(5, Number(item.rating) || 1)))} · Order {String(item.orderNumber || '')}</p><p className="mt-2 text-xs text-neutral-700">{String(item.review || '')}</p></article>)}{!reviews.length && <p className="text-sm text-neutral-500">{emptyRows('reviews')}</p>}</div></section>
        </div>}

        {tab === 'pricing' && <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={(event) => { event.preventDefault(); if (pricingForm.skus.trim()) { submit('custom_pricing_requests', pricingForm, 'Business pricing request submitted. Any approved offer will be confirmed by Gauge House before checkout.'); setPricingForm({ ...pricingForm, skus: '', notes: '' }); } }} className={cardClass}><h2 className="text-lg font-extrabold">Request Company / Contract Pricing</h2><p className="mt-1 text-sm text-neutral-500">Share your company and recurring product requirements. Gauge House will review the request and confirm any agreed pricing separately.</p><label className={labelClass + ' mt-4'}>Company<input value={pricingForm.company} onChange={(e) => setPricingForm({ ...pricingForm, company: e.target.value })} className={inputClass} /></label><label className={labelClass + ' mt-3'}>Product SKU / Models<input required value={pricingForm.skus} onChange={(e) => setPricingForm({ ...pricingForm, skus: e.target.value })} className={inputClass} placeholder="Enter SKUs and expected monthly quantity" /></label><label className={labelClass + ' mt-3'}>Annual / Monthly Requirement and Notes<textarea rows={3} value={pricingForm.notes} onChange={(e) => setPricingForm({ ...pricingForm, notes: e.target.value })} className={inputClass} /></label><button disabled={busy} className="mt-4 w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white">Request Business Pricing</button></form>
          <section className={cardClass}><h2 className="mb-4 text-lg font-extrabold">Pricing Requests</h2><div className="space-y-3">{priceRequests.map((item) => <article key={item.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{String(item.company || item.companyName || 'Business pricing')}</strong><span className="rounded-full bg-neutral-100 px-2 py-1 text-[10px] font-bold">{safeStatus(item.status)}</span></div><p className="mt-1 text-xs text-neutral-600">{String(item.skus || '')}</p>{item.adminOffer && <p className="mt-2 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-900">Gauge House offer: {String(item.adminOffer)}</p>}</article>)}{!priceRequests.length && <p className="text-sm text-neutral-500">{emptyRows('business pricing requests')}</p>}</div></section>
        </div>}

        <section className="mt-6 rounded-2xl border border-blue-200 bg-blue-50 p-4">
          <label className="flex cursor-pointer items-start gap-3 text-sm text-blue-950"><input type="checkbox" checked={cartFollowUp} onChange={(event) => toggleCartFollowUp(event.target.checked)} className="mt-1 h-4 w-4 accent-orange-600" /><span><strong>Optional cart follow-up consent.</strong> Allow Gauge House to see your saved cart and contact you about an unfinished order. Turn this off any time. No cart recovery record is written without your consent.</span></label>
        </section>

        <p className="mt-4 text-[11px] leading-relaxed text-neutral-500">Order tracking reflects updates entered by Gauge House staff; it is not a live courier integration. Credit balances, company pricing, warranty coverage and calibration services are subject to written approval and confirmation by Gauge House.</p>
      </div>
    </div>
  );
};
