import React, { useState } from 'react';
import {
  Search,
  ShoppingCart,
  Menu,
  X,
  Phone,
  Mail,
  Shield,
  MessageSquare,
  Gauge,
  User,
  BookOpen
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import { SEOLink } from './SEOLink';

interface HeaderProps {
  currentRoute: string;
  navigate: (route: string) => void;
  onOpenSearch: () => void;
}

export const Header: React.FC<HeaderProps> = ({ currentRoute, navigate, onOpenSearch }) => {
  const { itemCount } = useCart();
  const { settings, activeCategories } = useStore();
  const { user, isAdmin } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const primaryPhone = settings.phones?.[0] || '0335-4499186';
  const primaryEmail = settings.emails?.[0] || 'gaugehouse1998@gmail.com';

  const handleNav = (route: string) => {
    navigate(route);
    setMobileMenuOpen(false);
  };

  const handleWhatsAppClick = () => {
    const phone = settings.whatsappNumber?.replace(/[^0-9]/g, '') || '923354499186';
    const url = `https://wa.me/${phone}?text=${encodeURIComponent('Hello Gauge House, I have an inquiry regarding industrial gauges and equipment.')}`;
    window.open(url, '_blank');
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-neutral-200 shadow-xs">
      {/* Top Announcement Bar */}
      <div className="hidden bg-neutral-900 text-neutral-300 text-xs py-2 px-4 sm:block">
        <div className="max-w-7xl mx-auto flex flex-wrap justify-between items-center gap-2">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="flex items-center gap-1 font-medium text-orange-400">
              <Shield className="w-3.5 h-3.5" />
              {settings.businessType || 'Industrial Equipment Supplier, Importer & Exporter'}
            </span>
            <span className="hidden md:inline text-neutral-500">•</span>
            <span className="hidden md:flex items-center gap-1">
              <Phone className="w-3.5 h-3.5 text-neutral-400" />
              Direct Helpline: <span className="text-white font-semibold">{primaryPhone}</span>
            </span>
            <span className="hidden lg:flex items-center gap-1">
              <Mail className="w-3.5 h-3.5 text-neutral-400" />
              {primaryEmail}
            </span>
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <button
              onClick={handleWhatsAppClick}
              className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300 transition-colors font-medium cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>WhatsApp Inquiries</span>
            </button>
            {/* Staff / Admin Link: strictly hidden from logged-in customer accounts */}
            {(!user || isAdmin) && (
              <>
                <span className="text-neutral-700">|</span>
                <button
                  onClick={() => handleNav('/admin')}
                  className={`flex items-center gap-1 transition-colors cursor-pointer ${
                    isAdmin ? 'text-orange-400 font-semibold' : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                  title="Staff Portal"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>{isAdmin ? 'Admin Console' : 'Staff'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between sm:h-20">
          {/* Brand Logo */}
          <SEOLink
            to="/"
            navigate={handleNav}
            className="flex items-center gap-3 cursor-pointer group select-none"
          >
            <div className="h-9 w-9 rounded-lg bg-orange-600 sm:h-11 sm:w-11 text-white flex items-center justify-center shadow-md shadow-orange-600/20 group-hover:bg-orange-700 transition-colors">
              <Gauge className="h-5 w-5 stroke-[2.2] sm:h-6 sm:w-6" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-lg font-extrabold tracking-tight text-neutral-900 uppercase sm:text-2xl">
                  Gauge<span className="text-orange-600">House</span>
                </span>
              </div>
              <p className="mt-0.5 hidden text-[11px] font-medium uppercase tracking-wide text-neutral-500 sm:block">
                {settings.tagline || 'Precision You Can Trust'}
              </p>
            </div>
          </SEOLink>

          {/* Right Action Icons */}
          <div className="flex items-center gap-1 sm:gap-4">
            {/* Search Button */}
            <button
              onClick={onOpenSearch}
              className="rounded-full p-2 text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 sm:p-2.5 cursor-pointer"
              title="Search catalog"
              aria-label="Search"
            >
              <Search className="w-5 h-5" />
            </button>

            {/* User Account / Profile */}
            <button
              onClick={() => handleNav('/account')}
              className="hidden rounded-full p-2.5 text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 sm:inline-flex cursor-pointer"
              title={user ? `Signed in as ${user.email}` : 'Customer Account'}
              aria-label="Account"
            >
              <User className="w-5 h-5" />
            </button>

            {/* Cart Button */}
            <button
              onClick={() => handleNav('/cart')}
              className="relative flex items-center gap-1.5 rounded-full bg-neutral-900 px-2.5 py-2 sm:gap-2 sm:px-3.5 text-white hover:bg-neutral-800 transition-all cursor-pointer shadow-xs"
              aria-label="Shopping Cart"
            >
              <ShoppingCart className="w-5 h-5 text-orange-400" />
              <span className="hidden sm:inline text-xs font-semibold">Cart</span>
              {itemCount > 0 && (
                <span className="min-w-5 h-5 px-1.5 rounded-full bg-orange-600 text-white text-xs font-bold flex items-center justify-center">
                  {itemCount}
                </span>
              )}
            </button>

            {/* Full navigation menu is available on desktop and mobile. */}
            <button
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 px-2.5 py-2.5 text-neutral-700 sm:px-3 hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 transition-colors cursor-pointer"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="gauge-house-navigation-menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              <span className="hidden sm:inline text-xs font-bold">{mobileMenuOpen ? "Close" : "Menu"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Shared burger menu: secondary pages and all product categories. */}
      {mobileMenuOpen && (
        <div
          id="gauge-house-navigation-menu"
          className="absolute left-0 right-0 top-full z-50 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-neutral-200 bg-white shadow-xl"
        >
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-5 sm:px-6 md:grid-cols-2 lg:grid-cols-3 lg:px-8">
            <section className="space-y-2">
              <h2 className="px-3 text-[11px] font-extrabold uppercase tracking-wider text-neutral-400">Main Pages</h2>
              <SEOLink
                to="/"
                navigate={handleNav}
                className={`block rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${currentRoute === '/' ? 'bg-orange-50 text-orange-700' : 'text-neutral-700 hover:bg-neutral-50 hover:text-orange-700'}`}
              >
                Home
              </SEOLink>
              <SEOLink
                to="/catalog"
                navigate={handleNav}
                className={`block rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${currentRoute.startsWith('/catalog') ? 'bg-orange-50 text-orange-700' : 'text-neutral-700 hover:bg-neutral-50 hover:text-orange-700'}`}
              >
                All Products
              </SEOLink>
              <SEOLink
                to="/guides"
                navigate={handleNav}
                className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${currentRoute.startsWith('/guides') ? 'bg-orange-50 text-orange-700' : 'text-neutral-700 hover:bg-neutral-50 hover:text-orange-700'}`}
              >
                <BookOpen className="h-4 w-4 text-orange-600" />
                Technical Guides
              </SEOLink>
              <SEOLink
                to="/industrial-tools"
                navigate={handleNav}
                className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-orange-700"
              >
                <Gauge className="h-4 w-4 text-orange-600" />
                Industrial Tools & Converter
              </SEOLink>
            </section>

            <section className="space-y-2">
              <h2 className="px-3 text-[11px] font-extrabold uppercase tracking-wider text-neutral-400">Explore Gauge House</h2>
              <SEOLink
                to="/blog"
                navigate={handleNav}
                className={`block rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${currentRoute.startsWith('/blog') ? 'bg-orange-50 text-orange-700' : 'text-neutral-700 hover:bg-neutral-50 hover:text-orange-700'}`}
              >
                Industry Blog
              </SEOLink>
              <SEOLink
                to="/socials"
                navigate={handleNav}
                className={`block rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${currentRoute.startsWith('/socials') ? 'bg-orange-50 text-orange-700' : 'text-neutral-700 hover:bg-neutral-50 hover:text-orange-700'}`}
              >
                Connect With Us
              </SEOLink>
              <button
                onClick={() => handleNav('/#why-gauge-house')}
                className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-orange-700"
              >
                Why Gauge House
              </button>
              <button
                onClick={() => handleNav('/#contact')}
                className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-orange-700"
              >
                Contact & Showroom
              </button>
              <SEOLink
                to="/account"
                navigate={handleNav}
                className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-orange-700"
              >
                Customer Account / Login
              </SEOLink>
              <SEOLink
                to="/portal"
                navigate={handleNav}
                className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-orange-700"
              >
                Business Customer Portal
              </SEOLink>
              <SEOLink
                to="/business-services"
                navigate={handleNav}
                className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-orange-700"
              >
                Industrial Procurement Hub
              </SEOLink>
              {(!user || isAdmin) && (
                <button
                  onClick={() => handleNav('/admin')}
                  className="w-full rounded-xl bg-orange-50 px-3 py-2.5 text-left text-sm font-semibold text-orange-700 transition-colors hover:bg-orange-100"
                >
                  {isAdmin ? 'Admin Console' : 'Staff / Admin Portal'}
                </button>
              )}
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between px-3">
                <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-400">Product Categories</h2>
                <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-700">
                  {activeCategories.length}
                </span>
              </div>
              <div className="grid max-h-64 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
                {activeCategories.map((cat) => {
                  const isCurrent = currentRoute === `/category/${cat.slug}`;
                  return (
                    <SEOLink
                      key={cat.id}
                      to={`/category/${cat.slug}`}
                      navigate={handleNav}
                      className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${isCurrent ? 'bg-orange-600 text-white' : 'text-neutral-700 hover:bg-orange-50 hover:text-orange-700'}`}
                    >
                      <span>{cat.name}</span>
                      <span className={`text-[10px] ${isCurrent ? 'text-orange-100' : 'text-neutral-400'}`}>View →</span>
                    </SEOLink>
                  );
                })}
                {activeCategories.length === 0 && (
                  <p className="px-3 py-2 text-xs text-neutral-500">Categories are being updated.</p>
                )}
              </div>
              <SEOLink
                to="/catalog"
                navigate={handleNav}
                className="block rounded-xl px-3 py-2 text-xs font-bold text-orange-700 transition-colors hover:bg-orange-50"
              >
                Browse all products →
              </SEOLink>
            </section>

            <section className="flex flex-col justify-between gap-4 md:col-span-2 lg:col-span-1">
              <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-400">Need assistance?</p>
                <p className="mt-2 text-sm font-bold text-neutral-900">Talk to Gauge House</p>
                <p className="mt-1 text-xs leading-5 text-neutral-500">Ask us about pressure gauges, temperature instruments, quotations and orders.</p>
                <button
                  onClick={handleWhatsAppClick}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700"
                >
                  <MessageSquare className="h-4 w-4" />
                  Inquire via WhatsApp
                </button>
                <a
                  href={`tel:${primaryPhone.replace(/[^0-9+]/g, '')}`}
                  className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs font-bold text-neutral-700 transition-colors hover:border-orange-300 hover:text-orange-700"
                >
                  <Phone className="h-4 w-4" />
                  {primaryPhone}
                </a>
                <p className="mt-3 break-all text-center text-[11px] text-neutral-500">{primaryEmail}</p>
              </div>
            </section>
          </div>
        </div>
      )}
    </header>
  );
};
