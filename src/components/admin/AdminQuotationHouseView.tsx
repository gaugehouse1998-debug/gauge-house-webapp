import React, { useEffect, useMemo, useState } from 'react';
import { FileText, RefreshCw, Save, ExternalLink, Users, Trash2, Phone, Mail, Search, MessageCircle } from 'lucide-react';
import { QuotationRequest } from '../../types';
import {
  subscribeToQuotationRequests,
  updateQuotationRequestInFirestore,
  deleteQuotationRequestInFirestore,
} from '../../services/firestoreService';

interface AdminQuotationHouseViewProps {
  formatPrice: (value?: number) => string;
  showNotification: (type: 'success' | 'error' | 'info', message: string) => void;
}

type Section = 'requests' | 'contacts';
type ContactFilter = 'all' | 'follow_up' | 'revise' | 'closed' | 'cancelled' | 'sent';

const statusLabel: Record<QuotationRequest['status'], string> = {
  new: 'New',
  reviewing: 'Reviewing',
  sent: 'Quotation Sent',
  follow_up: 'Follow Up',
  revise: 'Revise Quotation',
  closed: 'Closed',
  cancelled: 'Cancelled',
};

const statusClass: Record<QuotationRequest['status'], string> = {
  new: 'bg-blue-50 text-blue-800 border-blue-200',
  reviewing: 'bg-amber-50 text-amber-800 border-amber-200',
  sent: 'bg-violet-50 text-violet-800 border-violet-200',
  follow_up: 'bg-orange-50 text-orange-800 border-orange-200',
  revise: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  closed: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  cancelled: 'bg-red-50 text-red-800 border-red-200',
};

export const AdminQuotationHouseView: React.FC<AdminQuotationHouseViewProps> = ({ formatPrice, showNotification }) => {
  const [requests, setRequests] = useState<QuotationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, { status: QuotationRequest['status']; notes: string }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [section, setSection] = useState<Section>('requests');
  const [contactFilter, setContactFilter] = useState<ContactFilter>('all');
  const [contactSearch, setContactSearch] = useState('');

  useEffect(() => {
    const unsubscribe = subscribeToQuotationRequests((rows) => {
      setRequests(rows);
      setDrafts((previous) => {
        const next = { ...previous };
        rows.forEach((row) => {
          // Firestore is the source of truth for status; keep any in-progress notes draft.
          next[row.id] = {
            status: row.status || 'new',
            notes: previous[row.id]?.notes ?? row.adminNotes ?? '',
          };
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
      setDrafts((previous) => ({ ...previous, [row.id]: { status: draft.status, notes: draft.notes } }));
      showNotification('success', `Quotation ${row.quotationNumber} updated.`);
    } catch (error: any) {
      showNotification('error', error?.message || 'Could not update quotation request.');
    } finally {
      setSavingId(null);
    }
  };

  const changeStatus = async (row: QuotationRequest, nextStatus: QuotationRequest['status']) => {
    const previousStatus = row.status || 'new';
    if (nextStatus === previousStatus || savingId === row.id) return;

    // Update the UI immediately, then persist so Client Contacts and its counters stay in sync.
    setDrafts((previous) => ({
      ...previous,
      [row.id]: {
        status: nextStatus,
        notes: previous[row.id]?.notes ?? row.adminNotes ?? '',
      },
    }));
    setRequests((previous) => previous.map((item) =>
      item.id === row.id ? { ...item, status: nextStatus } : item
    ));
    setSavingId(row.id);
    try {
      await updateQuotationRequestInFirestore(row.id, nextStatus, row.adminNotes || '');
      showNotification('success', `Quotation ${row.quotationNumber} status saved.`);
    } catch (error: any) {
      setRequests((previous) => previous.map((item) =>
        item.id === row.id ? { ...item, status: previousStatus } : item
      ));
      setDrafts((previous) => ({
        ...previous,
        [row.id]: { status: previousStatus, notes: previous[row.id]?.notes ?? row.adminNotes ?? '' },
      }));
      showNotification('error', error?.message || 'Could not update quotation status. Check Firestore permissions.');
    } finally {
      setSavingId(null);
    }
  };

  const deleteRequest = async (row: QuotationRequest) => {
    const confirmed = window.confirm(
      `Permanently delete quotation ${row.quotationNumber} and its saved contact entry for ${row.customerName}?`
    );
    if (!confirmed) return;
    setDeletingId(row.id);
    try {
      await deleteQuotationRequestInFirestore(row.id);
      setRequests((previous) => previous.filter((item) => item.id !== row.id));
      setDrafts((previous) => {
        const next = { ...previous };
        delete next[row.id];
        return next;
      });
      showNotification('success', `Quotation ${row.quotationNumber} and contact entry deleted.`);
    } catch (error: any) {
      showNotification('error', error?.message || 'Could not delete quotation request.');
    } finally {
      setDeletingId(null);
    }
  };

  const contactRows = useMemo(() => requests.filter((row) => {
    if (contactFilter !== 'all' && row.status !== contactFilter) return false;
    const q = contactSearch.trim().toLowerCase();
    if (!q) return true;
    return [
      row.customerName, row.customerPhone, row.customerEmail, row.companyName, row.quotationNumber,
    ].some((value) => String(value || '').toLowerCase().includes(q));
  }), [requests, contactFilter, contactSearch]);

  const statusCounts = {
    new: requests.filter((row) => row.status === 'new').length,
    reviewing: requests.filter((row) => row.status === 'reviewing').length,
    sent: requests.filter((row) => row.status === 'sent').length,
    follow_up: requests.filter((row) => row.status === 'follow_up').length,
    revise: requests.filter((row) => row.status === 'revise').length,
    closed: requests.filter((row) => row.status === 'closed').length,
    cancelled: requests.filter((row) => row.status === 'cancelled').length,
  };

  const makeWhatsAppUrl = (row: QuotationRequest) => {
    const message = [
      `Quotation ${row.quotationNumber}`,
      `Customer: ${row.customerName}`,
      `Phone: ${row.customerPhone}`,
      `Email: ${row.customerEmail}`,
      `Status: ${statusLabel[row.status] || row.status}`,
      row.companyName ? `Business: ${row.companyName}` : '',
    ].filter(Boolean).join('\n');
    return `https://wa.me/${row.customerPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(message)}`;
  };

  const makeGmailFollowUpUrl = (row: QuotationRequest) => {
    const productLines = (row.items || []).map((item, index) => {
      const specifications = Object.entries(item.selectedVariant?.attributes || {})
        .map(([key, value]) => `${key}: ${value}`)
        .join(' | ');
      return `${index + 1}. ${item.productTitle}${specifications ? ` — ${specifications}` : ''}\n   Quantity: ${item.quantity}${item.sku ? ` | Item Code: ${item.sku}` : ''}`;
    });
    const subject = `Follow-up on Quotation ${row.quotationNumber} | Gauge House`;
    const body = [
      `Dear ${row.customerName || 'Customer'},`,
      '',
      `We are writing to follow up on your quotation request ${row.quotationNumber} submitted to Gauge House.`,
      row.companyName ? `Company: ${row.companyName}` : '',
      '',
      'PRODUCT DETAILS',
      '------------------------------',
      ...productLines,
      '',
      `Quoted value (excluding shipping): ${formatPrice(row.total)}`,
      '',
      'Kindly let us know if you have had an opportunity to review the quotation. Should you require any technical clarification, a revised offer, or further commercial details, please let us know. We will be glad to assist.',
      '',
      'We look forward to hearing from you.',
      '',
      'Sincerely,',
      'Sales Team',
      'Gauge House',
      'gaugehouse1998@gmail.com',
    ].filter(Boolean).join('\n');
    return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(row.customerEmail || '')}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const renderStatusSelector = (row: QuotationRequest, draft: { status: QuotationRequest['status']; notes: string }) => (
    <label className="text-xs font-bold text-neutral-700">Quotation status
      <select
        value={draft.status}
        onChange={(event) => changeStatus(row, event.target.value as QuotationRequest['status'])}
        disabled={savingId === row.id}
        className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-normal disabled:opacity-60"
      >
        <option value="new">New</option>
        <option value="reviewing">Reviewing</option>
        <option value="sent">Quotation Sent</option>
        <option value="follow_up">Follow Up</option>
        <option value="revise">Revise Quotation</option>
        <option value="closed">Closed</option>
        <option value="cancelled">Cancelled</option>
      </select>
    </label>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-neutral-900">Quotation House</h2>
          <p className="mt-1 text-xs text-neutral-500">Manage quotation requests, customer follow-ups and saved contacts.</p>
        </div>
        <span className="rounded-full bg-neutral-100 px-3 py-1.5 text-xs font-bold text-neutral-700">{requests.length} total quotations</span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        <div className="rounded-xl border border-neutral-200 bg-white p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Total</p><strong className="mt-1 block text-2xl text-neutral-900">{requests.length}</strong></div>
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-blue-800">New</p><strong className="mt-1 block text-2xl text-blue-950">{statusCounts.new}</strong></div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Reviewing</p><strong className="mt-1 block text-2xl text-amber-950">{statusCounts.reviewing}</strong></div>
        <div className="rounded-xl border border-violet-200 bg-violet-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-violet-800">Sent</p><strong className="mt-1 block text-2xl text-violet-950">{statusCounts.sent}</strong></div>
        <div className="rounded-xl border border-orange-200 bg-orange-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-orange-800">Follow Up</p><strong className="mt-1 block text-2xl text-orange-950">{statusCounts.follow_up}</strong></div>
        <div className="rounded-xl border border-cyan-200 bg-cyan-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-cyan-800">Revise</p><strong className="mt-1 block text-2xl text-cyan-950">{statusCounts.revise}</strong></div>
        <div className="rounded-xl border border-neutral-200 bg-neutral-100 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-neutral-600">Closed / Cancelled</p><strong className="mt-1 block text-2xl text-neutral-900">{statusCounts.closed + statusCounts.cancelled}</strong></div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3">
        <button type="button" onClick={() => setSection('requests')} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold ${section === 'requests' ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'}`}>
          <FileText className="h-4 w-4" /> Quotation Requests
        </button>
        <button type="button" onClick={() => setSection('contacts')} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold ${section === 'contacts' ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'}`}>
          <Users className="h-4 w-4" /> Client Contacts
        </button>
      </div>

      {loadError && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{loadError}</p>}

      {loading ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-xs text-neutral-500"><RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin" />Loading quotation requests…</div>
      ) : section === 'contacts' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            <div className="rounded-xl border border-orange-200 bg-orange-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-orange-800">Follow Up</p><strong className="mt-1 block text-2xl text-orange-950">{statusCounts.follow_up}</strong></div>
            <div className="rounded-xl border border-cyan-200 bg-cyan-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-cyan-800">Revise Quotation</p><strong className="mt-1 block text-2xl text-cyan-950">{statusCounts.revise}</strong></div>
            <div className="rounded-xl border border-neutral-200 bg-neutral-100 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-neutral-600">Closed</p><strong className="mt-1 block text-2xl text-neutral-900">{statusCounts.closed}</strong></div>
            <div className="rounded-xl border border-red-200 bg-red-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-red-800">Cancelled</p><strong className="mt-1 block text-2xl text-red-950">{statusCounts.cancelled}</strong></div>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input value={contactSearch} onChange={(event) => setContactSearch(event.target.value)} placeholder="Search name, phone, email or quotation no." className="w-full rounded-lg border border-neutral-300 py-2.5 pl-9 pr-3 text-xs outline-none focus:border-orange-500" />
            </div>
            <select value={contactFilter} onChange={(event) => setContactFilter(event.target.value as ContactFilter)} className="rounded-lg border border-neutral-300 px-3 py-2.5 text-xs">
              <option value="all">All Contacts</option>
              <option value="follow_up">Follow Up</option>
              <option value="revise">Revise Quotation</option>
              <option value="closed">Closed</option>
              <option value="cancelled">Cancelled</option>
              <option value="sent">Quotation Sent</option>
            </select>
          </div>

          {contactRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-8 text-center text-xs text-neutral-500">No contacts match this filter. Set a quotation status to Follow Up, Revise Quotation or Closed to organize the contact list.</div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="bg-neutral-50 text-[10px] uppercase tracking-wider text-neutral-500">
                    <tr><th className="p-3">Client / Company</th><th className="p-3">Contact Details</th><th className="p-3">Quotation</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th></tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {contactRows.map((row) => (
                      <tr key={row.id} className="align-top">
                        <td className="p-3"><strong className="block text-neutral-900">{row.customerName}</strong><span className="mt-1 block text-neutral-500">{row.companyName || 'Individual customer'}</span></td>
                        <td className="p-3"><a className="flex items-center gap-1.5 font-semibold text-neutral-800 hover:text-orange-700" href={`tel:${row.customerPhone}`}><Phone className="h-3.5 w-3.5" />{row.customerPhone}</a><a className="mt-1 flex items-center gap-1.5 break-all text-neutral-600 hover:text-orange-700" href={`mailto:${row.customerEmail}`}><Mail className="h-3.5 w-3.5 shrink-0" />{row.customerEmail}</a></td>
                        <td className="p-3"><strong className="font-mono text-orange-700">{row.quotationNumber}</strong><span className="mt-1 block text-neutral-500">{formatPrice(row.total)}</span></td>
                        <td className="p-3"><span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold ${statusClass[row.status] || statusClass.new}`}>{statusLabel[row.status] || row.status}</span></td>
                        <td className="p-3"><div className="flex justify-end gap-1.5">
                          <a title="WhatsApp customer" href={makeWhatsAppUrl(row)} target="_blank" rel="noreferrer" className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-800"><MessageCircle className="h-4 w-4" /></a>
                          <a title="Prepare Gmail follow-up" href={makeGmailFollowUpUrl(row)} target="_blank" rel="noreferrer" className="rounded-lg border border-blue-200 bg-blue-50 p-2 text-blue-800"><Mail className="h-4 w-4" /></a>
                          <button type="button" title="Delete quotation and contact" onClick={() => deleteRequest(row)} disabled={deletingId === row.id} className="rounded-lg border border-red-200 bg-red-50 p-2 text-red-700 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
                        </div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-neutral-100 px-3 py-2 text-[10px] text-neutral-500">Deleting a contact also permanently deletes its linked quotation request from Quotation House.</p>
            </div>
          )}
        </div>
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
              <article key={row.id} className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-extrabold text-orange-700">{row.quotationNumber}</p>
                    <h3 className="mt-1 text-base font-extrabold text-neutral-900">{row.customerName}</h3>
                    <p className="text-xs text-neutral-600">{row.customerPhone} · {row.customerEmail}</p>
                    {row.companyName && <p className="text-xs text-neutral-500">{row.companyName}</p>}
                    <span className={`mt-2 inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold ${statusClass[row.status] || statusClass.new}`}>{statusLabel[row.status] || row.status}</span>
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
                {(row as any).customerDecision && <p className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs text-orange-950"><strong>Customer decision:</strong> {String((row as any).customerDecision).replace(/_/g, ' ')}{(row as any).customerDecisionNotes ? <span className="mt-1 block"><strong>Customer note:</strong> {String((row as any).customerDecisionNotes)}</span> : null}</p>}
                <div className="grid grid-cols-1 gap-3 border-t border-neutral-100 pt-4 md:grid-cols-2">
                  {renderStatusSelector(row, draft)}
                  <label className="text-xs font-bold text-neutral-700">Admin notes
                    <textarea rows={2} value={draft.notes} onChange={(event) => setDrafts((previous) => ({ ...previous, [row.id]: { ...draft, notes: event.target.value } }))} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-normal" placeholder="Internal pricing, delivery or follow-up notes" />
                  </label>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <a href={makeWhatsAppUrl(row)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800"><ExternalLink className="h-3.5 w-3.5" /> WhatsApp customer</a>
                  <a href={makeGmailFollowUpUrl(row)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800"><Mail className="h-3.5 w-3.5" /> Email Follow-up</a>
                  <button type="button" onClick={() => deleteRequest(row)} disabled={deletingId === row.id} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /> {deletingId === row.id ? 'Deleting…' : 'Delete'}</button>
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
