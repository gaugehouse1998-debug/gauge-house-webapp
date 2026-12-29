import React, { useEffect, useMemo, useState } from 'react';
import { Gauge, MapPin, Phone, Mail, Clock, ShieldCheck, ArrowUpRight, Lock, BookOpen, ExternalLink } from 'lucide-react';
import { sendEmailVerification } from 'firebase/auth';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import { SEOLink } from './SEOLink';
import { createMarketingLeadInFirestore } from '../services/firestoreService';
import { getStorefrontCategories } from '../utils/seo';

interface FooterProps {
  navigate: (route: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ navigate }) => {
  const { settings, activeCategories, publishedProducts } = useStore();
  const storefrontCategories = useMemo(() => getStorefrontCategories(activeCategories, publishedProducts), [activeCategories, publishedProducts]);
  const { user, isAdmin } = useAuth();
  const [updatesEmail, setUpdatesEmail] = useState('');
  const [updatesConsent, setUpdatesConsent] = useState(false);
  const [updatesSubmitting, setUpdatesSubmitting] = useState(false);
  const [updatesMessage, setUpdatesMessage] = useState('');

  useEffect(() => {
    setUpdatesEmail(user?.email || '');
  }, [user?.uid, user?.email]);

  const SHOWROOM_DIRECTIONS_URL = 'https://www.google.com/maps/dir/?api=1&destination=Al-Makkah+Market-3+Dewan+Street+42%2C+Brandreth+Road%2C+Lahore%2C+Pakistan&destination_place_id=ChIJX2SIHgAbGTkRZL6wjHEqt1A';

const handleWhatsApp = (phone?: string) => {
    const p = phone?.replace(/[^0-9]/g, '') || '923354499186';
    window.open(`https://wa.me/${p}`, '_blank');
  };

  const handleUpdatesSignup = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!updatesConsent || updatesSubmitting) return;
    setUpdatesSubmitting(true);
    setUpdatesMessage('');

    try {
      if (!user) {
        setUpdatesMessage('Please sign in to your Gauge House account before subscribing.');
        navigate('/account');
        return;
      }

      await user.reload();
      if (!user.emailVerified) {
        await sendEmailVerification(user);
        setUpdatesMessage(`A verification link has been sent to ${user.email || 'your account email'}. Verify it, return here and press Subscribe again.`);
        return;
      }

      if (!user.email) {
        throw new Error('Your account does not have an email address.');
      }

      await createMarketingLeadInFirestore(user.email);
      setUpdatesEmail(user.email);
      setUpdatesConsent(false);
      setUpdatesMessage('Thank you. Your verified email has been subscribed with your permission.');
    } catch (error: any) {
      setUpdatesMessage(error?.message || 'Could not save your email. Please try again.');
    } finally {
      setUpdatesSubmitting(false);
    }
  };

  return (
    <footer className="bg-neutral-950 text-neutral-300 pt-16 pb-12 border-t border-neutral-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-14 border-b border-neutral-800">
          {/* Brand Col */}
          <div className="lg:col-span-2 space-y-4">
            <SEOLink
              to="/"
              navigate={navigate}
              className="flex items-center gap-3 group select-none inline-flex"
            >
              <div className="w-10 h-10 rounded-lg bg-orange-600 text-white flex items-center justify-center shadow-md">
                <Gauge className="w-5 h-5" />
              </div>
              <span className="font-extrabold text-2xl tracking-tight text-white uppercase">
                Gauge<span className="text-orange-500">House</span>
              </span>
            </SEOLink>

            <p className="text-sm text-neutral-400 max-w-sm leading-relaxed">
              {settings.businessType || 'Industrial Equipment Supplier, Importer & Exporter'} — Providing Pakistan's petrochemical, fertilizer, power, and manufacturing sectors with certified pressure, temperature, and automation instrumentation.
            </p>

            <div className="pt-2 flex items-center gap-2 text-xs text-orange-400 font-semibold tracking-wide uppercase">
              <ShieldCheck className="w-4 h-4 text-orange-500" />
              <span>{settings.tagline || 'Precision You Can Trust'} • Est. 1998</span>
            </div>

            {/* Official Social & Google Business Profiles */}
            <div className="pt-3 flex flex-wrap items-center gap-2">
              <a
                href="https://share.google/vF3mPKSlCp18rInyh"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs font-semibold text-neutral-300 hover:text-white hover:border-neutral-700 transition-colors"
                title="Gauge House on Google Maps & Business"
              >
                <span>Google Business</span>
                <ExternalLink className="w-3 h-3 text-neutral-400" />
              </a>
              <a
                href="https://www.instagram.com/gaugehouse/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs font-semibold text-neutral-300 hover:text-white hover:border-neutral-700 transition-colors"
                title="Gauge House on Instagram"
              >
                <span>Instagram</span>
                <ExternalLink className="w-3 h-3 text-neutral-400" />
              </a>
              <a
                href={SHOWROOM_DIRECTIONS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 text-xs font-bold text-white hover:bg-orange-500 transition-colors"
                title="Get driving directions to the Gauge House Lahore showroom"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Get Directions</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold tracking-wider text-white uppercase">Navigation</h3>
            <ul className="space-y-2 text-sm text-neutral-400">
              <li>
                <SEOLink
                  to="/"
                  navigate={navigate}
                  className="hover:text-white transition-colors block"
                >
                  Home
                </SEOLink>
              </li>
              <li>
                <SEOLink
                  to="/catalog"
                  navigate={navigate}
                  className="hover:text-white transition-colors block"
                >
                  All Products Catalog
                </SEOLink>
              </li>
              <li>
                <SEOLink
                  to="/guides"
                  navigate={navigate}
                  className="hover:text-white transition-colors flex items-center gap-1.5 text-orange-400 font-medium"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Technical Guides</span>
                </SEOLink>
              </li>
              <li>
                <SEOLink
                  to="/industrial-tools"
                  navigate={navigate}
                  className="hover:text-white transition-colors block"
                >
                  Industrial Tools & Converter
                </SEOLink>
              </li>
              <li>
                <SEOLink
                  to="/socials"
                  navigate={navigate}
                  className="hover:text-white transition-colors block"
                >
                  Connect With Us
                </SEOLink>
              </li>
              <li>
                <SEOLink
                  to="/blog"
                  navigate={navigate}
                  className="hover:text-white transition-colors block"
                >
                  Industry Blog
                </SEOLink>
              </li>
              <li>
                <SEOLink
                  to="/cart"
                  navigate={navigate}
                  className="hover:text-white transition-colors block"
                >
                  Shopping Cart
                </SEOLink>
              </li>
              <li>
                <SEOLink
                  to="/account"
                  navigate={navigate}
                  className="hover:text-white transition-colors block"
                >
                  Customer Account
                </SEOLink>
              </li>
              <li>
                <SEOLink to="/portal" navigate={navigate} className="hover:text-white transition-colors block">
                  Business Customer Portal
                </SEOLink>
              </li>
              <li>
                <SEOLink to="/business-services" navigate={navigate} className="hover:text-white transition-colors block">
                  Industrial Procurement Hub
                </SEOLink>
              </li>
              <li>
                <SEOLink
                  to="/privacy-policy"
                  navigate={navigate}
                  className="hover:text-white transition-colors block"
                >
                  Privacy Policy
                </SEOLink>
              </li>
              {(!user || isAdmin) && (
                <li>
                  <SEOLink
                    to="/admin"
                    navigate={navigate}
                    className="flex items-center gap-1 text-neutral-500 hover:text-orange-400 transition-colors text-xs pt-1"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Admin Portal</span>
                  </SEOLink>
                </li>
              )}
            </ul>
          </div>

          {/* Categories */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold tracking-wider text-white uppercase">Categories</h3>
            <ul className="space-y-2 text-sm text-neutral-400">
              {storefrontCategories.slice(0, 6).map((c) => (
                <li key={c.id}>
                  <SEOLink
                    to={`/category/${c.slug}`}
                    navigate={navigate}
                    className="hover:text-white transition-colors block"
                  >
                    {c.name}
                  </SEOLink>
                </li>
              ))}
              {storefrontCategories.length === 0 && (
                <li className="text-xs text-neutral-500">Categories being updated</li>
              )}
            </ul>
          </div>

          {/* Contact Information */}
          <div className="space-y-3 lg:col-span-1">
            <h3 className="text-sm font-bold tracking-wider text-white uppercase">Contact & Procurement</h3>
            <div className="space-y-3 text-xs text-neutral-400 leading-normal">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                <span>Pakistan (Nationwide Courier & Cargo Delivery)</span>
              </div>

              <div className="flex items-start gap-2">
                <Phone className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                <div className="flex flex-col gap-0.5">
                  <a
                    href="tel:03354499186"
                    className="hover:text-white transition-colors"
                  >
                    0335-4499186
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Mail className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                <div className="flex flex-col gap-0.5">
                  <a
                    href="mailto:gaugehouse1998@gmail.com"
                    className="hover:text-white transition-colors break-all"
                  >
                    gaugehouse1998@gmail.com
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-2 text-neutral-400 pt-1">
                <ShieldCheck className="w-4 h-4 text-neutral-500 shrink-0" />
                <span>Official Quotations & Bulk Supply</span>
              </div>
            </div>
          </div>
        </div>

        <section className="my-8 rounded-2xl border border-neutral-800 bg-neutral-900/70 p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(280px,420px)] md:items-center">
            <div>
              <h3 className="text-sm font-extrabold text-white">Gauge House Product &amp; Quotation Updates</h3>
              <p className="mt-1 text-xs leading-relaxed text-neutral-400">Enter your email voluntarily to receive occasional product and procurement updates. This is optional and does not affect shopping or quotations.</p>
            </div>
            <form onSubmit={handleUpdatesSignup} className="space-y-2">
              <div className="flex gap-2">
                <input type="email" required value={user?.email || updatesEmail} readOnly={Boolean(user?.email)} disabled={!user} placeholder="Sign in to use your account email" className="min-w-0 flex-1 rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-xs text-white placeholder:text-neutral-500 outline-none focus:border-orange-500 disabled:cursor-not-allowed disabled:opacity-60" />
                <button type="submit" disabled={!updatesConsent || updatesSubmitting} className="shrink-0 rounded-lg bg-orange-600 px-4 py-2.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{updatesSubmitting ? 'Checking…' : !user ? 'Sign In' : user.emailVerified ? 'Subscribe' : 'Verify Email'}</button>
              </div>
              <label className="flex items-start gap-2 text-[10px] leading-relaxed text-neutral-400">
                <input type="checkbox" checked={updatesConsent} onChange={(event) => setUpdatesConsent(event.target.checked)} className="mt-0.5 accent-orange-600" />
                <span>I agree that Gauge House may save this email address and send me product/quotation updates. I can contact Gauge House to unsubscribe.</span>
              </label>
              {updatesMessage && <p role="status" className="text-[10px] text-emerald-300">{updatesMessage}</p>}
            </form>
          </div>
        </section>

        {/* Bottom Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-500">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>© {new Date().getFullYear()} Gauge House. All rights reserved. Precision You Can Trust.</span>
            <SEOLink
              to="/privacy-policy"
              navigate={navigate}
              className="text-neutral-400 hover:text-white transition-colors underline"
            >
              Privacy Policy
            </SEOLink>
          </div>
          <div className="flex items-center gap-6">
            <span>Currency: <strong className="text-neutral-300">PKR (Rs.)</strong></span>
            <span>Nationwide Delivery Pakistan</span>
            <button
              onClick={() => navigate('/admin')}
              className="text-neutral-600 hover:text-neutral-400 transition-colors cursor-pointer"
            >
              Staff Access
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
