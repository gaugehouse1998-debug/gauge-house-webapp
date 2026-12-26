import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Gauge, Smartphone, X } from 'lucide-react';

const APP_DOWNLOAD_URL =
  'https://play.google.com/store/apps/details?id=com.gaugehouse.industrial';
const DISMISSAL_KEY = 'gh_app_download_popup_dismissed_session_v1';
const SHOW_DELAY_MS = 8500;

interface AppDownloadPopupProps {
  disabled?: boolean;
  onVisibilityChange?: (visible: boolean) => void;
}

export const AppDownloadPopup: React.FC<AppDownloadPopupProps> = ({ disabled = false, onVisibilityChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const visibilityCallback = useRef(onVisibilityChange);

  useEffect(() => {
    visibilityCallback.current = onVisibilityChange;
  }, [onVisibilityChange]);

  useEffect(() => {
    if (disabled) {
      setIsOpen(false);
      visibilityCallback.current?.(false);
      return;
    }

    let alreadyDismissed = false;
    try {
      alreadyDismissed = window.sessionStorage.getItem(DISMISSAL_KEY) === '1';
    } catch {
      // If storage is unavailable, show the popup for this visit only.
    }

    if (alreadyDismissed) {
      visibilityCallback.current?.(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setIsOpen(true);
      visibilityCallback.current?.(true);
    }, SHOW_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [disabled]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleDismiss();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const rememberDismissal = () => {
    try {
      window.sessionStorage.setItem(DISMISSAL_KEY, '1');
    } catch {
      // The popup still closes for the current visit if storage is unavailable.
    }
  };

  const handleDismiss = () => {
    rememberDismissal();
    setIsOpen(false);
    visibilityCallback.current?.(false);
  };

  if (!isOpen || disabled) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-neutral-950/60 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) handleDismiss();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="gh-app-popup-title"
        aria-describedby="gh-app-popup-description"
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-white/70 bg-white shadow-2xl"
      >
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close app download popup"
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 focus:outline-none focus:ring-2 focus:ring-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="relative overflow-hidden bg-gradient-to-br from-neutral-950 via-neutral-900 to-orange-950 px-6 pb-7 pt-8 text-white sm:px-8">
          <div className="absolute -right-12 -top-16 h-48 w-48 rounded-full border-[24px] border-white/5" />
          <div className="absolute -bottom-20 right-16 h-44 w-44 rounded-full bg-orange-500/15 blur-2xl" />

          <div className="relative flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/10 shadow-inner">
              <Gauge className="h-8 w-8 text-orange-300" strokeWidth={1.8} />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-200">
                Official Android App
              </p>
              <p className="mt-1 text-lg font-black tracking-tight">GAUGE HOUSE</p>
            </div>
          </div>

          <div className="relative mt-7 flex items-end justify-between gap-4">
            <div className="max-w-[260px]">
              <h2 id="gh-app-popup-title" className="text-2xl font-black leading-tight sm:text-3xl">
                Gauge House, right in your pocket.
              </h2>
              <p className="mt-3 text-sm leading-6 text-neutral-200">
                Explore our industrial measurement catalogue from your Android phone.
              </p>
            </div>
            <div className="mb-1 hidden h-28 w-20 shrink-0 items-center justify-center rounded-[1.35rem] border-[3px] border-white/70 bg-neutral-800 shadow-xl sm:flex">
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-[1rem] bg-gradient-to-b from-neutral-700 to-neutral-900">
                <Gauge className="h-9 w-9 text-orange-300" />
                <span className="text-[7px] font-bold tracking-widest text-white">GAUGE HOUSE</span>
                <span className="h-1 w-8 rounded-full bg-white/70" />
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 pb-6 pt-5 sm:px-8 sm:pb-7">
          <p id="gh-app-popup-description" className="text-sm leading-6 text-neutral-600">
            Get the official Gauge House app on Google Play and keep our product catalogue within easy reach.
          </p>

          <a
            href={APP_DOWNLOAD_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={rememberDismissal}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-orange-700 focus:outline-none focus:ring-4 focus:ring-orange-200"
          >
            <Smartphone className="h-5 w-5" />
            Download on Google Play
            <ArrowUpRight className="h-4 w-4" />
          </a>

          <button
            type="button"
            onClick={handleDismiss}
            className="mt-3 w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-300"
          >
            Not now
          </button>

          <p className="mt-3 text-center text-[11px] text-neutral-400">
            You can continue browsing the Gauge House website anytime.
          </p>
        </div>
      </section>
    </div>
  );
};
