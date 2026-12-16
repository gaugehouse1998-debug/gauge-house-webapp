import React, { useEffect, useState } from 'react';
import { FileText, RefreshCw, Save, ExternalLink } from 'lucide-react';
import { QuotationRequest } from '../../types';
import {
  subscribeToQuotationRequests,
  updateQuotationRequestInFirestore,
} from '../../services/firestoreService';

interface AdminQuotationHouseViewProps {
  formatPrice: (value?: number) => string;
  showNotification: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const AdminQuotationHouseView: React.FC<AdminQuotationHouseViewProps> = ({ formatPrice, showNotification }) => {
  const [requests, setRequests] = useState<QuotationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, { status: QuotationRequest['status']; notes: string }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const unsubscribe = subscribeToQuotationRequests((rows) => {
      setRequests(rows);
      setDrafts((previous) => {
        const next = { ...previous };
        rows.forEach((row) => {
          if (!next[row.id]) next[row.id] = { status: row.status || 'new', notes: row.adminNotes || '' };
        });
        return next;
      });
      setLoading(false);
    }, (error) => {
      console.error('Quotation House subscription failed:', error);
      setLoadError('Quotation requests could not be loaded. The Firestore quotation_requests rules may need to be deployed.');
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const saveRequest = async (row: QuotationRequest) => {
    const draft = drafts[row.id] || { status: row.status, notes: row.adminNotes || '' };
    setSavingId(row.id);
    try {
      await updateQuotationRequestInFirestore(row.id, draft.status, draft.notes);
      showNotification('success', `Quotation ${row.quotationNumber} updated.`);
    } catch (error: any) {
      showNotification('error', error?.message || 'Could not update quotation request.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-neutral-900">Quotation House</h2>
          <p className="mt-1 text-xs text-neutral-500">Customer quotation requests submitted from the storefront.</p>
        </div>
        <span className="rounded-full bg-neutral-100 px-3 py-1.5 text-xs font-bold text-neutral-700">{requests.length} requests</span>
      </div>
      {loadError && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{loadError}</p>}
      {loading ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-xs text-neutral-500"><RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin" />Loading quotation requests…</div>
      ) : requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-10 text-center">
          <FileText className="mx-auto h-8 w-8 text-neutral-300" />
          <p className="mt-3 text-sm font-bold text-neutral-800">No quotation requests yet</p>
          <p className="mt-1 text-xs text-neutral-500">Requests from customers will appear here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((row) => {
            const draft = drafts[row.id] || { status: row.status, notes: row.adminNotes || '' };
            const waText = [
              `Quotation request ${row.quotationNumber}`,
              `Customer: ${row.customerName}`,
              `Phone: ${row.customerPhone}`,
              `Email: ${row.customerEmail}`,
              `Business: ${row.billingEntity === 'parus_enterprises' ? 'Parus Enterprises' : 'Gauge House'}`,
              ...row.items.map((item) => `${item.productTitle} × ${item.quantity} — ${formatPrice(item.subtotal)}`),
              `Subtotal: ${formatPrice(row.subtotal)}`,
              `GST: ${row.gstIncluded ? formatPrice(row.gstAmount) : 'Not selected'}`,
              `Total (shipping to be confirmed): ${formatPrice(row.total)}`,
            ].join('\n');
            return (
              <article key={row.id} className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-extrabold text-orange-700">{row.quotationNumber}</p>
                    <h3 className="mt-1 text-base font-extrabold text-neutral-900">{row.customerName}</h3>
                    <p className="text-xs text-neutral-600">{row.customerPhone} · {row.customerEmail}</p>
                    {row.companyName && <p className="text-xs text-neutral-500">{row.companyName}</p>}
                  </div>
                  <span className="rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-700">{row.billingEntity === 'parus_enterprises' ? 'Parus Enterprises · GST' : 'Gauge House · Non-GST'}</span>
                </div>
                <div className="overflow-x-auto rounded-xl border border-neutral-200">
                  <table className="w-full min-w-[520px] text-left text-xs">
                    <thead className="bg-neutral-50 text-neutral-600"><tr><th className="p-3">Product</th><th className="p-3 text-center">Qty</th><th className="p-3 text-right">Amount</th></tr></thead>
                    <tbody className="divide-y divide-neutral-100">
                      {row.items.map((item) => <tr key={item.id}><td className="p-3 font-semibold text-neutral-900">{item.productTitle}<span className="block text-[10px] font-normal text-neutral-500">{item.sku}</span></td><td className="p-3 text-center">{item.quantity}</td><td className="p-3 text-right font-bold">{formatPrice(item.subtotal)}</td></tr>)}
                    </tbody>
                  </table>
                </div>
                <div className="ml-auto max-w-xs space-y-1 text-xs">
                  <p className="flex justify-between"><span>Subtotal</span><strong>{formatPrice(row.subtotal)}</strong></p>
                  <p className="flex justify-between"><span>GST</span><strong>{row.gstIncluded ? formatPrice(row.gstAmount) : 'Not selected'}</strong></p>
                  <p className="flex justify-between border-t border-neutral-200 pt-2 text-sm"><span className="font-extrabold">Total before shipping</span><strong className="text-orange-700">{formatPrice(row.total)}</strong></p>
                </div>
                {(row.paymentBankName || row.paymentAccountNumber) && <p className="rounded-lg bg-blue-50 p-3 text-xs text-blue-950"><strong>Payment account:</strong> {row.paymentAccountTitle || 'Account'} · {row.paymentBankName || ''}{row.paymentAccountNumber ? ' · ' + row.paymentAccountNumber : ''}</p>}
                {row.notes && <p className="rounded-lg bg-neutral-50 p-3 text-xs text-neutral-700"><strong>Customer notes:</strong> {row.notes}</p>}
                <div className="grid grid-cols-1 gap-3 border-t border-neutral-100 pt-4 md:grid-cols-2">
                  <label className="text-xs font-bold text-neutral-700">Request status
                    <select value={draft.status} onChange={(e) => setDrafts((prev) => ({ ...prev, [row.id]: { ...draft, status: e.target.value as QuotationRequest['status'] } }))} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-normal">
                      <option value="new">New</option><option value="reviewing">Reviewing</option><option value="sent">Quotation Sent</option><option value="closed">Closed</option>
                    </select>
                  </label>
                  <label className="text-xs font-bold text-neutral-700">Admin notes
                    <textarea rows={2} value={draft.notes} onChange={(e) => setDrafts((prev) => ({ ...prev, [row.id]: { ...draft, notes: e.target.value } }))} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-normal" placeholder="Internal pricing, delivery or follow-up notes" />
                  </label>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <a href={`https://wa.me/${row.customerPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800"><ExternalLink className="h-3.5 w-3.5" /> WhatsApp customer</a>
                  <button type="button" onClick={() => saveRequest(row)} disabled={savingId === row.id} className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"><Save className="h-3.5 w-3.5" /> {savingId === row.id ? 'Saving…' : 'Save Update'}</button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
