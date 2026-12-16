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
    const email = normalizeEmail(record?.email);
    if (!uid || !email || email === ADMIN_EMAIL) return;

    try {
      await auth.updateUser(uid, { disabled: true });
      await auth.revokeRefreshTokens(uid);
    } catch (error) {
      if (error?.code !== 'auth/user-not-found') throw error;
    }
  }
);
