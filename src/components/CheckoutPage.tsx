import React, { useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  ShieldCheck,
  CheckCircle2,
  Lock,
  ArrowLeft,
  Truck,
  Building,
  User,
  Mail,
  Phone,
  MapPin,
  FileText,
  AlertCircle,
  Building2,
  Check,
  LogIn,
  UserPlus,
  Scale
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import { createOrderInFirestore } from '../services/firestoreService';
import { Order, CustomerInfo, PaymentMethod, DeliveryMethodType } from '../types';
import { calculateCartTotalWeight, calculateDeliveryFee, getAvailableDeliveryOptions } from '../utils/delivery';
import { getBillableShippingWeight, isCartItemGlycerineShippingEligible, isGlycerineShippingEligible, isSinglePieceShipment } from '../utils/glycerineShipping';

type GeoapifyAddressDetails = {
  place_id?: string;
  formatted?: string;
  address_line1?: string;
  address_line2?: string;
  name?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  county?: string;
  state?: string;
};

type GeoapifyAutocompleteResult = GeoapifyAddressDetails & {
  // GeoJSON responses use "properties"; format=json returns these fields at the root.
  properties?: GeoapifyAddressDetails;
};

const getGeoapifyAddressDetails = (suggestion: GeoapifyAutocompleteResult): GeoapifyAddressDetails =>
  suggestion.properties || suggestion;

const GEOAPIFY_API_KEY = (
  import.meta as ImportMeta & { env?: Record<string, string | undefined> }
).env?.VITE_GEOAPIFY_API_KEY?.trim() || '';

interface CheckoutPageProps {
  navigate: (route: string) => void;
  onOrderSuccess: (order: Order) => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({ navigate, onOrderSuccess }) => {
  const { items, subtotal, catalogSubtotal, bulkDiscountAmount, bulkDiscountRate, bulkDiscountLabel, clearCart } = useCart();
  const { formatPrice, settings, activePaymentAccounts, products } = useStore();
  const {
    user,
    customerProfile,
    loading: authLoading,
    signInWithEmail,
    registerWithEmail,
    updateCustomerData
  } = useAuth();

  const [customer, setCustomer] = useState<CustomerInfo>({
    fullName: customerProfile?.name || user?.displayName || '',
    email: customerProfile?.email || user?.email || '',
    phone: customerProfile?.phone || '',
    address: customerProfile?.address || '',
    city: customerProfile?.city || 'Lahore',
    companyName: customerProfile?.companyName || '',
    notes: '',
    userId: user?.uid,
    customerUid: user?.uid,
    customerType: user ? 'registered' : 'guest',
  });

  // Payment Selection States (Advance Bank Transfer only - COD removed)
  const paymentMethod: PaymentMethod = 'bank_transfer';

  // Inline Auth States (if not logged in)
  const [authMode, setAuthMode] = useState<'signin' | 'register'>('register');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [addressSearchQuery, setAddressSearchQuery] = useState('');
  const [addressSuggestions, setAddressSuggestions] = useState<GeoapifyAutocompleteResult[]>([]);
  const [addressSearchLoading, setAddressSearchLoading] = useState(false);
  const [showAddressSuggestions, setShowAddressSuggestions] = useState(false);
  const [savedDeliveryAddresses, setSavedDeliveryAddresses] = useState<Array<{
    id: string; label: string; recipient?: string; phone?: string; address: string; city: string;
  }>>([]);

  useEffect(() => {
    if (!user) { setSavedDeliveryAddresses([]); return; }
    return onSnapshot(doc(db, 'users', user.uid), (snapshot) => {
      const saved = snapshot.exists() ? snapshot.data().savedDeliveryAddresses : [];
      setSavedDeliveryAddresses(Array.isArray(saved) ? saved as Array<{
        id: string; label: string; recipient?: string; phone?: string; address: string; city: string;
      }> : []);
    }, (error) => console.warn('Saved delivery addresses could not be loaded:', error));
  }, [user?.uid]);

  const applySavedDeliveryAddress = (id: string) => {
    const selected = savedDeliveryAddresses.find((item) => item.id === id);
    if (!selected) return;
    setCustomer((previous) => ({
      ...previous,
      address: selected.address,
      city: selected.city || previous.city,
      fullName: selected.recipient?.trim() || previous.fullName,
      phone: selected.phone?.trim() || previous.phone,
    }));
    setAddressSearchQuery('');
    setAddressSuggestions([]);
    setShowAddressSuggestions(false);
  };

  useEffect(() => {
    if (user || customerProfile) {
      setCustomer((prev) => ({
        ...prev,
        fullName: prev.fullName || customerProfile?.name || user?.displayName || '',
        email: prev.email || customerProfile?.email || user?.email || '',
        phone: prev.phone || customerProfile?.phone || '',
        address: prev.address || customerProfile?.address || '',
        city: prev.city || customerProfile?.city || 'Lahore',
        companyName: prev.companyName || customerProfile?.companyName || '',
        userId: user?.uid,
        customerUid: user?.uid,
        customerType: user ? 'registered' : 'guest',
      }));
    }
  }, [user, customerProfile]);

  // Address autocomplete is limited to Pakistan and debounced to avoid unnecessary API requests.
  useEffect(() => {
    const query = addressSearchQuery.trim();
    if (!GEOAPIFY_API_KEY || query.length < 3) {
      setAddressSuggestions([]);
      setAddressSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setAddressSearchLoading(true);
      try {
        const params = new URLSearchParams({
          text: query,
          filter: 'countrycode:pk',
          lang: 'en',
          limit: '5',
          format: 'json',
          apiKey: GEOAPIFY_API_KEY,
        });
        const response = await fetch(
          `https://api.geoapify.com/v1/geocode/autocomplete?${params.toString()}`,
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error(`Geoapify request failed: ${response.status}`);
        const data = await response.json();
        setAddressSuggestions(Array.isArray(data.results) ? data.results : []);
        setShowAddressSuggestions(true);
      } catch {
        if (!controller.signal.aborted) setAddressSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setAddressSearchLoading(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [addressSearchQuery]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPurchaseChoice, setShowPurchaseChoice] = useState(() => {
    try {
      const shouldShow = sessionStorage.getItem('gauge_house_buy_now_choice') === '1';
      if (shouldShow) sessionStorage.removeItem('gauge_house_buy_now_choice');
      return shouldShow;
    } catch {
      return false;
    }
  });

  const [gstSelected, setGstSelected] = useState(false);
  useEffect(() => {
    if (!authLoading && !user) setGstSelected(true);
  }, [authLoading, user]);
  const [glycerineRequired, setGlycerineRequired] = useState(true);
  const [selectedPaymentAccountId, setSelectedPaymentAccountId] = useState('');

  const matchingPaymentAccounts = activePaymentAccounts.filter((account) => Boolean(account.isGstAccount) === gstSelected);
  const preferredMatchingAccount = matchingPaymentAccounts.find((account) => account.isDefault) || matchingPaymentAccounts[0];
  const selectedPaymentAccount = matchingPaymentAccounts.find((account) => account.id === selectedPaymentAccountId) || preferredMatchingAccount;

  useEffect(() => {
    if (!matchingPaymentAccounts.some((account) => account.id === selectedPaymentAccountId)) {
      setSelectedPaymentAccountId(preferredMatchingAccount?.id || '');
    }
  }, [gstSelected, activePaymentAccounts, selectedPaymentAccountId]);

  const totalWeight = calculateCartTotalWeight(items);
  const itemsWithGlycerineEligibility = items.map((item) => {
    const liveProduct = products.find((product) => product.id === item.productId);
    return {
      ...item,
      glycerineShippingEligible: liveProduct
        ? isGlycerineShippingEligible(liveProduct, item.selectedVariant?.attributes)
        : isCartItemGlycerineShippingEligible(item),
    };
  });
  const eligibleGlycerineItems = itemsWithGlycerineEligibility.filter(isCartItemGlycerineShippingEligible);
  const isSinglePieceOrder = isSinglePieceShipment(items);
  const hasMagnehelicItems = items.some((item) => /magnehelic/i.test(item.productTitle));
  const tcsBillableWeight = getBillableShippingWeight(itemsWithGlycerineEligibility, glycerineRequired, 'door_to_door');

  const [selectedDeliveryMethod, setSelectedDeliveryMethod] = useState<DeliveryMethodType>(() => {
    try {
      const saved = localStorage.getItem('gauge_house_preferred_delivery');
      if (saved === 'local_cargo' || saved === 'door_to_door' || saved === 'self_pickup') {
        return saved;
      }
    } catch {}
    return 'door_to_door';
  });

  const deliveryOptions = getAvailableDeliveryOptions(settings, totalWeight).map((option) => {
    if (option.method === 'self_pickup') return option;

    const optionBillableWeight = isSinglePieceOrder
      ? Math.max(totalWeight, 1)
      : option.method === 'door_to_door'
        ? tcsBillableWeight
        : totalWeight;

    return {
      ...option,
      fee: calculateDeliveryFee(optionBillableWeight, option.ratePerKg),
    };
  });
  const selectedDeliveryOption = deliveryOptions.find((o) => o.method === selectedDeliveryMethod) || deliveryOptions[0];

  const handleSelectDeliveryMethod = (m: DeliveryMethodType) => {
    setSelectedDeliveryMethod(m);
    try {
      localStorage.setItem('gauge_house_preferred_delivery', m);
    } catch {}
  };

  // Single-piece courier shipments always pay the complete parcel charge; the free-shipping threshold does not waive it.
  const isFreeShipping = !isSinglePieceOrder && subtotal >= settings.freeShippingThreshold && settings.freeShippingThreshold > 0;
  const isPickupSelected = selectedDeliveryOption?.method === 'self_pickup';
  const shippingFee = items.length === 0 ? 0 : isPickupSelected ? 0 : isFreeShipping ? 0 : (selectedDeliveryOption?.fee ?? 0);
  const gstAmount = gstSelected ? Math.round(subtotal * 0.18) : 0;
  const grandTotal = subtotal + shippingFee + gstAmount;
  const guestGstEstimate = !user ? Math.round(subtotal * 0.18) : 0;
  const visibleGstAmount = user ? gstAmount : guestGstEstimate;
  const visibleGrandTotal = subtotal + shippingFee + visibleGstAmount;

  if (items.length === 0) {
    return (
      <div className="bg-neutral-50 min-h-screen py-16 px-4 text-center">
        <div className="max-w-md mx-auto bg-white p-8 rounded-2xl border border-neutral-200">
          <h2 className="text-xl font-bold text-neutral-900 mb-2">No Items to Checkout</h2>
          <p className="text-xs sm:text-sm text-neutral-500 mb-6">
            Your cart is empty. Please add products from the catalog before checking out.
          </p>
          <button
            onClick={() => navigate('/catalog')}
            className="px-6 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl font-bold text-xs"
          >
            Browse Catalog
          </button>
        </div>
      </div>
    );
  }

  const handleInlineAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAuthenticating(true);
    setAuthError(null);
    try {
      if (authMode === 'register') {
        if (!authName.trim()) {
          setAuthError('Please provide your name.');
          setIsAuthenticating(false);
          return;
        }
        await registerWithEmail({
          name: authName.trim(),
          email: authEmail.trim(),
          password: authPassword,
          phone: authPhone.trim(),
          companyName: customer.companyName?.trim(),
          address: customer.address.trim(),
          city: customer.city.trim(),
        });
      } else {
        await signInWithEmail(authEmail.trim(), authPassword);
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Authentication failed. Please check credentials.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleSelectAddressSuggestion = (suggestion: GeoapifyAutocompleteResult) => {
    const addressDetails = getGeoapifyAddressDetails(suggestion);
    const selectedAddress =
      addressDetails.formatted?.trim() ||
      [addressDetails.address_line1, addressDetails.address_line2].filter(Boolean).join(', ').trim();
    const selectedCity =
      addressDetails.city ||
      addressDetails.town ||
      addressDetails.village ||
      addressDetails.municipality ||
      addressDetails.county ||
      addressDetails.state ||
      '';

    // Never replace the customer's typed address with a generic placeholder.
    if (selectedAddress) {
      setCustomer((previous) => ({
        ...previous,
        address: selectedAddress,
        city: selectedCity || previous.city,
      }));
    }
    setAddressSearchQuery('');
    setAddressSuggestions([]);
    setShowAddressSuggestions(false);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    // Strict Login Requirement Check
    if (!user) {
      setErrorMessage('A registered and logged-in account is strictly required to place an order. Please register or sign in above.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Validation
    if (!customer.fullName.trim()) {
      setErrorMessage('Please provide your Full Name.');
      return;
    }
    if (!customer.email.trim() || !customer.email.includes('@')) {
      setErrorMessage('Please provide a valid Email address.');
      return;
    }
    if (!customer.phone.trim() || customer.phone.length < 8) {
      setErrorMessage('Please provide a valid Phone / Mobile number for delivery verification.');
      return;
    }
    if (!customer.address.trim()) {
      setErrorMessage('Please provide your Complete Delivery Address.');
      return;
    }
    if (!customer.city.trim()) {
      setErrorMessage('Please provide your City.');
      return;
    }
    if (!selectedPaymentAccount) {
      setErrorMessage(gstSelected
        ? 'A GST collection account has not been configured yet. Please contact Gauge House or choose Without GST.'
        : 'A non-GST Gauge House payment account has not been configured yet. Please contact Gauge House.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const customerUid = user.uid;
      const isBank = paymentMethod === 'bank_transfer';

      // Keep the customer's latest checkout details saved for the next order.
      try {
        await updateCustomerData({
          name: customer.fullName.trim(),
          companyName: customer.companyName?.trim() || '',
          phone: customer.phone.trim(),
          address: customer.address.trim(),
          city: customer.city.trim(),
        });
      } catch (profileError) {
        console.warn('Could not refresh saved customer profile from checkout:', profileError);
      }

      const createdOrder = await createOrderInFirestore({
        customer: {
          ...customer,
          userId: customerUid,
          customerUid: customerUid,
          customerType: 'registered',
        },
        customerUid: customerUid,
        customerEmail: customer.email.trim().toLowerCase(),
        customerName: customer.fullName.trim(),
        customerPhone: customer.phone.trim(),
        customerAddress: customer.address.trim(),
        customerCity: customer.city.trim(),
        customerType: 'registered',
        totalAmount: grandTotal,
        items: itemsWithGlycerineEligibility,
        subtotal,
        catalogSubtotal,
        bulkDiscountAmount,
        bulkDiscountRate,
        bulkDiscountLabel,
        shipping: shippingFee,
        total: grandTotal,
        gstIncluded: gstSelected,
        gstRate: gstSelected ? 18 : 0,
        gstAmount,
        glycerineRequired: eligibleGlycerineItems.length > 0 ? glycerineRequired : null,
        billableWeightKg: selectedDeliveryOption?.method === 'door_to_door' ? tcsBillableWeight : totalWeight,
        deliveryMethod: selectedDeliveryOption?.method || 'door_to_door',
        deliveryServiceName: selectedDeliveryOption?.method === 'self_pickup' ? 'Self Pickup' : (selectedDeliveryOption?.name || 'Courier Service'),
        deliveryTime: selectedDeliveryOption?.deliveryTime || (selectedDeliveryOption?.method === 'self_pickup' ? 'Ready 2 days after payment confirmation' : ''),
        totalWeightKg: totalWeight,
        deliveryRatePerKg: selectedDeliveryOption?.method === 'self_pickup' ? 0 : (selectedDeliveryOption?.ratePerKg || 0),
        notes: customer.notes || '',
        paymentMethod,
        paymentStatus: isBank ? 'payment_pending' : 'unpaid',
        orderStatus: isBank ? 'payment_pending' : 'New',
        status: isBank ? 'payment_pending' : 'New',
        transactionId: '',
        paidAmount: 0,
        selectedBankAccountId: isBank ? selectedPaymentAccount?.id || '' : '',
        selectedBankName: isBank ? selectedPaymentAccount?.bankName || '' : '',
      });

      // Clear shopping cart
      clearCart();

      // Callback to show order confirmation view
      onOrderSuccess(createdOrder);
    } catch (err: any) {
      console.error('Failed to create order:', err);
      setErrorMessage(err?.message || 'Failed to submit order. Please check your connection and try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-neutral-50 min-h-screen py-5 pb-28 sm:py-8 sm:pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <button
            onClick={() => navigate('/cart')}
            className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-600 hover:text-orange-600 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Cart</span>
          </button>
          <span className="text-xs text-neutral-500 font-medium flex items-center gap-1">
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            Direct Industrial Order Dispatch
          </span>
        </div>

        <div className="mb-6 grid grid-cols-3 gap-2 rounded-2xl border border-neutral-200 bg-white p-3 sm:p-4">
          <div className="flex items-center gap-2 text-[10px] font-bold text-emerald-700 sm:text-xs">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100">1</span>
            <span>Cart</span>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-extrabold text-orange-700 sm:text-xs">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-100">2</span>
            <span>Details &amp; delivery</span>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-bold text-neutral-500 sm:text-xs">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neutral-100">3</span>
            <span>QR payment</span>
          </div>
        </div>

        {/* CUSTOMER ACCOUNT REGISTRATION / LOGIN GATE IF NOT LOGGED IN */}
        {!user && (
          <div className="mb-8 bg-white rounded-2xl border border-orange-200 shadow-sm p-6 sm:p-7">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 mb-4 border-b border-neutral-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-neutral-900">
                    Customer Account Required for Dispatch &amp; Tracking
                  </h2>
                  <p className="text-xs text-neutral-500">
                    Please sign in or create your Gauge House account to link your order history, save delivery addresses, and track real-time verification.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 bg-neutral-100 p-1 rounded-xl shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    authMode === 'register'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('signin')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    authMode === 'signin'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  Sign In
                </button>
              </div>
            </div>

            {authError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <form onSubmit={handleInlineAuthSubmit} className="lg:col-span-8 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {authMode === 'register' && (
                    <div>
                      <label className="block font-bold text-neutral-700 mb-1">
                        Full Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        placeholder="Muhammad Farooq"
                        className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg focus:bg-white focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                  )}

                  {authMode === 'register' && (
                    <div>
                      <label className="block font-bold text-neutral-700 mb-1">
                        Phone / WhatsApp <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={authPhone}
                        onChange={(e) => setAuthPhone(e.target.value)}
                        placeholder="0300-1234567"
                        className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg focus:bg-white focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-bold text-neutral-700 mb-1">
                      Email Address <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg focus:bg-white focus:ring-2 focus:ring-orange-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-neutral-700 mb-1">
                      Password <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="password"
                      required
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg focus:bg-white focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={isAuthenticating}
                    className="px-5 py-2 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 rounded-lg shadow-sm transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {isAuthenticating ? (
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : authMode === 'register' ? (
                      <UserPlus className="w-3.5 h-3.5" />
                    ) : (
                      <LogIn className="w-3.5 h-3.5" />
                    )}
                    <span>{authMode === 'register' ? 'Register & Continue to Checkout' : 'Sign In & Continue to Checkout'}</span>
                  </button>
                </div>
              </form>

              <div className="lg:col-span-4 bg-orange-50/60 rounded-xl p-4 border border-orange-100 text-xs text-orange-950 space-y-1.5">
                <p className="font-bold flex items-center gap-1.5 text-orange-900">
                  <ShieldCheck className="w-4 h-4 text-orange-600" />
                  Benefits of Customer Account
                </p>
                <ul className="list-disc list-inside space-y-0.5 text-[11px] text-orange-800">
                  <li>Automatic order-specific payment reference</li>
                  <li>Real-time order tracking &amp; parcel dispatch queue</li>
                  <li>Automatic invoice generation &amp; tax compliance</li>
                </ul>
              </div>
            </div>
          </div>
        )}

        <form id="gauge-house-checkout-form" onSubmit={handleSubmitOrder}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left: Customer & Delivery Details (7 cols) */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white rounded-2xl border border-neutral-200/90 p-4 shadow-xs space-y-5 sm:p-6 lg:p-8 sm:space-y-6">
                <div>
                  <h1 className="text-2xl font-extrabold text-neutral-900 tracking-tight">
                    Order Delivery & Contact Details
                  </h1>
                  <p className="text-xs text-neutral-500 mt-1">
                    Please provide your contact and shipping address for parcel booking and billing.
                  </p>
                  <div className="mt-3">
                    {user ? (
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span>Registered Account Linked: {customerProfile?.name || user.email}</span>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
                        ⚠️ Please Register or Sign In above. Orders cannot be submitted without an active registered account.
                      </div>
                    )}
                  </div>
                </div>

                {errorMessage && (
                  <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Full Name */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-neutral-700 mb-1">
                      Full Name <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={customer.fullName}
                        onChange={(e) => setCustomer({ ...customer, fullName: e.target.value })}
                        placeholder="e.g. Muhammad Farooq"
                        className="w-full pl-9 pr-3 py-2 text-base sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white min-h-11 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  {/* Email */}
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1">
                      Email Address <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        readOnly
                        value={user?.email || customer.email}
                        placeholder="Your account email"
                        aria-label="Account email address"
                        className="w-full pl-9 pr-3 py-2 text-base sm:text-sm bg-neutral-100 border border-neutral-300 rounded-xl min-h-11 text-neutral-600 cursor-not-allowed"
                      />
                    </div>
                  </div>

                  {/* Phone */}
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1">
                      Phone Number <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        value={customer.phone}
                        onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                        placeholder="0300-1234567"
                        className="w-full pl-9 pr-3 py-2 text-base sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white min-h-11 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  {/* Company Name (Optional) */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-neutral-700 mb-1">
                      Company / Factory / Industry Name <span className="text-neutral-400 font-normal">(Optional)</span>
                    </label>
                    <div className="relative">
                      <Building className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={customer.companyName || ''}
                        onChange={(e) => setCustomer({ ...customer, companyName: e.target.value })}
                        placeholder="e.g. Packages Ltd, Maple Leaf Cement, Fauji Fertilizer"
                        className="w-full pl-9 pr-3 py-2 text-base sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white min-h-11 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  {/* Address */}
                  <div className="sm:col-span-2">
                    {user && savedDeliveryAddresses.length > 0 && (
                      <label className="mb-3 block text-xs font-bold text-neutral-700">
                        Use a saved delivery address
                        <select
                          defaultValue=""
                          onChange={(event) => applySavedDeliveryAddress(event.target.value)}
                          className="mt-1 min-h-11 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm focus:bg-white"
                        >
                          <option value="">Enter a new address or choose saved address</option>
                          {savedDeliveryAddresses.map((item) => (
                            <option key={item.id} value={item.id}>{item.label} — {item.city}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label className="block text-xs font-bold text-neutral-700 mb-1">
                      Complete Delivery Address <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-neutral-400 absolute left-3 top-3" />
                      <textarea
                        required
                        rows={2}
                        value={customer.address}
                        onChange={(e) => {
                          setCustomer({ ...customer, address: e.target.value });
                          setAddressSearchQuery(e.target.value);
                          setAddressSuggestions([]);
                          setAddressSearchLoading(false);
                          setShowAddressSuggestions(e.target.value.trim().length >= 3);
                        }}
                        onFocus={() => {
                          if (addressSearchQuery.trim().length >= 3 && addressSuggestions.length > 0) {
                            setShowAddressSuggestions(true);
                          }
                        }}
                        placeholder="Start typing your street, area or delivery address"
                        autoComplete="street-address"
                        className="w-full pl-9 pr-3 py-2 text-base sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white min-h-11 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                      />
                      {GEOAPIFY_API_KEY && showAddressSuggestions && (addressSearchLoading || addressSuggestions.length > 0) && (
                        <div
                          role="listbox"
                          aria-label="Address suggestions"
                          className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-xl border border-neutral-200 bg-white shadow-xl"
                        >
                          {addressSearchLoading && (
                            <div className="px-3 py-2 text-xs text-neutral-500">Searching Pakistan addresses...</div>
                          )}
                          {addressSuggestions.map((suggestion, index) => {
                            const addressDetails = getGeoapifyAddressDetails(suggestion);
                            const formatted =
                              addressDetails.formatted?.trim() ||
                              [addressDetails.address_line1, addressDetails.address_line2].filter(Boolean).join(', ').trim() ||
                              [addressDetails.name, addressDetails.city, addressDetails.state].filter(Boolean).join(', ').trim();
                            if (!formatted) return null;
                            return (
                              <button
                                key={addressDetails.place_id || formatted || index}
                                type="button"
                                role="option"
                                aria-selected="false"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => handleSelectAddressSuggestion(suggestion)}
                                className="block w-full border-b border-neutral-100 px-3 py-2.5 text-left text-xs text-neutral-800 transition-colors hover:bg-orange-50 last:border-b-0"
                              >
                                <span className="flex items-start gap-2">
                                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-600" />
                                  <span>{formatted}</span>
                                </span>
                              </button>
                            );
                          })}
                          <div className="border-t border-neutral-100 px-3 py-1.5 text-right text-[10px] text-neutral-400">
                            Powered by Geoapify
                          </div>
                        </div>
                      )}
                    </div>
                    {GEOAPIFY_API_KEY && (
                      <p className="mt-1 text-[10px] text-neutral-400">
                        Type at least 3 characters for address suggestions. You can still enter or edit the address manually.
                      </p>
                    )}
                  </div>

                  {/* City */}
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1">
                      City <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={customer.city}
                      onChange={(e) => setCustomer({ ...customer, city: e.target.value })}
                      placeholder="e.g. Lahore, Karachi, Islamabad, Faisalabad"
                      className="w-full px-3 py-2 text-base sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white min-h-11 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                    />
                  </div>

                  {/* ---------------- DELIVERY / CARGO METHOD SELECTION ---------------- */}
                  <div className="sm:col-span-2 pt-4 border-t border-neutral-200 space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-neutral-900 uppercase tracking-wider flex items-center gap-2">
                          <Truck className="w-4 h-4 text-orange-600" />
                          <span>Delivery &amp; Cargo Method</span>
                        </h3>
                        <p className="text-xs text-neutral-500">
                          Select your transit preference calculated by total consignment weight ({totalWeight.toFixed(2)} KG).
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-100 border border-neutral-200 text-xs font-mono font-bold text-neutral-800">
                        <Scale className="w-3.5 h-3.5 text-orange-600" />
                        <span>Consignment Weight: {totalWeight > 0 ? `${totalWeight.toFixed(2)} KG` : '0.00 KG'}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {deliveryOptions.map((opt) => {
                        const isSelected = selectedDeliveryMethod === opt.method;
                        const isPickup = opt.method === 'self_pickup';
                        return (
                          <label
                            key={opt.method}
                            onClick={() => handleSelectDeliveryMethod(opt.method)}
                            className={`p-4 rounded-xl border text-xs cursor-pointer transition-all flex flex-col justify-between gap-3 ${
                              isPickup ? 'sm:col-span-2' : ''
                            } ${
                              isSelected
                                ? 'border-orange-500 bg-orange-50/50 ring-2 ring-orange-400/50 shadow-xs'
                                : 'border-neutral-200 bg-neutral-50/60 hover:bg-neutral-100/80'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5">
                                <input
                                  type="radio"
                                  name="checkoutDeliveryOption"
                                  checked={isSelected}
                                  onChange={() => handleSelectDeliveryMethod(opt.method)}
                                  className="mt-0.5 text-orange-600 focus:ring-orange-500"
                                />
                                <div>
                                  <span className="font-extrabold text-neutral-900 text-sm block">
                                    {opt.name}
                                  </span>
                                  <span className="text-[11px] font-semibold text-neutral-600 block">
                                    {isPickup ? 'Customer personal pickup • Ready 2 Days after payment confirmation' : `${opt.label} • Estimated ${opt.deliveryTime}`}
                                  </span>
                                  {!isPickup && (
                                    <span className="text-[11px] text-neutral-500 font-mono mt-0.5 block">
                                      Weight Rate: {formatPrice(opt.ratePerKg)} / KG
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="font-extrabold text-neutral-900 text-sm block">
                                  {isPickup ? 'FREE' : isFreeShipping ? 'FREE' : formatPrice(opt.fee)}
                                </span>
                                {isPickup ? (
                                  <span className="text-[10px] text-emerald-700 font-bold bg-emerald-100 px-1.5 py-0.5 rounded inline-block">
                                    Rs. 0 Charges
                                  </span>
                                ) : isFreeShipping ? (
                                  <span className="text-[10px] text-emerald-700 font-bold bg-emerald-100 px-1.5 py-0.5 rounded">
                                    Free Tier
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-neutral-400 block font-mono">
                                    {(isSinglePieceOrder ? Math.max(totalWeight, 1) : (opt.method === 'door_to_door' ? tcsBillableWeight : totalWeight)).toFixed(2)} KG × {formatPrice(opt.ratePerKg)}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Note for Self Pickup */}
                            {opt.note && (
                              <div className="pt-2 border-t border-neutral-200/80 text-[11px] text-neutral-600 leading-relaxed flex items-start gap-1.5">
                                <span className="text-orange-600 font-bold shrink-0">Note:</span>
                                <span>{opt.note}</span>
                              </div>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Simple payment hand-off: QR and bank details are shown on the next screen */}
                  <div className="sm:col-span-2 border-t border-neutral-200 pt-4">
                    <div className="flex items-start gap-3 rounded-2xl border border-orange-200 bg-orange-50/70 p-4 sm:p-5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-600 text-white">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-extrabold text-neutral-900">Advance bank transfer</h3>
                        <p className="mt-1 text-xs leading-relaxed text-neutral-700">
                          The next page will show your order number, unique payment reference, exact payable amount, Gauge House Meezan QR (or the selected bank’s QR), and account details. Scan the QR or use the account number / IBAN to transfer.
                        </p>
                        <p className="mt-2 text-[11px] font-semibold text-orange-900">
                          After sending payment, press “I Have Sent Payment”. Your unique order reference is submitted automatically; no bank TID entry is required. Your order is confirmed only after an admin checks and approves the bank transfer.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Special Notes */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-neutral-700 mb-1">
                      Order Notes & Industrial Instructions <span className="text-neutral-400 font-normal">(Optional)</span>
                    </label>
                    <div className="relative">
                      <FileText className="w-4 h-4 text-neutral-400 absolute left-3 top-3" />
                      <textarea
                        rows={2}
                        value={customer.notes || ''}
                        onChange={(e) => setCustomer({ ...customer, notes: e.target.value })}
                        placeholder="Specific calibration certificate needed, gate pass requirements, or preferred cargo service (Daewoo / TCS / Leopard / Bilal Cargo)..."
                        className="w-full pl-9 pr-3 py-2 text-base sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white min-h-11 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Itemized Multi-Variant Order Summary (5 cols) */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white rounded-2xl border border-neutral-200/90 p-6 shadow-xs space-y-5">
                <h2 className="text-lg font-bold text-neutral-900 border-b border-neutral-100 pb-3">
                  Order Summary ({items.length} line items)
                </h2>

                {/* Items List */}
                <div className="max-h-80 overflow-y-auto divide-y divide-neutral-100 pr-1 space-y-2">
                  {items.map((item) => (
                    <div key={item.id} className="pt-2 pb-2 flex items-start justify-between gap-3 text-xs">
                      <img
                        src={item.productImage}
                        alt={item.productTitle}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg object-cover bg-neutral-100 shrink-0 border border-neutral-200"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-neutral-900 truncate">
                          {item.productTitle}
                        </p>
                        {item.selectedVariant?.attributes && (
                          <p className="text-[11px] text-orange-700 font-medium truncate">
                            {Object.entries(item.selectedVariant.attributes)
                              .map(([k, v]) => `${k}: ${v}`)
                              .join(' | ')}
                          </p>
                        )}
                        <div className="text-[11px] text-neutral-400">
                          {item.hasDiscount && item.regularPrice && (
                            <span className="line-through text-neutral-400 mr-1.5">{formatPrice(item.regularPrice)}</span>
                          )}
                          <span>
                            Qty: <strong className="text-neutral-700">{item.quantity}</strong> × <strong className="text-neutral-800">{formatPrice(item.unitPrice)}</strong>
                          </span>
                          {typeof item.weightKg === 'number' && item.weightKg > 0 && (
                            <span className="text-neutral-500 font-mono ml-1.5">
                              ({(item.weightKg * item.quantity).toFixed(2)} KG)
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="font-bold text-neutral-900 shrink-0">
                        {formatPrice(item.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>

                {eligibleGlycerineItems.length > 0 ? (
                  <div className="rounded-xl border border-cyan-200 bg-cyan-50/60 p-4 space-y-3">
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-cyan-950">Glycerine Filling Preference</h3>
                      <p className="mt-1 text-[11px] leading-relaxed text-cyan-900">
                        Choose whether the eligible gauges should be supplied with glycerine. Product prices never change with this selection.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className={`flex items-start gap-2 rounded-lg border p-3 cursor-pointer ${glycerineRequired ? 'border-cyan-500 bg-white' : 'border-cyan-100 bg-white/70'}`}>
                        <input type="radio" name="glycerinePreference" checked={glycerineRequired} onChange={() => setGlycerineRequired(true)} className="mt-0.5 accent-cyan-700" />
                        <span><strong className="block text-xs text-neutral-900">With glycerine</strong><span className="text-[10px] text-neutral-600">Normal TCS weight billing</span></span>
                      </label>
                      <label className={`flex items-start gap-2 rounded-lg border p-3 cursor-pointer ${!glycerineRequired ? 'border-cyan-500 bg-white' : 'border-cyan-100 bg-white/70'}`}>
                        <input type="radio" name="glycerinePreference" checked={!glycerineRequired} onChange={() => setGlycerineRequired(false)} className="mt-0.5 accent-cyan-700" />
                        <span><strong className="block text-xs text-neutral-900">Without glycerine</strong><span className="text-[10px] text-neutral-600">{isSinglePieceOrder ? 'Single-piece parcel: full courier weight is billed' : 'Eligible gauge weight is billed at 50% for qualifying multi-piece TCS orders'}</span></span>
                      </label>
                    </div>
                    <p className="text-[10px] leading-relaxed text-cyan-900">
                      {isSinglePieceOrder
                        ? 'This order contains exactly one piece. A minimum billable weight of 1.00 KG applies to Door-to-Door courier and Local Cargo, whether glycerine is selected or not. If the actual parcel is heavier than 1.00 KG, its actual weight is billed. No single-piece free-shipping threshold applies. Self Pickup remains free.'
                        : 'The 50% courier-weight concession applies only to eligible 2.5-inch gauges and 4-inch All SS / SS Brass gauges on door-to-door TCS when the parcel contains more than one piece and Without Glycerine is selected. It does not reduce product prices. Local Cargo is charged on full weight. Magnehelic gauges remain unchanged.'}
                    </p>
                    {!glycerineRequired && !isSinglePieceOrder && selectedDeliveryMethod === 'door_to_door' && (
                      <div className="flex justify-between rounded-lg bg-white px-3 py-2 text-xs">
                        <span className="text-neutral-600">Adjusted TCS billable weight</span>
                        <strong className="font-mono text-cyan-950">{tcsBillableWeight.toFixed(2)} KG</strong>
                      </div>
                    )}
                    {isSinglePieceOrder && selectedDeliveryMethod !== 'self_pickup' && (
                      <div className="flex justify-between rounded-lg bg-white px-3 py-2 text-xs">
                        <span className="text-neutral-600">Minimum billable parcel weight</span>
                        <strong className="font-mono text-cyan-950">{Math.max(totalWeight, 1).toFixed(2)} KG</strong>
                      </div>
                    )}
                  </div>
                ) : hasMagnehelicItems ? (
                  <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-[11px] leading-relaxed text-neutral-600">
                    Magnehelic gauges are oil-free. Glycerine filling does not apply, so their product and shipping prices remain unchanged.
                  </div>
                ) : null}

                <div className="rounded-xl border border-orange-200 bg-orange-50/60 p-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-900">{user ? 'GST Invoice Preference' : 'Guest Price Estimate'}</h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-neutral-600">{user ? 'Choose whether to add 18% GST to the product subtotal. Shipping charges are shown separately.' : 'Your guest estimate automatically includes 18% GST on the product subtotal. Sign up or sign in to choose your final billing preference.'}</p>
                  </div>
                  {user && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className={`flex items-center gap-2 rounded-lg border p-3 cursor-pointer ${!gstSelected ? 'border-orange-500 bg-white' : 'border-orange-100 bg-white/70'}`}>
                        <input type="radio" name="gstPreference" checked={!gstSelected} onChange={() => setGstSelected(false)} className="accent-orange-600" />
                        <span className="text-xs font-bold text-neutral-900">Without GST</span>
                      </label>
                      <label className={`flex items-center gap-2 rounded-lg border p-3 cursor-pointer ${gstSelected ? 'border-orange-500 bg-white' : 'border-orange-100 bg-white/70'}`}>
                        <input type="radio" name="gstPreference" checked={gstSelected} onChange={() => setGstSelected(true)} className="accent-orange-600" />
                        <span className="text-xs font-bold text-neutral-900">Include 18% GST</span>
                      </label>
                    </div>
                  )}
                </div>

                {user ? (
                  <div className="rounded-xl border border-neutral-200 bg-white p-4 space-y-3">
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-900">Payment Account</h3>
                      <p className="mt-1 text-[11px] leading-relaxed text-neutral-600">
                        {gstSelected
                          ? 'GST invoice selected: choose an account marked as a GST Collection Account by Gauge House.'
                          : 'Without GST selected: only non-GST Gauge House payment accounts are shown.'}
                      </p>
                    </div>
                    {matchingPaymentAccounts.length > 0 ? (
                      <select
                        value={selectedPaymentAccount?.id || ''}
                        onChange={(event) => setSelectedPaymentAccountId(event.target.value)}
                        className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-xs font-semibold text-neutral-800"
                      >
                        {matchingPaymentAccounts.map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.accountTitle} · {account.bankName}{account.isDefault ? ' · Default' : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900">
                        {gstSelected
                          ? 'No active bank account is marked for GST collection. Please contact Gauge House or select Without GST.'
                          : 'No active non-GST payment account is configured. Please contact Gauge House.'}
                      </p>
                    )}
                    {selectedPaymentAccount && (
                      <div className="rounded-lg bg-neutral-50 px-3 py-2 text-[11px] text-neutral-700">
                        <p><strong>Beneficiary:</strong> {selectedPaymentAccount.accountTitle}</p>
                        <p><strong>Bank:</strong> {selectedPaymentAccount.bankName}</p>
                        <p><strong>Account:</strong> <span className="font-mono">{selectedPaymentAccount.accountNumber}</span></p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-950">Payment account details are locked</h3>
                    <p className="text-[11px] leading-relaxed text-amber-900">Create a free Gauge House account or sign in to securely view the correct bank details for your selected billing type. No bank account number, IBAN or payment QR is shown to guests.</p>
                  </div>
                )}

                {/* Pricing Breakdown */}
                <div className="border-t border-neutral-200 pt-4 space-y-2.5 text-xs">
                  <div className="flex justify-between text-neutral-600">
                    <span>Items Subtotal</span>
                    <span className="font-bold text-neutral-900">{formatPrice(catalogSubtotal)}</span>
                  </div>
                  {bulkDiscountAmount > 0 && (
                    <div className="flex justify-between gap-3 rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">
                      <span className="font-bold">{bulkDiscountLabel} ({Math.round(bulkDiscountRate * 100)}%)</span>
                      <span className="font-extrabold">− {formatPrice(bulkDiscountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-neutral-100 pt-2 text-neutral-700">
                    <span className="font-semibold">Discounted Subtotal</span>
                    <span className="font-extrabold text-neutral-900">{formatPrice(subtotal)}</span>
                  </div>

                  <div className="flex justify-between items-center text-neutral-600">
                    <span className="flex items-center gap-1">
                      <Scale className="w-3.5 h-3.5 text-neutral-400" />
                      <span>Physical Consignment Weight</span>
                    </span>
                    <span className="font-mono font-bold text-neutral-800">
                      {totalWeight > 0 ? `${totalWeight.toFixed(2)} KG` : '0.00 KG'}
                    </span>
                  </div>
                  {!glycerineRequired && eligibleGlycerineItems.length > 0 && selectedDeliveryMethod === 'door_to_door' && (
                    <div className="flex justify-between items-center text-cyan-800">
                      <span>TCS Billable Weight (without glycerine)</span>
                      <span className="font-mono font-bold">{tcsBillableWeight.toFixed(2)} KG</span>
                    </div>
                  )}

                  <div className="flex justify-between items-start text-neutral-600">
                    <div>
                      <span className="block font-medium text-neutral-700">
                        {selectedDeliveryOption?.name || 'Courier / Cargo'}
                      </span>
                      <span className="text-[11px] text-neutral-400 block">
                        {isPickupSelected
                          ? 'Ready 2 Days after payment • No delivery/waiting charges'
                          : `${selectedDeliveryOption?.deliveryTime} • ${formatPrice(selectedDeliveryOption?.ratePerKg || 0)}/KG`}
                      </span>
                    </div>
                    <span className="font-bold text-neutral-900">
                      {isPickupSelected ? (
                        <span className="text-emerald-600 font-extrabold">FREE (Rs. 0)</span>
                      ) : isFreeShipping ? (
                        <span className="text-emerald-600 font-extrabold">FREE Delivery</span>
                      ) : (
                        formatPrice(shippingFee)
                      )}
                    </span>
                  </div>

                  <div className="flex justify-between text-neutral-600">
                    <span>{user ? (gstSelected ? 'GST (18% on products)' : 'GST') : 'Estimated GST (18% for guests)'}</span>
                    <span className="font-bold text-neutral-900">{user ? (gstSelected ? formatPrice(gstAmount) : 'Not selected') : formatPrice(guestGstEstimate)}</span>
                  </div>

                  <div className="flex justify-between text-neutral-600 pt-1">
                    <span>Payment Method</span>
                    <span className="font-bold text-orange-600">
                      Advance Bank Transfer
                    </span>
                  </div>

                  <div className="border-t border-neutral-200 pt-3 flex justify-between items-baseline">
                    <span className="text-base font-extrabold text-neutral-900">Grand Total</span>
                    <span className="text-2xl font-extrabold text-orange-600">
                      {formatPrice(visibleGrandTotal)}
                    </span>
                  </div>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`w-full py-3.5 px-6 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer ${
                    !user
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-orange-600 hover:bg-orange-700 disabled:bg-neutral-400'
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Placing Your Order...</span>
                    </>
                  ) : !user ? (
                    <>
                      <LogIn className="w-4 h-4" />
                      <span>Please Register or Login to Place Order</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Place Order &amp; Continue to Payment</span>
                    </>
                  )}
                </button>

                <p className="text-[11px] text-neutral-400 text-center">
                  Next, scan the bank QR and notify Gauge House after you transfer. Admin approval is required before your order is confirmed.
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-neutral-200 bg-white/95 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur sm:hidden pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-3 py-3">
          <div className="min-w-0 flex-1">
            <span className="block text-[10px] font-semibold text-neutral-500">Estimated order total</span>
            <strong className="block truncate text-base font-extrabold text-neutral-900">{formatPrice(visibleGrandTotal)}</strong>
          </div>
          {user ? (
            <button
              type="submit"
              form="gauge-house-checkout-form"
              disabled={isSubmitting}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-orange-600 px-3 text-xs font-extrabold text-white shadow-sm disabled:bg-neutral-400"
            >
              {isSubmitting ? 'Placing order…' : 'Place order & pay'}
              {!isSubmitting && <CheckCircle2 className="h-4 w-4" />}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-amber-600 px-3 text-xs font-extrabold text-white shadow-sm"
            >
              <LogIn className="h-4 w-4" />
              Sign in to continue
            </button>
          )}
        </div>
      </div>

      {showPurchaseChoice && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="purchase-choice-title">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-orange-100 text-orange-700">
              <FileText className="h-6 w-6" />
            </div>
            <h2 id="purchase-choice-title" className="mt-4 text-center text-xl font-extrabold text-neutral-900">What would you like to do?</h2>
            <p className="mt-2 text-center text-sm leading-relaxed text-neutral-600">Would you like to purchase these products now, or request an official quotation first?</p>
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button type="button" onClick={() => setShowPurchaseChoice(false)} className="rounded-xl bg-orange-600 px-4 py-3 text-sm font-extrabold text-white hover:bg-orange-700">Buy Now</button>
              <button type="button" onClick={() => navigate('/request-quotation')} className="rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm font-extrabold text-neutral-800 hover:bg-neutral-50">Request Quotation</button>
            </div>
            <button type="button" onClick={() => setShowPurchaseChoice(false)} className="mt-3 w-full py-2 text-xs font-semibold text-neutral-500 hover:text-neutral-800">Decide later</button>
          </div>
        </div>
      )}
    </div>
  );
};
