import React, { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import { Building2, CalendarDays, ExternalLink, Mail, Phone, RefreshCw, Save, Search, Trash2 } from 'lucide-react';
import { db } from '../../lib/firebase';

type VendorApplication = {
  id: string;
  userId: string;
  accountEmail?: string;
  companyLegalName?: string;
  companyRegistrationNumber?: string;
  contactPerson?: string;
  designation?: string;
  department?: string;
  contactEmail?: string;
  phone?: string;
  ntn?: string;
  strn?: string;
  companyWebsite?: string;
  industry?: string;
  billingAddress?: string;
  deliveryAddress?: string;
  city?: string;
  productsInterested?: string;
  estimatedRequirement?: string;
  preferredPaymentTerms?: string;
  additionalNotes?: string;
  readClientPack?: boolean;
  acknowledgedSupplyTerms?: boolean;
  contactConsent?: boolean;
  status?: string;
  adminNotes?: string;
  createdAt?: string;
};

const statusLabel = (status?: string) => {
  const value = status || 'submitted';
  return value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
};

export const AdminVendorApplicationsView: React.FC = () => {
  const [applications, setApplications] = useState<VendorApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState('');
  const [deletingId, setDeletingId] = useState('');

  useEffect(() => {
    const applicationsQuery = query(collection(db, 'vendor_applications'), orderBy('createdAt', 'desc'));
    return onSnapshot(
      applicationsQuery,
      (snapshot) => {
        const list = snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as VendorApplication));
        setApplications(list);
        setNotes((current) => {
          const next = { ...current };
          list.forEach((item) => {
            if (next[item.id] === undefined) next[item.id] = item.adminNotes || '';
          });
          return next;
        });
        setLoading(false);
        setError('');
      },
      (snapshotError) => {
        const errorCode = String((snapshotError as any)?.code || 'unknown');
        console.error('Vendor applications could not be loaded:', { code: errorCode, error: snapshotError });
        setError(errorCode === 'permission-denied'
          ? 'Access denied by Firestore. Publish the latest Gauge House Firestore rules and confirm the signed-in admin email is gaugehouse1998@gmail.com.'
          : errorCode === 'failed-precondition'
            ? 'Firestore requires an index for this query. Open the browser console for the index link, or retry after the index is created.'
            : `Vendor applications could not be loaded (Firestore: ${errorCode}). Check the database connection and administrator access.`);
        setLoading(false);
      },
    );
  }, []);

  const visibleApplications = applications.filter((application) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [
      application.companyLegalName,
      application.contactPerson,
      application.contactEmail,
      application.phone,
      application.ntn,
      application.strn,
      application.city,
    ].some((value) => String(value || '').toLowerCase().includes(term));
  });

  const saveReview = async (application: VendorApplication, nextStatus?: string) => {
    setSavingId(application.id);
    setError('');
    try {
      const now = new Date().toISOString();
      const update: Record<string, string> = {
        adminNotes: notes[application.id] || '',
        updatedAt: now,
        reviewedAt: now,
      };
      if (nextStatus) update.status = nextStatus;
      await updateDoc(doc(db, 'vendor_applications', application.id), update);
    } catch (saveError) {
      console.error('Vendor application update failed:', saveError);
      setError('Could not save the review update. Please check permissions and try again.');
    } finally {
      setSavingId('');
    }
  };

  const deleteApplication = async (application: VendorApplication) => {
    const companyName = application.companyLegalName || 'this company';
    const confirmed = window.confirm(
      `Permanently delete the vendor application for "${companyName}"? This cannot be undone. The customer's Gauge House account and order history will not be deleted.`,
    );
    if (!confirmed) return;

    setDeletingId(application.id);
    setError('');
    try {
      await deleteDoc(doc(db, 'vendor_applications', application.id));
    } catch (deleteError) {
      console.error('Vendor application deletion failed:', deleteError);
      setError('Could not delete this vendor application. Please check administrator permissions and try again.');
    } finally {
      setDeletingId('');
    }
  };

  const formatDate = (value?: string) => {
    if (!value) return 'Date unavailable';
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-neutral-900">Vendor Registration Applications</h2>
          <p className="mt-1 text-xs text-neutral-500">Company onboarding requests submitted from customer accounts.</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-neutral-300 bg-white px-3 py-2">
          <Search className="h-4 w-4 text-neutral-400" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search company, contact, NTN..." className="w-56 max-w-full text-xs outline-none" />
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">{error}</div>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4"><p className="text-[10px] font-bold uppercase text-neutral-500">Total applications</p><p className="mt-1 text-2xl font-black text-neutral-900">{applications.length}</p></div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4"><p className="text-[10px] font-bold uppercase text-neutral-500">Submitted</p><p className="mt-1 text-2xl font-black text-blue-700">{applications.filter((item) => !item.status || item.status === 'submitted').length}</p></div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4"><p className="text-[10px] font-bold uppercase text-neutral-500">Reviewing</p><p className="mt-1 text-2xl font-black text-amber-700">{applications.filter((item) => item.status === 'reviewing').length}</p></div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4"><p className="text-[10px] font-bold uppercase text-neutral-500">Approved</p><p className="mt-1 text-2xl font-black text-emerald-700">{applications.filter((item) => item.status === 'approved').length}</p></div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-12 text-center text-xs text-neutral-500"><RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin" />Loading vendor applications…</div>
      ) : visibleApplications.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-12 text-center text-xs text-neutral-500"><Building2 className="mx-auto mb-3 h-8 w-8 text-neutral-300" />No vendor applications found.</div>
      ) : (
        <div className="space-y-4">
          {visibleApplications.map((application) => (
            <article key={application.id} className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs">
              <div className="flex flex-col gap-3 border-b border-neutral-100 pb-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-extrabold text-neutral-900">{application.companyLegalName || 'Company name not provided'}</h3>
                    <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-bold uppercase text-orange-800">{statusLabel(application.status)}</span>
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">{application.contactPerson} · {application.designation}{application.department ? ' · ' + application.department : ''}</p>
                  <p className="mt-1 flex items-center gap-1 text-[10px] text-neutral-400"><CalendarDays className="h-3 w-3" />Submitted {formatDate(application.createdAt)}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {application.contactEmail && <a className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-2 font-semibold text-orange-700" href={'mailto:' + application.contactEmail}><Mail className="h-3.5 w-3.5" />Email</a>}
                  {application.phone && <a className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-2 font-semibold text-neutral-700" href={'tel:' + application.phone}><Phone className="h-3.5 w-3.5" />Call</a>}
                  {application.companyWebsite && <a className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-2 font-semibold text-neutral-700" href={application.companyWebsite} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-3.5 w-3.5" />Website</a>}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ['Registered account', application.accountEmail],
                  ['Contact email', application.contactEmail],
                  ['Phone / WhatsApp', application.phone],
                  ['Company registration no.', application.companyRegistrationNumber],
                  ['NTN', application.ntn],
                  ['STRN', application.strn],
                  ['Industry', application.industry],
                  ['City', application.city],
                  ['Billing address', application.billingAddress],
                  ['Delivery / plant address', application.deliveryAddress],
                  ['Interested products', application.productsInterested],
                  ['Estimated requirement', application.estimatedRequirement],
                  ['Preferred payment terms (requested)', application.preferredPaymentTerms],
                  ['Additional information', application.additionalNotes],
                ].filter((entry) => String(entry[1] || '').trim()).map(([label, value]) => (
                  <div key={String(label)} className="rounded-xl bg-neutral-50 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">{label}</p>
                    <p className="mt-1 whitespace-pre-wrap font-semibold text-neutral-900">{value}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-2 rounded-xl border border-orange-100 bg-orange-50/50 p-3">
                <h4 className="text-[10px] font-extrabold uppercase tracking-wide text-neutral-700">Customer confirmations</h4>
                <p className="text-[10px] text-neutral-500">
                  Recorded {formatDate(application.createdAt)} · vendor-onboarding-consent-v1
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {[
                    ['Client Pack PDF reviewed', application.readClientPack],
                    ['Standard Supply Terms acknowledged', application.acknowledgedSupplyTerms],
                    ['Business contact consent given', application.contactConsent],
                  ].map(([label, accepted]) => (
                    <div key={String(label)} className="rounded-lg border border-neutral-200 bg-white p-2">
                      <p className="text-[10px] text-neutral-600">{String(label)}</p>
                      <p className={`mt-1 text-[11px] font-extrabold ${accepted ? 'text-emerald-700' : 'text-red-700'}`}>
                        {accepted ? 'Confirmed' : 'Not confirmed'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-neutral-100 pt-3 sm:grid-cols-[220px_minmax(0,1fr)_auto] sm:items-end">
                <label className="text-[11px] font-bold text-neutral-700">Application status
                  <select value={application.status || 'submitted'} onChange={(event) => void saveReview(application, event.target.value)} disabled={savingId === application.id || deletingId === application.id} className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs">
                    <option value="submitted">Submitted</option>
                    <option value="reviewing">Reviewing</option>
                    <option value="more_information_required">More information required</option>
                    <option value="approved">Approved</option>
                    <option value="not_approved">Not approved</option>
                  </select>
                </label>
                <label className="text-[11px] font-bold text-neutral-700">Internal review notes
                  <textarea rows={2} value={notes[application.id] || ''} onChange={(event) => setNotes((current) => ({ ...current, [application.id]: event.target.value }))} maxLength={1000} className="mt-1 w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs" placeholder="Internal notes for Gauge House staff"/>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => void saveReview(application)} disabled={savingId === application.id || deletingId === application.id} className="inline-flex items-center justify-center gap-2 rounded-lg bg-neutral-900 px-4 py-2.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
                    {savingId === application.id ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}Save notes
                  </button>
                  <button type="button" onClick={() => void deleteApplication(application)} disabled={savingId === application.id || deletingId === application.id} className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50">
                    {deletingId === application.id ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    {deletingId === application.id ? 'Deleting…' : 'Delete application'}
                  </button>
                </div>
              </div>
              <p className="text-[10px] text-neutral-400">Account UID: <span className="font-mono">{application.userId}</span></p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
