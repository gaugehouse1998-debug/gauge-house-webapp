import React from 'react';
import { AdsterraBanner } from './AdsterraBanner';
import {
  ArrowUpRight,
  AtSign,
  Instagram,
  MapPin,
  MessageCircle,
  Smartphone,
  Youtube,
  type LucideIcon,
} from 'lucide-react';

const APP_URL =
  'https://play.google.com/store/apps/details?id=com.gaugehouse.industrial&pcampaignid=web_share';

const socialChannels: {
  name: string;
  handle: string;
  description: string;
  url: string;
  Icon: LucideIcon;
}[] = [
  {
    name: 'Instagram',
    handle: '@gaugehouse',
    description: 'Product highlights, updates and Gauge House news.',
    url: 'https://www.instagram.com/gaugehouse/',
    Icon: Instagram,
  },
  {
    name: 'X',
    handle: '@gaugehouselahor',
    description: 'Company updates and conversations from Gauge House.',
    url: 'https://x.com/gaugehouselahor',
    Icon: AtSign,
  },
  {
    name: 'YouTube',
    handle: '@moizkijourney',
    description: 'Videos, explainers and updates from our channel.',
    url: 'https://www.youtube.com/@moizkijourney',
    Icon: Youtube,
  },
  {
    name: 'Reddit',
    handle: 'u/Gaugehouse1998',
    description: 'Join the discussion and follow our posts.',
    url: 'https://www.reddit.com/user/Gaugehouse1998/',
    Icon: MessageCircle,
  },
  {
    name: 'Google Business Profile',
    handle: 'Gauge House',
    description: 'Find our business profile, location and reviews.',
    url: 'https://share.google/vF3mPKSlCp18rInyh',
    Icon: MapPin,
  },
  {
    name: 'WhatsApp',
    handle: '+92 335 4499186',
    description: 'Contact our team directly for product inquiries.',
    url: 'https://wa.me/923354499186',
    Icon: MessageCircle,
  },
];

export const SocialLinksPage: React.FC = () => (
  <div className="min-h-[70vh] bg-neutral-50">
    <section className="relative overflow-hidden bg-neutral-950 text-white">
      <div className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-orange-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 left-1/4 h-72 w-72 rounded-full bg-orange-500/10 blur-3xl" />
      <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-orange-300">
            <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
            Official Gauge House Channels
          </span>
          <h1 className="mt-5 text-4xl font-black leading-tight tracking-tight sm:text-5xl">
            Connect with <span className="text-orange-500">Gauge House.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-sm leading-7 text-neutral-300 sm:text-base">
            Follow our official channels for industrial product updates, practical information,
            videos and company news. Our Android app is the quickest way to explore products
            and place orders.
          </p>
        </div>
      </div>
    </section>

    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <AdsterraBanner className="mb-8" />
      <section aria-labelledby="official-app-heading">
        <div className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-orange-600">
          <span className="h-px w-7 bg-orange-500" />
          Start here
        </div>
        <a
          href={APP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="group relative block overflow-hidden rounded-3xl border border-orange-200 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-xl sm:p-9"
          aria-label="Install the official Gauge House Android app from Google Play"
        >
          <div className="absolute right-0 top-0 rounded-bl-2xl bg-orange-600 px-4 py-2 text-[10px] font-black uppercase tracking-[0.16em] text-white sm:px-5 sm:py-3">
            No. 1 • Official App
          </div>
          <div className="grid gap-7 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-orange-600 text-white shadow-lg shadow-orange-600/20 sm:h-24 sm:w-24">
              <Smartphone className="h-10 w-10 sm:h-12 sm:w-12" />
            </div>
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-orange-600">
                Gauge House for Android
              </p>
              <h2 id="official-app-heading" className="mt-2 text-2xl font-black tracking-tight text-neutral-950 sm:text-3xl">
                Shop and manage orders in our app.
              </h2>
              <p className="mt-3 text-sm leading-6 text-neutral-600">
                Browse pressure gauges, temperature instruments and other industrial products.
                View product details, manage your cart and place orders through the official
                Gauge House Android app.
              </p>
            </div>
            <div className="md:justify-self-end">
              <span className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white transition-colors group-hover:bg-orange-700">
                Install on Google Play
                <ArrowUpRight className="h-4 w-4" />
              </span>
              <p className="mt-2 text-center text-[11px] text-neutral-500">Android app • Google Play</p>
            </div>
          </div>
        </a>
      </section>

      <section className="mt-14" aria-labelledby="social-channels-heading">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-orange-600">Stay connected</p>
            <h2 id="social-channels-heading" className="mt-2 text-2xl font-black tracking-tight text-neutral-950 sm:text-3xl">
              Our official channels
            </h2>
          </div>
          <p className="max-w-md text-xs leading-5 text-neutral-500">
            Choose a platform to open the corresponding Gauge House profile or contact channel.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {socialChannels.map(({ name, handle, description, url, Icon }) => (
            <a
              key={name}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex min-h-44 flex-col rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm transition-all hover:-translate-y-1 hover:border-orange-300 hover:shadow-lg"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-neutral-100 text-neutral-800 transition-colors group-hover:bg-orange-50 group-hover:text-orange-600">
                  <Icon className="h-5 w-5" />
                </span>
                <ArrowUpRight className="h-4 w-4 text-neutral-400 transition-colors group-hover:text-orange-600" />
              </div>
              <h3 className="mt-5 text-base font-extrabold text-neutral-950">{name}</h3>
              <p className="mt-1 text-xs font-semibold text-orange-600">{handle}</p>
              <p className="mt-2 text-xs leading-5 text-neutral-500">{description}</p>
            </a>
          ))}
        </div>
      </section>

      <section className="mt-12 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8">
        <h2 className="text-lg font-extrabold text-neutral-950">Need help choosing an instrument?</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-600">
          Contact Gauge House for product information, quotations and procurement inquiries.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <a href="https://wa.me/923354499186" target="_blank" rel="noopener noreferrer" className="rounded-xl bg-emerald-600 px-5 py-3 text-xs font-bold text-white transition-colors hover:bg-emerald-700">
            Chat on WhatsApp
          </a>
          <a href="mailto:gaugehouse1998@gmail.com" className="rounded-xl border border-neutral-300 px-5 py-3 text-xs font-bold text-neutral-800 transition-colors hover:border-orange-400 hover:text-orange-600">
            Email Gauge House
          </a>
        </div>
      </section>
    </main>
  </div>
);
