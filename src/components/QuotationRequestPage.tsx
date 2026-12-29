import React, { useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ArrowLeft, CheckCircle2, FileText, Printer, Send, ShoppingBag } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { createQuotationRequestInFirestore } from '../services/firestoreService';
import { QuotationRequest } from '../types';
import { DEFAULT_STORE_SETTINGS } from '../data/defaults';
import { GAUGE_HOUSE_LOGO_DATA_URL } from '../assets/gaugeHouseAssets';
import { isCartItemGlycerineShippingEligible, isGlycerineShippingEligible } from '../utils/glycerineShipping';
import { toGa4Items, trackGa4Event } from '../utils/analytics';

interface QuotationRequestPageProps {
  navigate: (route: string) => void;
}

const APP_URL = 'https://play.google.com/store/apps/details?id=com.gaugehouse.industrial&pcampaignid=web_share';

interface SavedCustomerBillingProfile {
  id: string; legalName: string; companyName: string; address: string;
  ntn: string; strn: string; phone: string; email: string;
}

export const QuotationRequestPage: React.FC<QuotationRequestPageProps> = ({ navigate }) => {
  const { items, subtotal, catalogSubtotal, bulkDiscountAmount, bulkDiscountRate, bulkDiscountLabel } = useCart();
  const { user, customerProfile, loading: authLoading } = useAuth();
  const { formatPrice, settings, activePaymentAccounts, products } = useStore();
  const [customerName, setCustomerName] = useState(customerProfile?.name || user?.displayName || '');
  const [customerEmail, setCustomerEmail] = useState(customerProfile?.email || user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(customerProfile?.phone || '');
  const [companyName, setCompanyName] = useState(customerProfile?.companyName || '');
  const [savedCustomerProfiles, setSavedCustomerProfiles] = useState<SavedCustomerBillingProfile[]>([]);
  const [selectedCustomerProfileId, setSelectedCustomerProfileId] = useState('');
  const selectedCustomerProfile = savedCustomerProfiles.find((profile) => profile.id === selectedCustomerProfileId);
  const [notes, setNotes] = useState('');
  const [gstSelected, setGstSelected] = useState(false);
  const [glycerineRequired, setGlycerineRequired] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submittedQuote, setSubmittedQuote] = useState<QuotationRequest | null>(null);

  // Guests start with an 18% GST quotation estimate; signed-in users retain the normal selection.
  useEffect(() => {
    if (!authLoading && !user) setGstSelected(true);
  }, [authLoading, user]);

  // Read saved company billing identities only when the quotation page is opened.
  useEffect(() => {
    let active = true;
    if (!user) {
      setSavedCustomerProfiles([]);
      setSelectedCustomerProfileId('');
      return () => { active = false; };
    }
    getDoc(doc(db, 'users', user.uid)).then((snapshot) => {
      if (!active || !snapshot.exists()) return;
      const profiles = snapshot.data().savedBillingProfiles;
      setSavedCustomerProfiles(Array.isArray(profiles) ? profiles as SavedCustomerBillingProfile[] : []);
    }).catch((error) => console.warn('Saved company billing profiles could not be loaded:', error));
    return () => { active = false; };
  }, [user?.uid]);

  const billingEntity = gstSelected ? 'parus_enterprises' : 'gauge_house';
  const defaultProfiles = DEFAULT_STORE_SETTINGS.billingProfiles!;
  const billingProfile = gstSelected
    ? { ...defaultProfiles.parusEnterprises, ...(settings.billingProfiles?.parusEnterprises || {}) }
    : { ...defaultProfiles.gaugeHouse, ...(settings.billingProfiles?.gaugeHouse || {}) };
  const paymentAccountsForQuote = activePaymentAccounts.filter((account) => Boolean(account.isGstAccount) === gstSelected);
  const selectedPaymentAccount = user
    ? paymentAccountsForQuote.find((account) => account.isDefault) || paymentAccountsForQuote[0]
    : undefined;
  const quoteItemsWithEligibility = items.map((item) => {
    const liveProduct = products.find((product) => product.id === item.productId);
    return {
      ...item,
      glycerineShippingEligible: liveProduct
        ? isGlycerineShippingEligible(liveProduct, item.selectedVariant?.attributes)
        : isCartItemGlycerineShippingEligible(item),
    };
  });
  const glycerineEligibleItems = quoteItemsWithEligibility.filter(isCartItemGlycerineShippingEligible);
  const gstAmount = gstSelected ? Math.round(subtotal * 0.18) : 0;
  const total = subtotal + gstAmount;
  const physicalWeightKg = useMemo(
    () => Math.round(items.reduce((sum, item) => sum + (Number(item.weightKg) || 0) * item.quantity, 0) * 100) / 100,
    [items],
  );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting || submittedQuote) return;
    if (!items.length) {
      setErrorMessage('Please add at least one product to your cart before requesting a quotation.');
      return;
    }
    if (!customerName.trim() || !customerEmail.includes('@') || !customerPhone.trim()) {
      setErrorMessage('Please enter your name, valid email address and phone number.');
      return;
    }
    setIsSubmitting(true);
    setErrorMessage('');
    try {
      const quote = await createQuotationRequestInFirestore({
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim().toLowerCase(),
        customerPhone: customerPhone.trim(),
        companyName: selectedCustomerProfile?.companyName?.trim() || companyName.trim(),
        customerBillingName: selectedCustomerProfile?.legalName || '',
        customerBillingAddress: selectedCustomerProfile?.address || '',
        customerNtn: selectedCustomerProfile?.ntn || '',
        customerStrn: selectedCustomerProfile?.strn || '',
        customerBillingPhone: selectedCustomerProfile?.phone || '',
        customerBillingEmail: selectedCustomerProfile?.email || '',
        customerUid: user?.uid || '',
        items: quoteItemsWithEligibility,
        subtotal,
        catalogSubtotal,
        bulkDiscountAmount,
        bulkDiscountRate,
        bulkDiscountLabel,
        gstIncluded: gstSelected,
        gstRate: gstSelected ? 18 : 0,
        gstAmount,
        total,
        billingEntity,
        billingBusinessName: user ? billingProfile.legalName : '',
        billingAddress: user ? billingProfile.address : '',
        billingNtn: user ? billingProfile.ntn : '',
        billingPhones: user ? billingProfile.phones : [],
        billingEmail: user ? billingProfile.email : '',
        paymentAccountId: user ? selectedPaymentAccount?.id || '' : '',
        paymentBankName: user ? selectedPaymentAccount?.bankName || '' : '',
        paymentAccountTitle: user ? selectedPaymentAccount?.accountTitle || '' : '',
        paymentAccountNumber: user ? selectedPaymentAccount?.accountNumber || '' : '',
        paymentIban: user ? selectedPaymentAccount?.iban || '' : '',
        glycerineRequired: glycerineEligibleItems.length > 0 ? glycerineRequired : null,
        notes: notes.trim(),
      });
      trackGa4Event('generate_lead', {
        currency: 'PKR',
        value: Number(quote.total || quote.subtotal || 0),
        lead_source: 'website',
        lead_type: 'quotation_request',
        quotation_id: quote.quotationNumber,
        items: toGa4Items(quote.items),
      });
      setSubmittedQuote(quote);
    } catch (error: any) {
      console.error('Quotation request failed:', error);
      setErrorMessage(error?.message || 'Could not submit your quotation request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrint = () => window.print();

  if (!items.length && !submittedQuote) {
    return (
      <div className="min-h-[65vh] bg-neutral-50 px-4 py-16 text-center">
        <div className="mx-auto max-w-md rounded-2xl border border-neutral-200 bg-white p-8">
          <ShoppingBag className="mx-auto h-9 w-9 text-neutral-300" />
          <h1 className="mt-3 text-lg font-extrabold text-neutral-900">Your quotation basket is empty</h1>
          <p className="mt-2 text-xs text-neutral-500">Choose products first, add them to your cart and then request a quotation.</p>
          <button onClick={() => navigate('/catalog')} className="mt-5 rounded-xl bg-orange-600 px-5 py-2.5 text-xs font-bold text-white">Browse Products</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50 py-8 print:bg-white print:py-0">
      <div className="mx-auto max-w-5xl space-y-6 px-4 sm:px-6">
        <div className="flex items-center justify-between print:hidden">
          <button type="button" onClick={() => navigate('/cart')} className="inline-flex items-center gap-2 text-xs font-bold text-neutral-600 hover:text-orange-600"><ArrowLeft className="h-4 w-4" /> Back to Cart</button>
          <span className="text-xs font-semibold text-neutral-500">Gauge House · Quotation Desk</span>
        </div>

        {submittedQuote ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center print:hidden">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
              <h1 className="mt-2 text-lg font-extrabold text-emerald-950">Quotation request submitted</h1>
              <p className="mt-1 text-xs text-emerald-900">Reference: <strong className="font-mono">{submittedQuote.quotationNumber}</strong>. Your request is now in Gauge House Quotation House for review.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button onClick={handlePrint} className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2.5 text-xs font-bold text-white"><Printer className="h-4 w-4" /> Print / Save PDF</button>
                <button onClick={() => navigate('/catalog')} className="rounded-lg border border-emerald-300 bg-white px-4 py-2.5 text-xs font-bold text-emerald-900">Continue Shopping</button>
              </div>
            </div>

            <article className="print-document quotation-document rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none">
              <div className="flex flex-col gap-5 border-b-2 border-neutral-900 pb-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  {submittedQuote.billingEntity === 'gauge_house' && <img src={GAUGE_HOUSE_LOGO_DATA_URL} alt="Gauge House" className="h-20 w-24 object-contain" />}
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-orange-700">Official quotation request</p>
                    {user ? (
                      <>
                        <h2 className="mt-1 text-xl font-black text-neutral-950">{submittedQuote.billingBusinessName || (submittedQuote.billingEntity === 'parus_enterprises' ? 'Parus Enterprises' : 'Gauge House')}</h2>
                        {submittedQuote.billingAddress && <p className="mt-1 max-w-xl whitespace-pre-line text-[11px] leading-relaxed text-neutral-600">{submittedQuote.billingAddress}</p>}
                        {submittedQuote.billingNtn && <p className="mt-1 text-[11px] text-neutral-600"><strong>NTN:</strong> {submittedQuote.billingNtn}</p>}
                        {!!submittedQuote.billingPhones?.length && <p className="mt-1 text-[11px] text-neutral-600"><strong>Phone:</strong> {submittedQuote.billingPhones.join(' · ')}</p>}
                        {submittedQuote.billingEmail && <p className="text-[11px] text-neutral-600">{submittedQuote.billingEmail}</p>}
                      </>
                    ) : (
                      <h2 className="mt-1 text-xl font-black text-neutral-950">Gauge House Quotation Desk</h2>
                    )}
                  </div>
                </div>
                <div className="text-left text-xs sm:text-right">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">Quotation Reference</p>
                  <p className="mt-1 font-mono text-base font-black text-neutral-950">{submittedQuote.quotationNumber}</p>
                  <p className="mt-1 text-neutral-500">{new Date(submittedQuote.createdAt).toLocaleDateString()}</p>
                  <p className="mt-1 font-bold text-neutral-700">{submittedQuote.gstIncluded ? 'GST quotation · 18%' : 'Non-GST quotation'}</p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="rounded-xl bg-neutral-50 p-4 text-xs leading-relaxed">
                  <p className="mb-2 font-extrabold uppercase tracking-wider text-neutral-500">Prepared for</p>
                  <p className="font-bold text-neutral-900">{submittedQuote.customerName}</p>
                  {submittedQuote.customerBillingName && <p className="font-bold">{submittedQuote.customerBillingName}</p>}
                  {submittedQuote.companyName && <p>{submittedQuote.companyName}</p>}
                  {submittedQuote.customerBillingAddress && <p className="whitespace-pre-line">{submittedQuote.customerBillingAddress}</p>}
                  {submittedQuote.customerNtn && <p>NTN: {submittedQuote.customerNtn}</p>}
                  {submittedQuote.customerStrn && <p>STRN: {submittedQuote.customerStrn}</p>}
                  {submittedQuote.customerBillingPhone && <p>Billing phone: {submittedQuote.customerBillingPhone}</p>}
                  {submittedQuote.customerBillingEmail && <p>Billing email: {submittedQuote.customerBillingEmail}</p>}
                  <p>{submittedQuote.customerPhone}</p><p>{submittedQuote.customerEmail}</p>
                </div>
                <div className="rounded-xl bg-neutral-50 p-4 text-xs leading-relaxed">
                  <p className="mb-2 font-extrabold uppercase tracking-wider text-neutral-500">Commercial basis</p>
                  <p>Business identity: <strong>{submittedQuote.billingBusinessName}</strong></p>
                  {user && (submittedQuote.paymentAccountTitle || submittedQuote.paymentBankName || submittedQuote.paymentAccountNumber || submittedQuote.paymentIban) ? (
                    <>
                      <p>Payment account: <strong>{submittedQuote.paymentAccountTitle || 'To be confirmed by sales'}</strong></p>
                      <p>Bank: {submittedQuote.paymentBankName || 'To be confirmed by sales'}</p>
                      {submittedQuote.paymentAccountNumber && <p>Account: <span className="font-mono">{submittedQuote.paymentAccountNumber}</span></p>}
                      {submittedQuote.paymentIban && <p className="break-all">IBAN: <span className="font-mono">{submittedQuote.paymentIban}</span></p>}
                    </>
                  ) : (
                    <p className="mt-2 text-neutral-600">Bank and payment account details are hidden for guest quotations. Sign in to access secure payment instructions.</p>
                  )}
                </div>
              </div>

              <div className="mt-7 overflow-hidden rounded-xl border border-neutral-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-100 text-neutral-700"><tr><th className="p-3">Description</th><th className="p-3 text-center">Qty</th><th className="p-3 text-right">Unit Price</th><th className="p-3 text-right">Amount</th></tr></thead>
                  <tbody className="divide-y divide-neutral-100">
                    {submittedQuote.items.map((item) => (
                      <tr key={item.id}>
                        <td className="p-3"><p className="font-bold text-neutral-900">{item.productTitle}</p><p className="mt-0.5 text-[10px] text-neutral-500">{item.sku}</p>{item.selectedVariant?.attributes && <p className="mt-0.5 text-[10px] text-neutral-600">{Object.entries(item.selectedVariant.attributes).map(([key,value]) => key + ': ' + value).join(' · ')}</p>}</td>
                        <td className="p-3 text-center font-semibold">{item.quantity}</td>
                        <td className="p-3 text-right">{formatPrice(item.unitPrice)}</td>
                        <td className="p-3 text-right font-bold">{formatPrice(item.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="ml-auto mt-5 max-w-xs space-y-2 text-xs">
                <p className="flex justify-between"><span>Items Subtotal</span><strong>{formatPrice(submittedQuote.catalogSubtotal ?? submittedQuote.subtotal)}</strong></p>
                {(submittedQuote.bulkDiscountAmount || 0) > 0 && <p className="flex justify-between text-emerald-700"><span>{submittedQuote.bulkDiscountLabel || 'Bulk discount'} ({Math.round((submittedQuote.bulkDiscountRate || 0) * 100)}%)</span><strong>− {formatPrice(submittedQuote.bulkDiscountAmount)}</strong></p>}
                <p className="flex justify-between"><span>Discounted Subtotal</span><strong>{formatPrice(submittedQuote.subtotal)}</strong></p>
                <p className="flex justify-between"><span>GST (18%)</span><strong>{submittedQuote.gstIncluded ? formatPrice(submittedQuote.gstAmount) : 'Not selected'}</strong></p>
                <p className="flex justify-between border-t border-neutral-200 pt-3 text-sm"><span className="font-extrabold">Estimated Total</span><strong className="text-base font-black text-orange-700">{formatPrice(submittedQuote.total)}</strong></p>
                <p className="text-right text-[10px] text-neutral-500">Courier / freight will be confirmed in the formal quotation.</p>
              </div>
              {submittedQuote.glycerineRequired !== undefined && submittedQuote.glycerineRequired !== null && <p className="mt-5 text-xs text-neutral-700"><strong>Glycerine preference:</strong> {submittedQuote.glycerineRequired ? 'With glycerine' : 'Without glycerine'} (eligible models only)</p>}
              {submittedQuote.notes && <p className="mt-4 rounded-lg border border-neutral-200 p-3 text-xs"><strong>Customer instructions:</strong> {submittedQuote.notes}</p>}
              <div className="mt-8 rounded-xl border border-orange-200 bg-orange-50 p-4 text-center">
                <p className="text-xs font-extrabold text-neutral-950">Purchase directly through the Gauge House Android App</p>
                <a href={APP_URL} target="_blank" rel="noreferrer" className="mt-1 inline-block break-all text-xs font-bold text-orange-800 underline">{APP_URL}</a>
              </div>
              <div className="mt-6 border-t border-neutral-200 pt-3 text-center text-[10px] text-neutral-500">This is a quotation request / estimate, not a tax invoice or payment receipt. Final price, stock and freight are subject to Gauge House confirmation.</div>
            </article>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <form onSubmit={handleSubmit} className="space-y-5 lg:col-span-3">
              <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
                <h1 className="text-xl font-extrabold text-neutral-900">Request a Quotation</h1>
                <p className="mt-1 text-xs text-neutral-500">Your selected products will be sent to Gauge House Quotation House.</p>
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="text-xs font-bold text-neutral-700">Full name<input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-normal" /></label>
                  <label className="text-xs font-bold text-neutral-700">Phone / WhatsApp<input required value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-normal" /></label>
                  <label className="text-xs font-bold text-neutral-700">Email<input required type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-normal" /></label>
                  <label className="text-xs font-bold text-neutral-700">Company / Factory<input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-normal" /></label>
                </div>
              </section>

              {user && (
                <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><h2 className="text-sm font-extrabold text-neutral-900">Company Billing Profile</h2><p className="mt-1 text-[11px] text-neutral-500">Select a saved customer billing identity to add its NTN/STRN and invoice details to this quotation.</p></div>
                    <button type="button" onClick={() => navigate('/portal')} className="text-[11px] font-bold text-orange-700 hover:underline">Manage profiles</button>
                  </div>
                  <select value={selectedCustomerProfileId} onChange={(event) => {
                    const id = event.target.value;
                    setSelectedCustomerProfileId(id);
                    const profile = savedCustomerProfiles.find((item) => item.id === id);
                    if (profile?.companyName) setCompanyName(profile.companyName);
                  }} className="mt-3 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-xs">
                    <option value="">Use company details entered above / no saved profile</option>
                    {savedCustomerProfiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.legalName}{profile.companyName ? ' — ' + profile.companyName : ''}</option>)}
                  </select>
                  {selectedCustomerProfile && <div className="mt-3 rounded-xl bg-neutral-50 p-3 text-xs text-neutral-700"><p className="font-bold">{selectedCustomerProfile.legalName}</p><p>{selectedCustomerProfile.address}</p>{selectedCustomerProfile.ntn && <p className="mt-1">NTN: {selectedCustomerProfile.ntn}</p>}{selectedCustomerProfile.strn && <p>STRN: {selectedCustomerProfile.strn}</p>}</div>}
                  {savedCustomerProfiles.length === 0 && <p className="mt-2 text-[11px] text-neutral-500">No saved billing profiles. Add one in the Business Customer Portal.</p>}
                </section>
              )}
              <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
                <h2 className="text-sm font-extrabold text-neutral-900">{user ? 'Invoice / Quotation Type' : 'Guest GST Estimate'}</h2>
                {user ? (
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className={`cursor-pointer rounded-xl border p-3 ${!gstSelected ? 'border-orange-500 bg-orange-50' : 'border-neutral-200'}`}><input type="radio" name="quote-gst" checked={!gstSelected} onChange={() => setGstSelected(false)} /> <strong className="ml-1 text-xs">Without GST</strong><p className="ml-5 mt-1 text-[10px] text-neutral-500">Non-GST quotation</p></label>
                    <label className={`cursor-pointer rounded-xl border p-3 ${gstSelected ? 'border-orange-500 bg-orange-50' : 'border-neutral-200'}`}><input type="radio" name="quote-gst" checked={gstSelected} onChange={() => setGstSelected(true)} /> <strong className="ml-1 text-xs">With 18% GST</strong><p className="ml-5 mt-1 text-[10px] text-neutral-500">GST quotation</p></label>
                  </div>
                ) : (
                  <p className="mt-3 rounded-xl border border-orange-200 bg-orange-50 p-3 text-[11px] leading-relaxed text-orange-950">Guest quotation estimates automatically include 18% GST on products. Sign up or sign in to choose the final billing type and view secure payment instructions.</p>
                )}
                {user ? (
                  selectedPaymentAccount ? (
                    <div className="mt-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs">
                      <p className="font-bold text-neutral-900">Payment destination for this quotation</p>
                      <p className="mt-1">{selectedPaymentAccount.accountTitle} · {selectedPaymentAccount.bankName}</p>
                      <p className="font-mono text-neutral-600">{selectedPaymentAccount.accountNumber}</p>
                    </div>
                  ) : (
                    <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900">
                      No {gstSelected ? 'GST' : 'non-GST'} account is configured yet. Your request can still be submitted; the payment destination will be provided by Gauge House.
                    </p>
                  )
                ) : (
                  <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs font-extrabold text-amber-950">Bank details are available after sign-up or sign-in</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-amber-900">Your quotation request can still be submitted, but bank name, beneficiary, account number, IBAN and payment QR remain hidden until your Gauge House account is signed in.</p>
                    <button type="button" onClick={() => navigate('/account')} className="mt-2 rounded-lg bg-amber-900 px-3 py-2 text-[11px] font-bold text-white">Create Account / Sign In</button>
                  </div>
                )}
                {glycerineEligibleItems.length > 0 && (
                  <div className="mt-4 border-t border-neutral-200 pt-4">
                    <p className="text-xs font-extrabold text-neutral-900">Glycerine filling preference</p>
                    <div className="mt-2 flex flex-wrap gap-4 text-xs">
                      <label className="flex items-center gap-2"><input type="radio" name="quote-glycerine" checked={glycerineRequired} onChange={() => setGlycerineRequired(true)} /> With glycerine</label>
                      <label className="flex items-center gap-2"><input type="radio" name="quote-glycerine" checked={!glycerineRequired} onChange={() => setGlycerineRequired(false)} /> Without glycerine</label>
                    </div>
                    <p className="mt-2 text-[10px] text-neutral-500">No glycerine choice is shown for Magnehelic, Diaphragm All SS, Accessories for Gauges or Gauges Fitting products.</p>
                  </div>
                )}
                <label className="mt-4 block text-xs font-bold text-neutral-700">Additional requirements / notes<textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-normal" placeholder="Required specifications, delivery location or other instructions" /></label>
              </section>
              {errorMessage && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">{errorMessage}</p>}
              <button type="submit" disabled={isSubmitting} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3.5 text-sm font-extrabold text-white disabled:opacity-50"><Send className="h-4 w-4" /> {isSubmitting ? 'Submitting…' : 'Generate Quotation & Send to Gauge House'}</button>
              <p className="text-center text-[10px] text-neutral-500">A quotation request will also appear in the admin Quotation House. Final freight and commercial terms are confirmed by sales.</p>
            </form>

            <aside className="h-fit rounded-2xl border border-neutral-200 bg-white p-5 lg:col-span-2 lg:sticky lg:top-24">
              <h2 className="text-sm font-extrabold text-neutral-900">Selected Products ({items.length})</h2>
              <div className="mt-3 divide-y divide-neutral-100">
                {items.map((item) => <div key={item.id} className="flex justify-between gap-3 py-3 text-xs"><div><p className="font-bold text-neutral-900">{item.productTitle}</p><p className="text-[10px] text-neutral-500">{item.sku} · Qty {item.quantity}</p></div><strong className="shrink-0">{formatPrice(item.subtotal)}</strong></div>)}
              </div>
              <div className="mt-3 space-y-2 border-t border-neutral-200 pt-3 text-xs">
                <p className="flex justify-between"><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></p>
                <p className="flex justify-between"><span>GST</span><strong>{gstSelected ? formatPrice(gstAmount) : 'Not selected'}</strong></p>
                <p className="flex justify-between border-t border-neutral-200 pt-3 text-sm"><span className="font-extrabold">Estimated total</span><strong className="text-orange-700">{formatPrice(total)}</strong></p>
                <p className="text-[10px] leading-relaxed text-neutral-500">Shipping will be calculated and confirmed by the sales team.</p>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
