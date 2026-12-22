import { createHash } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { beforeUserCreated, beforeUserSignedIn, HttpsError } from 'firebase-functions/v2/identity';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';

const PROJECT_ID = 'gen-lang-client-0377346088';
const DATABASE_ID = 'ai-studio-gaugehouse-441967c2-66fa-498a-b01b-1a8478c5f401';
const ADMIN_EMAIL = 'gaugehouse1998@gmail.com';
const app = initializeApp({ projectId: PROJECT_ID });
const db = getFirestore(app, DATABASE_ID);
const auth = getAuth(app);

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function emailDocumentId(email) {
  return createHash('sha256').update(normalizeEmail(email)).digest('hex');
}

async function rejectPermanentlyBlockedEmail(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail || normalizedEmail === ADMIN_EMAIL) return;

  const blockSnapshot = await db
    .collection('blocked_customer_accounts')
    .doc(emailDocumentId(normalizedEmail))
    .get();

  if (blockSnapshot.exists) {
    throw new HttpsError(
      'permission-denied',
      'This customer account has been permanently blocked from Gauge House. Contact Gauge House administration if you believe this is an error.'
    );
  }
}

// These run before Firebase Authentication issues a usable session/token.
export const blockDeletedCustomerBeforeCreate = beforeUserCreated(async (event) => {
  await rejectPermanentlyBlockedEmail(event.data?.email);
});

export const blockDeletedCustomerBeforeSignIn = beforeUserSignedIn(async (event) => {
  await rejectPermanentlyBlockedEmail(event.data?.email);
});

// Deleting a customer from Admin CRM writes a permanent email-hash tombstone.
// This trigger disables the old Firebase Auth UID and revokes its refresh tokens.
export const disableDeletedCustomerAuth = onDocumentCreated(
  { document: 'blocked_customer_accounts/{emailHash}', database: DATABASE_ID },
  async (event) => {
    const record = event.data?.data();
    const uid = String(record?.uid || '').trim();
    if (!uid) return;

    try {
      await auth.updateUser(uid, { disabled: true });
      await auth.revokeRefreshTokens(uid);
    } catch (error) {
      if (error?.code !== 'auth/user-not-found') throw error;
    }
  }
);


import { defineSecret } from 'firebase-functions/params';

const BREVO_API_KEY = defineSecret('BREVO_API_KEY');
const EMAIL_SENDER = { name: 'Gauge House', email: ADMIN_EMAIL };

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

async function sendGaugeHouseEmail({ to, subject, htmlContent, textContent }) {
  const apiKey = BREVO_API_KEY.value();
  if (!apiKey) throw new Error('BREVO_API_KEY is not configured.');

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: EMAIL_SENDER,
      to: [{ email: to }],
      subject,
      htmlContent,
      textContent,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Brevo email request failed (${response.status}): ${detail.slice(0, 500)}`);
  }
}

// Cloud Functions can retry events. Claim each event before sending so a retry
// does not normally send a duplicate email.
async function sendEventEmailOnce(eventId, email) {
  const logRef = db.collection('email_delivery_logs')
    .doc(createHash('sha256').update(String(eventId)).digest('hex'));
  const claimed = await db.runTransaction(async (transaction) => {
    const existing = await transaction.get(logRef);
    if (existing.exists && ['sending', 'sent'].includes(existing.data()?.status)) return false;
    transaction.set(logRef, {
      status: 'sending',
      recipient: email.to,
      subject: email.subject,
      updatedAt: new Date().toISOString(),
    }, { merge: true });
    return true;
  });
  if (!claimed) return;

  try {
    await sendGaugeHouseEmail(email);
    await logRef.set({ status: 'sent', sentAt: new Date().toISOString() }, { merge: true });
  } catch (error) {
    await logRef.set({
      status: 'failed',
      error: String(error?.message || error).slice(0, 500),
      updatedAt: new Date().toISOString(),
    }, { merge: true });
    throw error;
  }
}

const emailLayout = (title, body) => `
  <div style="font-family:Arial,sans-serif;color:#171717;max-width:600px;margin:0 auto;padding:28px">
    <div style="border-bottom:3px solid #ea580c;padding-bottom:14px">
      <h1 style="margin:0;font-size:24px">Gauge <span style="color:#ea580c">House</span></h1>
      <p style="margin:6px 0 0;color:#737373;font-size:12px">Precision You Can Trust · Est. 1998</p>
    </div>
    <h2 style="font-size:20px;margin:24px 0 12px">${title}</h2>
    <div style="font-size:14px;line-height:1.7">${body}</div>
    <p style="margin-top:28px;padding-top:14px;border-top:1px solid #e5e5e5;color:#737373;font-size:12px">
      Gauge House · <a href="https://gaugehouse1998-debug.github.io/gauge-house-webapp/#/" style="color:#ea580c">Visit our website</a><br>
      For assistance, email gaugehouse1998@gmail.com.
    </p>
  </div>`;

export const sendCustomerWelcomeEmail = onDocumentCreated(
  { document: 'users/{uid}', database: DATABASE_ID, secrets: [BREVO_API_KEY], retry: true },
  async (event) => {
    const customer = event.data?.data();
    const email = normalizeEmail(customer?.email);
    if (!email || email === ADMIN_EMAIL || customer?.role === 'admin') return;

    // Do not send account emails until the Firebase Auth address is verified.
    const uid = String(event.params.uid || '').trim();
    if (!uid) return;
    const authUser = await auth.getUser(uid).catch(() => null);
    if (!authUser?.emailVerified || normalizeEmail(authUser.email) !== email) return;

    const name = escapeHtml(customer?.name || 'Customer');
    const subject = 'Welcome to Gauge House';
    await sendEventEmailOnce(event.id, {
      to: email,
      subject,
      htmlContent: emailLayout('Welcome to Gauge House', `
        <p>Dear ${name},</p>
        <p>Thank you for creating your Gauge House account. You can browse our industrial pressure gauges, temperature gauges, pressure transmitters and accessories, and manage your account online.</p>
        <p>We look forward to supporting your procurement requirements.</p>
        <p>Regards,<br><strong>Gauge House Team</strong></p>`),
      textContent: `Dear ${customer?.name || 'Customer'}, thank you for creating your Gauge House account. Visit https://gaugehouse1998-debug.github.io/gauge-house-webapp/#/ to browse our products. Regards, Gauge House Team.`,
    });
  }
);

export const sendQuotationConfirmationEmail = onDocumentCreated(
  { document: 'quotation_requests/{quotationId}', database: DATABASE_ID, secrets: [BREVO_API_KEY], retry: true },
  async (event) => {
    const quotation = event.data?.data();
    const email = normalizeEmail(quotation?.customerEmail);
    const uid = String(quotation?.customerUid || '').trim();
    if (!email || !uid) return; // Guest quotation requests remain available, but do not trigger email to unverified addresses.

    const authUser = await auth.getUser(uid).catch(() => null);
    if (!authUser?.emailVerified || normalizeEmail(authUser.email) !== email) return;

    const name = escapeHtml(quotation?.customerName || 'Customer');
    const reference = escapeHtml(quotation?.quotationNumber || event.params.quotationId);
    const subject = `Gauge House quotation request received — ${quotation?.quotationNumber || event.params.quotationId}`;
    await sendEventEmailOnce(event.id, {
      to: email,
      subject,
      htmlContent: emailLayout('We have received your quotation request', `
        <p>Dear ${name},</p>
        <p>Thank you for contacting Gauge House. Your quotation request has been received successfully.</p>
        <p> <strong>Reference:</strong> ${reference}</p>
        <p>Our team will review your requested products and contact you with the formal quotation and any required clarifications.</p>
        <p>This email confirms receipt only; it is not a confirmed order, tax invoice or payment receipt.</p>
        <p>Regards,<br><strong>Gauge House Quotation Desk</strong></p>`),
      textContent: `Dear ${quotation?.customerName || 'Customer'}, your Gauge House quotation request ${quotation?.quotationNumber || event.params.quotationId} has been received. Our team will review it and contact you. This is a receipt confirmation, not a formal quotation or order confirmation. Regards, Gauge House Quotation Desk.`,
    });
  }
);

export const sendMarketingWelcomeEmail = onDocumentCreated(
  { document: 'marketing_leads/{leadId}', database: DATABASE_ID, secrets: [BREVO_API_KEY], retry: true },
  async (event) => {
    const lead = event.data?.data();
    const email = normalizeEmail(lead?.email);
    const uid = String(lead?.uid || '').trim();
    if (!email || !uid || lead?.emailVerified !== true || lead?.consentGiven !== true || lead?.status !== 'subscribed') return;

    const authUser = await auth.getUser(uid).catch(() => null);
    if (!authUser?.emailVerified || normalizeEmail(authUser.email) !== email) return;

    await sendEventEmailOnce(event.id, {
      to: email,
      subject: 'You are subscribed to Gauge House updates',
      htmlContent: emailLayout('Thank you for subscribing', `
        <p>You have successfully subscribed to occasional Gauge House product and procurement updates.</p>
        <p>We will share relevant product information and business updates. You can unsubscribe at any time by contacting gaugehouse1998@gmail.com.</p>
        <p>Regards,<br><strong>Gauge House Team</strong></p>`),
      textContent: 'Thank you for subscribing to occasional Gauge House product and procurement updates. You can unsubscribe at any time by contacting gaugehouse1998@gmail.com. Regards, Gauge House Team.',
    });
  }
);
