import React, { useState, useEffect } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { updatePassword, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import {
  LayoutDashboard,
  Activity,
  Package,
  ShoppingCart,
  FolderTree,
  Sliders,
  Settings,
  Shield,
  Plus,
  Trash2,
  Edit2,
  ExternalLink,
  Eye,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RefreshCw,
  LogOut,
  Save,
  Printer,
  ChevronRight,
  Search,
  Database,
  Layers,
  FileSpreadsheet,
  FileText,
  ClipboardList,
  Lock,
  Mail,
  EyeOff,
  Users,
  UserCheck,
  UserPlus,
  Award,
  Copy,
  CreditCard,
  X,
  Check,
  Truck,
  Scale,
  Building2
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { db } from '../../lib/firebase';
import {
  saveProductInFirestore,
  subscribeToProductCosts,
  saveProductCostInFirestore,
  deleteProductInFirestore,
  saveCategoryInFirestore,
  deleteCategoryInFirestore,
  saveBannerInFirestore,
  deleteBannerInFirestore,
  updateOrderStatusInFirestore,
  deleteOrderInFirestore,
  blockAndDeleteCustomerAccount,
  restoreDeletedCustomerAccount,
  subscribeToDeletedCustomerAccounts,
  verifyOrderPaymentInFirestore,
  rejectOrderPaymentInFirestore,
  saveStoreSettingsInFirestore,
  subscribeToOrders,
  subscribeToCustomers,
  setCustomerAccountSuspensionInFirestore,
  DeletedCustomerAccount,
  seedDefaultCategories,
  seedSampleProducts,
  clearSampleProducts
} from '../../services/firestoreService';
import { Product, Category, Banner, Order, StoreSettings, CustomerUser } from '../../types';
import { AdminProductModal } from './AdminProductModal';
import { CustomersView } from './CustomersView';
import { AdminBankAccountsView } from './AdminBankAccountsView';
import { AdminBusinessBillingView } from './AdminBusinessBillingView';
import { AdminQuotationHouseView } from './AdminQuotationHouseView';
import { AdminCrmView } from './AdminCrmView';
import { AdminCustomerRequestsView } from './AdminCustomerRequestsView';
import { AdminGrowthRequestsView } from './AdminGrowthRequestsView';
import { AdminVendorApplicationsView } from './AdminVendorApplicationsView';
import { SingleImageUploader } from './ImageUploader';
import { deleteImageFromStorage } from '../../lib/storageService';
import { getOrderConfirmationMailto, getCustomerWelcomeMailto } from '../../utils/emailComposer';
import { AdBanner } from '../AdBanner';

interface AdminPortalProps {
  navigate: (route: string) => void;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({ navigate }) => {
  const {
    user,
    isAdmin,
    loading: authLoading,
    signInWithEmail,
    adminSignInWithGoogle,
    sendAdminPasswordResetEmail,
    signOut,
    refreshAdminStatus,
  } = useAuth();
  const { products, categories, banners, settings, formatPrice, paymentAccounts } = useStore();

  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'crm' | 'orders' | 'customers' | 'leads' | 'payments' | 'products' | 'categories' | 'banners' | 'settings' | 'tools' | 'billing' | 'quotations' | 'requests' | 'growth' | 'vendors'
  >('dashboard');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);

  // Customers Database State
  const [customers, setCustomers] = useState<CustomerUser[]>([]);
  const [deletedCustomers, setDeletedCustomers] = useState<DeletedCustomerAccount[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [dataReadErrors, setDataReadErrors] = useState<Record<string, string>>({});

  // Admin email/password login form state
  const [adminEmail, setAdminEmail] = useState('gaugehouse1998@gmail.com');
  const [adminPassword, setAdminPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [googleSigningIn, setGoogleSigningIn] = useState(false);

  const handleAdminSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminEmail.trim() || !adminPassword) {
      setAuthError('Please enter both your administrative email and password.');
      return;
    }
    setAuthError(null);
    setResetMessage(null);
    setSigningIn(true);
    try {
      await signInWithEmail(adminEmail.trim(), adminPassword);
    } catch (err: any) {
      const code = err?.code || '';
      const msg = err?.message || '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found' ||
        code === 'auth/invalid-email'
      ) {
        setAuthError('Invalid administrator email or password. Please verify your credentials or use the Forgot Password link below.');
      } else if (code === 'auth/too-many-requests') {
        setAuthError('Too many failed attempts. Please wait a moment before trying again, or use the password reset option.');
      } else if (msg.includes('Access Denied')) {
        setAuthError(msg);
      } else {
        setAuthError(msg || 'Authentication failed. Please verify your credentials.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSendResetEmail = async () => {
    const targetEmail = adminEmail.trim() || 'gaugehouse1998@gmail.com';
    setAuthError(null);
    setResetMessage(null);
    setResetLoading(true);
    try {
      await sendAdminPasswordResetEmail(targetEmail);
      setResetSent(true);
      setResetMessage(
        `A secure password reset link has been dispatched to ${targetEmail}. Please check your inbox and spam folder, follow the instructions to set your new password, and then return here to log in.`
      );
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/user-not-found') {
        setAuthError(`No registered user found for ${targetEmail}. Please verify the administrator account.`);
      } else if (code === 'auth/too-many-requests') {
        setAuthError('Too many password reset requests. Please wait a few minutes before trying again.');
      } else {
        setAuthError(err?.message || 'Failed to send password reset email.');
      }
    } finally {
      setResetLoading(false);
    }
  };

  const handleGoogleAdminSignIn = async () => {
    setAuthError(null);
    setResetMessage(null);
    setGoogleSigningIn(true);
    try {
      await adminSignInWithGoogle();
    } catch (err: any) {
      const code = err?.code || '';
      const msg = err?.message || '';
      if (code === 'auth/popup-closed-by-user') {
        // User closed the popup, do not display an error
      } else if (code === 'auth/cancelled-popup-request') {
        // Ignored
      } else if (msg.includes('Access Denied')) {
        setAuthError(msg);
      } else {
        setAuthError(msg || 'Google Authentication failed. Please ensure you are logging in with gaugehouse1998@gmail.com.');
      }
    } finally {
      setGoogleSigningIn(false);
    }
  };

  // Product Modal State
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productCosts, setProductCosts] = useState<Record<string, number>>({});

  // Selected Order for Modal/Inspection
  const [inspectingOrder, setInspectingOrder] = useState<Order | null>(null);
  const [trackingNumberDraft, setTrackingNumberDraft] = useState('');
  const [trackingSaving, setTrackingSaving] = useState(false);

  useEffect(() => {
    setTrackingNumberDraft(String((inspectingOrder as any)?.trackingNumber || ''));
  }, [inspectingOrder?.id]);

  // Filter States
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('all');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderSearch, setOrderSearch] = useState('');

  // Category Edit State
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catImage, setCatImage] = useState('');
  const [catOrder, setCatOrder] = useState(0);

  // Banner Edit State
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<Banner | null>(null);
  const [banTitle, setBanTitle] = useState('');
  const [banSubtitle, setBanSubtitle] = useState('');
  const [banImage, setBanImage] = useState('');
  const [banCta, setBanCta] = useState('');
  const [banLink, setBanLink] = useState('');
  const [isSavingBanner, setIsSavingBanner] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [isUploadingCategory, setIsUploadingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // Global Notification State
  const [notification, setNotification] = useState<{
    type: 'success' | 'warning' | 'error' | 'info';
    message: string;
  } | null>(null);

  const showNotification = (type: 'success' | 'warning' | 'error' | 'info', message: string) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification((curr) => (curr?.message === message ? null : curr));
    }, 6000);
  };

  // Delete Confirmation Modal State
  const [deleteModal, setDeleteModal] = useState<{
    open: boolean;
    type: 'banner' | 'product' | 'category' | 'order' | 'customer';
    id: string;
    title: string;
    imageUrl?: string;
    isDeleting: boolean;
    error: string | null;
  }>({
    open: false,
    type: 'banner',
    id: '',
    title: '',
    imageUrl: undefined,
    isDeleting: false,
    error: null,
  });

  // Advance Payment Verification State
  const [rejectModal, setRejectModal] = useState<{
    open: boolean;
    orderId: string;
    orderNumber: string;
    reason: string;
    isSubmitting: boolean;
  }>({
    open: false,
    orderId: '',
    orderNumber: '',
    reason: '',
    isSubmitting: false,
  });

  const [paymentProofModalUrl, setPaymentProofModalUrl] = useState<string | null>(null);

  // Settings form state
  const [settingsForm, setSettingsForm] = useState<StoreSettings>(settings);
  const [settingsSavedMessage, setSettingsSavedMessage] = useState(false);

  useEffect(() => {
    if (settings) {
      setSettingsForm((prev) => ({
        ...settings,
        ...prev,
        doorToDoorEnabled: prev.doorToDoorEnabled ?? settings.doorToDoorEnabled ?? true,
        doorToDoorName: prev.doorToDoorName || settings.doorToDoorName || 'TCS',
        doorToDoorRatePerKg: prev.doorToDoorRatePerKg || settings.doorToDoorRatePerKg || 650,
        doorToDoorDeliveryTime: prev.doorToDoorDeliveryTime || settings.doorToDoorDeliveryTime || '2–3 Days',
        localCargoEnabled: prev.localCargoEnabled ?? settings.localCargoEnabled ?? true,
        localCargoName: prev.localCargoName || settings.localCargoName || 'Local Cargo',
        localCargoRatePerKg: prev.localCargoRatePerKg || settings.localCargoRatePerKg || 300,
        localCargoDeliveryTime: prev.localCargoDeliveryTime || settings.localCargoDeliveryTime || '2–5 Days',
      }));
    }
  }, [settings]);

  // Tools feedback
  const [toolsMessage, setToolsMessage] = useState<string | null>(null);

  // Admin Password Management State
  const [currentAdminPassword, setCurrentAdminPassword] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordChangeLoading, setPasswordChangeLoading] = useState(false);
  const [passwordChangeError, setPasswordChangeError] = useState<string | null>(null);
  const [passwordChangeSuccess, setPasswordChangeSuccess] = useState<string | null>(null);

  const handleUpdateAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordChangeError(null);
    setPasswordChangeSuccess(null);

    if (!user || !user.email) {
      setPasswordChangeError('No active administrator session found.');
      return;
    }

    if (!currentAdminPassword) {
      setPasswordChangeError('Please enter your current administrator password.');
      return;
    }

    if (!newAdminPassword) {
      setPasswordChangeError('Please enter a new password.');
      return;
    }

    if (newAdminPassword.length < 6) {
      setPasswordChangeError('The new password must be at least 6 characters in length.');
      return;
    }

    if (newAdminPassword !== confirmAdminPassword) {
      setPasswordChangeError('The new password and confirmation password do not match.');
      return;
    }

    setPasswordChangeLoading(true);
    try {
      // 1. Re-authenticate admin with current password
      const credential = EmailAuthProvider.credential(user.email, currentAdminPassword);
      await reauthenticateWithCredential(user, credential);

      // 2. Update to new password via Firebase Auth
      await updatePassword(user, newAdminPassword);

      // 3. Reset inputs and show success
      setCurrentAdminPassword('');
      setNewAdminPassword('');
      setConfirmAdminPassword('');
      setPasswordChangeSuccess('Administrator password updated successfully! The previous password has been invalidated.');
      showNotification('success', 'Admin password changed successfully!');
    } catch (err: any) {
      console.error('Password change error:', err);
      const code = err?.code || '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setPasswordChangeError('Current password is incorrect. Please verify your current credentials.');
      } else if (code === 'auth/weak-password') {
        setPasswordChangeError('New password is too weak. Please use at least 6 characters with a combination of letters and numbers.');
      } else if (code === 'auth/requires-recent-login') {
        setPasswordChangeError('Session expired. Please sign out and sign in again before updating credentials.');
      } else {
        setPasswordChangeError(err?.message || 'Failed to update administrator password.');
      }
    } finally {
      setPasswordChangeLoading(false);
    }
  };

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  // Subscribe to all orders and customers for admin
  useEffect(() => {
    if (!isAdmin) return;

    const describeReadError = (error: unknown) => {
      const detail = error as { code?: string; message?: string };
      return `${detail?.code || 'unknown'}: ${detail?.message || 'No additional Firebase error details were provided.'}`;
    };

    const unsubOrders = subscribeToOrders(
      (data) => {
        setOrders(data);
        setDataReadErrors((current) => { const next = { ...current }; delete next.orders; return next; });
        setLoadingOrders(false);
      },
      (err) => {
        console.warn('Orders fetch note:', err);
        setDataReadErrors((current) => ({ ...current, orders: describeReadError(err) }));
        setLoadingOrders(false);
      }
    );

    const unsubCustomers = subscribeToCustomers(
      (data) => {
        setCustomers(data);
        setDataReadErrors((current) => { const next = { ...current }; delete next.customers; return next; });
        setLoadingCustomers(false);
      },
      (err) => {
        console.warn('Customers fetch note:', err);
        setDataReadErrors((current) => ({ ...current, customers: describeReadError(err) }));
        setLoadingCustomers(false);
      }
    );

    const unsubDeletedCustomers = subscribeToDeletedCustomerAccounts(
      (data) => {
        setDeletedCustomers(data);
        setDataReadErrors((current) => { const next = { ...current }; delete next.deletedCustomers; return next; });
      },
      (err) => {
        console.warn('Deleted customer accounts fetch note:', err);
        setDataReadErrors((current) => ({ ...current, deletedCustomers: describeReadError(err) }));
      },
    );

    return () => {
      unsubOrders();
      unsubCustomers();
      unsubDeletedCustomers();
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    return subscribeToProductCosts(
      setProductCosts,
      (error) => console.warn('Private product costs could not be loaded:', error),
    );
  }, [isAdmin]);
  // Handle Auth Gate
  if (authLoading) {
    return (
      <div className="min-h-screen bg-neutral-900 flex items-center justify-center text-white">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-neutral-400">Verifying Administrative Access...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-orange-600/20 text-orange-500 border border-orange-500/30 flex items-center justify-center mx-auto shadow-inner">
              <Shield className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">
              Gauge House Admin Portal
            </h1>
            <p className="text-xs text-neutral-400">
              Sign in with your authorized administrator credentials
            </p>
          </div>

          {resetMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-950/70 border border-emerald-800 text-xs text-emerald-200 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{resetMessage}</span>
            </div>
          )}

          {authError && (
            <div className="p-3.5 rounded-xl bg-red-950/70 border border-red-800 text-xs text-red-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAdminSignIn} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-neutral-300 uppercase tracking-wider mb-1.5">
                Admin Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="gaugehouse1998@gmail.com"
                  className="w-full pl-10 pr-4 py-2.5 bg-neutral-950 border border-neutral-800 rounded-xl text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-hidden focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-all"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-neutral-300 uppercase tracking-wider">
                  Password
                </label>
                <button
                  type="button"
                  onClick={handleSendResetEmail}
                  disabled={resetLoading}
                  className="text-[11px] text-orange-400 hover:text-orange-300 font-semibold transition-colors cursor-pointer"
                >
                  {resetLoading ? 'Sending Reset Link...' : 'Forgot Password?'}
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-2.5 bg-neutral-950 border border-neutral-800 rounded-xl text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-hidden focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300 cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={signingIn}
              className="w-full py-3 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-orange-600/20"
            >
              {signingIn && <RefreshCw className="w-4 h-4 animate-spin" />}
              <span>{signingIn ? 'Verifying Credentials...' : 'Sign In'}</span>
            </button>
          </form>

          <div className="relative flex py-1 items-center">
            <div className="grow border-t border-neutral-800"></div>
            <span className="shrink mx-3 text-[11px] font-bold text-neutral-500 uppercase tracking-wider">Or</span>
            <div className="grow border-t border-neutral-800"></div>
          </div>

          <button
            type="button"
            onClick={handleGoogleAdminSignIn}
            disabled={googleSigningIn}
            className="w-full py-2.5 px-4 rounded-xl bg-neutral-800 hover:bg-neutral-700 disabled:opacity-60 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2.5 border border-neutral-700 transition-all cursor-pointer"
          >
            {googleSigningIn ? (
              <RefreshCw className="w-4 h-4 animate-spin text-orange-500" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
            )}
            <span>{googleSigningIn ? 'Connecting to Google...' : 'Sign In with Google (gaugehouse1998@gmail.com)'}</span>
          </button>

          <div className="pt-2 border-t border-neutral-800 text-center">
            <button
              onClick={() => navigate('/')}
              className="text-xs text-neutral-500 hover:text-neutral-300 transition-colors cursor-pointer"
            >
              ← Return to Customer Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl p-8 text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-red-600/20 text-red-500 border border-red-500/30 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8" />
          </div>

          <div>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">Access Restricted</h1>
            <p className="text-xs text-neutral-400 mt-1">
              The account <strong>{user.email}</strong> is not authorized to access the Gauge House Administration Panel.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <button
              onClick={() => signOut()}
              className="w-full py-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              Sign Out &amp; Return to Login
            </button>

            <button
              onClick={() => navigate('/')}
              className="text-xs text-neutral-500 hover:text-neutral-300 pt-2"
            >
              ← Back to Catalog
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Admin Calculations
  const totalProducts = products.length;
  const activeProducts = products.filter((p) => p.published !== false).length;
  const totalCategories = categories.length;
  const totalOrders = orders.length;
  const pendingOrders = orders.filter((o) => ['new', 'confirmed', 'processing'].includes(o.status)).length;
  const completedOrders = orders.filter((o) => o.status === 'completed').length;
  const totalRevenue = orders.reduce((sum, o) => sum + (o.status !== 'cancelled' ? o.total : 0), 0);

  // Customer & Lead Calculations (Section 8)
  const totalCustomers = customers.length;
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const newCustomers = customers.filter(
    (c) => c.createdAt && new Date(c.createdAt).getTime() >= thirtyDaysAgo
  ).length;

  const purchasingCustomerUids = new Set<string>();
  orders.forEach((o) => {
    if (o.customerUid) purchasingCustomerUids.add(o.customerUid);
    if (o.customer?.userId) purchasingCustomerUids.add(o.customer.userId);
  });

  const purchasingCustomers = customers.filter(
    (c) =>
      c.purchaseStatus === 'purchased' ||
      (c.orderCount || 0) > 0 ||
      purchasingCustomerUids.has(c.uid)
  );
  const purchasingCustomersCount = purchasingCustomers.length;
  const noPurchaseCustomersCount = Math.max(0, totalCustomers - purchasingCustomersCount);

  // Repeat customers (more than 1 order)
  const repeatCustomersCount = customers.filter((c) => {
    if ((c.orderCount || 0) > 1) return true;
    const customerOrders = orders.filter(
      (o) =>
        o.customerUid === c.uid ||
        o.customer?.userId === c.uid ||
        (c.email && o.customer?.email?.toLowerCase() === c.email.toLowerCase())
    );
    return customerOrders.length > 1;
  }).length;

  const handleUpdateCustomerStatus = async (uid: string, status: 'active' | 'suspended') => {
    try {
      await setCustomerAccountSuspensionInFirestore(uid, status);
      showNotification('success', status === 'suspended'
        ? 'Customer account suspended. Purchases and customer services are now blocked.'
        : 'Customer account reactivated. Customer access has been restored.');
    } catch (err: any) {
      showNotification('error', err?.message || 'Failed to update customer status.');
      throw err;
    }
  };

  const handleRecoverDeletedCustomer = async (uid: string): Promise<boolean> => {
    const deletedCustomer = deletedCustomers.find((customer) => customer.uid === uid);
    try {
      await restoreDeletedCustomerAccount(uid);
      showNotification(
        'success',
        `Customer account "${deletedCustomer?.name || deletedCustomer?.email || uid}" recovered. The original login and profile have been restored; existing order history is unchanged.`,
      );
      return true;
    } catch (err: any) {
      showNotification('error', err?.message || 'Failed to recover this customer account.');
      return false;
    }
  };

  // Filtered Products
  const filteredProducts = products.filter((p) => {
    if (productCategoryFilter !== 'all' && p.category !== productCategoryFilter) return false;
    if (productSearch.trim()) {
      const q = productSearch.toLowerCase().trim();
      return (
        p.title.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q) ||
        p.brand?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Filtered Orders
  const filteredOrders = orders.filter((o) => {
    if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
    if (orderSearch.trim()) {
      const q = orderSearch.toLowerCase().trim();
      return (
        o.orderNumber?.toLowerCase().includes(q) ||
        o.paymentReference?.toLowerCase().includes(q) ||
        o.chequeNumber?.toLowerCase().includes(q) ||
        o.customer?.fullName?.toLowerCase().includes(q) ||
        o.customer?.phone?.toLowerCase().includes(q) ||
        o.customer?.city?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Handlers for Products
  const handleOpenNewProduct = () => {
    setEditingProduct(null);
    setProductModalOpen(true);
  };

  const handleEditProduct = (p: Product) => {
    setEditingProduct(p);
    setProductModalOpen(true);
  };

  const promptDeleteProduct = (p: Product) => {
    setDeleteModal({
      open: true,
      type: 'product',
      id: p.id,
      title: p.title,
      imageUrl: p.images?.[0],
      isDeleting: false,
      error: null,
    });
  };

  const promptDeleteCategory = (c: Category) => {
    setDeleteModal({
      open: true,
      type: 'category',
      id: c.id,
      title: c.name,
      imageUrl: c.imageUrl || c.image,
      isDeleting: false,
      error: null,
    });
  };

  const promptDeleteBanner = (b: Banner) => {
    setDeleteModal({
      open: true,
      type: 'banner',
      id: b.id,
      title: b.title,
      imageUrl: b.imageUrl || b.image,
      isDeleting: false,
      error: null,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal.id) return;
    setDeleteModal((prev) => ({ ...prev, isDeleting: true, error: null }));

    try {
      if (deleteModal.type === 'banner') {
        const ban = banners.find((b) => b.id === deleteModal.id);
        const imageUrl = ban?.imageUrl || ban?.image || deleteModal.imageUrl;

        // 1. Delete Firestore banner document
        await deleteBannerInFirestore(deleteModal.id);

        // 2. Delete corresponding image file from storage if present
        let storageWarning: string | null = null;
        if (imageUrl) {
          try {
            const res = await deleteImageFromStorage(imageUrl);
            if (!res.storageCleaned && res.error) {
              storageWarning = res.error;
            }
          } catch (storageErr: any) {
            storageWarning = storageErr?.message || 'Storage cleanup warning';
          }
        }

        if (storageWarning) {
          showNotification('warning', `Hero banner "${deleteModal.title}" deleted from Firestore. (Storage note: ${storageWarning})`);
        } else {
          showNotification('success', `Hero banner "${deleteModal.title}" permanently deleted from Firestore and storefront.`);
        }
      } else if (deleteModal.type === 'product') {
        const prod = products.find((p) => p.id === deleteModal.id);
        await deleteProductInFirestore(deleteModal.id);
        if (prod?.images && prod.images.length > 0) {
          for (const img of prod.images) {
            await deleteImageFromStorage(img);
          }
        }
        showNotification('success', `Product "${deleteModal.title}" deleted from Firestore.`);
      } else if (deleteModal.type === 'category') {
        const cat = categories.find((c) => c.id === deleteModal.id);
        await deleteCategoryInFirestore(deleteModal.id);
        if (cat?.image || cat?.imageUrl) {
          await deleteImageFromStorage(cat.image || cat.imageUrl || '');
        }
        showNotification('success', `Category "${deleteModal.title}" deleted from Firestore.`);
      } else if (deleteModal.type === 'order') {
        const ord = orders.find((o) => o.id === deleteModal.id);
        const paymentProofUrl = ord?.paymentProofUrl;

        // 1. Delete Firestore order document and remove payment proof from storage if applicable
        await deleteOrderInFirestore(deleteModal.id, paymentProofUrl);

        // 2. Remove order from local orders list immediately
        setOrders((prev) => prev.filter((o) => o.id !== deleteModal.id));

        // 3. Close order inspection modal if open on this order
        if (inspectingOrder?.id === deleteModal.id) {
          setInspectingOrder(null);
        }

        showNotification('success', `Order "${deleteModal.title}" permanently deleted from Firestore.`);
      } else if (deleteModal.type === 'customer') {
        const customer = customers.find((c) => c.uid === deleteModal.id);
        const customerEmail = customer?.email;

        // Remove the live customer profile and block the same email from creating or using another account.
        // Historical orders, quotations and invoices remain available for CRM and accounting records.
        if (!customer) {
          throw new Error('Customer profile could not be found. The account was not deleted.');
        }
        await blockAndDeleteCustomerAccount(deleteModal.id, customerEmail || '', customer);

        setCustomers((prev) => prev.filter((c) => c.uid !== deleteModal.id));

        showNotification(
          'success',
          `Customer account "${deleteModal.title}" moved to Deleted Accounts. Its login is blocked until an administrator recovers it; historical invoices and orders have been retained.`
        );
      }

      setDeleteModal({
        open: false,
        type: 'banner',
        id: '',
        title: '',
        imageUrl: undefined,
        isDeleting: false,
        error: null,
      });
    } catch (err: any) {
      console.error('Delete operation failed:', err);
      setDeleteModal((prev) => ({
        ...prev,
        isDeleting: false,
        error: err?.message || 'Failed to delete from Firestore. Please try again.',
      }));
    }
  };

  const handleDeleteOrderClick = (order: Order) => {
    setDeleteModal({
      open: true,
      type: 'order',
      id: order.id,
      title: order.orderNumber ? `Order #${order.orderNumber}` : `Order ${order.id}`,
      imageUrl: order.paymentProofUrl || undefined,
      isDeleting: false,
      error: null,
    });
  };

  const handleDeleteCustomerClick = (customer: CustomerUser) => {
    setDeleteModal({
      open: true,
      type: 'customer',
      id: customer.uid,
      title: customer.name || customer.email || 'Customer Account',
      imageUrl: undefined,
      isDeleting: false,
      error: null,
    });
  };

  const handleSaveProduct = async (data: Partial<Product>, buyingCost: number) => {
    const payload = editingProduct?.id ? { ...data, id: editingProduct.id } : data;
    const savedProductId = await saveProductInFirestore(payload as any);
    await saveProductCostInFirestore(savedProductId, buyingCost);
    showNotification('success', `Product "${data.title || ''}" and private buying cost saved successfully.`);
  };

  // Handlers for Category
  const handleOpenNewCategory = () => {
    setEditingCategory(null);
    setCatName('');
    setCatSlug('');
    setCatDesc('');
    setCatImage('');
    setCatOrder(categories.length);
    setCategoryError(null);
    setCategoryModalOpen(true);
  };

  const handleEditCategory = (c: Category) => {
    setEditingCategory(c);
    setCatName(c.name);
    setCatSlug(c.slug);
    setCatDesc(c.description || '');
    setCatImage(c.imageUrl || c.image || '');
    setCatOrder(c.displayOrder || 0);
    setCategoryError(null);
    setCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploadingCategory) {
      setCategoryError('Please wait for the category image upload to finish.');
      return;
    }
    if (!catName.trim()) {
      setCategoryError('Category title is required.');
      return;
    }
    setIsSavingCategory(true);
    setCategoryError(null);

    try {
      const catPayload: any = {
        name: catName.trim(),
        slug: catSlug.trim() || catName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: catDesc.trim(),
        image: catImage.trim() || '',
        imageUrl: catImage.trim() || '',
        displayOrder: Number(catOrder) || 0,
        active: true,
      };
      if (editingCategory?.id) catPayload.id = editingCategory.id;
      await saveCategoryInFirestore(catPayload);
      showNotification('success', `Category "${catPayload.name}" saved successfully.`);
      setCategoryModalOpen(false);
    } catch (err: any) {
      console.error('Failed to save category:', err);
      setCategoryError(err?.message || 'Failed to save category to Firestore.');
    } finally {
      setIsSavingCategory(false);
    }
  };

  // Handlers for Banners
  const handleOpenNewBanner = () => {
    setEditingBanner(null);
    setBanTitle('');
    setBanSubtitle('');
    setBanImage('');
    setBanCta('Explore Full Catalog');
    setBanLink('/catalog');
    setBannerError(null);
    setBannerModalOpen(true);
  };

  const handleEditBanner = (b: Banner) => {
    setEditingBanner(b);
    setBanTitle(b.title);
    setBanSubtitle(b.subtitle || '');
    setBanImage(b.imageUrl || b.image || '');
    setBanCta(b.ctaText || b.buttonText || 'Explore Full Catalog');
    setBanLink(b.targetUrl || b.destination || '/catalog');
    setBannerError(null);
    setBannerModalOpen(true);
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploadingBanner) {
      setBannerError('Please wait for the hero banner image upload to finish.');
      return;
    }
    if (!banTitle.trim()) {
      setBannerError('Headline title is required.');
      return;
    }
    if (!banImage.trim()) {
      setBannerError('Please upload or select an image for the hero banner.');
      return;
    }

    setIsSavingBanner(true);
    setBannerError(null);

    try {
      const bannerPayload: any = {
        title: banTitle.trim(),
        subtitle: banSubtitle.trim(),
        imageUrl: banImage.trim(),
        image: banImage.trim(),
        ctaText: banCta.trim() || 'Explore Full Catalog',
        buttonText: banCta.trim() || 'Explore Full Catalog',
        targetUrl: banLink.trim() || '/catalog',
        destination: banLink.trim() || '/catalog',
        active: true,
      };
      if (editingBanner?.id) bannerPayload.id = editingBanner.id;
      await saveBannerInFirestore(bannerPayload);
      showNotification('success', `Hero banner "${bannerPayload.title}" saved successfully!`);
      setBannerModalOpen(false);
    } catch (err: any) {
      console.error('Failed to save banner:', err);
      setBannerError(err?.message || 'Failed to save banner.');
    } finally {
      setIsSavingBanner(false);
    }
  };

  // Order Status Handler
  const handleUpdateOrderStatus = async (orderId: string, status: any) => {
    const order = orders.find((o) => o.id === orderId);
    if (order && order.paymentMethod === 'bank_transfer') {
      const lower = String(status).toLowerCase();
      if (
        (lower === 'processing' || lower === 'shipped' || lower === 'completed') &&
        order.paymentStatus !== 'verified'
      ) {
        showNotification(
          'error',
          'Admin verification is required for Advance Payment orders before moving to Processing or Shipped. Please match the order payment reference with an actual bank credit first.'
        );
        return;
      }
    }
    await updateOrderStatusInFirestore(orderId, status);
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status, orderStatus: status } : o)));
    if (inspectingOrder && inspectingOrder.id === orderId) {
      setInspectingOrder((prev) => (prev ? { ...prev, status, orderStatus: status } : null));
    }
    showNotification('success', `Order status updated to ${status}.`);
  };

  const handleSaveTrackingNumber = async () => {
    if (!inspectingOrder) return;
    const trackingNumber = trackingNumberDraft.trim().slice(0, 120);
    setTrackingSaving(true);
    try {
      await updateDoc(doc(db, 'orders', inspectingOrder.id), {
        trackingNumber,
        updatedAt: new Date().toISOString(),
      });
      setOrders((previous) => previous.map((order) => order.id === inspectingOrder.id ? { ...order, trackingNumber } as Order : order));
      setInspectingOrder((previous) => previous ? { ...previous, trackingNumber } as Order : null);
      showNotification('success', trackingNumber ? 'Courier tracking reference saved.' : 'Courier tracking reference removed.');
    } catch (error) {
      console.error('Tracking reference update failed:', error);
      showNotification('error', 'Could not save the tracking reference. Please check the order and Firestore permissions.');
    } finally {
      setTrackingSaving(false);
    }
  };

  // Payment Verification Handlers
  const handleVerifyPayment = async (order: Order) => {
    try {
      const verifiedAt = new Date().toISOString();
      const deliveryEtaAt = await verifyOrderPaymentInFirestore(order.id, user?.email || 'admin@gaugehouse.com');
      showNotification('success', `Payment for Order ${order.orderNumber} verified. Order status is now Confirmed.`);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                paymentStatus: 'verified',
                orderStatus: 'Confirmed',
                status: 'Confirmed',
                verifiedAt,
                deliveryEtaAt,
                verifiedBy: user?.email || 'admin',
                rejectionReason: undefined,
              }
            : o
        )
      );
      if (inspectingOrder && inspectingOrder.id === order.id) {
        setInspectingOrder((prev) =>
          prev
            ? {
                ...prev,
                paymentStatus: 'verified',
                orderStatus: 'Confirmed',
                status: 'Confirmed',
                verifiedAt,
                deliveryEtaAt,
                verifiedBy: user?.email || 'admin',
                rejectionReason: undefined,
              }
            : null
        );
      }
    } catch (err: any) {
      showNotification('error', err?.message || 'Failed to verify payment.');
    }
  };

  const handleOpenRejectModal = (order: Order) => {
    setRejectModal({
      open: true,
      orderId: order.id,
      orderNumber: order.orderNumber,
      reason: 'Order payment reference could not be matched with a bank credit / Deposit mismatch. Please resubmit payment details.',
      isSubmitting: false,
    });
  };

  const handleConfirmRejectPayment = async () => {
    if (!rejectModal.orderId || !rejectModal.reason.trim()) {
      showNotification('error', 'Please provide a reason for payment rejection.');
      return;
    }
    setRejectModal((prev) => ({ ...prev, isSubmitting: true }));
    try {
      await rejectOrderPaymentInFirestore(
        rejectModal.orderId,
        rejectModal.reason.trim(),
        user?.email || 'admin@gaugehouse.com'
      );
      showNotification(
        'warning',
        `Payment for Order ${rejectModal.orderNumber} rejected. Customer can resubmit proof.`
      );
      setOrders((prev) =>
        prev.map((o) =>
          o.id === rejectModal.orderId
            ? {
                ...o,
                paymentStatus: 'rejected',
                orderStatus: 'payment_issue',
                status: 'payment_issue',
                rejectionReason: rejectModal.reason.trim(),
                rejectedAt: new Date().toISOString(),
                verifiedBy: user?.email || 'admin',
              }
            : o
        )
      );
      if (inspectingOrder && inspectingOrder.id === rejectModal.orderId) {
        setInspectingOrder((prev) =>
          prev
            ? {
                ...prev,
                paymentStatus: 'rejected',
                orderStatus: 'payment_issue',
                status: 'payment_issue',
                rejectionReason: rejectModal.reason.trim(),
                rejectedAt: new Date().toISOString(),
                verifiedBy: user?.email || 'admin',
              }
            : null
        );
      }
      setRejectModal({ open: false, orderId: '', orderNumber: '', reason: '', isSubmitting: false });
    } catch (err: any) {
      showNotification('error', err?.message || 'Failed to reject payment.');
      setRejectModal((prev) => ({ ...prev, isSubmitting: false }));
    }
  };

  // Save Settings Handler
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: StoreSettings = {
        ...settings,
        ...settingsForm,
        doorToDoorEnabled: settingsForm.doorToDoorEnabled !== false,
        doorToDoorName: settingsForm.doorToDoorName?.trim() || 'TCS',
        doorToDoorRatePerKg: Number(settingsForm.doorToDoorRatePerKg) > 0 ? Number(settingsForm.doorToDoorRatePerKg) : 650,
        doorToDoorDeliveryTime: settingsForm.doorToDoorDeliveryTime?.trim() || '2–3 Days',
        localCargoEnabled: settingsForm.localCargoEnabled !== false,
        localCargoName: settingsForm.localCargoName?.trim() || 'Local Cargo',
        localCargoRatePerKg: Number(settingsForm.localCargoRatePerKg) > 0 ? Number(settingsForm.localCargoRatePerKg) : 300,
        localCargoDeliveryTime: settingsForm.localCargoDeliveryTime?.trim() || '2–5 Days',
      };
      await saveStoreSettingsInFirestore(payload);
      setSettingsSavedMessage(true);
      showNotification('success', 'Store settings and delivery rates saved successfully!');
      setTimeout(() => setSettingsSavedMessage(false), 3000);
    } catch (err: any) {
      showNotification('error', err?.message || 'Failed to save store settings.');
    }
  };

  // Seeding tools handlers
  const handleSeedCategories = async () => {
    setToolsMessage('Seeding official categories...');
    try {
      await seedDefaultCategories();
      setToolsMessage('Official categories initialized successfully!');
    } catch (e: any) {
      setToolsMessage(`Error: ${e.message}`);
    }
  };

  const handleSeedProducts = async () => {
    setToolsMessage('Seeding multi-variant industrial products...');
    try {
      await seedSampleProducts();
      setToolsMessage('Sample multi-variant products added for testing.');
    } catch (e: any) {
      setToolsMessage(`Error: ${e.message}`);
    }
  };

  const handleClearProducts = async () => {
    if (window.confirm('Clear all sample/demo products from the database? This keeps categories and settings intact.')) {
      setToolsMessage('Clearing sample products...');
      try {
        await clearSampleProducts();
        setToolsMessage('Sample products successfully cleared! Catalog is clean.');
      } catch (e: any) {
        setToolsMessage(`Error: ${e.message}`);
      }
    }
  };

  return (
    <div className="bg-neutral-100 min-h-screen">
      {/* Top Admin Header Bar */}
      <header className="bg-neutral-900 text-white border-b border-neutral-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-orange-600 flex items-center justify-center font-black text-white">
                GH
              </div>
              <div>
                <span className="font-extrabold text-sm sm:text-base uppercase tracking-tight">
                  Gauge House <span className="text-orange-500">Staff Console</span>
                </span>
                <span className="hidden sm:inline-block ml-2 px-2 py-0.5 rounded bg-neutral-800 text-neutral-400 text-[10px] font-mono">
                  v2.4
                </span>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs">
              <button
                onClick={() => navigate('/')}
                className="text-neutral-400 hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>View Customer Storefront</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>

              <div className="hidden sm:flex items-center gap-2 pl-4 border-l border-neutral-800 text-neutral-300">
                <span>{user.email}</span>
              </div>

              <button
                onClick={() => signOut()}
                className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 transition-colors"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="bg-neutral-950 border-t border-neutral-800/80 px-4 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto flex items-center gap-1 sm:gap-2 overflow-x-auto py-2">
            {[
              { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
              { id: 'crm', label: 'CRM & Analytics', icon: Activity },
              { id: 'orders', label: `Orders (${orders.length})`, icon: ShoppingCart },
              { id: 'customers', label: `Customers (${customers.length})`, icon: Users },
              { id: 'leads', label: `Customer Leads (${purchasingCustomersCount})`, icon: UserCheck },
              { id: 'payments', label: `Payment Accounts (${paymentAccounts.length})`, icon: CreditCard },
              { id: 'billing', label: 'Invoice Identities', icon: FileSpreadsheet },
              { id: 'quotations', label: 'Quotation House', icon: FileText },
              { id: 'requests', label: 'Customer Requests', icon: ClipboardList },
              { id: 'vendors', label: 'Vendor Applications', icon: Building2 },
              { id: 'growth', label: 'Growth Desk', icon: ClipboardList },
              { id: 'products', label: `Products (${products.length})`, icon: Package },
              { id: 'categories', label: `Categories (${categories.length})`, icon: FolderTree },
              { id: 'banners', label: `Hero Banners (${banners.length})`, icon: Sliders },
              { id: 'settings', label: 'Store Settings', icon: Settings },
              { id: 'tools', label: 'Catalog Tools', icon: Database },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {Object.keys(dataReadErrors).length > 0 && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
            <p className="font-bold">Firebase data could not be loaded.</p>
            <p className="mt-1 text-xs text-red-800">Your saved records have not been changed. The read error is shown below so the database connection or access rule can be corrected.</p>
            {Object.entries(dataReadErrors).map(([key, message]) => (
              <p key={key} className="mt-1 text-xs"><strong>{key}:</strong> {message}</p>
            ))}
          </div>
        </div>
      )}

      {/* Main Admin Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Top Responsive Ad Banner (Admin Panel) */}
        <AdBanner slotKey="adminTop" className="mb-6" />

        {/* ========================================================= */}
        {/* 1. DASHBOARD TAB */}
        {/* ========================================================= */}
        {activeTab === 'dashboard' && (
          <div className="space-y-8">
            {/* Stat Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-5 rounded-2xl bg-white border border-neutral-200/80 shadow-xs">
                <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider block">
                  Total Products
                </span>
                <span className="text-2xl sm:text-3xl font-extrabold text-neutral-900 mt-1 block">
                  {totalProducts}
                </span>
                <span className="text-[11px] text-emerald-600 font-semibold">
                  {activeProducts} active in catalog
                </span>
              </div>

              <div className="p-5 rounded-2xl bg-white border border-neutral-200/80 shadow-xs">
                <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider block">
                  Pending Orders
                </span>
                <span className="text-2xl sm:text-3xl font-extrabold text-orange-600 mt-1 block">
                  {pendingOrders}
                </span>
                <span className="text-[11px] text-neutral-500">
                  {totalOrders} total lifetime orders
                </span>
              </div>

              <div className="p-5 rounded-2xl bg-white border border-neutral-200/80 shadow-xs">
                <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider block">
                  Completed Orders
                </span>
                <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600 mt-1 block">
                  {completedOrders}
                </span>
                <span className="text-[11px] text-neutral-500">Fully dispatched</span>
              </div>

              <div className="p-5 rounded-2xl bg-white border border-neutral-200/80 shadow-xs">
                <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider block">
                  Recorded Volume
                </span>
                <span className="text-2xl sm:text-3xl font-extrabold text-neutral-900 mt-1 block truncate">
                  {formatPrice(totalRevenue)}
                </span>
                <span className="text-[11px] text-neutral-500">In order pipeline</span>
              </div>
            </div>

            {/* Customer Intelligence & Lead Metrics (Section 8) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-neutral-900 tracking-tight flex items-center gap-2">
                  <Users className="w-4 h-4 text-orange-600" />
                  <span>Customer Lead Intelligence & Metrics</span>
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveTab('customers')}
                    className="text-xs font-bold text-neutral-600 hover:text-neutral-900 cursor-pointer"
                  >
                    View All Customers ({totalCustomers})
                  </button>
                  <span className="text-neutral-300">•</span>
                  <button
                    onClick={() => setActiveTab('leads')}
                    className="text-xs font-bold text-orange-600 hover:text-orange-700 cursor-pointer"
                  >
                    View Purchasing Leads ({purchasingCustomersCount}) →
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {/* Total Customers */}
                <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-xs">
                  <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">
                    Total Customers
                  </span>
                  <span className="text-xl sm:text-2xl font-black text-neutral-900 mt-1 block">
                    {totalCustomers}
                  </span>
                  <span className="text-[11px] text-neutral-400">Registered accounts</span>
                </div>

                {/* New Customers */}
                <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-xs">
                  <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">
                    New (Last 30 Days)
                  </span>
                  <span className="text-xl sm:text-2xl font-black text-blue-600 mt-1 block">
                    {newCustomers}
                  </span>
                  <span className="text-[11px] text-neutral-400">Recent signups</span>
                </div>

                {/* Purchasing Customers (Leads) */}
                <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-xs">
                  <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">
                    Purchasing Customers
                  </span>
                  <span className="text-xl sm:text-2xl font-black text-emerald-600 mt-1 block">
                    {purchasingCustomersCount}
                  </span>
                  <span className="text-[11px] text-emerald-600 font-semibold">
                    {totalCustomers > 0 ? Math.round((purchasingCustomersCount / totalCustomers) * 100) : 0}% buyer conversion
                  </span>
                </div>

                {/* No Purchase Yet */}
                <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-xs">
                  <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">
                    No Purchase Yet
                  </span>
                  <span className="text-xl sm:text-2xl font-black text-amber-600 mt-1 block">
                    {noPurchaseCustomersCount}
                  </span>
                  <span className="text-[11px] text-neutral-400">Prospects to nurture</span>
                </div>

                {/* Repeat Customers */}
                <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-xs col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">
                    Repeat Customers
                  </span>
                  <span className="text-xl sm:text-2xl font-black text-purple-600 mt-1 block">
                    {repeatCustomersCount}
                  </span>
                  <span className="text-[11px] text-purple-600 font-semibold">2+ lifetime orders</span>
                </div>
              </div>
            </div>

            {/* Recent Orders Overview */}
            <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-xs p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-neutral-900">Recent Customer Orders</h2>
                  <p className="text-xs text-neutral-500">Latest industrial orders placed via customer catalog</p>
                </div>
                <button
                  onClick={() => setActiveTab('orders')}
                  className="text-xs font-bold text-orange-600 hover:text-orange-700"
                >
                  View All Orders →
                </button>
              </div>

              {orders.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-50 text-neutral-600 font-bold border-b border-neutral-200">
                      <tr>
                        <th className="py-2.5 px-3">Order No</th>
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3">City</th>
                        <th className="py-2.5 px-3">Lines</th>
                        <th className="py-2.5 px-3">Total</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {orders.slice(0, 5).map((o) => (
                        <tr key={o.id} className="hover:bg-neutral-50">
                          <td className="py-2.5 px-3 font-mono font-bold text-neutral-900">
                            {o.orderNumber}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold block">{o.customer.fullName}</span>
                            <span className="text-[11px] text-neutral-400">{o.customer.phone}</span>
                          </td>
                          <td className="py-2.5 px-3">{o.customer.city}</td>
                          <td className="py-2.5 px-3 font-mono">{o.items.length}</td>
                          <td className="py-2.5 px-3 font-bold text-neutral-900">{formatPrice(o.total)}</td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                o.status === 'completed'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : o.status === 'shipped'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-orange-100 text-orange-800'
                              }`}
                            >
                              {o.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              onClick={() => setInspectingOrder(o)}
                              className="px-2.5 py-1 bg-neutral-100 hover:bg-neutral-200 rounded font-semibold text-neutral-700"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-neutral-500">
                  No orders recorded yet. As customers place orders in the store, they will appear here in real time.
                </div>
              )}
            </div>

            {/* Quick Actions Card */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <button
                onClick={handleOpenNewProduct}
                className="p-4 rounded-xl bg-white border border-neutral-200 hover:border-orange-500 text-left transition-all group shadow-2xs"
              >
                <Plus className="w-5 h-5 text-orange-600 mb-2 group-hover:scale-110 transition-transform" />
                <h3 className="font-bold text-sm text-neutral-900">Add New Product</h3>
                <p className="text-xs text-neutral-500 mt-0.5">Create an industrial item with multi-variants</p>
              </button>

              <button
                onClick={handleOpenNewCategory}
                className="p-4 rounded-xl bg-white border border-neutral-200 hover:border-orange-500 text-left transition-all group shadow-2xs"
              >
                <FolderTree className="w-5 h-5 text-orange-600 mb-2 group-hover:scale-110 transition-transform" />
                <h3 className="font-bold text-sm text-neutral-900">Add Category</h3>
                <p className="text-xs text-neutral-500 mt-0.5">Organize product hierarchy</p>
              </button>

              <button
                onClick={() => setActiveTab('tools')}
                className="p-4 rounded-xl bg-white border border-neutral-200 hover:border-orange-500 text-left transition-all group shadow-2xs"
              >
                <Database className="w-5 h-5 text-orange-600 mb-2 group-hover:scale-110 transition-transform" />
                <h3 className="font-bold text-sm text-neutral-900">Catalog Seeding Tools</h3>
                <p className="text-xs text-neutral-500 mt-0.5">Initialize categories or manage demo items</p>
              </button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 2. ORDERS TAB */}
        {/* ========================================================= */}
        {activeTab === 'orders' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-neutral-900">Customer Orders</h2>
                <p className="text-xs text-neutral-500">Live order queue with multi-variant specifications</p>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search order no, customer, city..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-white border border-neutral-300 rounded-lg focus:outline-hidden"
                  />
                </div>

                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-neutral-300 rounded-lg"
                >
                  <option value="all">All Statuses</option>
                  <option value="new">New</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="processing">Processing</option>
                  <option value="shipped">Shipped</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            {/* Orders Table */}
            <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 text-neutral-600 font-bold border-b border-neutral-200">
                    <tr>
                      <th className="py-3 px-4">Order ID & Date</th>
                      <th className="py-3 px-4">Customer & Phone</th>
                      <th className="py-3 px-4">Address & City</th>
                      <th className="py-3 px-4">Payment</th>
                      <th className="py-3 px-4">Variant Items</th>
                      <th className="py-3 px-4">Grand Total</th>
                      <th className="py-3 px-4">Status Update</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {filteredOrders.length > 0 ? (
                      filteredOrders.map((order) => (
                        <tr key={order.id} className="hover:bg-neutral-50/80">
                          <td className="py-3 px-4">
                            <span className="font-mono font-bold text-neutral-900 block">
                              {order.orderNumber}
                            </span>
                            <span className="text-[11px] text-neutral-400">
                              {new Date(order.createdAt).toLocaleDateString()}
                            </span>
                          </td>

                          <td className="py-3 px-4">
                            <span className="font-semibold text-neutral-900 block">{order.customer.fullName}</span>
                            <span className="text-neutral-500 block">{order.customer.phone}</span>
                            {order.customer.email && (
                              <a
                                href={getOrderConfirmationMailto(order)}
                                className="font-mono text-orange-600 hover:text-orange-700 hover:underline text-[11px] font-semibold inline-flex items-center gap-1 mt-0.5"
                                title="Click to Email Customer (Order Confirmation)"
                              >
                                <Mail className="w-3 h-3 text-orange-500 shrink-0" />
                                <span className="truncate max-w-[140px]">{order.customer.email}</span>
                              </a>
                            )}
                            {order.customer.companyName && (
                              <span className="text-[10px] text-orange-600 block">{order.customer.companyName}</span>
                            )}
                          </td>

                          <td className="py-3 px-4 max-w-xs truncate">
                            <span className="font-semibold block">{order.customer.city}</span>
                            <span className="text-[11px] text-neutral-500 truncate block">{order.customer.address}</span>
                            {(order.deliveryMethod === 'self_pickup' || order.deliveryServiceName === 'Self Pickup') && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900">
                                Self Pickup
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4">
                            {order.paymentMethod === 'bank_transfer' ? (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800">
                                  Advance Bank
                                </span>
                                <div>
                                  {order.paymentStatus === 'verified' ? (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                      <CheckCircle2 className="w-3 h-3" />
                                      Verified
                                    </span>
                                  ) : order.paymentStatus === 'pending_verification' ? (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 animate-pulse">
                                      <Clock className="w-3 h-3" />
                                      Payment Sent
                                    </span>
                                  ) : order.paymentStatus === 'rejected' ? (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-800">
                                      Rejected
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-neutral-100 text-neutral-600">
                                      Awaiting Payment
                                    </span>
                                  )}
                                </div>
                                {(order.paymentReference || order.transactionId) && (
                                  <span className="font-mono text-[10px] text-neutral-500 block truncate max-w-[150px]">
                                    Ref: {order.paymentReference || order.transactionId}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200">
                                Bank Transfer
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4">
                            <span className="font-bold text-neutral-800 block">
                              {order.items.reduce((s, it) => s + it.quantity, 0)} units
                            </span>
                            <span className="text-[11px] text-neutral-400">
                              across {order.items.length} line{order.items.length > 1 ? 's' : ''}
                            </span>
                          </td>

                          <td className="py-3 px-4 font-extrabold text-neutral-900 text-sm">
                            {formatPrice(order.total)}
                          </td>

                          <td className="py-3 px-4">
                            <select
                              value={order.status}
                              onChange={(e) => handleUpdateOrderStatus(order.id, e.target.value)}
                              className="px-2 py-1 bg-neutral-50 border border-neutral-300 rounded font-bold text-[11px]"
                            >
                              <option value="new">NEW</option>
                              <option value="confirmed">CONFIRMED</option>
                              <option value="processing">PROCESSING</option>
                              <option value="shipped">SHIPPED</option>
                              <option value="completed">COMPLETED</option>
                              <option value="cancelled">CANCELLED</option>
                            </select>
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              {order.customer?.email && (
                                <a
                                  href={getOrderConfirmationMailto(order)}
                                  className="px-2 py-1.5 bg-neutral-100 hover:bg-orange-50 hover:text-orange-700 text-neutral-700 rounded-lg font-bold text-xs inline-flex items-center gap-1 cursor-pointer transition-colors border border-neutral-200"
                                  title="Email Customer with Order Confirmation"
                                >
                                  <Mail className="w-3.5 h-3.5 text-orange-600" />
                                  <span className="hidden xl:inline">Email Customer</span>
                                </a>
                              )}
                              <button
                                onClick={() => setInspectingOrder(order)}
                                className="px-2.5 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 rounded-lg font-bold text-xs cursor-pointer transition-colors"
                              >
                                Inspect
                              </button>
                              <button
                                onClick={() => handleDeleteOrderClick(order)}
                                className="px-2 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg font-bold text-xs inline-flex items-center gap-1 cursor-pointer transition-colors border border-red-200"
                                title="Permanently Delete Order"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-red-600" />
                                <span className="hidden xl:inline">Delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-neutral-400">
                          No orders matching criteria.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* CUSTOMERS DATABASE TAB */}
        {/* ========================================================= */}
        {activeTab === 'customers' && (
          <CustomersView
            customers={customers}
            deletedCustomers={deletedCustomers}
            orders={orders}
            viewMode="all"
            formatPrice={formatPrice}
            onSelectOrder={(ord) => {
              setInspectingOrder(ord);
              setActiveTab('orders');
            }}
            onUpdateCustomerStatus={handleUpdateCustomerStatus}
            onDeleteCustomer={handleDeleteCustomerClick}
            onRecoverCustomer={handleRecoverDeletedCustomer}
            onShowNotification={showNotification}
          />
        )}

        {/* ========================================================= */}
        {/* PURCHASING CUSTOMER LEADS TAB */}
        {/* ========================================================= */}
        {activeTab === 'leads' && (
          <CustomersView
            customers={customers}
            deletedCustomers={deletedCustomers}
            orders={orders}
            viewMode="leads"
            formatPrice={formatPrice}
            onSelectOrder={(ord) => {
              setInspectingOrder(ord);
              setActiveTab('orders');
            }}
            onUpdateCustomerStatus={handleUpdateCustomerStatus}
            onDeleteCustomer={handleDeleteCustomerClick}
            onShowNotification={showNotification}
          />
        )}

        {/* ========================================================= */}
        {/* PAYMENT / BANK ACCOUNTS TAB */}
        {/* ========================================================= */}
        {activeTab === 'payments' && (
          <AdminBankAccountsView
            accounts={paymentAccounts}
            showNotification={showNotification}
          />
        )}

        {/* INVOICE IDENTITIES */}
        {activeTab === 'billing' && (
          <AdminBusinessBillingView settings={settings} showNotification={showNotification} />
        )}

        {/* CRM & ANALYTICS */}
        {activeTab === 'crm' && (
          <AdminCrmView customers={customers} orders={orders} formatPrice={formatPrice} />
        )}

        {/* QUOTATION REQUESTS */}
        {activeTab === 'quotations' && (
          <AdminQuotationHouseView formatPrice={formatPrice} showNotification={showNotification} />
        )}

        {/* CUSTOMER PURCHASE ORDERS, CALIBRATION, WARRANTY AND STOCK REQUESTS */}
        {activeTab === 'requests' && (
          <AdminCustomerRequestsView showNotification={showNotification} />
        )}

        {/* COMPANY VENDOR REGISTRATION APPLICATIONS */}
        {activeTab === 'vendors' && (
          <AdminVendorApplicationsView />
        )}

        {/* BUSINESS SUPPORT, SOURCING, BULK RFQ, REVIEWS AND CONSENTED CART LEADS */}
        {activeTab === 'growth' && (
          <AdminGrowthRequestsView showNotification={showNotification} formatPrice={formatPrice} />
        )}

        {/* ========================================================= */}
        {/* PRODUCTS TAB */}
        {/* ========================================================= */}
        {activeTab === 'products' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-neutral-900">Product Management</h2>
                <p className="text-xs text-neutral-500">Add, edit, or configure multi-variant product specifications</p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search title, SKU..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-white border border-neutral-300 rounded-lg focus:outline-hidden"
                  />
                </div>

                <select
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-neutral-300 rounded-lg"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <button
                  onClick={handleOpenNewProduct}
                  className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Product</span>
                </button>
              </div>
            </div>

            {/* Products Table */}
            <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 text-neutral-600 font-bold border-b border-neutral-200">
                    <tr>
                      <th className="py-3 px-4">Item</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">SKU</th>
                      <th className="py-3 px-4">Price</th>
                      <th className="py-3 px-4">Buying Cost</th>
                      <th className="py-3 px-4">Stock</th>
                      <th className="py-3 px-4">Variants</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {filteredProducts.length > 0 ? (
                      filteredProducts.map((product) => {
                        const hasVar = (product.variantDimensions?.length || 0) > 0 || (product.variants?.length || 0) > 0;
                        return (
                          <tr key={product.id} className="hover:bg-neutral-50/80">
                            <td className="py-3 px-4 flex items-center gap-3">
                              <img
                                src={
                                  product.images?.[0] ||
                                  'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=100&q=80'
                                }
                                alt={product.title}
                                className="w-10 h-10 rounded-lg object-cover bg-neutral-100 border border-neutral-200 shrink-0"
                              />
                              <div className="min-w-0">
                                <span className="font-bold text-neutral-900 block truncate max-w-xs">
                                  {product.title}
                                </span>
                                <span className="text-[10px] text-neutral-400 uppercase font-mono">
                                  {product.brand || 'Gauge House'}
                                </span>
                              </div>
                            </td>

                            <td className="py-3 px-4 font-medium text-neutral-700">{product.category}</td>

                            <td className="py-3 px-4 font-mono text-neutral-600">{product.sku}</td>

                            <td className="py-3 px-4 font-extrabold text-neutral-900">
                              {formatPrice(product.salePrice || product.price)}
                            </td>
                            <td className="py-3 px-4 font-semibold text-neutral-700">
                              {productCosts[product.id] !== undefined ? formatPrice(productCosts[product.id]) : <span className="text-neutral-400">Not set</span>}
                            </td>

                            <td className="py-3 px-4 font-semibold text-neutral-800">{product.stock}</td>

                            <td className="py-3 px-4">
                              {hasVar ? (
                                <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-bold">
                                  Multi-Variant
                                </span>
                              ) : (
                                <span className="text-neutral-400 text-[11px]">Single Unit</span>
                              )}
                            </td>

                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  product.published !== false
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-neutral-200 text-neutral-600'
                                }`}
                              >
                                {product.published !== false ? 'Published' : 'Draft'}
                              </span>
                            </td>

                            <td className="py-3 px-4 text-right space-x-2">
                              <button
                                onClick={() => handleEditProduct(product)}
                                className="p-1.5 hover:bg-neutral-100 rounded text-neutral-600 hover:text-neutral-900 cursor-pointer"
                                title="Edit"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => promptDeleteProduct(product)}
                                className="p-1.5 hover:bg-red-50 rounded text-neutral-400 hover:text-red-600 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-neutral-400">
                          No products found. Click "New Product" or use "Catalog Tools" to add items.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 4. CATEGORIES TAB */}
        {/* ========================================================= */}
        {activeTab === 'categories' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-extrabold text-neutral-900">Categories Management</h2>
                <p className="text-xs text-neutral-500">Configure catalog categories and their images</p>
              </div>
              <button
                onClick={handleOpenNewCategory}
                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add Category</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {categories.map((cat) => (
                <div key={cat.id} className="p-4 bg-white rounded-xl border border-neutral-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-sm text-neutral-900">{cat.name}</h3>
                      <span className="text-[10px] font-mono text-neutral-400 block">ID: {cat.id}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleEditCategory(cat)}
                        className="p-1.5 text-neutral-500 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg cursor-pointer"
                        title="Edit Category"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => promptDeleteCategory(cat)}
                        className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                        title="Delete Category"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-neutral-500 line-clamp-2">{cat.description || 'No description'}</p>

                  {cat.imageUrl && (
                    <div className="w-full h-24 rounded-lg overflow-hidden bg-neutral-100 border border-neutral-200">
                      <img
                        src={cat.imageUrl}
                        alt={cat.name}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  )}

                  <div className="pt-2 border-t border-neutral-100 flex items-center justify-between text-[11px] text-neutral-400 font-mono">
                    <span>Slug: /{cat.slug}</span>
                    <span>Order: #{cat.displayOrder ?? 0}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 5. HERO BANNERS TAB */}
        {/* ========================================================= */}
        {activeTab === 'banners' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-extrabold text-neutral-900">Homepage Hero Banners</h2>
                <p className="text-xs text-neutral-500">Control hero showcase titles, slogans, images, and CTA buttons</p>
              </div>
              <button
                onClick={handleOpenNewBanner}
                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add Banner</span>
              </button>
            </div>

            <div className="space-y-4">
              {banners.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-neutral-300 p-12 text-center space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto">
                    <Sliders className="w-6 h-6" />
                  </div>
                  <h4 className="font-bold text-neutral-800 text-sm">No Hero Banners Published</h4>
                  <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                    The customer homepage is currently displaying the default Gauge House showroom view. Click "Add Banner" to upload and publish custom hero banners.
                  </p>
                  <button
                    onClick={handleOpenNewBanner}
                    className="mt-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Hero Banner</span>
                  </button>
                </div>
              ) : (
                banners.map((ban) => (
                  <div
                    key={ban.id}
                    className="p-4 bg-white rounded-xl border border-neutral-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4">
                      <img
                        src={ban.imageUrl || ban.image || 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=200&q=80'}
                        alt={ban.title}
                        className="w-24 h-16 rounded-lg object-cover bg-neutral-100 border border-neutral-200 shrink-0"
                        referrerPolicy="no-referrer"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm text-neutral-900">{ban.title}</h4>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-neutral-100 text-neutral-600 border border-neutral-200">
                            Doc ID: {ban.id}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-500 line-clamp-1 mt-0.5">{ban.subtitle}</p>
                        <span className="text-[11px] text-orange-600 font-semibold mt-1 inline-block">
                          CTA: {ban.ctaText || ban.buttonText || 'Explore Full Catalog'} → {ban.targetUrl || ban.destination || '/catalog'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleEditBanner(ban)}
                        className="px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => promptDeleteBanner(ban)}
                        className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                        title="Delete Hero Banner"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 6. STORE SETTINGS TAB */}
        {/* ========================================================= */}
        {activeTab === 'settings' && (
          <div className="max-w-3xl space-y-6">
            <div>
              <h2 className="text-xl font-extrabold text-neutral-900">Store Settings & Business Identity</h2>
              <p className="text-xs text-neutral-500">Contact information, Lahore showroom address, shipping fee rules</p>
            </div>

            {settingsSavedMessage && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Store settings updated successfully!</span>
              </div>
            )}

            <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-neutral-200 p-6 space-y-4 shadow-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">Store Name</label>
                  <input
                    type="text"
                    value={settingsForm.storeName}
                    onChange={(e) => setSettingsForm({ ...settingsForm, storeName: e.target.value })}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">Tagline</label>
                  <input
                    type="text"
                    value={settingsForm.tagline}
                    onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-neutral-700 mb-1">Showroom Address</label>
                  <input
                    type="text"
                    value={settingsForm.address}
                    onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">Primary WhatsApp Number</label>
                  <input
                    type="text"
                    value={settingsForm.whatsappNumber || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value })}
                    placeholder="923354499186"
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">Currency Symbol</label>
                  <input
                    type="text"
                    value={settingsForm.currencySymbol}
                    onChange={(e) => setSettingsForm({ ...settingsForm, currencySymbol: e.target.value })}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-lg"
                  />
                </div>

                {/* Delivery Configuration */}
                <div className="sm:col-span-2 pt-4 border-t border-neutral-200">
                  <h4 className="text-sm font-bold text-neutral-900 flex items-center gap-2 mb-1">
                    <Truck className="w-4 h-4 text-orange-600" />
                    <span>Weight-Based Delivery &amp; Cargo Rates</span>
                  </h4>
                  <p className="text-xs text-neutral-500 mb-4">
                    Set up customer delivery services, weight-based rates (PKR/KG), and estimated delivery transit times.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* A. Door-to-Door / Courier Delivery */}
                    <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/70 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-900 uppercase tracking-wider flex items-center gap-1.5">
                          Door-to-Door Delivery
                        </span>
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={settingsForm.doorToDoorEnabled !== false}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, doorToDoorEnabled: e.target.checked })
                            }
                            className="rounded border-neutral-300 text-orange-600 focus:ring-orange-500 w-4 h-4"
                          />
                          <span className="text-xs font-semibold text-neutral-700">
                            {settingsForm.doorToDoorEnabled !== false ? 'Active' : 'Disabled'}
                          </span>
                        </label>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-neutral-600 mb-1">Courier / Service Name</label>
                        <input
                          type="text"
                          value={settingsForm.doorToDoorName || ''}
                          onChange={(e) => setSettingsForm({ ...settingsForm, doorToDoorName: e.target.value })}
                          placeholder="e.g. TCS, Leopards, DHL"
                          className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-lg"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-neutral-600 mb-1">Rate per KG (PKR)</label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={settingsForm.doorToDoorRatePerKg ?? 650}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, doorToDoorRatePerKg: Number(e.target.value) })
                            }
                            placeholder="650"
                            className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-lg font-semibold"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-neutral-600 mb-1">Delivery Time</label>
                          <input
                            type="text"
                            value={settingsForm.doorToDoorDeliveryTime || ''}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, doorToDoorDeliveryTime: e.target.value })
                            }
                            placeholder="2–3 Days"
                            className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-lg"
                          />
                        </div>
                      </div>
                    </div>

                    {/* B. Local Cargo Delivery */}
                    <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/70 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-900 uppercase tracking-wider flex items-center gap-1.5">
                          Local Cargo Delivery
                        </span>
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={settingsForm.localCargoEnabled !== false}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, localCargoEnabled: e.target.checked })
                            }
                            className="rounded border-neutral-300 text-orange-600 focus:ring-orange-500 w-4 h-4"
                          />
                          <span className="text-xs font-semibold text-neutral-700">
                            {settingsForm.localCargoEnabled !== false ? 'Active' : 'Disabled'}
                          </span>
                        </label>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-neutral-600 mb-1">Local Cargo Name</label>
                        <input
                          type="text"
                          value={settingsForm.localCargoName || ''}
                          onChange={(e) => setSettingsForm({ ...settingsForm, localCargoName: e.target.value })}
                          placeholder="e.g. Local Cargo, Daewoo Cargo"
                          className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-lg"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-neutral-600 mb-1">Rate per KG (PKR)</label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={settingsForm.localCargoRatePerKg ?? 300}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, localCargoRatePerKg: Number(e.target.value) })
                            }
                            placeholder="300"
                            className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-lg font-semibold"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-neutral-600 mb-1">Delivery Time</label>
                          <input
                            type="text"
                            value={settingsForm.localCargoDeliveryTime || ''}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, localCargoDeliveryTime: e.target.value })
                            }
                            placeholder="2–5 Days"
                            className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-lg"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-neutral-200 flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Store Settings</span>
                </button>
              </div>
            </form>

            {/* Administrator Security & Password Management Card */}
            <div className="bg-white rounded-2xl border border-neutral-200 p-6 space-y-5 shadow-xs">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-base font-bold text-neutral-900 flex items-center gap-2">
                    <Shield className="w-5 h-5 text-orange-600" />
                    <span>Administrator Security & Credentials</span>
                  </h3>
                  <p className="text-xs text-neutral-500 mt-1">
                    Update the root administrative password for <strong>{user?.email}</strong>. The old password will be invalidated immediately across all sessions.
                  </p>
                </div>
                <span className="px-2.5 py-1 bg-neutral-100 border border-neutral-200 text-neutral-700 rounded-full text-[11px] font-bold">
                  Root Role: Admin
                </span>
              </div>

              {passwordChangeSuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{passwordChangeSuccess}</span>
                </div>
              )}

              {passwordChangeError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{passwordChangeError}</span>
                </div>
              )}

              <form onSubmit={handleUpdateAdminPassword} className="space-y-4 pt-1">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                    Current Admin Password
                  </label>
                  <div className="relative max-w-md">
                    <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showCurrentPassword ? 'text' : 'password'}
                      required
                      value={currentAdminPassword}
                      onChange={(e) => setCurrentAdminPassword(e.target.value)}
                      placeholder="Enter current password"
                      className="w-full pl-9 pr-10 py-2.5 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-orange-500 focus:border-orange-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 cursor-pointer"
                      tabIndex={-1}
                    >
                      {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                      New Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={newAdminPassword}
                        onChange={(e) => setNewAdminPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full pl-9 pr-10 py-2.5 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-orange-500 focus:border-orange-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 cursor-pointer"
                        tabIndex={-1}
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                      Confirm New Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={confirmAdminPassword}
                        onChange={(e) => setConfirmAdminPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full pl-9 pr-10 py-2.5 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-orange-500 focus:border-orange-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 cursor-pointer"
                        tabIndex={-1}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={passwordChangeLoading}
                    className="px-5 py-2.5 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs transition-colors"
                  >
                    {passwordChangeLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>{passwordChangeLoading ? 'Updating Credentials...' : 'Update Admin Password'}</span>
                  </button>
                  <p className="text-[11px] text-neutral-500">
                    Never share your administrative credentials with unauthorized personnel.
                  </p>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 7. CATALOG TOOLS TAB */}
        {/* ========================================================= */}
        {activeTab === 'tools' && (
          <div className="max-w-2xl space-y-6">
            <div>
              <h2 className="text-xl font-extrabold text-neutral-900">Catalog Seeding & Maintenance Tools</h2>
              <p className="text-xs text-neutral-500">
                Manage initial store setup, categories, and test datasets.
              </p>
            </div>

            {toolsMessage && (
              <div className="p-4 rounded-xl bg-orange-50 border border-orange-200 text-orange-900 text-xs font-bold">
                {toolsMessage}
              </div>
            )}

            <div className="space-y-4">
              {/* Tool 1 */}
              <div className="p-5 bg-white rounded-2xl border border-neutral-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
                <div>
                  <h3 className="font-bold text-sm text-neutral-900">Initialize Official Categories</h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Seeds the 8 official Gauge House categories (Pressure Gauges, Temperature Gauges, Transmitters, WIKA, etc.).
                  </p>
                </div>
                <button
                  onClick={handleSeedCategories}
                  className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  Seed Categories
                </button>
              </div>

              {/* Tool 2 */}
              <div className="p-5 bg-white rounded-2xl border border-neutral-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
                <div>
                  <h3 className="font-bold text-sm text-neutral-900">Seed Multi-Variant Sample Products</h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Populates realistic industrial pressure gauges with Dial Size & Pressure Range variant dimensions for live verification.
                  </p>
                </div>
                <button
                  onClick={handleSeedProducts}
                  className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  Seed Demo Products
                </button>
              </div>

              {/* Tool 3 */}
              <div className="p-5 bg-white rounded-2xl border border-red-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
                <div>
                  <h3 className="font-bold text-sm text-red-900">Clear Sample Products</h3>
                  <p className="text-xs text-red-700/80 mt-0.5">
                    Wipes all sample products to keep the production catalog 100% clean for real customer data.
                  </p>
                </div>
                <button
                  onClick={handleClearProducts}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  Clear All Products
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Admin Product Modal */}
      <AdminProductModal
        isOpen={productModalOpen}
        product={editingProduct}
        buyingCost={editingProduct ? (productCosts[editingProduct.id] ?? 0) : 0}
        categories={categories}
        onClose={() => setProductModalOpen(false)}
        onSave={handleSaveProduct}
      />

      {/* Category Modal */}
      {categoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-neutral-900">
              {editingCategory ? 'Edit Category' : 'Add New Category'}
            </h3>
            <form onSubmit={handleSaveCategory} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">Category Name</label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-neutral-50 border border-neutral-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">Slug</label>
                <input
                  type="text"
                  value={catSlug}
                  onChange={(e) => setCatSlug(e.target.value)}
                  placeholder="auto-generated"
                  className="w-full px-3 py-2 text-xs bg-neutral-50 border border-neutral-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <SingleImageUploader
                  label="Category Cover Picture"
                  sublabel="Select from device gallery or drop photo"
                  folder="categories"
                  itemId={editingCategory?.id || catSlug || 'new_category'}
                  value={catImage}
                  onChange={setCatImage}
                  aspectRatio="video"
                  onUploadingChange={setIsUploadingCategory}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-neutral-50 border border-neutral-300 rounded-lg"
                />
              </div>

              {categoryError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{categoryError}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSavingCategory || isUploadingCategory}
                  onClick={() => setCategoryModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-neutral-600 font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCategory || isUploadingCategory}
                  className="px-4 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-xs"
                >
                  {(isSavingCategory || isUploadingCategory) && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isUploadingCategory
                      ? 'Uploading Image...'
                      : isSavingCategory
                      ? 'Saving Category...'
                      : 'Save Category'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Banner Modal */}
      {bannerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-neutral-900">
              {editingBanner ? 'Edit Banner' : 'Add Hero Banner'}
            </h3>
            <form onSubmit={handleSaveBanner} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">Headline Title</label>
                <input
                  type="text"
                  required
                  value={banTitle}
                  onChange={(e) => setBanTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-neutral-50 border border-neutral-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">Subtitle</label>
                <textarea
                  rows={2}
                  value={banSubtitle}
                  onChange={(e) => setBanSubtitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-neutral-50 border border-neutral-300 rounded-lg"
                />
              </div>
              <div>
                <SingleImageUploader
                  label="Hero Banner Picture"
                  sublabel="Upload wide hero banner for the homepage (JPG, PNG, WEBP up to 10MB)"
                  folder="banners"
                  itemId={editingBanner?.id || 'new_banner'}
                  value={banImage}
                  onChange={(url) => {
                    setBanImage(url);
                    setBannerError(null);
                  }}
                  aspectRatio="banner"
                  onUploadingChange={setIsUploadingBanner}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">CTA Text</label>
                  <input
                    type="text"
                    value={banCta}
                    onChange={(e) => setBanCta(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-neutral-50 border border-neutral-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">Target Link</label>
                  <input
                    type="text"
                    value={banLink}
                    onChange={(e) => setBanLink(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-neutral-50 border border-neutral-300 rounded-lg"
                  />
                </div>
              </div>

              {bannerError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{bannerError}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSavingBanner || isUploadingBanner}
                  onClick={() => setBannerModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-neutral-600 font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingBanner || isUploadingBanner}
                  className="px-4 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-xs"
                >
                  {(isSavingBanner || isUploadingBanner) && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isUploadingBanner
                      ? 'Uploading Banner...'
                      : isSavingBanner
                      ? 'Saving Banner...'
                      : 'Save Banner'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Order Modal */}
      {inspectingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/70 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-white rounded-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <div>
                <span className="font-mono font-bold text-lg text-neutral-900 block">
                  {inspectingOrder.orderNumber}
                </span>
                <span className="text-xs text-neutral-500">
                  {new Date(inspectingOrder.createdAt).toLocaleString()}
                </span>
              </div>
              <button
                onClick={() => setInspectingOrder(null)}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700"
              >
                ✕
              </button>
            </div>

            {/* Customer Information (Section 9 Email Visibility & Account Link) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-neutral-50 p-4 rounded-xl border border-neutral-200">
              <div className="space-y-1.5">
                <p>
                  <strong>Customer:</strong> {inspectingOrder.customer.fullName}
                </p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <strong>Email:</strong>{' '}
                  <a
                    href={getOrderConfirmationMailto(inspectingOrder)}
                    className="font-mono text-orange-600 hover:text-orange-700 hover:underline font-semibold select-all inline-flex items-center gap-1"
                    title="Send Order Confirmation Email"
                  >
                    <Mail className="w-3.5 h-3.5 text-orange-500" />
                    <span>{inspectingOrder.customer.email}</span>
                  </a>
                  <a
                    href={getOrderConfirmationMailto(inspectingOrder)}
                    className="px-2 py-0.5 rounded bg-orange-100 hover:bg-orange-200 text-orange-800 font-bold text-[10px] inline-flex items-center gap-1 transition-colors ml-1"
                    title="Open email composer with pre-filled Order Confirmation"
                  >
                    <Mail className="w-3 h-3" />
                    <span>Email Customer</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(inspectingOrder.customer.email);
                      showNotification('success', `Copied customer email: ${inspectingOrder.customer.email}`);
                    }}
                    className="p-1 rounded text-neutral-400 hover:text-orange-600 hover:bg-neutral-200 transition-colors"
                    title="Copy Email"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <strong>Phone:</strong>{' '}
                  <span className="font-mono text-neutral-900 font-semibold select-all">
                    {inspectingOrder.customer.phone}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(inspectingOrder.customer.phone);
                      showNotification('success', `Copied customer phone: ${inspectingOrder.customer.phone}`);
                    }}
                    className="p-1 rounded text-neutral-400 hover:text-orange-600 hover:bg-neutral-200 transition-colors"
                    title="Copy Phone"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <a
                    href={`https://wa.me/${inspectingOrder.customer.phone.replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-bold text-emerald-700 hover:underline inline-flex items-center gap-1"
                  >
                    WhatsApp Chat ↗
                  </a>
                </div>
                {inspectingOrder.customer.companyName && (
                  <p>
                    <strong>Company:</strong> {inspectingOrder.customer.companyName}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <p>
                  <strong>City:</strong> {inspectingOrder.customer.city}
                </p>
                <p>
                  <strong>Delivery Address:</strong> {inspectingOrder.customer.address}
                </p>
                <div>
                  <strong>Customer Account:</strong>{' '}
                  {inspectingOrder.customerUid || inspectingOrder.customer.userId ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      Registered Customer Account ({inspectingOrder.customerUid || inspectingOrder.customer.userId})
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-neutral-200 text-neutral-700 text-[10px] font-semibold">
                      Guest Checkout
                    </span>
                  )}
                </div>
                {inspectingOrder.notes && (
                  <p>
                    <strong>Order Notes:</strong> {inspectingOrder.notes}
                  </p>
                )}
              </div>
            </div>

            {/* GST and glycerine courier calculation summary */}
            <div className="rounded-xl border border-cyan-200 bg-cyan-50/60 p-4 space-y-2 text-xs">
              <h4 className="font-extrabold uppercase tracking-wider text-cyan-950">GST &amp; Courier Billing Selections</h4>
              <div className="flex justify-between gap-3"><span className="text-neutral-600">GST selection</span><strong className="text-neutral-900">{inspectingOrder.gstIncluded ? '18% · ' + formatPrice(inspectingOrder.gstAmount || 0) : 'Without GST'}</strong></div>
              {inspectingOrder.glycerineRequired !== undefined && inspectingOrder.glycerineRequired !== null && (
                <div className="flex justify-between gap-3"><span className="text-neutral-600">Gauge glycerine filling</span><strong className="text-neutral-900">{inspectingOrder.glycerineRequired ? 'With glycerine' : 'Without glycerine'}</strong></div>
              )}
              <div className="flex justify-between gap-3"><span className="text-neutral-600">Physical consignment weight</span><strong className="font-mono text-neutral-900">{Number(inspectingOrder.totalWeightKg || 0).toFixed(2)} KG</strong></div>
              <div className="flex justify-between gap-3"><span className="text-neutral-600">Courier billable weight</span><strong className="font-mono text-neutral-900">{Number(inspectingOrder.billableWeightKg ?? inspectingOrder.totalWeightKg ?? 0).toFixed(2)} KG</strong></div>
              {Number(inspectingOrder.glycerineShippingDiscountKg || 0) > 0 && (
                <div className="flex justify-between gap-3 text-cyan-900"><span>Eligible no-glycerine weight concession</span><strong className="font-mono">{Number(inspectingOrder.glycerineShippingDiscountKg).toFixed(2)} KG</strong></div>
              )}
              <p className="text-[10px] leading-relaxed text-cyan-900">Product prices remain unchanged. The shipping concession applies only to eligible 2.5-inch gauges and 4-inch All SS / SS Brass gauges when door-to-door delivery is selected; Magnehelic is excluded.</p>
            </div>

            {/* GST and glycerine courier calculation summary */}
            <div className="rounded-xl border border-cyan-200 bg-cyan-50/60 p-4 space-y-2 text-xs">
              <h4 className="font-extrabold uppercase tracking-wider text-cyan-950">GST &amp; Courier Billing Selections</h4>
              <div className="flex justify-between gap-3"><span className="text-neutral-600">GST selection</span><strong className="text-neutral-900">{inspectingOrder.gstIncluded ? '18% · ' + formatPrice(inspectingOrder.gstAmount || 0) : 'Without GST'}</strong></div>
              {inspectingOrder.glycerineRequired !== undefined && inspectingOrder.glycerineRequired !== null && (
                <div className="flex justify-between gap-3"><span className="text-neutral-600">Gauge glycerine filling</span><strong className="text-neutral-900">{inspectingOrder.glycerineRequired ? 'With glycerine' : 'Without glycerine'}</strong></div>
              )}
              <div className="flex justify-between gap-3"><span className="text-neutral-600">Physical consignment weight</span><strong className="font-mono text-neutral-900">{Number(inspectingOrder.totalWeightKg || 0).toFixed(2)} KG</strong></div>
              <div className="flex justify-between gap-3"><span className="text-neutral-600">Courier billable weight</span><strong className="font-mono text-neutral-900">{Number(inspectingOrder.billableWeightKg ?? inspectingOrder.totalWeightKg ?? 0).toFixed(2)} KG</strong></div>
              {Number(inspectingOrder.glycerineShippingDiscountKg || 0) > 0 && (
                <div className="flex justify-between gap-3 text-cyan-900"><span>Eligible no-glycerine weight concession</span><strong className="font-mono">{Number(inspectingOrder.glycerineShippingDiscountKg).toFixed(2)} KG</strong></div>
              )}
              <p className="text-[10px] leading-relaxed text-cyan-900">Product prices remain unchanged. The shipping concession applies only to eligible 2.5-inch gauges and 4-inch All SS / SS Brass gauges when door-to-door delivery is selected; Magnehelic is excluded.</p>
            </div>

            {/* Payment Verification & Bank Audit Section */}
            <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-orange-600" />
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-800">
                    Payment Method &amp; Verification Audit
                  </h4>
                </div>
                <div>
                  {inspectingOrder.paymentMethod === 'bank_transfer' ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-100 text-orange-800 border border-orange-200">
                      Advance Bank Transfer
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-100 text-orange-800 border border-orange-200">
                      Advance Bank Transfer
                    </span>
                  )}
                </div>
              </div>

              {inspectingOrder.paymentMethod === 'bank_transfer' ? (
                <div className="space-y-3 pt-2 border-t border-neutral-200 text-xs">
                  {/* Unique Payment Reference & Selected Bank */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-3 rounded-lg border border-neutral-200">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-neutral-500 block">
                        Unique Order Payment Reference
                      </span>
                      {inspectingOrder.paymentReference ? (
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono font-extrabold text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded text-xs select-all">
                            {inspectingOrder.paymentReference}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(inspectingOrder.paymentReference!);
                              showNotification('success', `Copied payment reference: ${inspectingOrder.paymentReference}`);
                            }}
                            className="p-1 text-neutral-400 hover:text-orange-600 rounded cursor-pointer"
                            title="Copy payment reference"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-neutral-400 italic">No payment reference saved</span>
                      )}
                    </div>

                    <div>
                      <span className="text-[10px] uppercase font-bold text-neutral-500 block">
                        Target Bank Account
                      </span>
                      <p className="font-bold text-neutral-800 mt-0.5">
                        {inspectingOrder.selectedBankName || inspectingOrder.selectedBankAccountId || 'Default Bank Account'}
                      </p>
                    </div>
                  </div>
                  {(inspectingOrder.gstIncluded || inspectingOrder.paymentChannel === 'cheque_deposit') && (
                    <div className="grid grid-cols-1 gap-2 rounded-lg border border-neutral-200 bg-white p-3 sm:grid-cols-2">
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-neutral-500">GST Payment Method</span>
                        <p className="mt-1 font-extrabold text-neutral-900">{inspectingOrder.paymentChannel === 'cheque_deposit' ? 'Cheque Deposit' : 'Online Payment'}</p>
                      </div>
                      {inspectingOrder.paymentChannel === 'cheque_deposit' && (
                        <div>
                          <span className="block text-[10px] font-bold uppercase text-neutral-500">Cheque Number</span>
                          <p className="mt-1 font-mono font-extrabold text-orange-800">{inspectingOrder.chequeNumber || 'Not provided'}</p>
                        </div>
                      )}
                    </div>
                  )}
                  {inspectingOrder.transactionId && (
                    <p className="text-[11px] text-neutral-600">Actual bank TID (optional): <span className="font-mono font-bold text-neutral-900">{inspectingOrder.transactionId}</span></p>
                  )}
                  {inspectingOrder.paymentNotes && (
                    <div className="rounded-lg border border-cyan-200 bg-cyan-50 p-3 text-xs text-cyan-950">
                      <strong className="block text-[10px] uppercase tracking-wider">Customer payment notification</strong>
                      <p className="mt-1 leading-relaxed">{inspectingOrder.paymentNotes}</p>
                    </div>
                  )}

                  {/* Amount Check: Order Total vs Paid Amount */}
                  <div className="bg-white p-3 rounded-lg border border-neutral-200 space-y-2">
                    <span className="text-[10px] uppercase font-bold text-neutral-500 block">
                      Amount Check Audit (Grand Total vs Submitted Payment)
                    </span>
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-neutral-600">Order Grand Total:</span>
                      <span className="font-extrabold text-neutral-900 text-sm">
                        {formatPrice(inspectingOrder.total)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-neutral-600">Customer Reported Paid Amount:</span>
                      <span className="font-extrabold text-neutral-900 text-sm">
                        {typeof inspectingOrder.paidAmount === 'number'
                          ? formatPrice(inspectingOrder.paidAmount)
                          : 'Not reported'}
                      </span>
                    </div>

                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-950">
                      <strong>Bank statement check required:</strong> A customer click, transaction ID, or uploaded screenshot is not proof that funds reached Gauge House. Confirm the actual credit, beneficiary, amount, and transaction reference in the bank account before selecting Verify Payment.
                    </div>

                    {/* Mismatch Alert or Match Confirmation */}
                    {typeof inspectingOrder.paidAmount === 'number' && inspectingOrder.paidAmount > 0 ? (
                      Math.abs(inspectingOrder.paidAmount - inspectingOrder.total) > 0.01 ? (
                        <div className="p-2.5 rounded-lg bg-red-50 border border-red-300 text-red-900 flex items-start gap-2 text-xs font-medium">
                          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                          <div>
                            <strong className="block text-red-950 font-bold">
                              AMOUNT MISMATCH DETECTED
                            </strong>
                            <span>
                              Order Grand Total is {formatPrice(inspectingOrder.total)}, but customer submitted {formatPrice(inspectingOrder.paidAmount)}. Discrepancy: {formatPrice(Math.abs(inspectingOrder.total - inspectingOrder.paidAmount))}.
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 flex items-center gap-2 text-xs font-semibold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Customer-reported amount matches the order total. Bank credit still needs manual confirmation.</span>
                        </div>
                      )
                    ) : null}
                  </div>

                  {/* Payment Proof Receipt Screenshot */}
                  {inspectingOrder.paymentProofUrl && (
                    <div className="bg-white p-3 rounded-lg border border-neutral-200 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={inspectingOrder.paymentProofUrl}
                          alt="Proof preview"
                          className="w-14 h-14 object-cover rounded-lg border border-neutral-200 cursor-pointer hover:opacity-90"
                          onClick={() => setPaymentProofModalUrl(inspectingOrder.paymentProofUrl!)}
                        />
                        <div>
                          <p className="font-bold text-neutral-900">Payment Proof Screenshot</p>
                          <p className="text-[11px] text-neutral-500">
                            Uploaded {inspectingOrder.paymentSubmittedAt ? new Date(inspectingOrder.paymentSubmittedAt).toLocaleString() : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPaymentProofModalUrl(inspectingOrder.paymentProofUrl!)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Full Screen</span>
                      </button>
                    </div>
                  )}

                  {/* Current Verification Status and Rejection Reason if any */}
                  <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
                    <div className="text-xs">
                      <span className="font-bold text-neutral-700 mr-2">Payment Verification Status:</span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                          inspectingOrder.paymentStatus === 'verified'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : inspectingOrder.paymentStatus === 'pending_verification'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300 animate-pulse'
                            : inspectingOrder.paymentStatus === 'rejected'
                            ? 'bg-red-100 text-red-800 border border-red-300'
                            : 'bg-neutral-200 text-neutral-700'
                        }`}
                      >
                        {inspectingOrder.paymentStatus || 'payment_pending'}
                      </span>
                      {inspectingOrder.verifiedBy && (
                        <span className="text-[11px] text-neutral-500 ml-2">
                          (by {inspectingOrder.verifiedBy} on {inspectingOrder.verifiedAt ? new Date(inspectingOrder.verifiedAt).toLocaleDateString() : ''})
                        </span>
                      )}
                      {inspectingOrder.rejectionReason && (
                        <p className="text-[11px] text-red-600 mt-1 font-medium">
                          <strong>Rejection Note:</strong> {inspectingOrder.rejectionReason}
                        </p>
                      )}
                    </div>

                    {/* ACTION BUTTONS: VERIFY OR REJECT */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleVerifyPayment(inspectingOrder)}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve after Bank Check</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenRejectModal(inspectingOrder)}
                        className="px-3.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject Payment</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-neutral-600 pt-1 border-t border-neutral-200">
                  Advance Bank Transfer order awaiting customer payment slip or verification.
                </div>
              )}
            </div>

            {/* Delivery & Cargo Audit Section */}
            <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-orange-600" />
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-800">
                    Delivery &amp; Cargo Details
                  </h4>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-neutral-200 text-neutral-800">
                  {inspectingOrder.deliveryMethod === 'self_pickup' || inspectingOrder.deliveryMethod === 'Self Pickup' || inspectingOrder.deliveryServiceName === 'Self Pickup'
                    ? 'Self Pickup'
                    : inspectingOrder.deliveryMethod === 'local_cargo'
                    ? 'Local Cargo Delivery'
                    : 'Door-to-Door Delivery'}
                </span>
              </div>

              {(inspectingOrder.deliveryMethod === 'self_pickup' || inspectingOrder.deliveryMethod === 'Self Pickup' || inspectingOrder.deliveryServiceName === 'Self Pickup') && (
                <div className="p-2.5 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-900 font-medium">
                  <strong>Self Pickup from Gauge House:</strong> Customer will personally collect the parcel from Gauge House 2 days after payment confirmation. No delivery or waiting charges apply.
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-white p-3 rounded-lg border border-neutral-200 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-neutral-500 block">Carrier / Service</span>
                  <span className="font-bold text-neutral-900">
                    {inspectingOrder.deliveryServiceName || ((inspectingOrder.deliveryMethod === 'self_pickup' || inspectingOrder.deliveryMethod === 'Self Pickup') ? 'Self Pickup' : inspectingOrder.deliveryMethod === 'local_cargo' ? 'Local Cargo' : 'TCS')}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-neutral-500 block">Total Weight</span>
                  <span className="font-mono font-bold text-neutral-900">
                    {typeof inspectingOrder.totalWeightKg === 'number' && inspectingOrder.totalWeightKg > 0
                      ? `${inspectingOrder.totalWeightKg.toFixed(2)} KG`
                      : '0.00 KG'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-neutral-500 block">Applied Rate</span>
                  <span className="font-semibold text-neutral-800">
                    {(inspectingOrder.deliveryMethod === 'self_pickup' || inspectingOrder.deliveryMethod === 'Self Pickup' || inspectingOrder.deliveryServiceName === 'Self Pickup')
                      ? 'Rs. 0 (Self Pickup)'
                      : typeof inspectingOrder.deliveryRatePerKg === 'number' && inspectingOrder.deliveryRatePerKg > 0
                      ? `${formatPrice(inspectingOrder.deliveryRatePerKg)} / KG`
                      : 'Fixed / Legacy'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-neutral-500 block">Transit Time</span>
                  <span className="font-semibold text-neutral-800">
                    {inspectingOrder.deliveryTime || ((inspectingOrder.deliveryMethod === 'self_pickup' || inspectingOrder.deliveryMethod === 'Self Pickup') ? 'Ready in 2 days after payment confirmation' : inspectingOrder.deliveryMethod === 'local_cargo' ? '2–5 Days' : '2–3 Days')}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-neutral-500 block">Shipping Amount</span>
                  <span className="font-bold text-orange-600">
                    {(inspectingOrder.deliveryMethod === 'self_pickup' || inspectingOrder.deliveryMethod === 'Self Pickup' || inspectingOrder.deliveryServiceName === 'Self Pickup')
                      ? 'Rs. 0 (No Charges)'
                      : formatPrice(inspectingOrder.shipping)}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 grid gap-2 rounded-xl border border-neutral-200 bg-white p-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <label className="text-xs font-bold text-neutral-700">
                Courier / Cargo Tracking Reference
                <input
                  value={trackingNumberDraft}
                  onChange={(event) => setTrackingNumberDraft(event.target.value)}
                  maxLength={120}
                  placeholder="Enter TCS / courier tracking number"
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-xs font-normal"
                />
              </label>
              <button type="button" onClick={handleSaveTrackingNumber} disabled={trackingSaving} className="rounded-lg bg-neutral-900 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">
                {trackingSaving ? 'Saving…' : 'Save Tracking Reference'}
              </button>
              <p className="text-[10px] text-neutral-500 sm:col-span-2">The tracking reference appears in the customer's Industrial Procurement Hub. Carrier scan events are not synchronized automatically.</p>
            </div>

            {/* Items with Variants */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">
                Order Items & Variant Specifications
              </h4>
              <div className="space-y-2">
                {inspectingOrder.items.map((it) => (
                  <div key={it.id} className="p-3 bg-neutral-50 rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-neutral-900">{it.productTitle}</p>
                      {it.selectedVariant?.attributes && (
                        <p className="text-[11px] text-orange-700">
                          {Object.entries(it.selectedVariant.attributes).map(([k, v]) => `${k}: ${v}`).join(' | ')}
                        </p>
                      )}
                      <p className="text-[10px] text-neutral-400 font-mono">SKU: {it.sku}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-neutral-900">{formatPrice(it.subtotal)}</p>
                      <p className="text-[11px] text-neutral-500">{it.quantity} × {formatPrice(it.unitPrice)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Status Update & Total */}
            <div className="pt-3 border-t border-neutral-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold">Status:</span>
                <select
                  value={inspectingOrder.status}
                  onChange={async (e) => {
                    const newSt = e.target.value as any;
                    await handleUpdateOrderStatus(inspectingOrder.id, newSt);
                    setInspectingOrder({ ...inspectingOrder, status: newSt });
                  }}
                  className="px-2 py-1 bg-neutral-50 border border-neutral-300 rounded font-bold text-xs"
                >
                  <option value="new">NEW</option>
                  <option value="confirmed">CONFIRMED</option>
                  <option value="processing">PROCESSING</option>
                  <option value="shipped">SHIPPED</option>
                  <option value="completed">COMPLETED</option>
                  <option value="cancelled">CANCELLED</option>
                </select>
              </div>

              <div className="text-right">
                <div className="text-[11px] text-neutral-500 space-y-0.5 mb-1">
                  <div>Subtotal: <span className="font-semibold text-neutral-800">{formatPrice(inspectingOrder.subtotal)}</span></div>
                  <div>Delivery / Cargo: <span className="font-semibold text-neutral-800">{formatPrice(inspectingOrder.shipping)}</span></div>
                </div>
                <div>
                  <span className="text-xs text-neutral-500 mr-2">Grand Total:</span>
                  <span className="font-extrabold text-orange-600 text-lg">
                    {formatPrice(inspectingOrder.total)}
                  </span>
                </div>
              </div>
            </div>

            {/* Inspect Order Action Bar */}
            <div className="pt-3 border-t border-neutral-200 flex items-center justify-between flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleDeleteOrderClick(inspectingOrder)}
                className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs inline-flex items-center gap-1.5 transition-colors border border-red-200 cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-red-600" />
                <span>Delete Order</span>
              </button>

              <div className="flex items-center gap-2">
                {inspectingOrder.customer.email && (
                  <a
                    href={getOrderConfirmationMailto(inspectingOrder)}
                    className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors shadow-xs"
                    title="Open email composer with pre-filled Order Confirmation"
                  >
                    <Mail className="w-4 h-4" />
                    <span>Email Customer (Confirmation)</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setInspectingOrder(null)}
                  className="px-4 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold text-xs cursor-pointer transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* PAYMENT REJECTION MODAL */}
      {/* ========================================================= */}
      {rejectModal.open && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-neutral-950/75 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-neutral-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-extrabold text-base text-neutral-900">
                  Reject Advance Payment Proof
                </h3>
                <p className="text-xs text-neutral-500 leading-relaxed">
                  Order: <strong className="text-neutral-800 font-mono">{rejectModal.orderNumber}</strong>. The customer will be informed of this reason and allowed to submit another payment notification and any available bank transfer details.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-neutral-700">
                Rejection Reason (Visible to Customer)
              </label>
              <textarea
                value={rejectModal.reason}
                onChange={(e) => setRejectModal({ ...rejectModal, reason: e.target.value })}
                rows={3}
                placeholder="E.g. Transaction ID not found in bank statement, amount is short, or receipt is invalid."
                className="w-full px-3 py-2 text-xs bg-neutral-50 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-red-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={rejectModal.isSubmitting}
                onClick={() => setRejectModal({ ...rejectModal, open: false })}
                className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 hover:bg-neutral-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rejectModal.isSubmitting || !rejectModal.reason.trim()}
                onClick={handleConfirmRejectPayment}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {rejectModal.isSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Rejection</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* FULL-SIZE PAYMENT PROOF RECEIPT MODAL */}
      {/* ========================================================= */}
      {paymentProofModalUrl && (
        <div
          onClick={() => setPaymentProofModalUrl(null)}
          className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-neutral-950/85 backdrop-blur-xs cursor-zoom-out"
        >
          <div className="relative max-w-2xl max-h-[90vh] bg-neutral-900 rounded-2xl overflow-hidden p-2">
            <button
              onClick={() => setPaymentProofModalUrl(null)}
              className="absolute top-4 right-4 z-10 p-2 rounded-full bg-neutral-950/80 text-white hover:bg-neutral-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={paymentProofModalUrl}
              alt="Payment verification proof receipt"
              className="w-full h-auto max-h-[85vh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* DELETE CONFIRMATION MODAL */}
      {/* ========================================================= */}
      {deleteModal.open && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-neutral-950/75 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-neutral-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-extrabold text-base text-neutral-900">
                  Delete {deleteModal.type === 'banner' ? 'Hero Banner' : deleteModal.type === 'product' ? 'Product' : deleteModal.type === 'category' ? 'Category' : deleteModal.type === 'order' ? 'Order' : 'Customer Account'}
                </h3>
                <p className="text-xs text-neutral-500 leading-relaxed">
                  {deleteModal.type === 'customer'
                    ? `Move this customer account out of the active customer list and block sign-in. A private profile backup will be saved in Deleted Accounts so an administrator can restore the same login later. Existing orders and invoices will be retained.`
                    : deleteModal.type === 'order'
                    ? 'Permanently delete this order record from Firestore database and remove any associated payment proof receipts. Customer accounts and lead history will remain intact.'
                    : `Permanently delete this document from Firestore database${deleteModal.type === 'banner' ? ' and remove it immediately from the customer homepage' : ''}.`}
                </p>
              </div>
            </div>

            {/* Target Details Preview */}
            <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 flex items-center gap-3">
              {deleteModal.imageUrl ? (
                <img
                  src={deleteModal.imageUrl}
                  alt={deleteModal.title}
                  className="w-16 h-12 rounded-lg object-cover bg-neutral-200 border border-neutral-300 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-16 h-12 rounded-lg bg-neutral-200 flex items-center justify-center text-neutral-400 shrink-0">
                  {deleteModal.type === 'customer' ? (
                    <Users className="w-5 h-5 text-red-600" />
                  ) : deleteModal.type === 'order' ? (
                    <ShoppingCart className="w-5 h-5 text-neutral-600" />
                  ) : (
                    <Layers className="w-5 h-5" />
                  )}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-bold text-neutral-900 truncate">{deleteModal.title}</h4>
                <p className="text-[11px] font-mono text-neutral-500 truncate">
                  Firestore Doc ID: <span className="text-neutral-800 font-semibold">{deleteModal.id}</span>
                </p>
                {deleteModal.type === 'order' && deleteModal.imageUrl && (
                  <span className="text-[10px] text-orange-600 font-semibold block mt-0.5">
                    Attached payment proof receipt will be deleted from storage
                  </span>
                )}
                {deleteModal.type === 'customer' && (
                  <span className="text-[10px] text-red-600 font-semibold block mt-0.5">
                    Profile is moved to Deleted Accounts with a private recovery backup. Orders and invoices are retained.
                  </span>
                )}
              </div>
            </div>

            {deleteModal.error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{deleteModal.error}</span>
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleteModal.isDeleting}
                onClick={() =>
                  setDeleteModal({
                    open: false,
                    type: 'banner',
                    id: '',
                    title: '',
                    imageUrl: undefined,
                    isDeleting: false,
                    error: null,
                  })
                }
                className="px-4 py-2 text-xs font-bold text-neutral-700 hover:bg-neutral-100 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteModal.isDeleting}
                onClick={handleConfirmDelete}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-60"
              >
                {deleteModal.isDeleting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{deleteModal.isDeleting ? 'Deleting...' : 'Confirm & Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* GLOBAL NOTIFICATION TOAST */}
      {/* ========================================================= */}
      {notification && (
        <div
          className={`fixed top-4 right-4 z-70 max-w-md p-4 rounded-xl shadow-xl border flex items-start gap-3 transition-all animate-in fade-in slide-in-from-top-2 ${
            notification.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : notification.type === 'warning'
              ? 'bg-amber-50 border-amber-300 text-amber-900'
              : 'bg-red-50 border-red-300 text-red-900'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 text-xs font-semibold leading-relaxed">{notification.message}</div>
          <button
            onClick={() => setNotification(null)}
            className="text-neutral-400 hover:text-neutral-700 text-xs font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};
