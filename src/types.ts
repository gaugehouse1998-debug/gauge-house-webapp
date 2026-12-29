export interface VariantDimension {
  name: string; // e.g. "Dial Size", "Pressure Range", "Connection", "Color"
  options: string[]; // e.g. ["2.5 inch", "4 inch", "6 inch"]
}

export interface ProductVariant {
  id: string;
  attributes: Record<string, string>; // { "Dial Size": "4 inch", "Pressure Range": "0–10 bar", ... }
  sku: string;
  price: number;
  salePrice?: number;
  stock: number;
  image?: string;
  enabled: boolean;
}

export interface Product {
  id: string;
  title: string;
  slug: string;
  category: string;
  categoryId: string;
  brand: string;
  sku: string;
  description: string;
  images: string[];
  datasheetUrl?: string;
  technicalDrawingUrl?: string;
  certificateUrl?: string;
  price: number;
  salePrice?: number;
  stock: number;
  unit?: string;
  specifications: Record<string, string>;
  tags: string[];
  weightKg?: number; // Weight of ONE product/piece in kilograms
  featured: boolean;
  published: boolean;
  variantDimensions?: VariantDimension[];
  variants?: ProductVariant[];
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  imageUrl?: string;
  displayOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Banner {
  id: string;
  title: string;
  subtitle?: string;
  buttonText?: string;
  destination?: string;
  image?: string;
  imageUrl?: string;
  ctaText?: string;
  targetUrl?: string;
  active: boolean;
  displayOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CartItem {
  id: string; // generated unique key for product + specific variant attributes
  productId: string;
  productTitle: string;
  productSlug: string;
  productCategory?: string;
  productCategoryId?: string;
  productImage: string;
  sku: string;
  selectedVariant?: {
    id?: string;
    attributes: Record<string, string>;
  };
  unitPrice: number; // Effective selling price (Discount Price when discount exists)
  regularPrice?: number; // Original/Regular price before discount
  discountPrice?: number; // Discount price if applicable
  hasDiscount?: boolean;
  quantity: number;
  subtotal: number;
  maxStock: number;
  weightKg?: number; // Weight of ONE piece in kilograms
  glycerineShippingEligible?: boolean; // Eligible models receive a TCS billable-weight concession without glycerine
}

export interface CustomerUser {
  uid: string;
  name: string;
  email: string;
  companyName?: string;
  role?: 'customer';
  phone: string;
  address: string;
  city: string;
  createdAt: string;
  lastLoginAt?: string;
  accountStatus: 'active' | 'suspended';
  purchaseStatus: 'no_purchase' | 'purchased';
  orderCount: number;
  totalSpend: number;
  firstOrderAt?: string | null;
  lastOrderAt?: string | null;
  notes?: string;
}

export interface CustomerInfo {
  fullName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  companyName?: string;
  notes?: string;
  userId?: string;
  customerUid?: string;
  customerType?: 'registered' | 'guest';
}

export type OrderStatus =
  | 'New'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Completed'
  | 'Cancelled'
  | 'payment_pending'
  | 'payment_issue'
  | 'processing';

export type PaymentMethod = 'cod' | 'bank_transfer';
export type PaymentStatus = 'unpaid' | 'payment_pending' | 'pending_verification' | 'verified' | 'rejected';

export interface PaymentAccount {
  id: string;
  isGstAccount?: boolean; // Payment account reserved for orders requesting a GST invoice
  bankName: string; // e.g. "Meezan Bank", "Bank Alfalah", "HBL"
  accountTitle: string; // e.g. "Gauge House"
  accountNumber: string; // e.g. "02010105829102"
  iban: string; // e.g. "PK12MEZN0002010105829102"
  branchName?: string; // e.g. "Main Boulevard Branch, Lahore"
  branchCode?: string; // e.g. "0201"
  instructions?: string; // Custom instructions for customer
  qrCodeUrl?: string; // Bank-generated Raast / bank payment QR image shown during checkout
  active: boolean; // Shown in checkout/confirmation if active
  isDefault: boolean; // Pre-selected default account
  createdAt: string;
  updatedAt: string;
}

export type DeliveryMethodType = 'door_to_door' | 'local_cargo' | 'self_pickup' | 'Self Pickup';

export interface BusinessBillingProfile {
  legalName: string;
  address: string;
  ntn: string;
  phones: string[];
  email: string;
}

export interface BusinessBillingProfiles {
  gaugeHouse: BusinessBillingProfile;
  parusEnterprises: BusinessBillingProfile;
}

export interface QuotationRequest {
  id: string;
  quotationNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  companyName?: string;
  customerBillingName?: string;
  customerBillingAddress?: string;
  customerNtn?: string;
  customerStrn?: string;
  customerBillingPhone?: string;
  customerBillingEmail?: string;
  customerUid?: string;
  items: CartItem[];
  subtotal: number;
  catalogSubtotal?: number;
  bulkDiscountAmount?: number;
  bulkDiscountRate?: number;
  bulkDiscountLabel?: string;
  gstIncluded: boolean;
  gstRate: number;
  gstAmount: number;
  total: number;
  billingEntity: 'gauge_house' | 'parus_enterprises';
  glycerineRequired?: boolean | null;
  billingBusinessName?: string;
  billingAddress?: string;
  billingNtn?: string;
  billingPhones?: string[];
  billingEmail?: string;
  paymentAccountId?: string;
  paymentBankName?: string;
  paymentAccountTitle?: string;
  paymentAccountNumber?: string;
  paymentIban?: string;
  notes?: string;
  status: 'new' | 'reviewing' | 'sent' | 'follow_up' | 'revise' | 'closed' | 'cancelled';
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  orderNumber: string; // e.g. GH-2026-000123
  orderId?: string; // alias for id
  customer: CustomerInfo;
  customerUid?: string | null;
  customerEmail?: string;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  customerCity?: string;
  customerType?: 'registered' | 'guest';
  items: CartItem[];
  subtotal: number;
  catalogSubtotal?: number;
  bulkDiscountAmount?: number;
  bulkDiscountRate?: number;
  bulkDiscountLabel?: string;
  shipping: number;
  total: number;
  totalAmount?: number; // alias for total
  status: OrderStatus | string;
  orderStatus?: OrderStatus;
  // Delivery & Cargo Details (weight-based snapshot)
  deliveryMethod?: DeliveryMethodType;
  deliveryServiceName?: string;
  deliveryTime?: string;
  totalWeightKg?: number;
  billableWeightKg?: number;
  glycerineShippingDiscountKg?: number;
  glycerineRequired?: boolean | null;
  gstIncluded?: boolean;
  gstRate?: number;
  gstAmount?: number;
  billingEntity?: 'gauge_house' | 'parus_enterprises';
  billingBusinessName?: string;
  billingAddress?: string;
  billingNtn?: string;
  billingPhones?: string[];
  billingEmail?: string;
  deliveryRatePerKg?: number;
  // Payment Details & order-specific payment matching
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference?: string; // Unique Gauge House reference generated for this order
  paymentChannel?: 'online_payment' | 'cheque_deposit';
  chequeNumber?: string;
  transactionId?: string; // Optional actual bank-generated transaction ID
  paidAmount?: number;
  paymentProofUrl?: string; // Screenshot or receipt image URL
  paymentSubmittedAt?: string;
  paymentNotes?: string;
  selectedBankAccountId?: string;
  selectedBankName?: string;
  verifiedAt?: string;
  verifiedBy?: string;
  deliveryEtaAt?: string; // Estimated delivery / pickup-ready target set when admin verifies payment
  trackingNumber?: string; // Courier / cargo tracking reference entered by Gauge House admin
  rejectionReason?: string;
  rejectedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUser {
  uid: string;
  email: string;
  displayName?: string;
  role: 'admin' | 'superadmin';
  active: boolean;
  createdAt: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  businessType: string;
  address: string;
  phones: string[];
  emails: string[];
  currency: string;
  currencySymbol: string;
  shippingFlatRate: number; // legacy fallback
  freeShippingThreshold: number; // legacy fallback
  whatsappNumber: string;
  // Door-to-Door / Courier Delivery Settings
  doorToDoorEnabled: boolean;
  doorToDoorName: string;
  doorToDoorRatePerKg: number;
  doorToDoorDeliveryTime: string;
  // Local Cargo Delivery Settings
  localCargoEnabled: boolean;
  localCargoName: string;
  localCargoRatePerKg: number;
  localCargoDeliveryTime: string;
  billingProfiles?: BusinessBillingProfiles;
  shippingPolicyVersion?: string;
  updatedAt?: string;
}
