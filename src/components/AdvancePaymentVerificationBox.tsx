import React, { useEffect, useState } from 'react';
import {
  Building2,
  Copy,
  Check,
  CheckCircle2,
  Clock,
  AlertTriangle,
  QrCode,
  X,
  MessageCircle,
  ArrowRight,
} from 'lucide-react';
import { Order, PaymentAccount } from '../types';
import { useStore } from '../context/StoreContext';
import { submitOrderPaymentProof } from '../services/firestoreService';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { formatCountdown } from '../utils/orderTimeline';
const MEEZAN_PAYMENT_QR_URL = new URL('../assets/meezanPaymentQr.svg', import.meta.url).href;

interface AdvancePaymentVerificationBoxProps {
  order: Order;
  onPaymentUpdated?: (updatedOrder: Order) => void;
  compact?: boolean;
}

export const AdvancePaymentVerificationBox: React.FC<AdvancePaymentVerificationBoxProps> = ({
  order: initialOrder,
  onPaymentUpdated,
}) => {
  const { activePaymentAccounts, defaultPaymentAccount, formatPrice, settings } = useStore();
  const [currentOrder, setCurrentOrder] = useState<Order>(initialOrder);
  const [selectedBankId, setSelectedBankId] = useState(
    initialOrder.selectedBankAccountId || defaultPaymentAccount?.id || activePaymentAccounts[0]?.id || '',
  );
  const [transactionId, setTransactionId] = useState(initialOrder.transactionId || '');
  const [paymentChannel, setPaymentChannel] = useState<'online_payment' | 'cheque_deposit'>(initialOrder.paymentChannel || 'online_payment');
  const [chequeNumber, setChequeNumber] = useState(initialOrder.chequeNumber || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [modalImage, setModalImage] = useState<string | null>(null);
  const [qrImageFailed, setQrImageFailed] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [paymentWindowEndsAt, setPaymentWindowEndsAt] = useState<number | null>(null);

  useEffect(() => {
    if (!currentOrder.id) return;
    const unsubscribe = onSnapshot(
      doc(db, 'orders', currentOrder.id),
      (snapshot) => {
        if (!snapshot.exists()) return;
        const liveOrder = { id: snapshot.id, ...snapshot.data() } as Order;
        setCurrentOrder(liveOrder);
        setTransactionId(liveOrder.transactionId || '');
        setPaymentChannel(liveOrder.paymentChannel || 'online_payment');
        setChequeNumber(liveOrder.chequeNumber || '');
        onPaymentUpdated?.(liveOrder);
      },
      (error) => console.warn('Order payment status listener:', error),
    );
    return () => unsubscribe();
  }, [currentOrder.id, onPaymentUpdated]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (initialOrder.selectedBankAccountId) {
      setSelectedBankId(initialOrder.selectedBankAccountId);
    } else if (!selectedBankId && defaultPaymentAccount?.id) {
      setSelectedBankId(defaultPaymentAccount.id);
    }
  }, [initialOrder.selectedBankAccountId, defaultPaymentAccount?.id]);

  const activeBank: PaymentAccount | undefined =
    activePaymentAccounts.find((account) => account.id === selectedBankId) ||
    activePaymentAccounts.find((account) => account.id === currentOrder.selectedBankAccountId) ||
    defaultPaymentAccount ||
    activePaymentAccounts[0];

  const isGstOrder = currentOrder.gstIncluded === true || Boolean(activeBank?.isGstAccount);
  const isGaugeHouseMeezanAccount = Boolean(
    activeBank &&
    !isGstOrder &&
    !activeBank.isGstAccount &&
    (activeBank.id === 'bank_meezan_primary' || activeBank.bankName.toLowerCase().includes('meezan'))
  );
  const paymentReference = currentOrder.paymentReference ||
    `GH-PAY-${(currentOrder.orderNumber || currentOrder.id).replace(/[^a-z0-9]/gi, '').toUpperCase().slice(-12)}`;
  // GST orders use Online Payment or Cheque Deposit; the QR panel is intentionally removed for GST invoices.
  const paymentQrUrl = isGstOrder
    ? null
    : (isGaugeHouseMeezanAccount
      ? MEEZAN_PAYMENT_QR_URL
      : (activeBank?.qrCodeUrl && !qrImageFailed ? activeBank.qrCodeUrl : null));

  useEffect(() => {
    setQrImageFailed(false);
  }, [activeBank?.id, activeBank?.qrCodeUrl]);

  const paymentStatus = currentOrder.paymentStatus || 'payment_pending';
  const isVerified = paymentStatus === 'verified';
  const isPending = paymentStatus === 'pending_verification';
  const isRejected = paymentStatus === 'rejected';
  const paymentWindowRemaining = Math.max(0, (paymentWindowEndsAt ?? (now + 60_000)) - now);
  const submittedAt = currentOrder.paymentSubmittedAt ? new Date(currentOrder.paymentSubmittedAt).getTime() : 0;

  // Start the one-minute reminder only once the payment account / QR is available.
  useEffect(() => {
    if (isPending || isVerified) return;
    if (isRejected) {
      setPaymentWindowEndsAt(null);
      return;
    }
    if (activeBank && paymentWindowEndsAt === null) {
      setPaymentWindowEndsAt(Date.now() + 60_000);
    }
  }, [activeBank?.id, isPending, isVerified, isRejected, paymentWindowEndsAt]);
  const reviewRemaining = submittedAt
    ? Math.max(0, 30 * 60 * 1000 - (now - submittedAt))
    : 30 * 60 * 1000;

  const handleCopy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setMessage({ type: 'error', text: 'Copy was blocked by your browser. Please select the bank detail and copy it manually.' });
    }
  };

  const handleSubmitPaymentSent = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting || !activeBank) return;
    if (!paymentReference) {
      setMessage({ type: 'error', text: 'This order does not have a payment reference. Please contact Gauge House support.' });
      return;
    }
    if (isGstOrder && paymentChannel === 'cheque_deposit' && !chequeNumber.trim()) {
      setMessage({ type: 'error', text: 'Please enter the cheque number before submitting the payment notification.' });
      return;
    }

    setIsSubmitting(true);
    setMessage(null);
    try {
      const submittedAt = new Date().toISOString();
      const gstPaymentDescription = isGstOrder
        ? (paymentChannel === 'cheque_deposit'
          ? `Cheque Deposit (Cheque No: ${chequeNumber.trim()})`
          : 'Online Payment')
        : 'Online Payment / Bank Transfer';
      const paymentNotes = [
        `Customer pressed “I Have Sent Payment” using order reference ${paymentReference}.`,
        `Payment mode: ${gstPaymentDescription}.`,
        chequeNumber.trim() && isGstOrder && paymentChannel === 'cheque_deposit' ? `Cheque number: ${chequeNumber.trim()}.` : '',
        transactionId.trim() ? `Bank TID: ${transactionId.trim()}.` : '',
        'Verify the matching bank credit or cheque deposit before approval.',
      ].filter(Boolean).join(' ');

      await submitOrderPaymentProof(currentOrder.id, {
        transactionId: transactionId.trim(),
        paymentReference,
        paymentChannel: isGstOrder ? paymentChannel : 'online_payment',
        chequeNumber: isGstOrder && paymentChannel === 'cheque_deposit' ? chequeNumber.trim() : '',
        paymentNotes,
        selectedBankAccountId: activeBank.id,
        selectedBankName: activeBank.bankName,
      });

      setCurrentOrder((previous) => ({
        ...previous,
        paymentStatus: 'pending_verification',
        paymentSubmittedAt: submittedAt,
        transactionId: transactionId.trim(),
        paymentReference,
        paymentChannel: isGstOrder ? paymentChannel : 'online_payment',
        chequeNumber: isGstOrder && paymentChannel === 'cheque_deposit' ? chequeNumber.trim() : '',
        paymentNotes,
        selectedBankAccountId: activeBank.id,
        selectedBankName: activeBank.bankName,
      }));

      setShowPaymentForm(false);
      setMessage({
        type: 'success',
        text: 'Payment notification sent with your unique order reference. Gauge House accounts staff will check the bank credit before approval.',
      });
    } catch (error: any) {
      console.error('Payment notification failed:', error);
      setMessage({ type: 'error', text: error?.message || 'Could not send your payment notification. Please try again.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleWhatsAppInquiry = () => {
    const phone = settings.whatsappNumber?.replace(/[^0-9]/g, '') || '923354499186';
    const text = `Hello Gauge House Accounts, I need help with payment for Order ${currentOrder.orderNumber}. Amount: ${formatPrice(currentOrder.total)}.`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <section id="payment-verification-section" className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 bg-[#0b1b31] p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-500">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-200">Step 2 · Advance payment</p>
            <h2 className="mt-1 text-base font-extrabold sm:text-lg">Pay securely to Gauge House</h2>
            <p className="mt-1 text-xs text-slate-300">
              Order <strong className="font-mono text-white">{currentOrder.orderNumber}</strong>
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.06] px-4 py-2">
          <span className="block text-[9px] font-bold uppercase tracking-widest text-slate-300">Exact amount to transfer</span>
          <strong className="text-xl font-black text-orange-300">{formatPrice(currentOrder.total)}</strong>
        </div>
      </div>

      <div className="space-y-5 p-5 sm:p-6">
        {message && (
          <div className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
            message.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}>
            {message.type === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>{message.text}</span>
          </div>
        )}

        {isVerified && (
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-bold">Payment approved — your order is confirmed.</p>
              <p className="mt-1 text-xs leading-relaxed">Gauge House has verified your advance payment. Your delivery or self-pickup readiness countdown is shown below the invoice.</p>
              {currentOrder.verifiedAt && <p className="mt-2 text-[11px]">Approved: {new Date(currentOrder.verifiedAt).toLocaleString()}</p>}
            </div>
          </div>
        )}

        {isPending && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div className="min-w-0 flex-1">
                <p className="font-extrabold text-amber-950">Waiting for admin approval</p>
                <p className="mt-1 text-xs leading-relaxed text-amber-900">
                  Your “Payment Sent” notification has reached Gauge House. Accounts staff will match the transfer with the bank statement. This 30-minute timer is an estimated review window, not an automatic approval.
                </p>
                <div className="mt-3 inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-amber-950">
                  <Clock className="h-4 w-4" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">Review target</span>
                  <strong className="font-mono text-lg">{formatCountdown(reviewRemaining)}</strong>
                </div>
                {reviewRemaining === 0 && (
                  <p className="mt-2 text-[11px] font-semibold text-amber-900">
                    The estimated review window has passed. Your payment is still pending until an administrator approves it.
                  </p>
                )}
                {currentOrder.paymentSubmittedAt && (
                  <p className="mt-2 text-[10px] text-amber-800">Submitted: {new Date(currentOrder.paymentSubmittedAt).toLocaleString()}</p>
                )}
              </div>
            </div>
            <button type="button" onClick={() => setShowPaymentForm(true)} className="mt-3 block text-xs font-bold text-amber-950 underline">
              Add Bank Transaction ID (optional)
            </button>
          </div>
        )}

        {isRejected && (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-bold">Payment needs another check</p>
              <p className="mt-1 text-xs leading-relaxed">{currentOrder.rejectionReason || 'The payment could not be matched. Please check your bank receipt and submit the correct transaction reference.'}</p>
            </div>
          </div>
        )}

        {activePaymentAccounts.length > 1 && !isPending && !isVerified && (
          <div>
            <label className="mb-1.5 block text-xs font-bold text-neutral-700">Choose a payment account</label>
            <select
              value={selectedBankId}
              onChange={(event) => setSelectedBankId(event.target.value)}
              className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-3 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-100"
            >
              {activePaymentAccounts.map((account) => (
                <option key={account.id} value={account.id}>{account.bankName} · {account.accountNumber}</option>
              ))}
            </select>
          </div>
        )}

        {activeBank && !isVerified && (
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-neutral-200 bg-neutral-50 p-4 sm:grid-cols-[minmax(0,1fr)_220px] sm:p-5">
            <div className="space-y-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-500">Send payment to</p>
                <h3 className="mt-1 text-base font-extrabold text-neutral-900">{activeBank.bankName}</h3>
                <p className="text-xs text-neutral-600">{activeBank.accountTitle}</p>
                {activeBank.branchName && <p className="text-[11px] text-neutral-500">{activeBank.branchName}</p>}
              </div>

              <div className="rounded-lg border border-neutral-200 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500">Account number</span>
                    <strong className="break-all font-mono text-sm text-neutral-900">{activeBank.accountNumber}</strong>
                  </div>
                  <button type="button" onClick={() => handleCopy(activeBank.accountNumber, 'account')} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-neutral-100 px-2.5 py-2 text-[10px] font-bold text-neutral-700">
                    {copiedKey === 'account' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedKey === 'account' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              {activeBank.iban && (
                <div className="rounded-lg border border-neutral-200 bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500">IBAN / Raast ID</span>
                      <strong className="break-all font-mono text-xs text-neutral-900">{activeBank.iban}</strong>
                    </div>
                    <button type="button" onClick={() => handleCopy(activeBank.iban, 'iban')} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-neutral-100 px-2.5 py-2 text-[10px] font-bold text-neutral-700">
                      {copiedKey === 'iban' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedKey === 'iban' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-orange-200 bg-orange-50 p-3">
                <span className="block text-[9px] font-bold uppercase tracking-wider text-orange-800">Transfer exactly</span>
                <strong className="text-2xl font-black text-orange-700">{formatPrice(currentOrder.total)}</strong>
                <p className="mt-1 text-[10px] leading-relaxed text-orange-900">{isGstOrder ? 'Pay this exact amount through the selected online payment method or deposit a cheque to the Parus Enterprises GST account.' : 'Enter this exact amount in your banking app if the QR does not prefill it. Please check the beneficiary name before sending.'}</p>
              </div>
              {activeBank.instructions && !/\b(?:TID|transaction id)\b/i.test(activeBank.instructions) ? (
                <p className="text-[11px] leading-relaxed text-neutral-600">{activeBank.instructions}</p>
              ) : (
                <p className="text-[11px] leading-relaxed text-neutral-600">
                  Transfer the exact amount. Your invoice has a unique Gauge House payment reference. Where your banking app allows payment remarks, paste this reference there too, then press “I Have Sent Payment”.
                </p>
              )}
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl border border-neutral-200 bg-white p-4 text-center">
              {isGstOrder ? (
                <div className="w-full space-y-3 text-left">
                  <div className="text-center">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500">GST invoice payment</p>
                    <h3 className="mt-1 text-sm font-extrabold text-neutral-900">Choose how you will pay</h3>
                  </div>
                  <label className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 ${paymentChannel === 'online_payment' ? 'border-orange-400 bg-orange-50' : 'border-neutral-200 bg-white'}`}>
                    <input type="radio" name="gst-payment-channel" value="online_payment" checked={paymentChannel === 'online_payment'} onChange={() => setPaymentChannel('online_payment')} className="mt-0.5 accent-orange-600" />
                    <span><strong className="block text-xs text-neutral-900">Online Payment</strong><span className="mt-0.5 block text-[10px] leading-relaxed text-neutral-600">Transfer online to the Parus Enterprises Allied Bank account shown beside this panel.</span></span>
                  </label>
                  <label className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 ${paymentChannel === 'cheque_deposit' ? 'border-orange-400 bg-orange-50' : 'border-neutral-200 bg-white'}`}>
                    <input type="radio" name="gst-payment-channel" value="cheque_deposit" checked={paymentChannel === 'cheque_deposit'} onChange={() => setPaymentChannel('cheque_deposit')} className="mt-0.5 accent-orange-600" />
                    <span><strong className="block text-xs text-neutral-900">Cheque Deposit</strong><span className="mt-0.5 block text-[10px] leading-relaxed text-neutral-600">Deposit a cheque into the Parus Enterprises Allied Bank account.</span></span>
                  </label>
                  {paymentChannel === 'cheque_deposit' && (
                    <label className="block text-xs font-bold text-neutral-700">
                      Cheque Number <span className="text-red-600">*</span>
                      <input value={chequeNumber} onChange={(event) => setChequeNumber(event.target.value)} placeholder="Enter cheque number" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-mono text-sm font-semibold outline-none focus:border-orange-500" />
                      <span className="mt-1 block text-[10px] font-normal text-neutral-500">This number will be saved with your invoice and shown to Gauge House accounts staff.</span>
                    </label>
                  )}
                  {paymentChannel === 'online_payment' && (
                    <p className="rounded-lg border border-blue-200 bg-blue-50 p-2.5 text-[10px] leading-relaxed text-blue-900">QR payment is not available for GST invoices. Use the Allied Bank account number or IBAN shown in the account details.</p>
                  )}
                </div>
              ) : paymentQrUrl ? (
                <>
                  <button
                    type="button"
                    onClick={() => setModalImage(paymentQrUrl)}
                    className="rounded-xl p-1 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    aria-label="Open payment QR code in large view"
                  >
                    <img
                      src={paymentQrUrl}
                      alt={`${activeBank.bankName} Raast payment QR`}
                      className="h-44 w-44 rounded-lg object-contain"
                      referrerPolicy="no-referrer"
                      onError={() => setQrImageFailed(true)}
                    />
                  </button>
                  <p className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700"><QrCode className="h-3.5 w-3.5" /> Payment QR · Tap image to enlarge</p>
                  {isGaugeHouseMeezanAccount && (
                    <p className="mt-1 max-w-[210px] text-[10px] leading-relaxed text-amber-800">
                      QR label: MOIZ MEHBOOB-8203. Before transferring, verify that your banking app shows the intended beneficiary. Do not pay if the name or account does not match.
                    </p>
                  )}
                  {activeBank.qrCodeUrl && (
                    <a href={activeBank.qrCodeUrl} target="_blank" rel="noreferrer" className="mt-1 text-[10px] font-semibold text-blue-700 underline">Open QR image on another device</a>
                  )}
                </>
              ) : (
                <>
                  <div className="flex h-44 w-44 items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50">
                    <div className="px-4">
                      <QrCode className="mx-auto h-9 w-9 text-neutral-300" />
                      <p className="mt-2 text-[11px] font-bold text-neutral-600">QR not added yet</p>
                    </div>
                  </div>
                  <p className="mt-2 text-[10px] leading-relaxed text-neutral-500">Use the account number or IBAN. Gauge House admin can add this bank's payment QR in Payment Accounts.</p>
                </>
              )}
            </div>
          </div>
        )}

        {!isPending && !isVerified && !showPaymentForm && (
          <div className="flex flex-col gap-2 rounded-xl border border-cyan-200 bg-cyan-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-extrabold text-cyan-950">One-minute payment confirmation window</p>
              <p className="mt-1 text-[11px] text-cyan-900">After transferring, press the button below. The timer is a reminder; you can still notify us after it ends.</p>
            </div>
            <div className="rounded-lg bg-white px-3 py-2 font-mono text-xl font-black text-cyan-950">
              {formatCountdown(paymentWindowRemaining)}
            </div>
          </div>
        )}

        {!isPending && !isVerified && (
          <form onSubmit={handleSubmitPaymentSent} className="space-y-4 rounded-xl border border-neutral-200 p-4 sm:p-5">
            <div>
              <h3 className="text-sm font-extrabold text-neutral-900">Have you transferred the amount?</h3>
              <p className="mt-1 text-xs leading-relaxed text-neutral-600">Press the button after transferring the exact amount. Your unique order reference will be attached automatically—no bank TID entry is required.</p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-neutral-700">Your unique order payment reference</label>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={paymentReference}
                  aria-label="Unique order payment reference"
                  className="min-w-0 flex-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-3 font-mono text-sm font-extrabold tracking-wide text-emerald-900"
                />
                <button type="button" onClick={() => handleCopy(paymentReference, 'paymentReference')} className="shrink-0 rounded-xl border border-emerald-200 bg-white px-3 text-xs font-bold text-emerald-800">
                  {copiedKey === 'paymentReference' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-neutral-500">This code identifies your invoice inside Gauge House. It is not a bank TID. Paste it into bank payment remarks when that option is available.</p>
            </div>


            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="submit"
                disabled={isSubmitting || !activeBank}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
              >
                {isSubmitting ? (
                  <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> Sending notification…</>
                ) : (
                  <> <CheckCircle2 className="h-4 w-4" /> I Have Sent Payment <ArrowRight className="h-4 w-4" /></>
                )}
              </button>
              <button type="button" onClick={handleWhatsAppInquiry} className="inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-neutral-600 hover:text-emerald-700">
                <MessageCircle className="h-4 w-4 text-emerald-600" /> Payment help via WhatsApp
              </button>
            </div>
            <p className="text-[10px] leading-relaxed text-neutral-500">Pressing this button does not itself prove that money reached the account. Gauge House will check the bank credit and approve the order manually.</p>
          </form>
        )}

        {isPending && showPaymentForm && (
          <form onSubmit={handleSubmitPaymentSent} className="space-y-3 rounded-xl border border-neutral-200 p-4">
            <h3 className="text-xs font-bold text-neutral-900">Add bank details (optional)</h3>
            <label className="block text-[11px] font-semibold text-neutral-600">Bank Transaction ID / TID (optional)</label>
            <input value={transactionId} onChange={(event) => setTransactionId(event.target.value)} placeholder="Enter bank TID only if available" className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm" />
            <div className="flex gap-2">
              <button type="submit" disabled={isSubmitting} className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{isSubmitting ? 'Sending…' : 'Update Payment Details'}</button>
              <button type="button" onClick={() => setShowPaymentForm(false)} className="rounded-lg bg-neutral-100 px-4 py-2 text-xs font-bold text-neutral-700">Cancel</button>
            </div>
          </form>
        )}
      </div>

      {modalImage && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" onClick={() => setModalImage(null)}>
          <div className="relative max-h-[90vh] max-w-xl rounded-2xl bg-white p-3" onClick={(event) => event.stopPropagation()}>
            <button type="button" onClick={() => setModalImage(null)} className="absolute right-4 top-4 rounded-full bg-black/70 p-2 text-white"><X className="h-4 w-4" /></button>
            <img src={modalImage} alt="Payment QR enlarged" className="max-h-[82vh] max-w-full rounded-xl object-contain" referrerPolicy="no-referrer" />
          </div>
        </div>
      )}
    </section>
  );
};
