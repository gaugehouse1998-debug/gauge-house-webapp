import React, { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, query, updateDoc } from 'firebase/firestore';
import { CheckCircle2, ClipboardList, FileSpreadsheet, Headphones, Package, PhoneCall, ShoppingCart, Star, Trash2, Wrench } from 'lucide-react';
import { db } from '../../lib/firebase';

interface GrowthRequest { id: string; uid: string; status: string; createdAt: string; [key: string]: any; }
const dateLabel = (value?: string) => { const date = new Date(value || ''); return Number.isNaN(date.getTime()) ? 'Unknown date' : date.toLocaleString(); };
const card = 'rounded-2xl border border-neutral-200 bg-white p-4';
const statusOptions: Record<string, string[]> = {
  support_tickets: ['new', 'open', 'in_review', 'waiting_for_customer', 'resolved', 'closed'],
  product_sourcing_requests: ['new', 'sourcing', 'quoted', 'unavailable', 'closed'],
  callback_requests: ['new', 'scheduled', 'contacted', 'completed', 'closed'],
  bulk_rfq_requests: ['new', 'reviewing', 'quoted', 'converted_to_order', 'closed'],
  custom_pricing_requests: ['new', 'reviewing', 'offer_sent', 'approved', 'declined', 'closed'],
  calibration_reminders: ['new', 'active', 'completed', 'cancelled'],
  product_reviews: ['pending_review', 'approved', 'rejected'],
  cart_recovery_leads: ['open', 'contacted', 'converted', 'closed'],
};
export const AdminGrowthRequestsView: React.FC<{ showNotification: (type: 'success' | 'warning' | 'error' | 'info', message: string) => void; formatPrice: (amount: number) => string }> = ({ showNotification, formatPrice }) => {
  const [records, setRecords] = useState<Record<string, GrowthRequest[]>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [textDrafts, setTextDrafts] = useState<Record<string, string>>({});
  useEffect(() => {
    const names = Object.keys(statusOptions);
    const unsubscribers = names.map((name) => onSnapshot(query(collection(db, name)), (snap) => {
      setRecords((current) => ({ ...current, [name]: snap.docs.map((item) => ({ id: item.id, ...item.data() } as GrowthRequest)) }));
      setLoading(false);
    }, (error) => { console.error('Growth request queue ' + name, error); showNotification('error', 'Could not load ' + name.replace(/_/g, ' ') + '.'); setLoading(false); }));
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, []);

  const updateStatus = async (collectionName: string, item: GrowthRequest, status: string) => {
    setBusyId(item.id);
    try {
      await updateDoc(doc(db, collectionName, item.id), { status, updatedAt: new Date().toISOString() });
      showNotification('success', 'Customer request updated.');
    } catch (error) { console.error(error); showNotification('error', 'Could not update this record. Check the published Firestore rules.'); }
    finally { setBusyId(''); }
  };
  const saveAdminText = async (collectionName: string, item: GrowthRequest, field: 'adminReply' | 'adminOffer') => {
    setBusyId(item.id);
    try {
      await updateDoc(doc(db, collectionName, item.id), { [field]: String(textDrafts[item.id] ?? item[field] ?? '').trim().slice(0, 1000), updatedAt: new Date().toISOString() });
      showNotification('success', field === 'adminReply' ? 'Customer reply saved.' : 'Business offer saved.');
    } catch (error) { console.error(error); showNotification('error', 'Could not save the response.'); }
    finally { setBusyId(''); }
  };

  const deleteSupportTicket = async (item: GrowthRequest) => {
    const confirmed = window.confirm('Permanently delete this support ticket? This cannot be undone.');
    if (!confirmed) return;
    setBusyId(item.id);
    try {
      await deleteDoc(doc(db, 'support_tickets', item.id));
      showNotification('success', 'Support ticket permanently deleted.');
    } catch (error) {
      console.error('Support ticket deletion failed:', error);
      showNotification('error', 'Could not delete this support ticket. Check the published Firestore rules.');
    } finally {
      setBusyId('');
    }
  };

  const rows = (name: string) => [...(records[name] || [])].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  const queue = (name: string, title: string, Icon: React.ElementType, fields: (item: GrowthRequest) => React.ReactNode) => <section key={name} className={card}>
    <h3 className="mb-3 flex items-center gap-2 text-base font-extrabold"><Icon className="h-5 w-5 text-orange-600" />{title} ({(records[name] || []).length})</h3>
    <div className="space-y-3">{rows(name).map((item) => <article key={item.id} className="rounded-xl border border-neutral-200 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1">{fields(item)}<p className="mt-1 text-[10px] text-neutral-500">{dateLabel(item.createdAt)} · UID: {item.uid}</p></div>
        <div className="flex items-center gap-2">
          <select disabled={busyId === item.id} value={item.status} onChange={(event) => updateStatus(name, item, event.target.value)} className="max-w-44 rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-[11px] font-bold">{(statusOptions[name] || []).map((value) => <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>)}</select>
          {name === 'support_tickets' && <button type="button" disabled={busyId === item.id} onClick={() => deleteSupportTicket(item)} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-50 disabled:opacity-50" title="Permanently delete this support ticket"><Trash2 className="h-3.5 w-3.5" />Delete</button>}
        </div>
      </div>
      {name === 'support_tickets' && <div className="mt-3 flex gap-2"><input value={textDrafts[item.id] ?? String(item.adminReply || '')} onChange={(event) => setTextDrafts((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Write a customer reply…" maxLength={1000} className="min-w-0 flex-1 rounded-lg border border-neutral-300 px-2.5 py-2 text-xs" /><button disabled={busyId === item.id} onClick={() => saveAdminText(name, item, 'adminReply')} className="rounded-lg bg-neutral-900 px-3 py-2 text-[11px] font-bold text-white disabled:opacity-50">Save reply</button></div>}
      {name === 'custom_pricing_requests' && <div className="mt-3 flex gap-2"><input value={textDrafts[item.id] ?? String(item.adminOffer || '')} onChange={(event) => setTextDrafts((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Approved offer / pricing notes…" maxLength={1000} className="min-w-0 flex-1 rounded-lg border border-neutral-300 px-2.5 py-2 text-xs" /><button disabled={busyId === item.id} onClick={() => saveAdminText(name, item, 'adminOffer')} className="rounded-lg bg-neutral-900 px-3 py-2 text-[11px] font-bold text-white disabled:opacity-50">Save offer</button></div>}
      {item.adminReply !== undefined && <p className="mt-2 text-xs text-neutral-600">Reply: {String(item.adminReply)}</p>}
    </article>)}{!rows(name).length && <p className="text-xs text-neutral-500">No records yet.</p>}</div>
  </section>;

  const cards = [
    queue('support_tickets', 'Support Tickets', Headphones, (item) => <><strong className="text-sm">{String(item.subject || 'Support ticket')}</strong><p className="mt-1 text-xs text-neutral-600">{String(item.category || '')} · {String(item.customerName || item.customerEmail || '')}</p><p className="mt-1 text-xs text-neutral-700">{String(item.description || '')}</p></>),
    queue('product_sourcing_requests', 'Product Sourcing', Package, (item) => <><strong className="text-sm">{String(item.productName || '')}</strong><p className="mt-1 text-xs text-neutral-600">{String(item.brand || 'Any brand')} · {String(item.model || '')} · Qty {String(item.quantity || 1)}</p><p className="mt-1 text-xs text-neutral-700">{String(item.specifications || '')}</p></>),
    queue('callback_requests', 'Callback Requests', PhoneCall, (item) => <><strong className="text-sm">{String(item.phone || 'Callback')}</strong><p className="mt-1 text-xs text-neutral-600">{String(item.reason || '')} · {String(item.preferredTime || '')} · {String(item.customerName || item.customerEmail || '')}</p></>),
    queue('bulk_rfq_requests', 'Bulk RFQs', FileSpreadsheet, (item) => <><strong className="text-sm">{String(item.fileName || 'Bulk RFQ')} — {Number(item.itemCount || item.items?.length || 0)} line(s)</strong><p className="mt-1 text-xs text-neutral-600">{String(item.customerName || item.customerEmail || '')}</p><div className="mt-2 max-h-28 overflow-auto rounded-lg bg-neutral-50 p-2 text-[11px]">{(item.items || []).slice(0, 10).map((line: any, index: number) => <p key={index}>{line.productName || line.sku} · Qty {line.quantity} · {line.specifications || ''}</p>)}</div></>),
    queue('custom_pricing_requests', 'Business Pricing Requests', ShoppingCart, (item) => <><strong className="text-sm">{String(item.company || item.companyName || 'Business pricing')}</strong><p className="mt-1 text-xs text-neutral-600">{String(item.skus || '')}</p><p className="mt-1 text-xs text-neutral-700">{String(item.notes || '')}</p><p className="mt-1 text-[11px] text-emerald-700">Offer: {String(item.adminOffer || 'Not entered')}</p></>),
    queue('calibration_reminders', 'Calibration Schedules', Wrench, (item) => <><strong className="text-sm">{String(item.instrument || 'Instrument')}</strong><p className="mt-1 text-xs text-neutral-600">Serial {String(item.serial || '—')} · Due {String(item.dueDate || '—')}</p></>),
    queue('product_reviews', 'Verified Buyer Reviews', Star, (item) => <><strong className="text-sm">{String(item.productTitle || 'Product review')} · {Number(item.rating || 0)}/5</strong><p className="mt-1 text-xs text-neutral-600">Order {String(item.orderNumber || '')} · {String(item.customerName || '')}</p><p className="mt-1 text-xs text-neutral-700">{String(item.review || '')}</p></>),
    queue('cart_recovery_leads', 'Opt-in Cart Follow-up Leads', ClipboardList, (item) => <><strong className="text-sm">{String(item.customerName || item.customerEmail || 'Customer cart')}</strong><p className="mt-1 text-xs text-neutral-600">{(item.items || []).length} line(s) · {formatPrice(Number(item.total || 0))} · updated {dateLabel(item.updatedAt || item.createdAt)}</p><div className="mt-1 text-[11px] text-neutral-500">{(item.items || []).slice(0, 5).map((line: any) => line.productTitle + ' × ' + line.quantity).join(' · ')}</div></>),
  ];
  return <div className="space-y-5">
    <div><h2 className="text-xl font-extrabold text-neutral-900">Growth & Procurement Desk</h2><p className="mt-1 text-xs text-neutral-500">Central queue for customer support, sourcing, bulk RFQs, callbacks, negotiated pricing, calibration schedules, reviews and customer-consented cart follow-ups.</p></div>
    {loading && <p className="text-sm text-neutral-500">Loading requests…</p>}
    <div className="grid gap-5 xl:grid-cols-2">{cards}</div>
    <p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">Customer reviews remain hidden from the storefront until approved. Cart follow-up records appear only when the customer has explicitly opted in. Add approved offer details / replies in the relevant admin workflow before marking them as completed.</p>
  </div>;
};
