import React from 'react';
import { BarChart3, X } from 'lucide-react';

interface AnalyticsConsentBannerProps {
  onChoose: (choice: 'accepted' | 'rejected') => void;
}

export const AnalyticsConsentBanner: React.FC<AnalyticsConsentBannerProps> = ({ onChoose }) => (
  <div className="fixed inset-x-3 bottom-3 z-[120] mx-auto max-w-3xl rounded-2xl border border-neutral-200 bg-white p-4 shadow-2xl sm:inset-x-6 sm:p-5">
    <div className="flex items-start gap-3">
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-700">
        <BarChart3 className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-extrabold text-neutral-900">Help us improve Gauge House</h2>
        <p className="mt-1 text-xs leading-relaxed text-neutral-600">
          With your permission, we count anonymous live website sessions and page views for monthly traffic reports. The live visitor panel refreshes while your tab is active. This record does not contain your Gmail address, password or payment details. You can decline and still use the website.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => onChoose('accepted')} className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700">Allow anonymous analytics</button>
          <button type="button" onClick={() => onChoose('rejected')} className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-xs font-bold text-neutral-700 hover:bg-neutral-50">Reject</button>
        </div>
      </div>
      <button type="button" aria-label="Close analytics choice" onClick={() => onChoose('rejected')} className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700">
        <X className="h-4 w-4" />
      </button>
    </div>
  </div>
);
