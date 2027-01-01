import React, { useState } from 'react';
import { LogOut, Mail, ShieldAlert } from 'lucide-react';

interface SuspendedAccountScreenProps {
  onSignOut: () => Promise<void>;
}

export const SuspendedAccountScreen: React.FC<SuspendedAccountScreenProps> = ({ onSignOut }) => {
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');

  const handleSignOut = async () => {
    setSigningOut(true);
    setError('');
    try {
      await onSignOut();
    } catch (signOutError) {
      console.error('Could not sign out suspended customer:', signOutError);
      setError('We could not sign you out. Please refresh the page and try again.');
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <section className="w-full max-w-lg rounded-3xl border border-red-100 bg-white p-7 text-center shadow-sm sm:p-10">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-red-600">Gauge House Account Notice</p>
        <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Your account has been suspended</h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-slate-600">
          Access to purchasing and customer services has been temporarily restricted by Gauge House administration.
          You cannot place orders, submit purchase requests or complete purchases while this suspension is active.
        </p>
        <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left">
          <p className="text-xs font-bold text-slate-800">Need assistance?</p>
          <p className="mt-1 text-xs leading-6 text-slate-600">
            Please contact Gauge House to discuss your account status or request a review.
          </p>
          <div className="mt-3 flex flex-col gap-2 text-xs font-semibold sm:flex-row sm:items-center sm:justify-center">
            <a href="tel:03354499186" className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 hover:border-orange-300 hover:text-orange-700">
              Call 0335-4499186
            </a>
            <a href="mailto:gaugehouse1998@gmail.com" className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 hover:border-orange-300 hover:text-orange-700">
              <Mail className="h-3.5 w-3.5" /> Email Gauge House
            </a>
          </div>
        </div>
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}
        <button
          type="button"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
          className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-xs font-extrabold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <LogOut className="h-4 w-4" /> {signingOut ? 'Signing out…' : 'Sign Out'}
        </button>
      </section>
    </main>
  );
};
