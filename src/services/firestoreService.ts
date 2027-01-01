import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  getDocs,
  getDoc,
  query,
  where,
  serverTimestamp,
  writeBatch
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, auth, handleFirestoreError, cleanFirestoreData, OperationType } from '../lib/firebase';
import { deleteImageFromStorage } from '../lib/storageService';
import {
  Product,
  Category,
  Banner,
  Order,
  StoreSettings,
  OrderStatus,
  CustomerUser,
  PaymentAccount,
  PaymentMethod,
  PaymentStatus,
  DeliveryMethodType,
  QuotationRequest
} from '../types';
import {
  DEFAULT_STORE_SETTINGS,
  OFFICIAL_CATEGORIES,
  DEFAULT_BANNERS,
  SAMPLE_PRODUCTS
} from '../data/defaults';
import { calculateCartTotalWeight, calculateDeliveryFee } from '../utils/delivery';
import { isGlycerineShippingEligible, isSinglePieceShipment } from '../utils/glycerineShipping';
import { getDeliveryDurationMs } from '../utils/orderTimeline';
import { hashCustomerEmail } from '../utils/accountHash';

const SUPER_ADMIN_EMAIL = 'gaugehouse1998@gmail.com';

export interface DeletedCustomerAccount extends CustomerUser {
  deletedAt?: string;
  deletedBy?: string;
  recoveryAvailable: boolean;
}

export interface VendorApplicationSubmission {
  accountEmail: string;
  companyLegalName: string;
  companyRegistrationNumber: string;
  contactPerson: string;
  designation: string;
  department: string;
  contactEmail: string;
  phone: string;
  ntn: string;
  strn: string;
  companyWebsite: string;
  industry: string;
  billingAddress: string;
  deliveryAddress: string;
  city: string;
  productsInterested: string;
  estimatedRequirement: string;
  preferredPaymentTerms: string;
  additionalNotes: string;
  readClientPack: boolean;
  acknowledgedSupplyTerms: boolean;
  contactConsent: boolean;
}

export async function createVendorApplicationInFirestore(
  userId: string,
  submission: VendorApplicationSubmission,
): Promise<void> {
  if (!userId) throw new Error('A signed-in account is required.');
  if (
    submission.readClientPack !== true ||
    submission.acknowledgedSupplyTerms !== true ||
    submission.contactConsent !== true
  ) {
    throw new Error('All three vendor onboarding confirmations are required.');
  }
  const applicationRef = doc(db, 'vendor_applications', userId);
  const existing = await getDoc(applicationRef);
  if (existing.exists()) {
    throw new Error('A vendor registration already exists for this account.');
  }
  const now = new Date().toISOString();
  const acknowledgementVersion = 'vendor-onboarding-consent-v1';
  const acknowledgementRecord = {
    readClientPack: true,
    acknowledgedSupplyTerms: true,
    contactConsent: true,
    recordedAt: now,
    version: acknowledgementVersion,
    clientPackFileName: 'Gauge_House_Client_Pack.pdf',
  };
  const record = cleanFirestoreData({
    ...submission,
    userId,
    status: 'submitted',
    createdAt: now,
    updatedAt: now,
  });
  const userProfileRef = doc(db, 'users', userId);
  const batch = writeBatch(db);
  batch.set(applicationRef, record);
  batch.set(userProfileRef, {
    vendorAcknowledgements: {
      ...acknowledgementRecord,
      applicationId: userId,
      companyLegalName: submission.companyLegalName,
    },
  }, { merge: true });
  await batch.commit();
}

export function subscribeToVendorApplication(
  userId: string,
  onData: (application: (Record<string, any> & { id: string }) | null) => void,
  onError?: (error: unknown) => void,
) {
  return onSnapshot(
    doc(db, 'vendor_applications', userId),
    (snapshot) => onData(snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as Record<string, any> & { id: string }) : null),
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, 'vendor_applications');
    },
  );
}


export interface WebsiteVisit {
  id: string;
  month: string;
  sessionId: string;
  pagePath: string;
  createdAt?: any;
}

export interface LiveWebsiteVisitor {
  id: string;
  sessionId: string;
  pagePath: string;
  consentGiven: boolean;
  lastSeenAt?: any;
}

export interface MarketingLead {
  id: string;
  email: string;
  source: string;
  consentGiven: boolean;
  createdAt?: any;
  status?: string;
}

// Store an anonymous page view only after the visitor accepts analytics.
export async function recordWebsitePageView(input: {
  id: string;
  month: string;
  sessionId: string;
  pagePath: string;
}): Promise<void> {
  if (!input.id || !input.sessionId || !/^\d{4}-\d{2}$/.test(input.month)) return;
  const pagePath = String(input.pagePath || '/').slice(0, 180);
  try {
    await setDoc(doc(db, 'website_visits', input.id), {
      month: input.month,
      sessionId: input.sessionId,
      pagePath,
      consentGiven: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Analytics must never interrupt a customer's shopping or checkout journey.
    console.warn('Anonymous website analytics could not be recorded:', error);
  }
}

// Keep one consented anonymous presence record per browser tab/session.
// The admin CRM treats a visitor as live while lastSeenAt is within its 45-second window.
export async function recordWebsiteLivePresence(input: {
  sessionId: string;
  pagePath: string;
}): Promise<void> {
  if (!input.sessionId || input.sessionId.length > 80) return;
  try {
    await setDoc(doc(db, 'website_live_visitors', input.sessionId), {
      sessionId: input.sessionId,
      pagePath: String(input.pagePath || '/').slice(0, 180),
      consentGiven: true,
      lastSeenAt: serverTimestamp(),
    }, { merge: true });
  } catch (error) {
    // Live analytics must never interrupt the storefront.
    console.warn('Live visitor presence could not be recorded:', error);
  }
}

export function subscribeToLiveWebsiteVisitors(
  onData: (visitors: LiveWebsiteVisitor[]) => void,
  onError?: (error: unknown) => void,
) {
  return onSnapshot(
    collection(db, 'website_live_visitors'),
    (snapshot) => onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as LiveWebsiteVisitor))),
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, 'website_live_visitors');
    },
  );
}

export function subscribeToMonthlyWebsiteVisits(
  month: string,
  onData: (visits: WebsiteVisit[]) => void,
  onError?: (error: unknown) => void,
) {
  const visitsQuery = query(collection(db, 'website_visits'), where('month', '==', month));
  return onSnapshot(
    visitsQuery,
    (snapshot) => onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as WebsiteVisit))),
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, 'website_visits');
    },
  );
}

// Explicit opt-in only: this never reads an email address from a visitor's browser or Google account.
export async function createMarketingLeadInFirestore(email: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(normalizedEmail)) {
    throw new Error('Please enter a valid email address.');
  }

  const signedInUser = auth.currentUser;
  if (!signedInUser) {
    throw new Error('Please sign in to your Gauge House account before subscribing.');
  }

  try {
    await signedInUser.reload();
    const verifiedUser = auth.currentUser;
    const verifiedEmail = (verifiedUser?.email || '').trim();
    const normalizedVerifiedEmail = verifiedEmail.toLowerCase();
    if (!verifiedUser || !verifiedUser.emailVerified || !verifiedEmail || normalizedVerifiedEmail !== normalizedEmail) {
      throw new Error('Please verify your signed-in account email first. Only your verified account email can be subscribed.');
    }

    await setDoc(doc(db, 'marketing_leads', verifiedUser.uid), {
      uid: verifiedUser.uid,
      email: verifiedEmail,
      emailVerified: true,
      source: 'website_footer_opt_in',
      consentGiven: true,
      status: 'subscribed',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Please ')) throw error;
    handleFirestoreError(error, OperationType.WRITE, 'marketing_leads');
  }
}
export function subscribeToMarketingLeads(
  onData: (leads: MarketingLead[]) => void,
  onError?: (error: unknown) => void,
) {
  return onSnapshot(
    collection(db, 'marketing_leads'),
    (snapshot) => {
      const leads = snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as MarketingLead));
      leads.sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() ?? new Date(a.createdAt || 0).getTime();
        const bTime = b.createdAt?.toMillis?.() ?? new Date(b.createdAt || 0).getTime();
        return bTime - aTime;
      });
      onData(leads);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, 'marketing_leads');
    },
  );
}

export async function isCustomerEmailPermanentlyBlocked(email: string): Promise<boolean> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || normalizedEmail === SUPER_ADMIN_EMAIL) return false;
  const emailHash = await hashCustomerEmail(normalizedEmail);
  const snapshot = await getDoc(doc(db, 'blocked_customer_accounts', emailHash));
  return snapshot.exists();
}

// ---------------- PRODUCTS ----------------

export function subscribeToProducts(onData: (products: Product[]) => void, onError?: (err: unknown) => void) {
  const path = 'products';
  return onSnapshot(
    collection(db, path),
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.fromCache && snapshot.empty) return;
      const list: Product[] = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as Product);
      });
      // Sort by creation date descending
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      onData(list);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.GET, path);
      }
    }
  );
}

export async function saveProduct(product: Omit<Product, 'id'> & { id?: string }): Promise<string> {
  const path = 'products';
  try {
    const id = product.id || `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();
    const docRef = doc(db, path, id);

    // Sanitize variant dimensions and variants to ensure no undefined values are ever written
    const cleanVariantDimensions = Array.isArray(product.variantDimensions)
      ? product.variantDimensions
          .filter((d) => d && typeof d === 'object' && d.name && d.name.trim())
          .map((d) => ({
            name: d.name.trim(),
            options: Array.isArray(d.options)
              ? d.options.map((o) => String(o || '').trim()).filter(Boolean)
              : [],
          }))
      : [];

    const cleanVariants = Array.isArray(product.variants)
      ? product.variants
          .filter((v) => v && typeof v === 'object' && v.id)
          .map((v) => {
            const item: any = {
              id: v.id,
              attributes: v.attributes || {},
              sku: v.sku || '',
              price: Number(v.price) || 0,
              stock: Number(v.stock) || 0,
              enabled: Boolean(v.enabled),
            };
            if (v.salePrice && Number(v.salePrice) > 0) {
              item.salePrice = Number(v.salePrice);
            }
            if (v.image && v.image.trim()) {
              item.image = v.image.trim();
            }
            return item;
          })
      : [];

    const data: Product = cleanFirestoreData({
      ...product,
      id,
      variantDimensions: cleanVariantDimensions,
      variants: cleanVariants,
      createdAt: product.createdAt || now,
      updatedAt: now,
    });
    await setDoc(docRef, data, { merge: true });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Private buying costs are stored outside public product documents.
export function subscribeToProductCosts(onData: (costs: Record<string, number>) => void, onError?: (error: unknown) => void) {
  return onSnapshot(collection(db, 'product_costs'), (snapshot) => {
    const costs: Record<string, number> = {};
    snapshot.forEach((item) => {
      const value = Number(item.data().buyingCost);
      if (Number.isFinite(value) && value >= 0) costs[item.id] = value;
    });
    onData(costs);
  }, (error) => {
    if (onError) onError(error);
    else handleFirestoreError(error, OperationType.GET, 'product_costs');
  });
}

export async function saveProductCostInFirestore(productId: string, buyingCost: number): Promise<void> {
  if (!productId || !Number.isFinite(buyingCost) || buyingCost < 0) throw new Error('Enter a valid non-negative buying cost.');
  try {
    await setDoc(doc(db, 'product_costs', productId), { buyingCost: Math.round(buyingCost * 100) / 100, updatedAt: new Date().toISOString() }, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'product_costs/' + productId);
  }
}
export async function deleteProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
    await deleteDoc(doc(db, 'product_costs', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- CATEGORIES ----------------

export function subscribeToCategories(onData: (cats: Category[]) => void, onError?: (err: unknown) => void) {
  const path = 'categories';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: Category[] = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as Category);
      });
      list.sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));
      onData(list);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.GET, path);
      }
    }
  );
}

export async function saveCategory(category: Omit<Category, 'id'> & { id?: string }): Promise<string> {
  const path = 'categories';
  try {
    const id = category.id || `cat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();
    const docRef = doc(db, path, id);
    const data: Category = cleanFirestoreData({
      ...category,
      id,
      createdAt: category.createdAt || now,
      updatedAt: now,
    });
    await setDoc(docRef, data, { merge: true });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- BANNERS ----------------

export function subscribeToBanners(onData: (banners: Banner[]) => void, onError?: (err: unknown) => void) {
  const path = 'banners';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: Banner[] = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as Banner);
      });
      list.sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));
      onData(list);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.GET, path);
      }
    }
  );
}

export async function saveBanner(banner: Omit<Banner, 'id'> & { id?: string }): Promise<string> {
  const path = 'banners';
  try {
    const id = banner.id || `ban_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();
    const docRef = doc(db, path, id);
    const data: Banner = cleanFirestoreData({
      ...banner,
      id,
      createdAt: banner.createdAt || now,
      updatedAt: now,
    });
    await setDoc(docRef, data, { merge: true });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBanner(bannerId: string): Promise<void> {
  const path = `banners/${bannerId}`;
  try {
    await deleteDoc(doc(db, 'banners', bannerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- ORDERS ----------------

export function subscribeToOrders(onData: (orders: Order[]) => void, onError?: (err: unknown) => void) {
  const path = 'orders';
  return onSnapshot(
    collection(db, path),
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.fromCache && snapshot.empty) return;
      const list: Order[] = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as Order);
      });
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      onData(list);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.GET, path);
      }
    }
  );
}

export function subscribeToUserOrders(userId: string, onData: (orders: Order[]) => void, onError?: (err: unknown) => void) {
  const path = 'orders';
  const q = query(collection(db, path), where('customer.userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Order[] = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as Order);
      });
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      onData(list);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.GET, path);
      }
    }
  );
}

export async function createOrderInFirestore(
  orderData: Omit<Order, 'id' | 'orderNumber' | 'createdAt' | 'updatedAt'> & { status?: OrderStatus }
): Promise<Order> {
  const path = 'orders';
  try {
    // Generate human-readable order number: GH-2026-XXXXXX
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    const currentYear = new Date().getFullYear();
    const orderNumber = `GH-${currentYear}-${randomNum}`;
    const paymentReferenceSuffix = Math.random().toString(36).slice(2, 10).toUpperCase().padEnd(8, '0');
    const paymentReference = `GH-PAY-${currentYear}-${paymentReferenceSuffix}`;
    const id = `order_${window.crypto.randomUUID()}`;
    const now = new Date().toISOString();

    const customerUid = orderData.customer?.userId || (orderData as any).customerUid || null;
    const isRegistered = Boolean(customerUid);
    const customerType = isRegistered ? 'registered' : 'guest';

    const paymentMethod: PaymentMethod = 'bank_transfer';
    let paymentStatus: PaymentStatus = orderData.paymentStatus || 'payment_pending';
    if (orderData.transactionId && orderData.transactionId.trim()) {
      paymentStatus = 'pending_verification';
    }

    const initialOrderStatus: OrderStatus =
      (orderData.orderStatus as OrderStatus) || 'payment_pending';
    const gstIncluded = Boolean(orderData.gstIncluded);

    // Match the payment destination to the customer's invoice choice.
    if (orderData.selectedBankAccountId) {
      const selectedAccountSnap = await getDoc(doc(db, 'payment_accounts', orderData.selectedBankAccountId));
      if (!selectedAccountSnap.exists()) {
        throw new Error('The selected payment account is no longer available. Please refresh checkout.');
      }
      const selectedAccountIsGst = Boolean(selectedAccountSnap.data()?.isGstAccount);
      if (selectedAccountIsGst !== gstIncluded) {
        throw new Error(gstIncluded
          ? 'Please choose the Parus Enterprises GST payment account for a GST invoice.'
          : 'Please choose a non-GST Gauge House payment account for this order.');
      }
    } else {
      throw new Error('Please select an active payment account before placing your order.');
    }

    // Rate authority verification: obtain current admin delivery settings and calculate trusted shipping
    let trustedSettings: StoreSettings = DEFAULT_STORE_SETTINGS;
    try {
      const settingsSnap = await getDoc(doc(db, 'settings', 'general'));
      if (settingsSnap.exists()) {
        trustedSettings = { ...DEFAULT_STORE_SETTINGS, ...settingsSnap.data() };
      }
    } catch (e) {
      console.warn('Could not read admin settings for order verification, falling back to defaults', e);
    }

    // Verify item weights against catalog products if available
    const validatedItems = await Promise.all(
      (orderData.items || []).map(async (item) => {
        let weightKg = typeof item.weightKg === 'number' && !isNaN(item.weightKg) && item.weightKg >= 0
          ? item.weightKg
          : 0;
        let glycerineShippingEligible = Boolean(item.glycerineShippingEligible);
        if (item.productId) {
          try {
            const prodSnap = await getDoc(doc(db, 'products', item.productId));
            if (prodSnap.exists()) {
              const pData = prodSnap.data() as Product;
              if (typeof pData.weightKg === 'number' && !isNaN(pData.weightKg) && pData.weightKg >= 0) {
                weightKg = pData.weightKg;
              }
              // Re-check eligibility against the live catalog product rather than trusting cart data.
              glycerineShippingEligible = isGlycerineShippingEligible(pData, item.selectedVariant?.attributes);
            }
          } catch {
            // Keep item snapshots if the catalog lookup is temporarily unavailable.
          }
        }
        return {
          ...item,
          weightKg: Math.round(weightKg * 100) / 100,
          glycerineShippingEligible,
        };
      })
    );

    const trustedTotalWeightKg = calculateCartTotalWeight(validatedItems);
    const isSinglePieceOrder = isSinglePieceShipment(validatedItems);
    const eligibleGaugeWeightKg = calculateCartTotalWeight(
      validatedItems.filter((item) => item.glycerineShippingEligible),
    );

    const isSelfPickup = orderData.deliveryMethod === 'self_pickup' || (orderData.deliveryMethod as any) === 'Self Pickup';
    const isLocalCargo = orderData.deliveryMethod === 'local_cargo';
    const deliveryMethod: DeliveryMethodType = isSelfPickup ? 'self_pickup' : (isLocalCargo ? 'local_cargo' : 'door_to_door');
    const glycerineRequired = orderData.glycerineRequired !== false;
    const appliesTcsWeightConcession = !isSinglePieceOrder && deliveryMethod === 'door_to_door' && !glycerineRequired;
    const trustedBillableWeightKg = isSelfPickup
      ? trustedTotalWeightKg
      : isSinglePieceOrder
        ? Math.round(Math.max(trustedTotalWeightKg, 1) * 100) / 100
        : appliesTcsWeightConcession
          ? Math.round(Math.max(0, trustedTotalWeightKg - eligibleGaugeWeightKg * 0.5) * 100) / 100
          : trustedTotalWeightKg;

    let trustedRatePerKg = 500;
    let trustedServiceName = 'TCS';
    let trustedDeliveryTime = '2–3 Days';

    if (isSelfPickup) {
      trustedRatePerKg = 0;
      trustedServiceName = 'Self Pickup';
      trustedDeliveryTime = 'Ready 2 days after payment confirmation';
    } else if (isLocalCargo) {
      trustedRatePerKg = Number(trustedSettings.localCargoRatePerKg) > 0 ? Number(trustedSettings.localCargoRatePerKg) : 300;
      trustedServiceName = trustedSettings.localCargoName?.trim() || 'Local Cargo';
      trustedDeliveryTime = trustedSettings.localCargoDeliveryTime?.trim() || '2–5 Days';
    } else {
      trustedRatePerKg = Number(trustedSettings.doorToDoorRatePerKg) > 0 ? Number(trustedSettings.doorToDoorRatePerKg) : 650;
      trustedServiceName = trustedSettings.doorToDoorName?.trim() || 'TCS';
      trustedDeliveryTime = trustedSettings.doorToDoorDeliveryTime?.trim() || '2–3 Days';
    }

    // Single-piece courier shipments pay the complete configured parcel charge, even above the free-shipping threshold.
    const isFreeShipping =
      isSelfPickup ||
      (!isSinglePieceOrder &&
        trustedSettings.freeShippingThreshold > 0 &&
        orderData.subtotal >= trustedSettings.freeShippingThreshold);

    const trustedShippingFee = isSelfPickup ? 0 : (isFreeShipping ? 0 : calculateDeliveryFee(trustedBillableWeightKg, trustedRatePerKg));
    const gstRate = gstIncluded ? 18 : 0;
    const gstAmount = gstIncluded ? Math.round(Number(orderData.subtotal || 0) * 0.18) : 0;
    const trustedGrandTotal = Number(orderData.subtotal || 0) + trustedShippingFee + gstAmount;
    const billingEntity = gstIncluded ? 'parus_enterprises' : 'gauge_house';
    const billingProfile = gstIncluded
      ? trustedSettings.billingProfiles?.parusEnterprises
      : trustedSettings.billingProfiles?.gaugeHouse;

    const authenticatedEmail = (auth.currentUser?.email || orderData.customer?.email || '').trim();
    if (!customerUid || !auth.currentUser || auth.currentUser.uid !== customerUid || !authenticatedEmail) {
      throw new Error('Please sign in with your customer account before placing an order.');
    }

    const order: Order = cleanFirestoreData({
      ...orderData,
      customer: {
        ...orderData.customer,
        email: authenticatedEmail,
        userId: customerUid,
        customerUid,
        customerType: 'registered',
      },
      id,
      orderId: id,
      orderNumber,
      paymentReference,
      customerUid,
      customerEmail: authenticatedEmail,
      customerName: (orderData.customer?.fullName || '').trim(),
      customerPhone: (orderData.customer?.phone || '').trim(),
      customerAddress: (orderData.customer?.address || '').trim(),
      customerCity: (orderData.customer?.city || '').trim(),
      customerType,
      items: validatedItems,
      deliveryMethod,
      deliveryServiceName: trustedServiceName,
      deliveryTime: trustedDeliveryTime,
      totalWeightKg: trustedTotalWeightKg,
      billableWeightKg: trustedBillableWeightKg,
      glycerineShippingDiscountKg: Math.round((trustedTotalWeightKg - trustedBillableWeightKg) * 100) / 100,
      glycerineRequired: validatedItems.some((item) => item.glycerineShippingEligible) ? glycerineRequired : null,
      gstIncluded,
      gstRate,
      gstAmount,
      billingEntity,
      billingBusinessName: billingProfile?.legalName || (gstIncluded ? 'Parus Enterprises' : 'Gauge House'),
      billingAddress: billingProfile?.address || '',
      billingNtn: billingProfile?.ntn || '',
      billingPhones: Array.isArray(billingProfile?.phones) ? billingProfile!.phones : [],
      billingEmail: billingProfile?.email || '',
      deliveryRatePerKg: trustedRatePerKg,
      shipping: trustedShippingFee,
      total: trustedGrandTotal,
      totalAmount: trustedGrandTotal,
      paymentMethod,
      paymentStatus,
      transactionId: orderData.transactionId?.trim() || '',
      paidAmount: orderData.paidAmount ?? (orderData.transactionId ? trustedGrandTotal : 0),
      paymentProofUrl: orderData.paymentProofUrl || '',
      paymentSubmittedAt: orderData.transactionId ? now : '',
      paymentNotes: orderData.paymentNotes?.trim() || '',
      selectedBankAccountId: orderData.selectedBankAccountId || '',
      selectedBankName: orderData.selectedBankName || '',
      orderStatus: initialOrderStatus,
      status: initialOrderStatus,
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, path, id), order);

    // If authenticated customer, atomically update or create their users/{uid} profile
    if (customerUid) {
      try {
        const userDocRef = doc(db, 'users', customerUid);
        const userSnap = await getDoc(userDocRef);
        if (userSnap.exists()) {
          const prev = userSnap.data() as CustomerUser;
          const newOrderCount = (prev.orderCount || 0) + 1;
          const newTotalSpend = (prev.totalSpend || 0) + trustedGrandTotal;
          await setDoc(
            userDocRef,
            cleanFirestoreData({
              purchaseStatus: 'purchased',
              orderCount: newOrderCount,
              totalSpend: newTotalSpend,
              firstOrderAt: prev.firstOrderAt || now,
              lastOrderAt: now,
              phone: prev.phone || orderData.customer?.phone || '',
              address: prev.address || orderData.customer?.address || '',
              city: prev.city || orderData.customer?.city || '',
            }),
            { merge: true }
          );
        } else {
          // Never duplicate; initialize customer record if not pre-existing
          await setDoc(
            userDocRef,
            cleanFirestoreData({
              uid: customerUid,
              name: orderData.customer?.fullName || 'Customer',
              email: (orderData.customer?.email || '').toLowerCase().trim(),
              phone: (orderData.customer?.phone || '').trim(),
              address: (orderData.customer?.address || '').trim(),
              city: (orderData.customer?.city || '').trim(),
              createdAt: now,
              lastLoginAt: now,
              accountStatus: 'active',
              purchaseStatus: 'purchased',
              orderCount: 1,
              totalSpend: orderData.total,
              firstOrderAt: now,
              lastOrderAt: now,
            }),
            { merge: true }
          );
        }
      } catch (custErr) {
        console.warn('Could not sync customer lead purchase stats:', custErr);
      }
    }

    return order;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    const updatePayload = cleanFirestoreData({
      status,
      updatedAt: new Date().toISOString(),
    });
    await updateDoc(doc(db, 'orders', orderId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------- CUSTOMER QUOTATION REQUESTS ----------------

export function subscribeToQuotationRequests(
  onData: (requests: QuotationRequest[]) => void,
  onError?: (err: unknown) => void,
) {
  const path = 'quotation_requests';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: QuotationRequest[] = [];
      snapshot.forEach((item) => list.push({ id: item.id, ...item.data() } as QuotationRequest));
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, path);
    },
  );
}

export async function createQuotationRequestInFirestore(
  requestData: Omit<QuotationRequest, 'id' | 'quotationNumber' | 'status' | 'createdAt' | 'updatedAt'>,
): Promise<QuotationRequest> {
  const now = new Date().toISOString();
  const year = new Date().getFullYear();
  const reference = Math.floor(100000 + Math.random() * 900000);
  const id = `quote_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const quotation: QuotationRequest = cleanFirestoreData({
    ...requestData,
    id,
    quotationNumber: `GH-Q-${year}-${reference}`,
    status: 'new',
    createdAt: now,
    updatedAt: now,
  });
  try {
    await setDoc(doc(db, 'quotation_requests', id), quotation);
    return quotation;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `quotation_requests/${id}`);
    throw error;
  }
}

export async function updateQuotationRequestInFirestore(
  requestId: string,
  status: QuotationRequest['status'],
  adminNotes = '',
): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'quotation_requests', requestId), cleanFirestoreData({
      status,
      adminNotes: adminNotes.trim(),
      updatedAt: now,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `quotation_requests/${requestId}`);
    throw error;
  }
}

export async function deleteQuotationRequestInFirestore(requestId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'quotation_requests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `quotation_requests/${requestId}`);
    throw error;
  }
}

// ---------------- ORDER PAYMENT REFERENCE & BANK VERIFICATION ----------------

export async function submitOrderPaymentProof(
  orderId: string,
  paymentData: {
    transactionId?: string;
    paymentReference?: string;
    paidAmount?: number;
    paymentNotes?: string;
    paymentChannel?: 'online_payment' | 'cheque_deposit';
    chequeNumber?: string;
    selectedBankAccountId?: string;
    selectedBankName?: string;
  }
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    const now = new Date().toISOString();
    const updatePayload = cleanFirestoreData({
      paymentStatus: 'pending_verification',
      paymentSubmittedAt: now,
      transactionId: paymentData.transactionId ? paymentData.transactionId.trim() : '',
      paymentReference: paymentData.paymentReference?.trim() || '',
      paymentChannel: paymentData.paymentChannel || 'online_payment',
      chequeNumber: paymentData.chequeNumber?.trim() || '',
      paidAmount: paymentData.paidAmount !== undefined ? Number(paymentData.paidAmount) : undefined,
      paymentNotes: paymentData.paymentNotes?.trim() || '',
      selectedBankAccountId: paymentData.selectedBankAccountId || '',
      selectedBankName: paymentData.selectedBankName || '',
      updatedAt: now,
    });
    await updateDoc(doc(db, 'orders', orderId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function verifyOrderPaymentInFirestore(
  orderId: string,
  adminEmail: string
): Promise<string | undefined> {
  const path = `orders/${orderId}`;
  try {
    const now = new Date().toISOString();
    const orderSnapshot = await getDoc(doc(db, 'orders', orderId));
    const orderData = orderSnapshot.exists() ? (orderSnapshot.data() as Order) : undefined;
    const deliveryDurationMs = getDeliveryDurationMs(orderData?.deliveryTime);
    const deliveryEtaAt = deliveryDurationMs !== null
      ? new Date(Date.now() + deliveryDurationMs).toISOString()
      : undefined;

    const updatePayload = cleanFirestoreData({
      paymentStatus: 'verified',
      orderStatus: 'Confirmed',
      status: 'Confirmed',
      verifiedAt: now,
      verifiedBy: adminEmail,
      deliveryEtaAt,
      rejectionReason: null,
      rejectedAt: null,
      updatedAt: now,
    });
    await updateDoc(doc(db, 'orders', orderId), updatePayload);
    return deliveryEtaAt;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function rejectOrderPaymentInFirestore(
  orderId: string,
  rejectionReason: string,
  adminEmail: string
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    const now = new Date().toISOString();
    const updatePayload = cleanFirestoreData({
      paymentStatus: 'rejected',
      orderStatus: 'payment_issue',
      status: 'payment_issue',
      rejectionReason: rejectionReason.trim(),
      rejectedAt: now,
      verifiedBy: adminEmail,
      updatedAt: now,
    });
    await updateDoc(doc(db, 'orders', orderId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOrderInFirestore(
  orderId: string,
  paymentProofUrl?: string
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    // 1. Permanently delete the order document from Firestore
    await deleteDoc(doc(db, 'orders', orderId));

    // 2. Clean up payment proof image from Storage or uploaded_media if attached
    if (paymentProofUrl && paymentProofUrl.trim()) {
      try {
        await deleteImageFromStorage(paymentProofUrl);
      } catch (storageErr) {
        console.warn('Payment proof storage cleanup note during order deletion:', storageErr);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- PAYMENT / BANK ACCOUNTS MANAGEMENT ----------------

export function subscribeToPaymentAccounts(
  onData: (accounts: PaymentAccount[]) => void,
  onError?: (err: unknown) => void
) {
  const path = 'payment_accounts';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: PaymentAccount[] = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as PaymentAccount);
      });
      list.sort((a, b) => {
        if (a.isDefault && !b.isDefault) return -1;
        if (!a.isDefault && b.isDefault) return 1;
        return (a.bankName || '').localeCompare(b.bankName || '');
      });
      onData(list);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.GET, path);
      }
    }
  );
}

export async function savePaymentAccountInFirestore(
  account: Partial<PaymentAccount>
): Promise<string> {
  const id = account.id || `bank_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const path = `payment_accounts/${id}`;
  const now = new Date().toISOString();

  try {
    const payload: PaymentAccount = cleanFirestoreData({
      ...account,
      id,
      bankName: (account.bankName || '').trim(),
      accountTitle: (account.accountTitle || '').trim(),
      accountNumber: (account.accountNumber || '').trim(),
      iban: (account.iban || '').trim().toUpperCase(),
      branchName: (account.branchName || '').trim(),
      branchCode: (account.branchCode || '').trim(),
      instructions: (account.instructions || '').trim(),
      active: account.active !== false,
      isDefault: Boolean(account.isDefault),
      isGstAccount: Boolean(account.isGstAccount),
      createdAt: account.createdAt || now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'payment_accounts', id), payload, { merge: true });

    // If marked default, unset default on other accounts
    if (account.isDefault) {
      try {
        const snap = await getDocs(collection(db, 'payment_accounts'));
        const batch = writeBatch(db);
        snap.forEach((d) => {
          if (d.id !== id && d.data()?.isDefault === true) {
            batch.update(d.ref, { isDefault: false, updatedAt: now });
          }
        });
        await batch.commit();
      } catch (batchErr) {
        console.warn('Could not unset other default accounts:', batchErr);
      }
    }

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deletePaymentAccountInFirestore(id: string): Promise<void> {
  const path = `payment_accounts/${id}`;
  try {
    await deleteDoc(doc(db, 'payment_accounts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDefaultPaymentAccountAction(): Promise<void> {
  const defaultAccount: Partial<PaymentAccount> = {
    id: 'bank_meezan_primary',
    bankName: 'Meezan Bank',
    accountTitle: 'Gauge House',
    accountNumber: '02010105829102',
    iban: 'PK12MEZN0002010105829102',
    branchName: 'Main Boulevard Branch, Lahore',
    branchCode: '0201',
    instructions: 'Please transfer the exact order amount via Online Banking (1Link / Raast) or ATM Transfer. Your invoice displays a unique Gauge House payment reference. After transfer, press “I Have Sent Payment”; no bank TID entry is required.',
    active: true,
    isDefault: true,
  };
  await savePaymentAccountInFirestore(defaultAccount);
}

export async function seedParusGstPaymentAccountAction(): Promise<void> {
  const parusGstAccount: Partial<PaymentAccount> = {
    id: 'bank_parus_allied_gst',
    bankName: 'Allied Bank',
    accountTitle: 'PARUS ENTERPRISES',
    accountNumber: 'PK16ABPA0010001509730018',
    iban: '',
    branchName: '',
    branchCode: '0211',
    instructions: 'For orders requesting an 18% GST invoice, transfer the exact payable amount to this Parus Enterprises Allied Bank account. Your invoice displays a unique payment reference; press “I Have Sent Payment” after transfer.',
    active: true,
    isDefault: false,
    isGstAccount: true,
  };
  await savePaymentAccountInFirestore(parusGstAccount);
}

// ---------------- CUSTOMER DATABASE & LEADS ----------------

export function subscribeToCustomers(
  onData: (customers: CustomerUser[]) => void,
  onError?: (err: unknown) => void
) {
  const path = 'users';
  return onSnapshot(
    collection(db, path),
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.fromCache && snapshot.empty) return;
      const list: CustomerUser[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as CustomerUser;
        const email = (data.email || '').toLowerCase().trim();
        // Admin account must NEVER appear in Customer List, Profiles, or Customer Count
        if (email === SUPER_ADMIN_EMAIL.toLowerCase() || (data as any).role === 'admin') {
          return;
        }
        list.push({ uid: d.id, ...data });
      });
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      onData(list);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.GET, path);
      }
    }
  );
}

export function subscribeToDeletedCustomerAccounts(
  onData: (customers: DeletedCustomerAccount[]) => void,
  onError?: (err: unknown) => void,
) {
  const path = 'deleted_customer_accounts';
  return onSnapshot(
    collection(db, path),
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.fromCache && snapshot.empty) return;
      const list: DeletedCustomerAccount[] = [];
      snapshot.forEach((deletedDoc) => {
        const record = deletedDoc.data();
        const profile = record.profile && typeof record.profile === 'object'
          ? record.profile as CustomerUser
          : null;
        if (!profile || !profile.email) {
          return;
        }
        const deletedAtValue = record.deletedAt;
        const deletedAt = deletedAtValue && typeof deletedAtValue.toDate === 'function'
          ? deletedAtValue.toDate().toISOString()
          : (typeof deletedAtValue === 'string' ? deletedAtValue : undefined);
        list.push({
          ...profile,
          uid: deletedDoc.id,
          deletedAt,
          deletedBy: typeof record.deletedBy === 'string' ? record.deletedBy : undefined,
          recoveryAvailable: true,
        });
      });
      list.sort((a, b) => new Date(b.deletedAt || 0).getTime() - new Date(a.deletedAt || 0).getTime());
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export async function getCustomer(uid: string): Promise<CustomerUser | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const data = snap.data() as CustomerUser;
      if (data.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() || (data as any).role === 'admin') {
        return null;
      }
      return { uid: snap.id, ...data };
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCustomerProfile(
  profile: Partial<CustomerUser> & { uid: string }
): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    // Admin email should never be saved in users collection
    if (profile.email && profile.email.toLowerCase().trim() === SUPER_ADMIN_EMAIL.toLowerCase()) {
      return;
    }
    const cleanData = cleanFirestoreData({
      ...profile,
      role: 'customer',
      email: profile.email ? profile.email.toLowerCase().trim() : undefined,
    });
    await setDoc(doc(db, 'users', profile.uid), cleanData, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setCustomerAccountSuspensionInFirestore(
  customerUid: string,
  status: 'active' | 'suspended',
): Promise<void> {
  if (!customerUid) throw new Error('A valid customer account is required.');

  const blockRef = doc(db, 'blocked_customer_uids', customerUid);
  const existingBlock = await getDoc(blockRef);
  if (existingBlock.exists() && existingBlock.data().reason === 'admin_permanently_deleted') {
    throw new Error('This customer account was permanently deleted and cannot be reactivated or suspended again.');
  }

  const now = new Date().toISOString();
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', customerUid), {
    accountStatus: status,
    accountStatusUpdatedAt: now,
  }, { merge: true });

  if (status === 'suspended') {
    batch.set(blockRef, {
      uid: customerUid,
      reason: 'admin_suspended',
      status: 'suspended',
      suspendedAt: now,
      suspendedBy: auth.currentUser?.uid || '',
      updatedAt: now,
    });
  } else if (existingBlock.exists()) {
    batch.delete(blockRef);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, status === 'suspended' ? OperationType.UPDATE : OperationType.WRITE, `users/${customerUid}`);
  }
}

export async function isCustomerUidSuspended(customerUid: string): Promise<boolean> {
  if (!customerUid) return false;
  const snapshot = await getDoc(doc(db, 'blocked_customer_uids', customerUid));
  return snapshot.exists() &&
    snapshot.data().reason === 'admin_suspended' &&
    snapshot.data().status === 'suspended';
}

export function subscribeToCustomerSuspension(
  customerUid: string,
  onData: (suspended: boolean) => void,
  onError?: (error: unknown) => void,
) {
  return onSnapshot(
    doc(db, 'blocked_customer_uids', customerUid),
    (snapshot) => onData(
      snapshot.exists() &&
      snapshot.data().reason === 'admin_suspended' &&
      snapshot.data().status === 'suspended'
    ),
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, `blocked_customer_uids/${customerUid}`);
    },
  );
}

export async function syncCustomerOnAuth(
  user: User,
  extra?: { name?: string; companyName?: string; phone?: string; address?: string; city?: string }
): Promise<CustomerUser | null> {
  const userEmail = (user.email || auth.currentUser?.email || user.providerData?.[0]?.email || '').toLowerCase().trim();
  // Admin account must NEVER be stored or synced in users collection
  if (userEmail === SUPER_ADMIN_EMAIL.toLowerCase()) {
    return null;
  }

  const path = `users/${user.uid}`;
  const now = new Date().toISOString();
  try {
    const docRef = doc(db, 'users', user.uid);
    const snap = await getDoc(docRef);

    if (snap.exists()) {
      const existing = snap.data() as CustomerUser;
      const updateData: Partial<CustomerUser> = {
        lastLoginAt: now,
        role: 'customer',
      };
      if (extra?.name && (!existing.name || existing.name === 'Customer')) {
        updateData.name = extra.name.trim();
      }
      if (extra?.companyName && !existing.companyName) {
        updateData.companyName = extra.companyName.trim();
      }
      if (extra?.phone && !existing.phone) {
        updateData.phone = extra.phone.trim();
      }
      if (extra?.address && !existing.address) {
        updateData.address = extra.address.trim();
      }
      if (extra?.city && !existing.city) {
        updateData.city = extra.city.trim();
      }
      await setDoc(docRef, cleanFirestoreData(updateData), { merge: true });
      return { ...existing, ...updateData, role: 'customer' };
    } else {
      // First-time registration / customer profile
      const newCustomer: CustomerUser = cleanFirestoreData({
        uid: user.uid,
        name: extra?.name?.trim() || user.displayName || user.email?.split('@')[0] || 'Customer',
        email: (user.email || '').toLowerCase().trim(),
        companyName: extra?.companyName?.trim() || '',
        role: 'customer',
        phone: extra?.phone?.trim() || user.phoneNumber || '',
        address: extra?.address?.trim() || '',
        city: extra?.city?.trim() || '',
        createdAt: now,
        lastLoginAt: now,
        accountStatus: 'active',
        purchaseStatus: 'no_purchase',
        orderCount: 0,
        totalSpend: 0,
        firstOrderAt: null,
        lastOrderAt: null,
      });
      await setDoc(docRef, newCustomer, { merge: true });
      return newCustomer;
    }
  } catch (error) {
    console.error('Error syncing customer record:', error);
    return {
      uid: user.uid,
      name: extra?.name || user.displayName || 'Customer',
      email: user.email || '',
      role: 'customer',
      phone: extra?.phone || '',
      address: extra?.address || '',
      city: extra?.city || '',
      createdAt: now,
      lastLoginAt: now,
      accountStatus: 'active',
      purchaseStatus: 'no_purchase',
      orderCount: 0,
      totalSpend: 0,
      firstOrderAt: null,
      lastOrderAt: null,
    };
  }
}

export async function blockAndDeleteCustomerAccount(
  customerUid: string,
  customerEmail: string,
  profileBackup?: CustomerUser | null,
): Promise<{ deletedOrdersCount: number; deletedProofsCount: number }> {
  if (!customerUid) {
    throw new Error('A valid customer account is required for deletion.');
  }

  try {
    const userRef = doc(db, 'users', customerUid);
    const deletedRef = doc(db, 'deleted_customer_accounts', customerUid);
    const [profileSnapshot, existingArchive] = await Promise.all([
      getDoc(userRef),
      getDoc(deletedRef),
    ]);
    if (existingArchive.exists()) {
      throw new Error('This customer account is already in Deleted Accounts.');
    }

    const profileData = profileSnapshot.exists()
      ? profileSnapshot.data()
      : (profileBackup ? { ...profileBackup } : null);
    const normalizedEmail = String(profileData?.email || customerEmail || '').trim().toLowerCase();
    if (!profileData || !normalizedEmail || normalizedEmail === SUPER_ADMIN_EMAIL) {
      throw new Error('The customer profile or its registered email could not be verified. The account was not deleted.');
    }

    const emailHash = await hashCustomerEmail(normalizedEmail);
    const now = new Date().toISOString();
    const batch = writeBatch(db);

    // Keep a private profile snapshot so an administrator can restore the same UID and login later.
    batch.set(deletedRef, {
      uid: customerUid,
      emailHash,
      profile: { ...profileData, uid: customerUid },
      deletedAt: serverTimestamp(),
      deletedBy: auth.currentUser?.uid || '',
      recoveryAvailable: true,
    });

    // The email itself is not stored in the block record. The SHA-256 document ID is the tombstone.
    batch.set(doc(db, 'blocked_customer_accounts', emailHash), {
      uid: customerUid,
      reason: 'admin_permanently_deleted',
      status: 'blocked',
      createdAt: serverTimestamp(),
      deletedAt: now,
      deletedBy: auth.currentUser?.uid || '',
    });
    batch.set(doc(db, 'blocked_customer_uids', customerUid), {
      uid: customerUid,
      emailHash,
      reason: 'admin_permanently_deleted',
      status: 'blocked',
      createdAt: serverTimestamp(),
      deletedAt: now,
      deletedBy: auth.currentUser?.uid || '',
    });

    // Remove only the live profile. Historical orders, quotations and invoices remain untouched.
    batch.delete(userRef);
    await batch.commit();

    return { deletedOrdersCount: 0, deletedProofsCount: 0 };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${customerUid}`);
    throw error;
  }
}

export async function restoreDeletedCustomerAccount(customerUid: string): Promise<void> {
  if (!customerUid) throw new Error('A valid deleted customer account is required.');

  try {
    const archiveRef = doc(db, 'deleted_customer_accounts', customerUid);
    const userRef = doc(db, 'users', customerUid);
    const [archiveSnapshot, currentProfile] = await Promise.all([
      getDoc(archiveRef),
      getDoc(userRef),
    ]);

    if (!archiveSnapshot.exists()) {
      throw new Error('No recoverable deleted-account backup was found for this customer.');
    }
    if (currentProfile.exists()) {
      throw new Error('A live customer profile already exists. Recovery was stopped to protect that account.');
    }

    const archive = archiveSnapshot.data();
    const profile = archive.profile as CustomerUser | undefined;
    const normalizedEmail = String(profile?.email || '').trim().toLowerCase();
    if (!profile || !normalizedEmail || normalizedEmail === SUPER_ADMIN_EMAIL) {
      throw new Error('The saved customer profile is incomplete and cannot be safely restored.');
    }

    const emailHash = await hashCustomerEmail(normalizedEmail);
    if (archive.emailHash !== emailHash) {
      throw new Error('The saved account email verification did not match. No changes were made.');
    }

    const emailBlockRef = doc(db, 'blocked_customer_accounts', emailHash);
    const uidBlockRef = doc(db, 'blocked_customer_uids', customerUid);
    const [emailBlock, uidBlock] = await Promise.all([getDoc(emailBlockRef), getDoc(uidBlockRef)]);
    if (
      !emailBlock.exists() ||
      !uidBlock.exists() ||
      emailBlock.data().uid !== customerUid ||
      uidBlock.data().uid !== customerUid ||
      uidBlock.data().emailHash !== emailHash ||
      emailBlock.data().reason !== 'admin_permanently_deleted' ||
      uidBlock.data().reason !== 'admin_permanently_deleted'
    ) {
      throw new Error('The account block records do not match this backup. Recovery was stopped for safety.');
    }

    const now = new Date().toISOString();
    const wasSuspended = profile.accountStatus === 'suspended';
    const batch = writeBatch(db);

    batch.set(userRef, {
      ...profile,
      uid: customerUid,
      role: 'customer',
      accountStatus: wasSuspended ? 'suspended' : 'active',
      accountStatusUpdatedAt: now,
    });

    batch.delete(emailBlockRef);
    if (wasSuspended) {
      batch.set(uidBlockRef, {
        uid: customerUid,
        reason: 'admin_suspended',
        status: 'suspended',
        suspendedAt: now,
        suspendedBy: auth.currentUser?.uid || '',
        updatedAt: now,
      });
    } else {
      batch.delete(uidBlockRef);
    }
    batch.delete(archiveRef);

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `deleted_customer_accounts/${customerUid}`);
    throw error;
  }
}

export async function deleteCustomerPermanently(
  customerUid: string,
  customerEmail?: string,
): Promise<{ deletedOrdersCount: number; deletedProofsCount: number }> {
  const path = `users/${customerUid}`;
  try {
    let deletedOrdersCount = 0;
    let deletedProofsCount = 0;

    const profileSnapshot = await getDoc(doc(db, 'users', customerUid));
    const profileEmail = customerEmail || profileSnapshot.data()?.email || (
      auth.currentUser?.uid === customerUid ? auth.currentUser.email : ''
    );
    const cleanEmail = String(profileEmail || '').toLowerCase().trim();

    // 1. Delete customer profile document from Firestore (`users/{uid}`)
    await deleteDoc(doc(db, 'users', customerUid));

    // 2. Find and delete all related personal-data records & payment proof files
    const ordersCol = collection(db, 'orders');
    const orderSnaps = await getDocs(ordersCol);

    const relatedOrdersToDelete: { id: string; paymentProofUrl?: string }[] = [];
    orderSnaps.forEach((docSnap) => {
      const data = docSnap.data();
      const orderCustomerUid = data.customerUid || data.customer?.userId;
      const orderCustomerEmail = (data.customerEmail || data.customer?.email || '').toLowerCase().trim();

      if (
        orderCustomerUid === customerUid ||
        (cleanEmail && orderCustomerEmail === cleanEmail)
      ) {
        relatedOrdersToDelete.push({
          id: docSnap.id,
          paymentProofUrl: data.paymentProofUrl,
        });
      }
    });

    for (const ord of relatedOrdersToDelete) {
      if (ord.paymentProofUrl) {
        try {
          await deleteImageFromStorage(ord.paymentProofUrl);
          deletedProofsCount++;
        } catch (storageErr) {
          console.warn('Storage cleanup notice for customer order:', storageErr);
        }
      }
      try {
        await deleteDoc(doc(db, 'orders', ord.id));
        deletedOrdersCount++;
      } catch (orderErr) {
        console.warn('Order document removal notice:', orderErr);
      }
    }

    // 3. Clean up uploaded media metadata associated with this customer
    try {
      const mediaCol = collection(db, 'uploaded_media');
      const mediaSnaps = await getDocs(mediaCol);
      for (const mSnap of mediaSnaps.docs) {
        const mData = mSnap.data();
        if (mData.uploadedBy === customerUid || (cleanEmail && mData.userEmail === cleanEmail)) {
          if (mData.url) {
            try {
              await deleteImageFromStorage(mData.url);
            } catch (_) {}
          }
          try {
            await deleteDoc(doc(db, 'uploaded_media', mSnap.id));
          } catch (_) {}
        }
      }
    } catch (_) {}

    // 4. Delete client Auth user if current user is the target customer
    if (auth.currentUser && auth.currentUser.uid === customerUid) {
      try {
        await auth.currentUser.delete();
      } catch (authErr) {
        console.warn('Auth user delete notice:', authErr);
      }
    }

    return { deletedOrdersCount, deletedProofsCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteCustomerAccountInFirestore(uid: string): Promise<void> {
  await deleteCustomerPermanently(uid);
}

// ---------------- SETTINGS ----------------

export function subscribeToSettings(onData: (settings: StoreSettings) => void, onError?: (err: unknown) => void) {
  const path = 'settings/general';
  return onSnapshot(
    doc(db, 'settings', 'general'),
    (snapshot) => {
      if (snapshot.exists()) {
        const raw = snapshot.data();
        const merged: StoreSettings = {
          ...DEFAULT_STORE_SETTINGS,
          ...raw,
          phones: (Array.isArray(raw.phones) && raw.phones.length > 0) ? raw.phones : DEFAULT_STORE_SETTINGS.phones,
          emails: (Array.isArray(raw.emails) && raw.emails.length > 0) ? raw.emails : DEFAULT_STORE_SETTINGS.emails,
        };
        onData(merged);
      } else {
        onData(DEFAULT_STORE_SETTINGS);
      }
    },
    (err) => {
      if (onError) onError(err);
      // Non-fatal, use defaults
      onData(DEFAULT_STORE_SETTINGS);
    }
  );
}

export async function saveSettings(settings: Partial<StoreSettings>): Promise<void> {
  const path = 'settings/general';
  try {
    const cleanSettings = cleanFirestoreData({
      ...settings,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'settings', 'general'), cleanSettings, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------- ADMIN AUTH & CHECK ----------------

export async function checkUserIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.email) return false;
  if (user.email.toLowerCase().trim() !== SUPER_ADMIN_EMAIL.toLowerCase()) return false;

  try {
    const adminDoc = await getDoc(doc(db, 'admins', user.uid));
    if (adminDoc.exists()) {
      const data = adminDoc.data();
      if (data?.role === 'admin' && data?.active !== false) return true;
    }
    const adminUserDoc = await getDoc(doc(db, 'admin_users', user.uid));
    if (adminUserDoc.exists()) {
      const data = adminUserDoc.data();
      if (data?.role === 'admin' && data?.active !== false) return true;
    }
  } catch {
    // If rules allow email check
    return user.email.toLowerCase().trim() === SUPER_ADMIN_EMAIL.toLowerCase();
  }
  return user.email.toLowerCase().trim() === SUPER_ADMIN_EMAIL.toLowerCase();
}

export async function ensureAdminRecord(user: User): Promise<void> {
  if (user.email && user.email.toLowerCase().trim() === SUPER_ADMIN_EMAIL.toLowerCase()) {
    try {
      const now = new Date().toISOString();
      const adminData = {
        uid: user.uid,
        email: user.email.toLowerCase().trim(),
        displayName: user.displayName || 'Gauge House Admin',
        role: 'admin',
        active: true,
        updatedAt: now,
      };
      await setDoc(doc(db, 'admins', user.uid), adminData, { merge: true });
      await setDoc(doc(db, 'admin_users', user.uid), adminData, { merge: true });

      // Ensure the admin account NEVER exists in the users (customer) collection
      try {
        const userDocRef = doc(db, 'users', user.uid);
        const userDocSnap = await getDoc(userDocRef);
        if (userDocSnap.exists()) {
          await deleteDoc(userDocRef);
        }
      } catch {
        // Ignored if document already does not exist or blocked
      }
    } catch (e) {
      console.warn('Admin record sync note:', e);
    }
  }
}

// ---------------- SEED & SETUP HELPERS ----------------

export async function seedOfficialCategoriesAction(): Promise<number> {
  const batch = writeBatch(db);
  const now = new Date().toISOString();
  let count = 0;

  for (const cat of OFFICIAL_CATEGORIES) {
    const id = `cat_${cat.slug}`;
    const ref = doc(db, 'categories', id);
    batch.set(ref, cleanFirestoreData({
      ...cat,
      id,
      createdAt: now,
      updatedAt: now,
    }), { merge: true });
    count++;
  }

  // Also seed default hero banners if none exist
  for (let i = 0; i < DEFAULT_BANNERS.length; i++) {
    const banner = DEFAULT_BANNERS[i];
    const bannerId = `ban_default_${i + 1}`;
    const ref = doc(db, 'banners', bannerId);
    batch.set(ref, cleanFirestoreData({
      ...banner,
      id: bannerId,
      createdAt: now,
      updatedAt: now,
    }), { merge: true });
  }

  // Also write general settings
  batch.set(doc(db, 'settings', 'general'), cleanFirestoreData({
    ...DEFAULT_STORE_SETTINGS,
    updatedAt: now,
  }), { merge: true });

  await batch.commit();
  return count;
}

export async function seedSampleProductsAction(): Promise<number> {
  const batch = writeBatch(db);
  const now = new Date().toISOString();
  let count = 0;

  for (const p of SAMPLE_PRODUCTS) {
    const id = `sample_${p.slug}`;
    const ref = doc(db, 'products', id);
    batch.set(ref, cleanFirestoreData({
      ...p,
      id,
      createdAt: now,
      updatedAt: now,
    }), { merge: true });
    count++;
  }

  await batch.commit();
  return count;
}

export async function clearSampleProductsAction(): Promise<number> {
  const q = query(collection(db, 'products'), where('isSample', '==', true));
  const snap = await getDocs(q);
  const batch = writeBatch(db);
  let count = 0;

  snap.forEach((d) => {
    batch.delete(d.ref);
    count++;
  });

  if (count > 0) {
    await batch.commit();
  }
  return count;
}

// Convenient function aliases
export const saveProductInFirestore = saveProduct;
export const deleteProductInFirestore = deleteProduct;
export const saveCategoryInFirestore = saveCategory;
export const deleteCategoryInFirestore = deleteCategory;
export const saveBannerInFirestore = saveBanner;
export const deleteBannerInFirestore = deleteBanner;
export const updateOrderStatusInFirestore = updateOrderStatus;
export const saveStoreSettingsInFirestore = saveSettings;
export const seedDefaultCategories = seedOfficialCategoriesAction;
export const seedSampleProducts = seedSampleProductsAction;
export const clearSampleProducts = clearSampleProductsAction;
