import React, { useEffect, useState } from 'react';
import { Star, X, ExternalLink, CheckCircle2 } from 'lucide-react';

const GOOGLE_REVIEW_URL = 'https://g.page/r/CWS-sIxxKrdQEAI/review';
const REVIEW_COMPLETED_KEY = 'gauge_house_google_review_submitted_v1';
const REVIEW_DISMISSED_SESSION_KEY = 'gauge_house_google_review_dismissed_session_v2';
const REVIEW_NUDGE_DELAY_MS = 12_000;

interface GoogleReviewNudgeProps {
  paused?: boolean;
}

export const GoogleReviewNudge: React.FC<GoogleReviewNudgeProps> = ({ paused = false }) => {
  const [visible, setVisible] = useState(false);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (paused) {
      setVisible(false);
      return;
    }

    try {
      if (window.localStorage.getItem(REVIEW_COMPLETED_KEY) === '1') {
        setCompleted(true);
        return;
      }
      // Closing the card snoozes it for this browser tab only.
      if (window.sessionStorage.getItem(REVIEW_DISMISSED_SESSION_KEY) === '1') {
        return;
      }
    } catch {
      // Keep the reminder available when browser storage is blocked.
    }

    const timeout = window.setTimeout(() => {
      setVisible(true);
    }, REVIEW_NUDGE_DELAY_MS);

    return () => window.clearTimeout(timeout);
  }, [paused]);

  const dismissForSession = () => {
    try {
      window.sessionStorage.setItem(REVIEW_DISMISSED_SESSION_KEY, '1');
    } catch {
      // Dismissal still applies to the current component instance.
    }
    setVisible(false);
  };

  const markCompleted = () => {
    try {
      localStorage.setItem(REVIEW_COMPLETED_KEY, '1');
    } catch {
      // Completion still applies for this open browser session.
    }
    setCompleted(true);
    setVisible(false);
  };

  if (completed || !visible) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[90] w-[min(360px,calc(100vw-2rem))] rounded-2xl border border-neutral-200 bg-white p-4 shadow-2xl print:hidden" role="dialog" aria-label="Google review reminder">
      <button type="button" onClick={dismissForSession} className="absolute right-3 top-3 rounded-full p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-800" aria-label="Close review reminder">
        <X className="h-4 w-4" />
      </button>
      <div className="flex items-start gap-3 pr-5">
        <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600"><Star className="h-5 w-5 fill-amber-400" /></div>
        <div>
          <h3 className="text-sm font-extrabold text-neutral-900">Enjoying Gauge House?</h3>
          <p className="mt-1 text-xs leading-relaxed text-neutral-600">Your Google review helps other industrial buyers find a reliable gauge supplier. We would appreciate your feedback.</p>
        </div>
      </div>
      <a href={GOOGLE_REVIEW_URL} target="_blank" rel="noreferrer" className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-orange-700">
        Write a Google Review <ExternalLink className="h-3.5 w-3.5" />
      </a>
      <button type="button" onClick={markCompleted} className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900">
        <CheckCircle2 className="h-3.5 w-3.5" /> I have submitted my review — stop reminders
      </button>
      <p className="mt-2 text-center text-[10px] text-neutral-400">The reminder will stop after you confirm your review was submitted.</p>
    </div>
  );
};
