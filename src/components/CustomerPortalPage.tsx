import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, query, setDoc, where,
} from 'firebase/firestore';
import {
  AlertCircle, Building2, CheckCircle2, ClipboardList, Download, FileText,
  Gauge, Package, ShieldCheck, Truck, UploadCloud,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useCart } from '../context/CartContext';
import { db } from '../lib/firebase';
import { subscribeToUserOrders } from '../services/firestoreService';
import { Order, ProductVariant } from '../types';

type PortalTab = 'overview' | 'quotes' | 'purchase-orders' | 'calibration' | 'warranty' | 'company';
interface QuoteRecord {
  id: string; quotationNumber?: string; status?: string; total?: number;
  createdAt?: string; adminNotes?: string;
  items?: Array<{ productId: string; productTitle: string; quantity: number; selectedVariant?: { attributes?: Record<string, string> } }>;
}
interface RequestRecord { id: string; uid: string; status: string; createdAt: string; [key: string]: unknown; }
interface PurchaseOrderRecord extends RequestRecord {
  fileName: string; fileType: string; fileSize: number; poNumber?: string; companyName?: string; notes?: string;
}
interface BillingProfile {
  id: string; legalName: string; companyName: string; address: string;
  ntn: string; strn: string; phone: string; email: string;
}
const emptyBilling: BillingProfile = { id: '', legalName: '', companyName: '', address: '', ntn: '', strn: '', phone: '', email: '' };
const asText = (value: unknown) => typeof value === 'string' ? value : '';
const dateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Recently submitted' : date.toLocaleDateString();
};
const statusClass = (status: string) => {
  const value = status.toLowerCase();
  if (['completed', 'approved', 'verified', 'sent', 'available'].includes(value)) return 'bg-emerald-100 text-emerald-800';
  if (['rejected', 'cancelled', 'closed'].includes(value)) return 'bg-red-100 text-red-800';
  if (['processing', 'reviewing', 'under_review', 'shipped'].includes(value)) return 'bg-blue-100 text-blue-800';
  return 'bg-orange-100 text-orange-800';
};
const toBase64 = (buffer: ArrayBuffer) => {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
};

export const CustomerPortalPage: React.FC<{ navigate: (route: string) => void }> = ({ navigate }) => {
  const { user, customerProfile } = useAuth();
  const { publishedProducts, formatPrice } = useStore();
  const { addItem } = useCart();
  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [orders, setOrders] = useState<Order[]>([]);
  const [quotes, setQuotes] = useState<QuoteRecord[]>([]);
  const [poRequests, setPoRequests] = useState<PurchaseOrderRecord[]>([]);
  const [calibrationRequests, setCalibrationRequests] = useState<RequestRecord[]>([]);
  const [warrantyRecords, setWarrantyRecords] = useState<RequestRecord[]>([]);
  const [stockAlerts, setStockAlerts] = useState<RequestRecord[]>([]);
  const [billingProfiles, setBillingProfiles] = useState<BillingProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [poNumber, setPoNumber] = useState('');
  const [poCompany, setPoCompany] = useState(customerProfile?.companyName || '');
  const [poNotes, setPoNotes] = useState('');
  const [poFile, setPoFile] = useState<File | null>(null);
  const [calibrationProduct, setCalibrationProduct] = useState('');
  const [calibrationSerial, setCalibrationSerial] = useState('');
  const [calibrationRange, setCalibrationRange] = useState('');
  const [calibrationService, setCalibrationService] = useState('Calibration');
  const [calibrationLocation, setCalibrationLocation] = useState(customerProfile?.city || '');
  const [calibrationNotes, setCalibrationNotes] = useState('');
  const [warrantyOrderId, setWarrantyOrderId] = useState('');
  const [warrantyProductId, setWarrantyProductId] = useState('');
  const [warrantySerial, setWarrantySerial] = useState('');
  const [warrantyPurchaseDate, setWarrantyPurchaseDate] = useState('');
  const [billingForm, setBillingForm] = useState<BillingProfile>(emptyBilling);

  useEffect(() => {
    if (!user) return;
    const unsubscribers = [
      subscribeToUserOrders(user.uid, setOrders, (err) => console.warn('Portal orders:', err)),
      onSnapshot(query(collection(db, 'quotation_requests'), where('customerUid', '==', user.uid)), (snap) => {
        const items = snap.docs.map((item) => ({ id: item.id, ...item.data() } as QuoteRecord));
        items.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setQuotes(items);
      }, (err) => console.warn('Portal quotations:', err)),
      onSnapshot(query(collection(db, 'purchase_order_requests'), where('uid', '==', user.uid)), (snap) => {
        const items = snap.docs.map((item) => ({ id: item.id, ...item.data() } as PurchaseOrderRecord));
        items.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setPoRequests(items);
      }, (err) => console.warn('Portal purchase orders:', err)),
      onSnapshot(query(collection(db, 'calibration_requests'), where('uid', '==', user.uid)), (snap) => {
        const items = snap.docs.map((item) => ({ id: item.id, ...item.data() } as RequestRecord));
        items.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setCalibrationRequests(items);
      }, (err) => console.warn('Portal calibration requests:', err)),
      onSnapshot(query(collection(db, 'warranty_registrations'), where('uid', '==', user.uid)), (snap) => {
        const items = snap.docs.map((item) => ({ id: item.id, ...item.data() } as RequestRecord));
        items.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setWarrantyRecords(items);
      }, (err) => console.warn('Portal warranty records:', err)),
      onSnapshot(query(collection(db, 'stock_alerts'), where('uid', '==', user.uid)), (snap) => {
        const items = snap.docs.map((item) => ({ id: item.id, ...item.data() } as RequestRecord));
        items.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setStockAlerts(items);
        setLoading(false);
      }, (err) => { console.warn('Portal stock alerts:', err); setLoading(false); }),
      onSnapshot(doc(db, 'users', user.uid), (snap) => {
        const saved = snap.exists() ? snap.data().savedBillingProfiles : [];
        setBillingProfiles(Array.isArray(saved) ? saved as BillingProfile[] : []);
      }, (err) => console.warn('Portal company profile:', err)),
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [user]);

  const selectedWarrantyOrder = useMemo(() => orders.find((order) => order.id === warrantyOrderId), [orders, warrantyOrderId]);
  const warrantyItems = selectedWarrantyOrder?.items || [];

  const submit = async (action: () => Promise<void>, success: string) => {
    setBusy(true); setMessage(''); setError('');
    try { await action(); setMessage(success); }
    catch (err) { console.error('Customer portal request failed:', err); setError(err instanceof Error ? err.message : 'The request could not be submitted.'); }
    finally { setBusy(false); }
  };

  const submitPurchaseOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !poFile) { setError('Please select your purchase order file.'); return; }
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(poFile.type)) { setError('Please upload a PDF, PNG or JPG file.'); return; }
    if (poFile.size > 450 * 1024) { setError('For the current free storage setup, the file must be 450 KB or smaller.'); return; }
    await submit(async () => {
      const id = 'po_' + user.uid + '_' + Date.now();
      const createdAt = new Date().toISOString();
      const metadata = {
        uid: user.uid, customerName: customerProfile?.name || user.displayName || '',
        customerEmail: user.email || '', companyName: poCompany.trim(), poNumber: poNumber.trim(),
        notes: poNotes.trim(), fileName: poFile.name, fileType: poFile.type,
        fileSize: poFile.size, status: 'new', createdAt, updatedAt: createdAt,
      };
      await setDoc(doc(db, 'purchase_order_requests', id), metadata);
      try {
        await setDoc(doc(db, 'purchase_order_files', id), {
          uid: user.uid, fileName: poFile.name, fileType: poFile.type, fileSize: poFile.size,
          fileData: toBase64(await poFile.arrayBuffer()), createdAt,
        });
      } catch (fileError) {
        await deleteDoc(doc(db, 'purchase_order_requests', id)).catch(() => undefined);
        throw fileError;
      }
      setPoNumber(''); setPoNotes(''); setPoFile(null);
      const input = document.getElementById('gh-po-file') as HTMLInputElement | null;
      if (input) input.value = '';
    }, 'Purchase order uploaded. Gauge House will review it and update its status here.');
  };

  const submitCalibration = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !calibrationProduct.trim()) { setError('Please enter the instrument or service required.'); return; }
    await submit(async () => {
      const now = new Date().toISOString();
      await addDoc(collection(db, 'calibration_requests'), {
        uid: user.uid, customerName: customerProfile?.name || user.displayName || '',
        customerEmail: user.email || '', companyName: customerProfile?.companyName || '',
        productName: calibrationProduct.trim(), serialNumber: calibrationSerial.trim(),
        pressureRange: calibrationRange.trim(), serviceType: calibrationService,
        location: calibrationLocation.trim(), notes: calibrationNotes.trim(),
        status: 'new', createdAt: now, updatedAt: now,
      });
      setCalibrationProduct(''); setCalibrationSerial(''); setCalibrationRange(''); setCalibrationNotes('');
    }, 'Calibration/service request submitted. Track its status below.');
  };

  const submitWarranty = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !selectedWarrantyOrder || !warrantyProductId || !warrantySerial.trim()) { setError('Select a purchase, product and enter its serial number.'); return; }
    const orderedItem = selectedWarrantyOrder.items.find((item) => item.id === warrantyProductId);
    if (!orderedItem) { setError('The selected item was not found in this order.'); return; }
    await submit(async () => {
      const now = new Date().toISOString();
      await addDoc(collection(db, 'warranty_registrations'), {
        uid: user.uid, orderId: selectedWarrantyOrder.id, orderNumber: selectedWarrantyOrder.orderNumber,
        productId: orderedItem.productId, productTitle: orderedItem.productTitle, sku: orderedItem.sku || '',
        serialNumber: warrantySerial.trim(), purchaseDate: warrantyPurchaseDate || selectedWarrantyOrder.createdAt,
        status: 'submitted', createdAt: now, updatedAt: now,
      });
      setWarrantySerial('');
    }, 'Warranty registration submitted for verification against your order.');
  };

  const saveBillingProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !billingForm.legalName.trim() || !billingForm.address.trim()) { setError('Legal name and billing address are required.'); return; }
    await submit(async () => {
      const profile: BillingProfile = {
        ...billingForm, id: billingForm.id || 'billing_' + Date.now(),
        legalName: billingForm.legalName.trim(), companyName: billingForm.companyName.trim(),
        address: billingForm.address.trim(), ntn: billingForm.ntn.trim(), strn: billingForm.strn.trim(),
        phone: billingForm.phone.trim(), email: billingForm.email.trim(),
      };
      const next = billingForm.id
        ? billingProfiles.map((item) => item.id === billingForm.id ? profile : item)
        : [...billingProfiles, profile];
      await setDoc(doc(db, 'users', user.uid), { savedBillingProfiles: next }, { merge: true });
      setBillingForm(emptyBilling);
    }, 'Company billing profile saved.');
  };

  const downloadPurchaseOrder = async (request: PurchaseOrderRecord) => {
    if (!user) return;
    await submit(async () => {
      const snap = await getDoc(doc(db, 'purchase_order_files', request.id));
      if (!snap.exists() || snap.data().uid !== user.uid) throw new Error('Purchase order file is unavailable.');
      const file = snap.data();
      const binary = atob(asText(file.fileData));
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      const url = URL.createObjectURL(new Blob([bytes], { type: asText(file.fileType) || request.fileType }));
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = request.fileName || 'purchase-order'; anchor.click();
      URL.revokeObjectURL(url);
    }, 'Purchase order download started.');
  };

  const rebuildQuoteCart = (quote: QuoteRecord) => {
    let added = 0; let skipped = 0;
    (quote.items || []).forEach((line) => {
      const product = publishedProducts.find((item) => item.id === line.productId && item.published && item.stock > 0);
      if (!product) { skipped += 1; return; }
      let variant: ProductVariant | undefined;
      const attrs = line.selectedVariant?.attributes || {};
      if (Object.keys(attrs).length) {
        variant = product.variants?.find((item) => item.enabled && item.stock > 0 && Object.entries(attrs).every(([key, val]) => item.attributes?.[key] === val));
        if (!variant) { skipped += 1; return; }
      } else if (product.variantDimensions?.length) {
        variant = product.variants?.find((item) => item.enabled && item.stock > 0);
        if (!variant) { skipped += 1; return; }
      }
      addItem(product, Math.max(1, Number(line.quantity) || 1), variant); added += 1;
    });
    if (added) {
      if (skipped) window.alert(added + ' line(s) added at current catalogue pricing. ' + skipped + ' unavailable line(s) were skipped. Review your cart before checkout.');
      navigate('/cart');
    } else setError('No items from this quotation are currently available. Contact Gauge House for assistance.');
  };

  const tabs: Array<{ id: PortalTab; label: string; icon: React.ElementType }> = [
    { id: 'overview', label: 'Overview', icon: Package }, { id: 'quotes', label: 'Quotations', icon: FileText },
    { id: 'purchase-orders', label: 'Purchase Orders', icon: UploadCloud }, { id: 'calibration', label: 'Calibration', icon: Gauge },
    { id: 'warranty', label: 'Warranty', icon: ShieldCheck }, { id: 'company', label: 'Company Profile', icon: Building2 },
  ];

  return (
    <div className="min-h-screen bg-neutral-50 py-8 sm:py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 rounded-3xl bg-neutral-900 p-6 text-white sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div><div className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-300"><Building2 className="h-4 w-4" /> Gauge House Business Customer Portal</div><h1 className="text-2xl font-black sm:text-3xl">Welcome, {customerProfile?.name || user?.displayName || 'Customer'}</h1><p className="mt-2 max-w-2xl text-sm text-neutral-300">Manage quotations, company billing profiles, purchase orders, warranty registrations and technical service requests.</p></div>
            <button onClick={() => navigate('/account')} className="rounded-xl border border-neutral-600 px-4 py-2.5 text-xs font-bold hover:bg-neutral-800">Account & Order History</button>
          </div>
        </div>

        <div className="mb-5 flex gap-2 overflow-x-auto rounded-2xl border border-neutral-200 bg-white p-2">
          {tabs.map((tab) => { const Icon = tab.icon; return <button key={tab.id} onClick={() => { setActiveTab(tab.id); setMessage(''); setError(''); }} className={'flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold ' + (activeTab === tab.id ? 'bg-orange-600 text-white' : 'text-neutral-600 hover:bg-neutral-100')}><Icon className="h-4 w-4" />{tab.label}</button>; })}
        </div>
        {message && <div role="status" className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{message}</div>}
        {error && <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}

        {activeTab === 'overview' && <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[['Orders', orders.length, Package], ['Quotations', quotes.length, FileText], ['Purchase Orders', poRequests.length, UploadCloud], ['Service Requests', calibrationRequests.length, Gauge]].map(([label, value, Icon]: any) => <div key={label} className="rounded-2xl border border-neutral-200 bg-white p-5"><div className="flex items-center justify-between text-xs font-semibold text-neutral-500"><span>{label}</span><Icon className="h-4 w-4 text-orange-600" /></div><p className="mt-2 text-2xl font-black text-neutral-900">{value}</p></div>)}
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-neutral-200 bg-white p-5"><h2 className="mb-4 flex items-center gap-2 text-base font-extrabold"><Truck className="h-5 w-5 text-orange-600" />Recent Orders</h2>{loading ? <p className="text-sm text-neutral-500">Loading records…</p> : orders.slice(0, 5).map((order) => <div key={order.id} className="flex items-center justify-between gap-3 border-t border-neutral-100 py-3 text-sm"><div><p className="font-bold">{order.orderNumber}</p><p className="text-xs text-neutral-500">{dateLabel(order.createdAt)}</p></div><div className="text-right"><span className={'rounded-full px-2 py-1 text-[10px] font-bold ' + statusClass(String(order.status))}>{order.status}</span><p className="mt-1 text-xs font-bold">{formatPrice(order.total || 0)}</p></div></div>)}{!loading && !orders.length && <p className="text-sm text-neutral-500">Your orders will appear here.</p>}</section>
            <section className="rounded-2xl border border-neutral-200 bg-white p-5"><h2 className="mb-4 flex items-center gap-2 text-base font-extrabold"><ClipboardList className="h-5 w-5 text-orange-600" />Latest Quotations</h2>{quotes.slice(0, 5).map((quote) => <div key={quote.id} className="flex items-center justify-between gap-3 border-t border-neutral-100 py-3 text-sm"><div><p className="font-bold">{quote.quotationNumber || quote.id}</p><p className="text-xs text-neutral-500">{dateLabel(quote.createdAt || '')}</p></div><span className={'rounded-full px-2 py-1 text-[10px] font-bold ' + statusClass(quote.status || 'new')}>{quote.status || 'new'}</span></div>)}{!quotes.length && <p className="text-sm text-neutral-500">Your quotation requests will appear here.</p>}</section>
          </div>
          <section className="rounded-2xl border border-neutral-200 bg-white p-5"><h2 className="mb-3 flex items-center gap-2 text-base font-extrabold">Stock Watchlist</h2>{stockAlerts.length ? <div className="grid gap-3 sm:grid-cols-2">{stockAlerts.map((alert) => { const product = publishedProducts.find((item) => item.id === asText(alert.productId)); const available = Boolean(product && product.stock > 0); return <div key={alert.id} className="rounded-xl border border-neutral-200 p-3"><p className="text-sm font-bold">{asText(alert.productTitle) || 'Saved product'}</p><p className="mt-1 text-xs text-neutral-500">{available ? 'Currently listed in stock — please confirm before ordering.' : 'Still unavailable or no longer listed.'}</p><span className={'mt-2 inline-block rounded-full px-2 py-1 text-[10px] font-bold ' + (available ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-100 text-neutral-600')}>{available ? 'Listed in stock' : 'Watching'}</span></div>; })}</div> : <p className="text-sm text-neutral-500">Use “Notify me when available” on an out-of-stock product to add it here.</p>}</section>
        </div>}

        {activeTab === 'quotes' && <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"><h2 className="mb-1 text-lg font-extrabold">Quotation Tracking</h2><p className="mb-5 text-sm text-neutral-500">Statuses and updates are maintained by Gauge House staff. This page shows requests submitted from this signed-in account.</p>{quotes.length ? <div className="space-y-3">{quotes.map((quote) => <article key={quote.id} className="rounded-xl border border-neutral-200 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold">{quote.quotationNumber || quote.id}</h3><p className="text-xs text-neutral-500">{dateLabel(quote.createdAt || '')}</p></div><span className={'rounded-full px-3 py-1 text-xs font-bold ' + statusClass(quote.status || 'new')}>{quote.status || 'new'}</span></div>{quote.adminNotes && <p className="mt-3 rounded-lg bg-neutral-50 p-3 text-sm text-neutral-700"><strong>Gauge House update:</strong> {quote.adminNotes}</p>}<div className="mt-3 flex flex-wrap justify-between gap-2"><span className="text-xs text-neutral-500">{quote.items?.length || 0} requested line(s)</span>{['sent', 'follow_up', 'revise'].includes(quote.status || '') && <button onClick={() => rebuildQuoteCart(quote)} className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white">Review items in cart</button>}</div></article>)}</div> : <p className="text-sm text-neutral-500">No quotation requests linked to this account.</p>}</section>}

        {activeTab === 'purchase-orders' && <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={submitPurchaseOrder} className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"><div><h2 className="text-lg font-extrabold">Upload Purchase Order</h2><p className="mt-1 text-sm text-neutral-500">Submit your company PO for Gauge House review.</p></div><label className="block text-xs font-bold">Company / Factory<input value={poCompany} onChange={(e) => setPoCompany(e.target.value)} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold">PO Number (optional)<input value={poNumber} onChange={(e) => setPoNumber(e.target.value)} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold">PDF / JPG / PNG (max 450 KB)<input id="gh-po-file" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={(e) => setPoFile(e.target.files?.[0] || null)} required className="mt-1 block w-full rounded-xl border border-neutral-300 p-2 text-sm" /></label>{poFile && <p className="text-xs text-neutral-500">{poFile.name} · {(poFile.size / 1024).toFixed(0)} KB</p>}<label className="block text-xs font-bold">Notes<textarea value={poNotes} onChange={(e) => setPoNotes(e.target.value)} rows={3} maxLength={1000} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><p className="text-[11px] text-neutral-500">Files are capped at 450 KB to stay within the current low-cost Firestore setup.</p><button disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><UploadCloud className="h-4 w-4" />{busy ? 'Uploading…' : 'Submit Purchase Order'}</button></form>
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"><h2 className="mb-4 text-lg font-extrabold">Submitted Purchase Orders</h2><div className="space-y-3">{poRequests.map((request) => <div key={request.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{request.poNumber || request.fileName}</strong><span className={'rounded-full px-2 py-1 text-[10px] font-bold ' + statusClass(request.status)}>{request.status}</span></div><p className="mt-1 text-xs text-neutral-500">{request.companyName} · {dateLabel(request.createdAt)} · {(request.fileSize / 1024).toFixed(0)} KB</p><button onClick={() => downloadPurchaseOrder(request)} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-orange-700"><Download className="h-3.5 w-3.5" />Download submitted file</button></div>)}{poRequests.length === 0 && <p className="text-sm text-neutral-500">No purchase orders submitted yet.</p>}</div></section>
        </div>}

        {activeTab === 'calibration' && <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={submitCalibration} className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"><h2 className="text-lg font-extrabold">Calibration & Service Request</h2><p className="text-sm text-neutral-500">Request calibration, inspection, repair assessment or technical consultation.</p><label className="block text-xs font-bold">Instrument / Model<input required value={calibrationProduct} onChange={(e) => setCalibrationProduct(e.target.value)} placeholder="e.g. 4 inch SS pressure gauge" className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-bold">Service Type<select value={calibrationService} onChange={(e) => setCalibrationService(e.target.value)} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm"><option>Calibration</option><option>Inspection</option><option>Repair Assessment</option><option>Technical Consultation</option></select></label><label className="block text-xs font-bold">Serial Number<input value={calibrationSerial} onChange={(e) => setCalibrationSerial(e.target.value)} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label></div><label className="block text-xs font-bold">Range / Specification<input value={calibrationRange} onChange={(e) => setCalibrationRange(e.target.value)} placeholder="e.g. 0–10 bar" className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold">City / Service Location<input value={calibrationLocation} onChange={(e) => setCalibrationLocation(e.target.value)} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold">Additional Details<textarea rows={3} maxLength={1000} value={calibrationNotes} onChange={(e) => setCalibrationNotes(e.target.value)} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><button disabled={busy} className="w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Submitting…' : 'Submit Service Request'}</button></form>
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"><h2 className="mb-4 text-lg font-extrabold">Your Service Requests</h2><div className="space-y-3">{calibrationRequests.map((item) => <div key={item.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{asText(item.productName) || 'Instrument service'}</strong><span className={'rounded-full px-2 py-1 text-[10px] font-bold ' + statusClass(item.status)}>{item.status}</span></div><p className="mt-1 text-xs text-neutral-500">{asText(item.serviceType)} · {dateLabel(item.createdAt)}</p></div>)}{calibrationRequests.length === 0 && <p className="text-sm text-neutral-500">No service requests yet.</p>}</div></section>
        </div>}

        {activeTab === 'warranty' && <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={submitWarranty} className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"><h2 className="text-lg font-extrabold">Product Warranty Registration</h2><p className="text-sm text-neutral-500">Register a product from an order placed through this account. Coverage is subject to Gauge House verification and product warranty terms.</p><label className="block text-xs font-bold">Gauge House Order<select required value={warrantyOrderId} onChange={(e) => { setWarrantyOrderId(e.target.value); setWarrantyProductId(''); }} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm"><option value="">Select your order</option>{orders.map((order) => <option key={order.id} value={order.id}>{order.orderNumber} — {dateLabel(order.createdAt)}</option>)}</select></label><label className="block text-xs font-bold">Purchased Product<select required value={warrantyProductId} onChange={(e) => setWarrantyProductId(e.target.value)} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm"><option value="">Select product line</option>{warrantyItems.map((item) => <option key={item.id} value={item.id}>{item.productTitle} (Qty {item.quantity})</option>)}</select></label><label className="block text-xs font-bold">Serial / Batch Number<input required value={warrantySerial} onChange={(e) => setWarrantySerial(e.target.value)} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold">Purchase Date<input type="date" value={warrantyPurchaseDate} onChange={(e) => setWarrantyPurchaseDate(e.target.value)} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><button disabled={busy || orders.length === 0} className="w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Submitting…' : 'Register Warranty'}</button>{orders.length === 0 && <p className="text-xs text-neutral-500">A registered order is required.</p>}</form>
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"><h2 className="mb-4 text-lg font-extrabold">Warranty Registrations</h2><div className="space-y-3">{warrantyRecords.map((item) => <div key={item.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{asText(item.productTitle)}</strong><span className={'rounded-full px-2 py-1 text-[10px] font-bold ' + statusClass(item.status)}>{item.status}</span></div><p className="mt-1 text-xs text-neutral-500">Order {asText(item.orderNumber)} · Serial {asText(item.serialNumber)}</p></div>)}{warrantyRecords.length === 0 && <p className="text-sm text-neutral-500">No warranty registrations yet.</p>}</div></section>
        </div>}

        {activeTab === 'company' && <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={saveBillingProfile} className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"><h2 className="text-lg font-extrabold">{billingForm.id ? 'Edit Billing Profile' : 'Save Company Billing Profile'}</h2><p className="text-sm text-neutral-500">Save several company legal identities for faster future quotations.</p><label className="block text-xs font-bold">Legal / Invoice Name<input required value={billingForm.legalName} onChange={(e) => setBillingForm({ ...billingForm, legalName: e.target.value })} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold">Company / Factory Name<input value={billingForm.companyName} onChange={(e) => setBillingForm({ ...billingForm, companyName: e.target.value })} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold">Billing Address<textarea required rows={2} value={billingForm.address} onChange={(e) => setBillingForm({ ...billingForm, address: e.target.value })} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-bold">NTN<input value={billingForm.ntn} onChange={(e) => setBillingForm({ ...billingForm, ntn: e.target.value })} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold">STRN<input value={billingForm.strn} onChange={(e) => setBillingForm({ ...billingForm, strn: e.target.value })} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label></div><div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-bold">Phone<input value={billingForm.phone} onChange={(e) => setBillingForm({ ...billingForm, phone: e.target.value })} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold">Billing Email<input type="email" value={billingForm.email} onChange={(e) => setBillingForm({ ...billingForm, email: e.target.value })} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm" /></label></div><div className="flex gap-2"><button disabled={busy} className="flex-1 rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save Company Profile'}</button><button type="button" onClick={() => setBillingForm(emptyBilling)} className="rounded-xl border border-neutral-300 px-4 py-3 text-sm font-bold">Clear</button></div></form>
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"><h2 className="mb-4 text-lg font-extrabold">Saved Billing Identities</h2><div className="space-y-3">{billingProfiles.map((profile) => <div key={profile.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{profile.legalName}</strong><button onClick={() => setBillingForm(profile)} className="text-xs font-bold text-orange-700">Edit</button></div><p className="mt-1 text-xs text-neutral-600">{profile.companyName}</p><p className="mt-1 text-xs text-neutral-500">{profile.address}</p><p className="mt-1 text-xs text-neutral-500">NTN: {profile.ntn || 'Not supplied'} · STRN: {profile.strn || 'Not supplied'}</p></div>)}{billingProfiles.length === 0 && <p className="text-sm text-neutral-500">No saved billing profiles yet.</p>}</div></section>
        </div>}

        <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs leading-relaxed text-blue-900"><strong>Account security:</strong> Requests are tied to your signed-in customer UID. Formal quotation acceptance, warranty coverage and service pricing remain subject to Gauge House review. Stock availability is checked against the published catalogue when you open this portal.</div>
      </div>
    </div>
  );
};
