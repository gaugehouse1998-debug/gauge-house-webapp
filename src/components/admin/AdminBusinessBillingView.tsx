import React, { useEffect, useState } from 'react';
import { Save, Building2, FileText, AlertCircle } from 'lucide-react';
import { BusinessBillingProfiles, StoreSettings } from '../../types';
import { DEFAULT_STORE_SETTINGS } from '../../data/defaults';
import { saveStoreSettingsInFirestore } from '../../services/firestoreService';

interface AdminBusinessBillingViewProps {
  settings: StoreSettings;
  showNotification: (type: 'success' | 'error' | 'info', message: string) => void;
}

const mergeProfiles = (settings: StoreSettings): BusinessBillingProfiles => {
  const defaults = DEFAULT_STORE_SETTINGS.billingProfiles!;
  const saved = settings.billingProfiles || defaults;
  return {
    gaugeHouse: { ...defaults.gaugeHouse, ...(saved.gaugeHouse || {}) },
    parusEnterprises: { ...defaults.parusEnterprises, ...(saved.parusEnterprises || {}) },
  };
};

export const AdminBusinessBillingView: React.FC<AdminBusinessBillingViewProps> = ({ settings, showNotification }) => {
  const [profiles, setProfiles] = useState<BusinessBillingProfiles>(() => mergeProfiles(settings));
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setProfiles(mergeProfiles(settings));
  }, [settings]);

  const updateProfile = (
    key: 'gaugeHouse' | 'parusEnterprises',
    field: 'legalName' | 'address' | 'ntn' | 'email' | 'phones',
    value: string,
  ) => {
    setProfiles((previous) => ({
      ...previous,
      [key]: {
        ...previous[key],
        [field]: field === 'phones'
          ? value.split(',').map((phone) => phone.trim()).filter(Boolean)
          : value,
      },
    }));
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    try {
      await saveStoreSettingsInFirestore({ billingProfiles: profiles });
      showNotification('success', 'Both billing identities have been saved.');
    } catch (error: any) {
      showNotification('error', error?.message || 'Could not save billing identities.');
    } finally {
      setIsSaving(false);
    }
  };

  const renderProfile = (key: 'gaugeHouse' | 'parusEnterprises', heading: string, description: string) => {
    const profile = profiles[key];
    return (
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-orange-50 p-3 text-orange-700"><Building2 className="h-5 w-5" /></div>
          <div>
            <h3 className="text-base font-extrabold text-neutral-900">{heading}</h3>
            <p className="mt-1 text-xs text-neutral-500">{description}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-bold text-neutral-700">
            Legal / Business Name
            <input value={profile.legalName} onChange={(e) => updateProfile(key, 'legalName', e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-normal" required />
          </label>
          <label className="block text-xs font-bold text-neutral-700">
            NTN Number
            <input value={profile.ntn} onChange={(e) => updateProfile(key, 'ntn', e.target.value)} placeholder="Enter verified NTN" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-mono font-normal" />
          </label>
          <label className="block text-xs font-bold text-neutral-700 sm:col-span-2">
            Full Business Address
            <textarea rows={3} value={profile.address} onChange={(e) => updateProfile(key, 'address', e.target.value)} placeholder="Complete registered business address" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-normal" />
          </label>
          <label className="block text-xs font-bold text-neutral-700">
            Phone Numbers (comma-separated)
            <input value={profile.phones.join(', ')} onChange={(e) => updateProfile(key, 'phones', e.target.value)} placeholder="03xx-xxxxxxx, 03xx-xxxxxxx" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-mono font-normal" />
          </label>
          <label className="block text-xs font-bold text-neutral-700">
            Business Email
            <input type="email" value={profile.email} onChange={(e) => updateProfile(key, 'email', e.target.value)} placeholder="accounts@business.com" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-normal" />
          </label>
        </div>
        <p className="text-[11px] leading-relaxed text-neutral-500">
          This identity is printed on its own invoices and quotations. Complete and verify the address and NTN before issuing tax invoices.
        </p>
      </section>
    );
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-neutral-900">Invoice & Quotation Business Identities</h2>
        <p className="mt-1 text-xs text-neutral-500">GST orders and quotations use Parus Enterprises. Without-GST orders and quotations use Gauge House.</p>
      </div>
      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>Addresses and NTN values are currently blank until you provide the correct registered details. Blank information will not be invented or silently printed.</p>
      </div>
      <form onSubmit={handleSave} className="space-y-4">
        {renderProfile('gaugeHouse', 'Gauge House', 'Non-GST invoices and quotations. The Gauge House logo will appear on these documents.')}
        {renderProfile('parusEnterprises', 'Parus Enterprises', 'GST invoices and GST quotations. This identity is kept separate from Gauge House.')}
        <div className="flex justify-end">
          <button type="submit" disabled={isSaving} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-xs font-extrabold text-white disabled:opacity-50">
            <Save className="h-4 w-4" /> {isSaving ? 'Saving…' : 'Save Business Identities'}
          </button>
        </div>
      </form>
      <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-[11px] leading-relaxed text-neutral-600">
        <p className="flex items-center gap-2 font-bold text-neutral-800"><FileText className="h-4 w-4" /> Document assignment</p>
        <p className="mt-1">GST selected → Parus Enterprises · Without GST → Gauge House. Existing orders keep the business details saved on their order record.</p>
      </div>
    </div>
  );
};
