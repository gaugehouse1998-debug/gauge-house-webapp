import React, { useEffect, useState } from 'react';
import { collection, doc, getDoc, onSnapshot, query, updateDoc } from 'firebase/firestore';
import { Download, FileText, Gauge, Package, RefreshCw, ShieldCheck, UploadCloud } from 'lucide-react';
import { db } from '../../lib/firebase';

interface AdminRequest {
  id: string;
  uid: string;
  status: string;
  createdAt: string;
  [key: string]: unknown;
}
interface PurchaseOrder extends AdminRequest {
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  poNumber?: string;
  companyName?: string;
  customerName?: string;
  customerEmail?: string;
  notes?: string;
}
const dateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown date' : date.toLocaleString();
};
const download = async (request: PurchaseOrder) => {
  const fileSnap = await getDoc(doc(db, 'purchase_order_files', request.id));
  if (!fileSnap.exists()) throw new Error('The PO file is missing.');
  const file = fileSnap.data();
  const binary = atob(String(file.fileData || ''));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  const url = URL.createObjectURL(new Blob([bytes], { type: String(file.fileType || request.fileType || 'application/octet-stream') }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = String(request.fileName || 'purchase-order'); anchor.click();
  URL.revokeObjectURL(url);
};

export const AdminCustomerRequestsView: React.FC<{ showNotification: (type: 'success' | 'warning' | 'error' | 'info', message: string) => void }> = ({ showNotification }) => {
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [calibrations, setCalibrations] = useState<AdminRequest[]>([]);
  const [warranties, setWarranties] = useState<AdminRequest[]>([]);
  const [stockAlerts, setStockAlerts] = useState<AdminRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    const unsubscribers = [
      onSnapshot(query(collection(db, 'purchase_order_requests')), (snap) => setPurchaseOrders(snap.docs.map((item) => ({ id: item.id, ...item.data() } as PurchaseOrder))), (err) => { console.error(err); showNotification('error', 'Could not load purchase orders.'); }),
      onSnapshot(query(collection(db, 'calibration_requests')), (snap) => setCalibrations(snap.docs.map((item) => ({ id: item.id, ...item.data() } as AdminRequest))), (err) => { console.error(err); showNotification('error', 'Could not load calibration requests.'); }),
      onSnapshot(query(collection(db, 'warranty_registrations')), (snap) => setWarranties(snap.docs.map((item) => ({ id: item.id, ...item.data() } as AdminRequest))), (err) => { console.error(err); showNotification('error', 'Could not load warranty registrations.'); }),
      onSnapshot(query(collection(db, 'stock_alerts')), (snap) => { setStockAlerts(snap.docs.map((item) => ({ id: item.id, ...item.data() } as AdminRequest))); setLoading(false); }, (err) => { console.error(err); setLoading(false); showNotification('error', 'Could not load stock alerts.'); }),
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  // AdminPortal owns the notification callback; keep these live listeners mounted once.
  }, []);

  const setStatus = async (collectionName: string, id: string, status: string) => {
    setBusyId(id);
    try {
      await updateDoc(doc(db, collectionName, id), { status, updatedAt: new Date().toISOString() });
      showNotification('success', 'Request status updated.');
    } catch (error) {
      console.error(error);
      showNotification('error', 'Could not update request status.');
    } finally { setBusyId(''); }
  };

  const sort = <T extends AdminRequest,>(items: T[]) => [...items].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  const statusSelect = (collectionName: string, item: AdminRequest, options: string[]) => <select disabled={busyId === item.id} value={item.status} onChange={(event) => setStatus(collectionName, item.id, event.target.value)} className="rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-xs font-bold"><option value={item.status}>{item.status}</option>{options.filter((option) => option !== item.status).map((option) => <option key={option}>{option}</option>)}</select>;

  return <div className="space-y-6">
    <div><h2 className="text-xl font-extrabold text-neutral-900">Customer Requests & Service Desk</h2><p className="mt-1 text-xs text-neutral-500">Review purchase orders, calibration enquiries, warranty registrations and stock-watch requests submitted through the customer portal.</p></div>
    {loading && <p className="text-sm text-neutral-500">Loading customer requests…</p>}
    <section className="rounded-2xl border border-neutral-200 bg-white p-5">
      <h3 className="mb-4 flex items-center gap-2 text-base font-extrabold"><UploadCloud className="h-5 w-5 text-orange-600" />Purchase Orders ({purchaseOrders.length})</h3>
      <div className="space-y-3">{sort(purchaseOrders).map((item) => <article key={item.id} className="rounded-xl border border-neutral-200 p-4"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><strong className="text-sm">{item.poNumber || item.fileName || item.id}</strong><p className="mt-1 text-xs text-neutral-600">{item.companyName || 'Company not provided'} · {item.customerName || item.customerEmail}</p><p className="mt-1 text-[11px] text-neutral-500">{dateLabel(item.createdAt)} · {(Number(item.fileSize || 0) / 1024).toFixed(0)} KB · UID: {item.uid}</p>{item.notes && <p className="mt-2 text-xs text-neutral-700">{item.notes}</p>}</div><div className="flex flex-wrap items-center gap-2"><button onClick={() => download(item).catch((err) => showNotification('error', err.message || 'Could not download PO.'))} className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 px-3 py-2 text-xs font-bold"><Download className="h-3.5 w-3.5" />PO File</button>{statusSelect('purchase_order_requests', item, ['reviewing', 'accepted', 'needs_clarification', 'converted_to_order', 'closed', 'rejected'])}</div></div></article>)}{!purchaseOrders.length && <p className="text-sm text-neutral-500">No purchase orders submitted.</p>}</div>
    </section>
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-2xl border border-neutral-200 bg-white p-5"><h3 className="mb-4 flex items-center gap-2 text-base font-extrabold"><Gauge className="h-5 w-5 text-orange-600" />Calibration & Service ({calibrations.length})</h3><div className="space-y-3">{sort(calibrations).map((item) => <article key={item.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-start justify-between gap-2"><strong className="text-sm">{String(item.productName || 'Instrument enquiry')}</strong>{statusSelect('calibration_requests', item, ['reviewing', 'quoted', 'awaiting_instrument', 'in_service', 'completed', 'closed', 'rejected'])}</div><p className="mt-1 text-xs text-neutral-600">{String(item.serviceType || '')} · {String(item.pressureRange || '')} · Serial: {String(item.serialNumber || 'Not supplied')}</p><p className="mt-1 text-[11px] text-neutral-500">{String(item.customerName || item.customerEmail || '')} · {String(item.location || '')} · {dateLabel(item.createdAt)}</p>{item.notes && <p className="mt-2 text-xs text-neutral-700">{String(item.notes)}</p>}</article>)}{!calibrations.length && <p className="text-sm text-neutral-500">No service requests.</p>}</div></section>
      <section className="rounded-2xl border border-neutral-200 bg-white p-5"><h3 className="mb-4 flex items-center gap-2 text-base font-extrabold"><ShieldCheck className="h-5 w-5 text-orange-600" />Warranty Registrations ({warranties.length})</h3><div className="space-y-3">{sort(warranties).map((item) => <article key={item.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-start justify-between gap-2"><strong className="text-sm">{String(item.productTitle || 'Product warranty')}</strong>{statusSelect('warranty_registrations', item, ['verified', 'active', 'needs_details', 'rejected', 'expired'])}</div><p className="mt-1 text-xs text-neutral-600">Order: {String(item.orderNumber || '')} · SKU: {String(item.sku || '')}</p><p className="mt-1 text-[11px] text-neutral-500">Serial: {String(item.serialNumber || '')} · Purchased: {String(item.purchaseDate || '')}</p><p className="mt-1 text-[11px] text-neutral-500">Customer UID: {item.uid}</p></article>)}{!warranties.length && <p className="text-sm text-neutral-500">No warranty registrations.</p>}</div></section>
    </div>
    <section className="rounded-2xl border border-neutral-200 bg-white p-5"><h3 className="mb-4 flex items-center gap-2 text-base font-extrabold"><RefreshCw className="h-5 w-5 text-orange-600" />Stock Watch Requests ({stockAlerts.length})</h3><div className="grid gap-3 md:grid-cols-2">{sort(stockAlerts).map((item) => <article key={item.id} className="rounded-xl border border-neutral-200 p-3"><div className="flex items-start justify-between gap-2"><strong className="text-sm">{String(item.productTitle || item.productId || 'Product watch')}</strong>{statusSelect('stock_alerts', item, ['notified', 'available', 'closed'])}</div><p className="mt-1 text-xs text-neutral-500">{String(item.customerEmail || '')} · {dateLabel(item.createdAt)} · Product ID: {String(item.productId || '')}</p></article>)}{!stockAlerts.length && <p className="text-sm text-neutral-500">No stock watch requests.</p>}</div><p className="mt-3 text-[11px] text-neutral-500">This queue records customer watch requests; automatic email/SMS alerts are not enabled in this free-plan implementation.</p></section>
  </div>;
};
