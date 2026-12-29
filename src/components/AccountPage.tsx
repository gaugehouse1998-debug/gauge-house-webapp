import React, { useState, useEffect } from 'react';
import {
  User as UserIcon,
  LogOut,
  Package,
  Shield,
  MapPin,
  Phone,
  Mail,
  Calendar,
  CheckCircle2,
  Clock,
  ChevronRight,
  Edit3,
  Trash2,
  AlertCircle,
  ShoppingBag,
  ExternalLink,
  Lock,
  Eye,
  EyeOff,
  ShoppingCart
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { subscribeToOrders, subscribeToUserOrders } from '../services/firestoreService';
import { Order, CustomerUser, ProductVariant } from '../types';
import { AdBanner } from './AdBanner';
import { useCart } from '../context/CartContext';

interface AccountPageProps {
  navigate: (route: string) => void;
  onSelectOrder?: (order: Order) => void;
  initialAuthMode?: 'signin' | 'register';
  returnTo?: string;
  productAccessPrompt?: boolean;
}

export const AccountPage: React.FC<AccountPageProps> = ({
  navigate,
  onSelectOrder,
  initialAuthMode = 'signin',
  returnTo,
  productAccessPrompt = false,
}) => {
  const {
    user,
    customerProfile,
    isAdmin,
    signInWithEmail,
    registerWithEmail,
    signOut,
    updateCustomerData,
    deleteAccount,
    loading: authLoading
  } = useAuth();

  const { formatPrice, publishedProducts } = useStore();
  const { addItem } = useCart();

  // Auth Mode: 'signin' or 'register'
  const [authMode, setAuthMode] = useState<'signin' | 'register'>(initialAuthMode);
  const [submittingAuth, setSubmittingAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Sign In Form State
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register Form State
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regCompanyName, setRegCompanyName] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regCity, setRegCity] = useState('Lahore');

  // Customer Orders
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);

  // Edit Profile Modal State
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCompanyName, setEditCompanyName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editCity, setEditCity] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Delete Account Modal State
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [reorderFeedback, setReorderFeedback] = useState('');

  useEffect(() => {
    if (user && returnTo) {
      navigate(returnTo);
    }
  }, [user, returnTo, navigate]);

  useEffect(() => {
    if (!user) {
      setOrders([]);
      setLoadingOrders(false);
      return;
    }

    const subscriptionFn = isAdmin
      ? (cb: (list: Order[]) => void, errCb: (e: any) => void) => subscribeToOrders(cb, errCb)
      : (cb: (list: Order[]) => void, errCb: (e: any) => void) => subscribeToUserOrders(user.uid, cb, errCb);

    const unsub = subscriptionFn(
      (list) => {
        const userOrders = list.filter(
          (o) =>
            o.customer?.userId === user.uid ||
            o.customerUid === user.uid ||
            o.customer?.email?.toLowerCase() === user.email?.toLowerCase()
        );
        setOrders(userOrders.length > 0 ? userOrders : list);
        setLoadingOrders(false);
      },
      (err) => {
        console.warn('Orders note:', err);
        setLoadingOrders(false);
      }
    );

    return () => unsub();
  }, [user, isAdmin]);

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword) {
      setAuthError('Please enter both your email address and password.');
      return;
    }
    setSubmittingAuth(true);
    setAuthError(null);
    try {
      await signInWithEmail(loginEmail.trim(), loginPassword);
    } catch (err: any) {
      const code = err?.code || '';
      const msg = err?.message || '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setAuthError('Invalid email or password. Please verify your credentials or create a new account.');
      } else if (code === 'auth/too-many-requests') {
        setAuthError('Too many failed attempts. Please wait a few minutes before trying again.');
      } else if (
        code === 'resource-exhausted' ||
        /quota exceeded|free daily read units|quota metric|firestore\\.googleapis\\.com/i.test(msg)
      ) {
        setAuthError('Sign-in is temporarily unavailable. Please try again later. Your account details have not been changed.');
      } else if (/permanently blocked/i.test(msg)) {
        setAuthError(msg);
      } else {
        // Never expose raw Firebase / Firestore infrastructure errors to customers.
        setAuthError('We could not complete sign-in right now. Please check your details and try again shortly.');
      }
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim()) {
      setAuthError('Please enter your full name.');
      return;
    }
    if (!regEmail.trim() || !regEmail.includes('@')) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    if (!regPassword || regPassword.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }
    if (!regPhone.trim()) {
      setAuthError('Please enter your contact phone / WhatsApp number.');
      return;
    }
    if (!regAddress.trim()) {
      setAuthError('Please provide your complete shipping / delivery address.');
      return;
    }

    setSubmittingAuth(true);
    setAuthError(null);
    try {
      await registerWithEmail({
        name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        phone: regPhone.trim(),
        companyName: regCompanyName.trim(),
        address: regAddress.trim(),
        city: regCity.trim() || 'Lahore',
      });
    } catch (err: any) {
      const code = err?.code || '';
      const msg = err?.message || '';
      if (code === 'auth/email-already-in-use') {
        setAuthError('An account with this email address already exists. Please sign in instead.');
      } else if (code === 'auth/weak-password') {
        setAuthError('Password is too weak. Please use at least 6 characters.');
      } else if (
        code === 'resource-exhausted' ||
        /quota exceeded|free daily read units|quota metric|firestore\\.googleapis\\.com/i.test(msg)
      ) {
        setAuthError('Account registration is temporarily unavailable. Please try again later. No account details were changed.');
      } else {
        // Keep technical database and infrastructure details private from customers.
        setAuthError('We could not complete registration right now. Please try again shortly.');
      }
    } finally {
      setSubmittingAuth(false);
    }
  };


  const handleOpenEditProfile = () => {
    setEditName(customerProfile?.name || user?.displayName || '');
    setEditPhone(customerProfile?.phone || '');
    setEditCompanyName(customerProfile?.companyName || '');
    setEditAddress(customerProfile?.address || '');
    setEditCity(customerProfile?.city || 'Lahore');
    setEditProfileOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    setIsSavingProfile(true);
    try {
      await updateCustomerData({
        name: editName.trim(),
        phone: editPhone.trim(),
        companyName: editCompanyName.trim(),
        address: editAddress.trim(),
        city: editCity.trim(),
      });
      setEditProfileOpen(false);
    } catch (err) {
      console.error('Failed to update profile:', err);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleQuickReorder = (order: Order) => {
    let addedCount = 0;
    let skippedCount = 0;

    (order.items || []).forEach((orderedItem) => {
      const product = publishedProducts.find((item) => item.id === orderedItem.productId && item.published !== false);
      if (!product || product.stock <= 0) {
        skippedCount += 1;
        return;
      }

      let selectedVariant: ProductVariant | undefined;
      if (orderedItem.selectedVariant?.attributes && Object.keys(orderedItem.selectedVariant.attributes).length > 0) {
        selectedVariant = product.variants?.find((variant) =>
          variant.enabled !== false &&
          variant.stock > 0 &&
          Object.entries(orderedItem.selectedVariant!.attributes).every(([key, value]) => variant.attributes?.[key] === value)
        );
        if (!selectedVariant) {
          skippedCount += 1;
          return;
        }
      } else if (product.variants?.length) {
        selectedVariant = product.variants.find((variant) => variant.enabled !== false && variant.stock > 0);
        if (!selectedVariant) {
          skippedCount += 1;
          return;
        }
      } else if (product.variantDimensions?.length) {
        skippedCount += 1;
        return;
      }

      addItem(product, Math.max(1, orderedItem.quantity || 1), selectedVariant);
      addedCount += 1;
    });

    if (addedCount > 0) {
      if (skippedCount > 0) {
        window.alert(`${addedCount} available order line(s) added to your cart. ${skippedCount} line(s) were skipped because the product or saved option is no longer available. Please review the cart before submitting.`);
      }
      navigate('/cart');
    } else {
      setReorderFeedback('None of the products or saved variants from this order are currently available. Please contact Gauge House for assistance.');
    }
  };

  const handleDeleteAccount = async () => {
    setIsDeletingAccount(true);
    try {
      await deleteAccount();
      setDeleteModalOpen(false);
    } catch (err) {
      console.error('Error deleting account:', err);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  if (authLoading || (user && returnTo)) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-orange-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // If not signed in, show unified Registration / Sign In Form
  if (!user) {
    return (
      <div className="bg-neutral-50 min-h-screen py-12 px-4 sm:px-6">
        <div className="max-w-md mx-auto">
          {/* Top Responsive Ad Banner */}
          <AdBanner slotKey="accountTop" className="mb-6" />

          <div className="bg-white rounded-3xl border border-neutral-200/90 p-6 sm:p-8 shadow-xs">
          {/* Header Icon */}
          <div className="w-14 h-14 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mx-auto mb-4 shadow-inner">
            <UserIcon className="w-7 h-7" />
          </div>

          <h1 className="text-2xl font-black text-center text-neutral-900 tracking-tight">
            {productAccessPrompt ? 'Create an Account to View Product Details' : 'Customer Portal'}
          </h1>
          <p className="text-xs text-neutral-500 text-center mt-1 mb-6">
            {productAccessPrompt
              ? 'Create your free Gauge House account or sign in to unlock complete product specifications, images, variants and ordering options. After sign-in, we will return you to this product.'
              : 'Access your orders, track instrument dispatches, and manage your delivery details.'}
          </p>

          {/* Tab Switcher: Sign In vs Register */}
          <div className="grid grid-cols-2 p-1 bg-neutral-100 rounded-xl mb-6 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setAuthMode('signin');
                setAuthError(null);
              }}
              className={`py-2 rounded-lg transition-all cursor-pointer ${productAccessPrompt ? 'order-2' : ''} ${
                authMode === 'signin'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError(null);
              }}
              className={`py-2 rounded-lg transition-all cursor-pointer ${productAccessPrompt ? 'order-1' : ''} ${
                authMode === 'register'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-900'
              }`}
            >
              Create Account
            </button>
          </div>

          {authError && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {/* SIGN IN FORM */}
          {authMode === 'signin' ? (
            <form onSubmit={handleEmailSignIn} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="customer@example.com"
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingAuth}
                className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm transition-all shadow-sm cursor-pointer mt-2"
              >
                {submittingAuth ? 'Signing in...' : 'Sign In to Account'}
              </button>
            </form>
          ) : (
            /* REGISTRATION FORM */
            <form onSubmit={handleEmailRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g. Tariq Mehmood"
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="tariq@gmail.com"
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Phone / WhatsApp <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="0300-1234567"
                      className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    City <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={regCity}
                    onChange={(e) => setRegCity(e.target.value)}
                    placeholder="e.g. Lahore"
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Company / Factory Name <span className="text-neutral-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={regCompanyName}
                  onChange={(e) => setRegCompanyName(e.target.value)}
                  placeholder="Company or factory name"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Complete Address <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
                  <textarea
                    rows={2}
                    required
                    value={regAddress}
                    onChange={(e) => setRegAddress(e.target.value)}
                    placeholder="Plot / House number, Street name, Area"
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden resize-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingAuth}
                className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm transition-all shadow-sm cursor-pointer mt-2"
              >
                {submittingAuth ? 'Creating Account...' : 'Register New Account'}
              </button>
            </form>
          )}

          <div className="mt-6 pt-4 border-t border-neutral-100 text-center space-y-1.5">
            <p className="text-xs text-neutral-500">
              Verified email registration secures your order history and delivery records.
            </p>
            <div>
              <button
                type="button"
                onClick={() => navigate('/privacy-policy')}
                className="text-xs text-orange-600 hover:text-orange-700 underline font-medium cursor-pointer"
              >
                Privacy Policy
              </button>
            </div>
          </div>
        </div>
        </div>
      </div>
    );
  }

  // LOGGED IN CUSTOMER VIEW
  const displayName = customerProfile?.name || user.displayName || user.email?.split('@')[0] || 'Valued Customer';
  const customerEmail = customerProfile?.email || user.email;
  const isPurchased = customerProfile?.purchaseStatus === 'purchased' || orders.length > 0;

  return (
    <div className="bg-neutral-50 min-h-screen py-10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Top Responsive Ad Banner */}
        <AdBanner slotKey="accountTop" className="mb-4" />

        {/* Customer Profile & Status Card */}
        <div className="bg-white rounded-3xl border border-neutral-200/90 p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-neutral-100">
            <div className="flex items-start sm:items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-orange-100 text-orange-600 font-black text-2xl flex items-center justify-center shrink-0 shadow-inner">
                {displayName.charAt(0).toUpperCase()}
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight">
                    {displayName}
                  </h1>
                  {isPurchased ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Verified Buyer
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-700 text-[11px] font-semibold">
                      Registered Member
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4 mt-1 text-xs text-neutral-500 flex-wrap">
                  <span className="flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-neutral-400" />
                    {customerEmail}
                  </span>
                  {customerProfile?.phone && (
                    <span className="flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-neutral-400" />
                      {customerProfile.phone}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Customer Actions */}
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <button
                onClick={handleOpenEditProfile}
                className="px-3.5 py-2 rounded-xl border border-neutral-300 hover:bg-neutral-50 text-neutral-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Details</span>
              </button>

              <button
                onClick={() => signOut()}
                className="px-3.5 py-2 border border-neutral-300 hover:bg-neutral-100 text-neutral-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {isAdmin && (
            <div className="mt-4 p-4 rounded-2xl bg-orange-50 border border-orange-200 text-orange-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Shield className="w-5 h-5 text-orange-600 shrink-0" />
                <div>
                  <p className="text-xs font-bold">You are signed in with the Store Administrator account.</p>
                  <p className="text-[11px] text-orange-800">Manage products, orders, customers, and bank accounts in the Admin Portal.</p>
                </div>
              </div>
              <button
                onClick={() => navigate('/admin')}
                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold shrink-0 cursor-pointer shadow-xs"
              >
                Open Admin Portal
              </button>
            </div>
          )}

          {/* Delivery & Account Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 text-xs">
            <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-100">
              <span className="font-bold text-neutral-400 uppercase tracking-wider text-[10px] block mb-1">
                Saved Delivery Address
              </span>
              {customerProfile?.address ? (
                <p className="text-neutral-800 font-medium">
                  {customerProfile.address}
                  {customerProfile.city ? `, ${customerProfile.city}` : ''}
                </p>
              ) : (
                <p className="text-neutral-400 italic">No delivery address saved yet.</p>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-100">
              <span className="font-bold text-neutral-400 uppercase tracking-wider text-[10px] block mb-1">
                Account Status & History
              </span>
              <p className="text-neutral-800 font-medium">
                Status: <span className="font-bold text-emerald-600">Active</span>
              </p>
              <p className="text-neutral-500 text-[11px] mt-0.5">
                Member since:{' '}
                {customerProfile?.createdAt
                  ? new Date(customerProfile.createdAt).toLocaleDateString()
                  : 'Recent'}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-100">
              <span className="font-bold text-neutral-400 uppercase tracking-wider text-[10px] block mb-1">
                Order Statistics
              </span>
              <p className="text-neutral-800 font-medium">
                Lifetime Orders: <span className="font-bold text-neutral-900">{orders.length}</span>
              </p>
              <p className="text-neutral-500 text-[11px] mt-0.5">
                Total spend:{' '}
                <span className="font-bold text-orange-600">
                  {formatPrice(orders.reduce((sum, o) => sum + (o.total || 0), 0))}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Customer self-service tools and support */}
        <section className="rounded-3xl border border-neutral-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="mb-4">
            <h2 className="text-lg font-extrabold text-neutral-900">Customer Services & Business Tools</h2>
            <p className="mt-1 text-xs leading-relaxed text-neutral-500">Open a service directly from your account. Your requests and updates stay linked to your signed-in customer profile.</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: 'Orders & Quotations', detail: 'Track orders and respond to quotations.', route: '/business-services/orders' },
              { label: 'Bulk RFQ', detail: 'Submit a multi-item request using a CSV file.', route: '/business-services/bulk' },
              { label: 'Support Ticket', detail: 'Submit an order, delivery or account support request.', route: '/business-services/support' },
              { label: 'Find a Product', detail: 'Request help sourcing a specific instrument.', route: '/business-services/source' },
              { label: 'Request a Callback', detail: 'Ask our team to contact you.', route: '/business-services/callback' },
              { label: 'Delivery Addresses', detail: 'Save factory, warehouse and delivery addresses.', route: '/business-services/addresses' },
              { label: 'Calibration Reminders', detail: 'Record upcoming instrument calibration dates.', route: '/business-services/reminders' },
              { label: 'Product Reviews', detail: 'Review products purchased through your account.', route: '/business-services/reviews' },
              { label: 'Business Pricing', detail: 'Request company or volume pricing.', route: '/business-services/pricing' },
            ].map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                className="flex min-h-[88px] items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-left transition-colors hover:border-orange-300 hover:bg-orange-50"
              >
                <span>
                  <span className="block text-sm font-extrabold text-neutral-900">{item.label}</span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-neutral-500">{item.detail}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-orange-600" />
              </button>
            ))}
          </div>
        </section>

        {/* Orders Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <Package className="w-5 h-5 text-orange-600" />
              Your Order History ({orders.length})
            </h2>
            <button
              onClick={() => navigate('/catalog')}
              className="text-xs font-bold text-orange-600 hover:underline cursor-pointer"
            >
              Order New Instruments →
            </button>
          </div>

          {reorderFeedback && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{reorderFeedback}</p>}
          {loadingOrders ? (
            <div className="p-12 text-center bg-white rounded-3xl border border-neutral-200">
              <div className="w-6 h-6 border-2 border-orange-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <p className="text-xs text-neutral-500">Loading your orders...</p>
            </div>
          ) : orders.length > 0 ? (
            <div className="space-y-3">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-neutral-200/90 p-5 shadow-xs space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-neutral-100 gap-2">
                    <div>
                      <span className="font-mono font-bold text-sm text-neutral-900 block">
                        {order.orderNumber}
                      </span>
                      <span className="text-[11px] text-neutral-400">
                        Placed on {new Date(order.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                          order.status === 'Completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : order.status === 'Shipped'
                            ? 'bg-blue-100 text-blue-800'
                            : order.status === 'Processing' || order.status === 'Confirmed'
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-orange-100 text-orange-800'
                        }`}
                      >
                        {order.status}
                      </span>
                      <span className="font-extrabold text-neutral-900 text-sm sm:text-base">
                        {formatPrice(order.total || order.totalAmount || 0)}
                      </span>
                    </div>
                  </div>

                  {/* Items summary */}
                  <div className="divide-y divide-neutral-100">
                    {order.items.map((it) => (
                      <div key={it.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                        <div className="truncate">
                          <span className="font-semibold text-neutral-800">{it.productTitle}</span>
                          {it.selectedVariant?.attributes && (
                            <span className="text-neutral-500 ml-2">
                              ({Object.entries(it.selectedVariant.attributes).map(([k, v]) => `${k}: ${v}`).join(', ')})
                            </span>
                          )}
                        </div>
                        <span className="text-neutral-600 font-mono shrink-0">
                          Qty {it.quantity} • {formatPrice(it.subtotal)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                    {onSelectOrder ? (
                      <button
                        onClick={() => onSelectOrder(order)}
                        className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 cursor-pointer"
                      >
                        <span>View Invoice Summary</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    ) : <span />}
                    <button
                      type="button"
                      onClick={() => handleQuickReorder(order)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-extrabold text-orange-800 hover:bg-orange-100"
                    >
                      <ShoppingCart className="h-3.5 w-3.5" />
                      Reorder these items
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-neutral-200 p-10 text-center text-xs text-neutral-500">
              <ShoppingBag className="w-10 h-10 text-neutral-300 mx-auto mb-3" />
              <p className="font-bold text-neutral-800 text-sm">No orders placed yet</p>
              <p className="mt-1">Orders placed under this account will appear here with live tracking.</p>
              <button
                onClick={() => navigate('/catalog')}
                className="mt-4 px-6 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs rounded-xl cursor-pointer transition-all shadow-xs"
              >
                Browse Catalog
              </button>
            </div>
          )}
        </div>

        {/* Security & Account Management Footer */}
        <div className="pt-6 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-400">
          <span>Customer Account ID: {user.uid}</span>
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/privacy-policy')}
              className="text-neutral-500 hover:text-orange-600 transition-colors underline cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              onClick={() => setDeleteModalOpen(true)}
              className="text-neutral-400 hover:text-red-600 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Account</span>
            </button>
          </div>
        </div>
      </div>

      {/* EDIT PROFILE MODAL */}
      {editProfileOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl border border-neutral-200 space-y-4">
            <h3 className="text-lg font-black text-neutral-900">
              Edit Account Details
            </h3>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Company / Factory Name
                </label>
                <input
                  type="text"
                  value={editCompanyName}
                  onChange={(e) => setEditCompanyName(e.target.value)}
                  placeholder="Company or factory name"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Phone / WhatsApp
                </label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="0300-1234567"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  placeholder="Lahore"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Complete Delivery Address
                </label>
                <textarea
                  rows={3}
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  placeholder="Street, Sector, Area..."
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500 focus:outline-hidden resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditProfileOpen(false)}
                  className="px-4 py-2 rounded-xl border border-neutral-300 text-neutral-700 text-xs font-bold hover:bg-neutral-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {isSavingProfile ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE ACCOUNT CONFIRMATION MODAL */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-xl border border-neutral-200 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-black text-neutral-900">
              Delete Customer Account?
            </h3>

            <p className="text-xs text-neutral-500 leading-relaxed">
              Are you sure you want to delete your account? Your personal login credentials will be removed. Historical tax invoices and placed orders are retained for accounting records.
            </p>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-neutral-300 text-neutral-700 text-xs font-bold hover:bg-neutral-50 cursor-pointer"
              >
                Keep Account
              </button>
              <button
                type="button"
                disabled={isDeletingAccount}
                onClick={handleDeleteAccount}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {isDeletingAccount ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
