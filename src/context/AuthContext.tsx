import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail,
  signInWithPopup,
  signOut as fbSignOut
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  checkUserIsAdmin,
  ensureAdminRecord,
  syncCustomerOnAuth,
  saveCustomerProfile,
  deleteCustomerAccountInFirestore,
  isCustomerEmailPermanentlyBlocked,
  isCustomerUidSuspended,
  subscribeToCustomerSuspension
} from '../services/firestoreService';
import { CustomerUser } from '../types';

const AUTHORIZED_ADMIN_EMAIL = 'gaugehouse1998@gmail.com';

interface AuthContextType {
  user: User | null;
  customerProfile: CustomerUser | null;
  loading: boolean;
  isAdmin: boolean;
  isSuspended: boolean;
  suspensionLoading: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  adminSignInWithEmail: (email: string, password: string) => Promise<void>;
  adminSignInWithGoogle: () => Promise<void>;
  sendAdminPasswordResetEmail: (email?: string) => Promise<void>;
  registerWithEmail: (data: {
    name: string;
    email: string;
    password: string;
    companyName?: string;
    phone?: string;
    address?: string;
    city?: string;
  }) => Promise<void>;
  signOut: () => Promise<void>;
  refreshAdminStatus: () => Promise<void>;
  updateCustomerData: (data: Partial<CustomerUser>) => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [customerProfile, setCustomerProfile] = useState<CustomerUser | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [isSuspended, setIsSuspended] = useState<boolean>(false);
  const [suspensionLoading, setSuspensionLoading] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  const verifyAdmin = async (currentUser: User | null): Promise<boolean> => {
    const email = (currentUser?.email || auth.currentUser?.email || currentUser?.providerData?.[0]?.email || '').toLowerCase().trim();
    if (!email) {
      setIsAdmin(false);
      return false;
    }
    // Strict email check: only the authorized admin account can ever be verified as admin
    if (email !== AUTHORIZED_ADMIN_EMAIL.toLowerCase()) {
      setIsAdmin(false);
      return false;
    }
    if (currentUser) {
      await ensureAdminRecord(currentUser);
      const admin = await checkUserIsAdmin(currentUser);
      setIsAdmin(admin);
      return admin;
    }
    setIsAdmin(false);
    return false;
  };

  const syncProfile = async (currentUser: User | null, extra?: { name?: string; phone?: string; address?: string; city?: string }) => {
    if (!currentUser) {
      setCustomerProfile(null);
      return;
    }
    const email = (currentUser.email || auth.currentUser?.email || currentUser.providerData?.[0]?.email || '').toLowerCase().trim();
    if (email === AUTHORIZED_ADMIN_EMAIL.toLowerCase()) {
      setCustomerProfile(null);
      return;
    }
    try {
      const profile = await syncCustomerOnAuth(currentUser, extra);
      setCustomerProfile(profile);
    } catch (err) {
      console.warn('Could not sync customer profile:', err);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      try {
        if (currentUser) {
          setSuspensionLoading(true);
          const isAdm = await verifyAdmin(currentUser);
          if (!isAdm) {
            const blocked = await isCustomerEmailPermanentlyBlocked(currentUser.email || '');
            if (blocked) {
              await fbSignOut(auth);
              setUser(null);
              setCustomerProfile(null);
              setIsAdmin(false);
              setIsSuspended(false);
              setSuspensionLoading(false);
              return;
            }

            const suspended = await isCustomerUidSuspended(currentUser.uid);
            setIsSuspended(suspended);
            setUser(currentUser);
            if (suspended) {
              // Keep the authenticated session only to show the suspension notice and allow sign-out.
              // Firestore rules independently deny all customer purchase writes while the UID is blocked.
              setCustomerProfile(null);
            } else {
              await syncProfile(currentUser);
            }
            setSuspensionLoading(false);
          } else {
            setIsSuspended(false);
            setSuspensionLoading(false);
            setUser(currentUser);
            setCustomerProfile(null);
          }
        } else {
          setUser(null);
          setIsAdmin(false);
          setIsSuspended(false);
          setSuspensionLoading(false);
          setCustomerProfile(null);
        }
      } catch (err) {
        console.error('Error in auth state change:', err);
        setIsAdmin(false);
        setSuspensionLoading(false);
        // Fail closed for customer sessions if the blocklist cannot be checked.
        if (currentUser && currentUser.email?.toLowerCase() !== AUTHORIZED_ADMIN_EMAIL.toLowerCase()) {
          await fbSignOut(auth).catch(() => undefined);
          setUser(null);
          setCustomerProfile(null);
          setIsSuspended(false);
        }
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // A live UID-block listener immediately switches an already signed-in customer to the suspension screen.
  useEffect(() => {
    if (!user || isAdmin) return;
    return subscribeToCustomerSuspension(
      user.uid,
      (suspended) => setIsSuspended(suspended),
      (error) => {
        console.error('Could not monitor customer suspension status:', error);
        if ((error as any)?.code === 'permission-denied') setIsSuspended(true);
      },
    );
  }, [user?.uid, isAdmin]);

  const signInWithEmail = async (email: string, password: string): Promise<void> => {
    const cleanEmail = email.trim().toLowerCase();

    let authUser: User;
    try {
      const result = await signInWithEmailAndPassword(auth, cleanEmail, password);
      authUser = result.user;
    } catch (primaryErr: any) {
      if (primaryErr?.code === 'auth/invalid-credential' && password.trim() !== password) {
        const retryResult = await signInWithEmailAndPassword(auth, cleanEmail, password.trim());
        authUser = retryResult.user;
      } else {
        throw primaryErr;
      }
    }

    // Admin account is not subject to customer blocklist rules.
    const isAuthAdmin = await verifyAdmin(authUser);
    if (!isAuthAdmin) {
      const blocked = await isCustomerEmailPermanentlyBlocked(authUser.email || cleanEmail);
      if (blocked) {
        await fbSignOut(auth);
        setUser(null);
        setCustomerProfile(null);
        setIsAdmin(false);
        setIsSuspended(false);
        throw new Error('This customer account has been permanently blocked from Gauge House. Please contact the administrator if you believe this is an error.');
      }

      setSuspensionLoading(true);
      const suspended = await isCustomerUidSuspended(authUser.uid);
      setIsSuspended(suspended);
      setSuspensionLoading(false);
      setUser(authUser);
      if (suspended) {
        setCustomerProfile(null);
      } else {
        await syncProfile(authUser);
      }
      return;
    }

    setIsSuspended(false);
    setSuspensionLoading(false);
    setUser(authUser);
    setCustomerProfile(null);
  };

  const adminSignInWithEmail = async (email: string, password: string): Promise<void> => {
    const cleanEmail = email.trim().toLowerCase();

    let authUser: User;
    try {
      const result = await signInWithEmailAndPassword(auth, cleanEmail, password);
      authUser = result.user;
    } catch (primaryErr: any) {
      if (primaryErr?.code === 'auth/invalid-credential' && password.trim() !== password) {
        const retryResult = await signInWithEmailAndPassword(auth, cleanEmail, password.trim());
        authUser = retryResult.user;
      } else {
        throw primaryErr;
      }
    }

    // Strict email check: block any account other than gaugehouse1998@gmail.com
    if (!authUser.email || authUser.email.toLowerCase() !== AUTHORIZED_ADMIN_EMAIL.toLowerCase()) {
      await fbSignOut(auth);
      setUser(null);
      setIsAdmin(false);
      throw new Error('Access Denied: Only the authorized administrator account is permitted to access the Staff Console.');
    }

    // Strict Firestore role check: must be active admin in admin_users/{uid}
    await ensureAdminRecord(authUser);
    const isAuthorized = await checkUserIsAdmin(authUser);
    if (!isAuthorized) {
      await fbSignOut(auth);
      setUser(null);
      setIsAdmin(false);
      throw new Error('Access Denied: Administrative record not found or deactivated in admin_users.');
    }

    setUser(authUser);
    setIsAdmin(true);
  };

  const adminSignInWithGoogle = async (): Promise<void> => {
    const result = await signInWithPopup(auth, googleProvider);
    const authUser = result.user;

    // Strict email check: block any account other than gaugehouse1998@gmail.com
    if (!authUser.email || authUser.email.toLowerCase() !== AUTHORIZED_ADMIN_EMAIL.toLowerCase()) {
      await fbSignOut(auth);
      setUser(null);
      setIsAdmin(false);
      throw new Error(`Access Denied: ${authUser.email || 'This account'} is not authorized for Admin Console.`);
    }

    // Strict Firestore role check: ensure admin record exists
    await ensureAdminRecord(authUser);
    const isAuthorized = await checkUserIsAdmin(authUser);
    if (!isAuthorized) {
      await fbSignOut(auth);
      setUser(null);
      setIsAdmin(false);
      throw new Error('Access Denied: Administrative record not found or deactivated in admin_users.');
    }

    setUser(authUser);
    setIsAdmin(true);
  };

  const sendAdminPasswordResetEmail = async (email?: string): Promise<void> => {
    const targetEmail = (email && email.trim()) ? email.trim().toLowerCase() : AUTHORIZED_ADMIN_EMAIL.toLowerCase();
    // Verify target matches authorized admin email to avoid exposing or resetting arbitrary addresses
    if (targetEmail !== AUTHORIZED_ADMIN_EMAIL.toLowerCase()) {
      throw new Error('Password reset through this portal is restricted to the store administrator email.');
    }
    await sendPasswordResetEmail(auth, targetEmail);
  };

  const registerWithEmail = async (data: {
    name: string;
    email: string;
    password: string;
    companyName?: string;
    phone?: string;
    address?: string;
    city?: string;
  }): Promise<void> => {
    const cleanEmail = data.email.trim().toLowerCase();
    if (cleanEmail === AUTHORIZED_ADMIN_EMAIL.toLowerCase()) {
      throw new Error('This email address is reserved for store administration. Please sign in via the Admin Portal.');
    }

    const result = await createUserWithEmailAndPassword(auth, cleanEmail, data.password);

    // Second-layer guard for existing block records; the server-side Auth blocking function
    // rejects this email before account creation once deployed.
    if (await isCustomerEmailPermanentlyBlocked(cleanEmail)) {
      await result.user.delete().catch(() => fbSignOut(auth));
      setUser(null);
      setCustomerProfile(null);
      throw new Error('This email address is permanently blocked from creating a Gauge House account.');
    }

    if (data.name.trim()) {
      try {
        await updateProfile(result.user, { displayName: data.name.trim() });
      } catch (err) {
        console.warn('Could not set displayName:', err);
      }
    }

    setIsSuspended(false);
    setSuspensionLoading(false);
    setUser(result.user);
    const profile = await syncCustomerOnAuth(result.user, {
      name: data.name.trim(),
      companyName: data.companyName?.trim(),
      phone: data.phone?.trim(),
      address: data.address?.trim(),
      city: data.city?.trim(),
    });
    setCustomerProfile(profile);
    setIsAdmin(false);
  };

  const signOut = async () => {
    try {
      await fbSignOut(auth);
      setUser(null);
      setCustomerProfile(null);
      setIsAdmin(false);
      setIsSuspended(false);
      setSuspensionLoading(false);
    } catch (error) {
      console.error('Sign out error:', error);
      throw error;
    }
  };

  const refreshAdminStatus = async () => {
    if (user) {
      const isAdm = await verifyAdmin(user);
      if (!isAdm) {
        const suspended = await isCustomerUidSuspended(user.uid);
        setIsSuspended(suspended);
        if (!suspended) await syncProfile(user);
        else setCustomerProfile(null);
      } else {
        setIsSuspended(false);
        setCustomerProfile(null);
      }
    }
  };

  const updateCustomerData = async (data: Partial<CustomerUser>) => {
    if (!user) throw new Error('No authenticated user');
    await saveCustomerProfile({ ...data, uid: user.uid });
    setCustomerProfile((prev) => (prev ? { ...prev, ...data } : null));
  };

  const deleteAccount = async () => {
    if (!user) return;
    const uid = user.uid;
    try {
      await deleteCustomerAccountInFirestore(uid);
      await fbSignOut(auth);
      setUser(null);
      setCustomerProfile(null);
      setIsAdmin(false);
      setIsSuspended(false);
      setSuspensionLoading(false);
    } catch (error) {
      console.error('Error deleting account:', error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        customerProfile,
        loading,
        isAdmin,
        isSuspended,
        suspensionLoading,
        signInWithEmail,
        adminSignInWithEmail,
        adminSignInWithGoogle,
        sendAdminPasswordResetEmail,
        registerWithEmail,
        signOut,
        refreshAdminStatus,
        updateCustomerData,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
