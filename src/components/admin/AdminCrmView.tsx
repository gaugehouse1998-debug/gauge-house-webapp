import React, { useEffect, useMemo, useState } from 'react';
import { Activity, FileCheck2, Search, Users } from 'lucide-react';
import { CustomerUser, Order, QuotationRequest } from '../../types';
import {
  LiveWebsiteVisitor,
  MarketingLead,
  WebsiteVisit,
  subscribeToLiveWebsiteVisitors,
  subscribeToMarketingLeads,
  subscribeToMonthlyWebsiteVisits,
  subscribeToQuotationRequests,
} from '../../services/firestoreService';

interface AdminCrmViewProps {
  customers: CustomerUser[];
  orders: Order[];
  formatPrice: (value?: number) => string;
}

interface CrmContact {
  email: string;
  name: string;
  phone: string;
  company: string;
  sources: string[];
  lastActivity: number;
}

const monthKeyForDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

const toMillis = (value: any): number => {
  if (!value) return 0;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value.toDate === 'function') return value.toDate().getTime();
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatDate = (value: any) => {
  const millis = toMillis(value);
  return millis ? new Date(millis).toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
};

export const AdminCrmView: React.FC<AdminCrmViewProps> = ({ customers, orders, formatPrice }) => {
  const [selectedMonth, setSelectedMonth] = useState(() => monthKeyForDate(new Date()));
  const [quotations, setQuotations] = useState<QuotationRequest[]>([]);
  const [visits, setVisits] = useState<WebsiteVisit[]>([]);
  const [liveVisitors, setLiveVisitors] = useState<LiveWebsiteVisitor[]>([]);
  const [loadingLiveVisitors, setLoadingLiveVisitors] = useState(true);
  const [liveVisitorError, setLiveVisitorError] = useState('');
  const [clockNow, setClockNow] = useState(Date.now());
  const [marketingLeads, setMarketingLeads] = useState<MarketingLead[]>([]);
  const [loadingQuotes, setLoadingQuotes] = useState(true);
  const [loadingVisits, setLoadingVisits] = useState(true);
  const [loadingMarketing, setLoadingMarketing] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const unsubscribe = subscribeToQuotationRequests(
      (rows) => {
        setQuotations(rows);
        setLoadingQuotes(false);
      },
      (error) => {
        console.warn('CRM quotation records could not be loaded:', error);
        setLoadingQuotes(false);
      },
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    setLoadingVisits(true);
    const unsubscribe = subscribeToMonthlyWebsiteVisits(
      selectedMonth,
      (rows) => {
        setVisits(rows);
        setLoadingVisits(false);
      },
      (error) => {
        console.warn('CRM website visits could not be loaded:', error);
        setLoadingVisits(false);
      },
    );
    return () => unsubscribe();
  }, [selectedMonth]);

  useEffect(() => {
    const unsubscribe = subscribeToLiveWebsiteVisitors(
      (rows) => {
        setLiveVisitors(rows);
        setLiveVisitorError('');
        setLoadingLiveVisitors(false);
      },
      (error: any) => {
        console.warn('CRM live visitors could not be loaded:', error);
        const code = String(error?.code || 'unknown');
        const detail = String(error?.message || 'No additional error details were provided.').slice(0, 220);
        setLiveVisitorError(`Firestore error: ${code}. ${detail}`);
        setLoadingLiveVisitors(false);
      },
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToMarketingLeads(
      (rows) => {
        setMarketingLeads(rows);
        setLoadingMarketing(false);
      },
      (error) => {
        console.warn('CRM email opt-in leads could not be loaded:', error);
        setLoadingMarketing(false);
      },
    );
    return () => unsubscribe();
  }, []);

  const monthOrders = useMemo(
    () => orders.filter((order) => monthKeyForDate(new Date(order.createdAt || 0)) === selectedMonth),
    [orders, selectedMonth],
  );
  const monthQuotes = useMemo(
    () => quotations.filter((quote) => monthKeyForDate(new Date(quote.createdAt || 0)) === selectedMonth),
    [quotations, selectedMonth],
  );
  const monthGstInvoices = monthOrders.filter((order) => order.gstIncluded);
  const monthNonGstInvoices = monthOrders.filter((order) => !order.gstIncluded);
  const lifetimeGstInvoices = orders.filter((order) => order.gstIncluded);
  const lifetimeNonGstInvoices = orders.filter((order) => !order.gstIncluded);
  const monthRevenue = monthOrders.reduce((sum, order) => sum + (order.status === 'cancelled' ? 0 : Number(order.total || 0)), 0);
  const uniqueSessions = new Set(visits.map((visit) => visit.sessionId).filter(Boolean)).size;
  const activeLiveVisitors = useMemo(
    () => liveVisitors
      .filter((visitor) => visitor.consentGiven && clockNow - toMillis(visitor.lastSeenAt) <= 45_000)
      .sort((a, b) => toMillis(b.lastSeenAt) - toMillis(a.lastSeenAt)),
    [liveVisitors, clockNow],
  );

  const dailyVisits = useMemo(() => {
    const [year, month] = selectedMonth.split('-').map(Number);
    const days = new Date(year, month, 0).getDate();
    const counts = Array.from({ length: days }, (_, index) => ({ day: index + 1, views: 0 }));
    visits.forEach((visit) => {
      const date = visit.createdAt?.toDate
        ? visit.createdAt.toDate()
        : new Date(visit.createdAt || 0);
      if (date.getFullYear() === year && date.getMonth() + 1 === month) {
        counts[date.getDate() - 1].views += 1;
      }
    });
    return counts;
  }, [visits, selectedMonth]);
  const maxDailyViews = Math.max(1, ...dailyVisits.map((row) => row.views));
  const busiestPages = useMemo(() => {
    const counts = new Map<string, number>();
    visits.forEach((visit) => {
      const path = visit.pagePath || '/';
      counts.set(path, (counts.get(path) || 0) + 1);
    });
    return [...counts.entries()].map(([path, count]) => ({ path, count })).sort((a, b) => b.count - a.count).slice(0, 5);
  }, [visits]);

  const contacts = useMemo(() => {
    const map = new Map<string, CrmContact>();
    const add = (emailValue: string | undefined, name: string, phone: string, company: string, source: string, activity: any) => {
      const email = String(emailValue || '').trim().toLowerCase();
      if (!email || !email.includes('@') || email === 'gaugehouse1998@gmail.com') return;
      const current = map.get(email) || { email, name: '', phone: '', company: '', sources: [], lastActivity: 0 };
      if (name && (!current.name || name.length > current.name.length)) current.name = name;
      if (phone && !current.phone) current.phone = phone;
      if (company && !current.company) current.company = company;
      if (!current.sources.includes(source)) current.sources.push(source);
      current.lastActivity = Math.max(current.lastActivity, toMillis(activity));
      map.set(email, current);
    };

    customers.forEach((customer) => add(customer.email, customer.name, customer.phone, customer.companyName || '', 'Customer Account', customer.lastLoginAt || customer.createdAt));
    orders.forEach((order) => add(
      order.customerEmail || order.customer?.email,
      order.customerName || order.customer?.fullName || '',
      order.customerPhone || order.customer?.phone || '',
      order.customer?.companyName || '',
      'Order / Invoice',
      order.createdAt,
    ));
    quotations.forEach((quote) => add(quote.customerEmail, quote.customerName, quote.customerPhone, quote.companyName || '', 'Quotation', quote.updatedAt || quote.createdAt));
    marketingLeads.forEach((lead) => add(lead.email, '', '', '', 'Email Updates Opt-in', lead.createdAt));

    return [...map.values()].sort((a, b) => b.lastActivity - a.lastActivity);
  }, [customers, orders, quotations, marketingLeads]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((contact) =>
      [contact.email, contact.name, contact.phone, contact.company, ...contact.sources]
        .some((value) => value.toLowerCase().includes(q)),
    );
  }, [contacts, search]);

  const quoteStatusCounts = {
    new: quotations.filter((quote) => quote.status === 'new').length,
    sent: quotations.filter((quote) => quote.status === 'sent').length,
    followUp: quotations.filter((quote) => quote.status === 'follow_up').length,
    revise: quotations.filter((quote) => quote.status === 'revise').length,
    closed: quotations.filter((quote) => quote.status === 'closed' || quote.status === 'cancelled').length,
  };
  const selectedMonthLabel = new Date(`${selectedMonth}-01T12:00:00`).toLocaleDateString('en-PK', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-neutral-900">Gauge House CRM &amp; Analytics</h2>
          <p className="mt-1 text-xs leading-relaxed text-neutral-500">One place for website traffic, customer contacts, quotations, orders and invoice records.</p>
        </div>
        <label className="text-xs font-bold text-neutral-700">
          Reporting month
          <input type="month" value={selectedMonth} onChange={(event) => setSelectedMonth(event.target.value || monthKeyForDate(new Date()))} className="mt-1 block rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs" />
        </label>
      </div>

      <section className="space-y-3">
        <div className="flex items-center gap-2"><Activity className="h-4 w-4 text-orange-600" /><h3 className="text-sm font-extrabold text-neutral-900">Website Traffic · {selectedMonthLabel}</h3></div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">Live Visitors Now</p><strong className="mt-1 block text-2xl text-emerald-950">{loadingLiveVisitors ? '…' : activeLiveVisitors.length.toLocaleString()}</strong><p className="mt-1 text-[10px] text-emerald-800">Real-time · heartbeat every 15 sec</p></div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Page Views</p><strong className="mt-1 block text-2xl text-neutral-950">{loadingVisits ? '…' : visits.length.toLocaleString()}</strong><p className="mt-1 text-[10px] text-neutral-500">Consent-based analytics</p></div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Unique Sessions</p><strong className="mt-1 block text-2xl text-neutral-950">{loadingVisits ? '…' : uniqueSessions.toLocaleString()}</strong><p className="mt-1 text-[10px] text-neutral-500">Anonymous browser sessions</p></div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Monthly Orders</p><strong className="mt-1 block text-2xl text-neutral-950">{monthOrders.length.toLocaleString()}</strong><p className="mt-1 text-[10px] text-neutral-500">All checkout orders</p></div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Monthly Order Value</p><strong className="mt-1 block truncate text-xl text-neutral-950">{formatPrice(monthRevenue)}</strong><p className="mt-1 text-[10px] text-neutral-500">Cancelled orders excluded</p></div>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-extrabold text-neutral-900">Visitors on Website Right Now</h4>
            <span className="text-[10px] text-neutral-500">{loadingLiveVisitors ? 'Connecting…' : 'Live Firestore updates'}</span>
          </div>
          {loadingLiveVisitors ? (
            <p className="text-xs text-neutral-500">Connecting to live visitor feed…</p>
          ) : liveVisitorError ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{liveVisitorError}</p>
          ) : activeLiveVisitors.length ? (
            <div className="space-y-2">
              {activeLiveVisitors.slice(0, 12).map((visitor) => (
                <div key={visitor.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-neutral-50 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <strong className="block text-neutral-800">Anonymous visitor · {visitor.sessionId.slice(0, 7)}</strong>
                    <span className="block truncate font-mono text-[10px] text-neutral-500">{visitor.pagePath || '/'}</span>
                  </div>
                  <span className="shrink-0 text-[10px] font-semibold text-emerald-700">Active {Math.max(0, Math.floor((clockNow - toMillis(visitor.lastSeenAt)) / 1000))} sec ago</span>
                </div>
              ))}
              {activeLiveVisitors.length > 12 && <p className="text-[10px] text-neutral-500">Showing 12 of {activeLiveVisitors.length} active visitors.</p>}
            </div>
          ) : (
            <p className="text-xs text-neutral-500">No consented live visitors at this moment. A visitor appears after choosing “Allow anonymous analytics” on the storefront.</p>
          )}
          <p className="mt-3 text-[10px] leading-relaxed text-neutral-400">Visitors are anonymous. A session disappears from this live list after 45 seconds without a heartbeat or when the browser tab becomes inactive.</p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-3"><h4 className="text-xs font-extrabold text-neutral-900">Daily Page Views</h4><span className="text-[10px] text-neutral-500">{loadingVisits ? 'Loading…' : `${dailyVisits.reduce((sum, row) => sum + row.views, 0)} views recorded`}</span></div>
          <div className="flex h-36 items-end gap-1 overflow-x-auto pb-1">
            {dailyVisits.map((row) => (
              <div key={row.day} className="flex h-full min-w-[8px] flex-1 flex-col items-center justify-end gap-1">
                <div title={`Day ${row.day}: ${row.views} views`} className="w-full rounded-t-sm bg-orange-500" style={{ height: row.views ? `${Math.max(4, (row.views / maxDailyViews) * 100)}%` : '2px', opacity: row.views ? 1 : 0.18 }} />
                {row.day === 1 || row.day % 5 === 0 || row.day === dailyVisits.length ? <span className="text-[8px] text-neutral-400">{row.day}</span> : <span className="text-[8px] text-transparent">.</span>}
              </div>
            ))}
          </div>
          {!loadingVisits && visits.length === 0 && <p className="mt-2 text-[10px] text-neutral-500">No consented traffic has been recorded for this month yet. Visits are counted after the visitor accepts anonymous analytics.</p>}
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <h4 className="mb-3 text-xs font-extrabold text-neutral-900">Most Visited Pages</h4>
          {busiestPages.length ? <div className="space-y-2">{busiestPages.map((page) => <div key={page.path} className="flex items-center justify-between gap-3 text-xs"><span className="min-w-0 truncate font-mono text-neutral-700">{page.path}</span><strong className="shrink-0 text-neutral-900">{page.count}</strong></div>)}</div> : <p className="text-[10px] text-neutral-500">Page breakdown will appear after visitors consent to anonymous analytics.</p>}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2"><FileCheck2 className="h-4 w-4 text-orange-600" /><h3 className="text-sm font-extrabold text-neutral-900">Business Records</h3></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-xl border border-neutral-200 bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Total Quotations</p><strong className="mt-1 block text-2xl">{loadingQuotes ? '…' : quotations.length}</strong><p className="text-[10px] text-neutral-500">{monthQuotes.length} in selected month · all saved requests</p></div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">All Invoices / Orders</p><strong className="mt-1 block text-2xl">{orders.length}</strong><p className="text-[10px] text-neutral-500">Order invoices</p></div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">GST Invoices</p><strong className="mt-1 block text-2xl">{lifetimeGstInvoices.length}</strong><p className="text-[10px] text-neutral-500">{monthGstInvoices.length} in selected month</p></div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Non-GST Invoices</p><strong className="mt-1 block text-2xl">{lifetimeNonGstInvoices.length}</strong><p className="text-[10px] text-neutral-500">{monthNonGstInvoices.length} in selected month</p></div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Registered Customers</p><strong className="mt-1 block text-2xl">{customers.length}</strong><p className="text-[10px] text-neutral-500">Customer accounts</p></div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3"><p className="text-[10px] text-neutral-500">New Quotes</p><strong>{quoteStatusCounts.new}</strong></div>
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3"><p className="text-[10px] text-neutral-500">Sent</p><strong>{quoteStatusCounts.sent}</strong></div>
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3"><p className="text-[10px] text-neutral-500">Follow Up</p><strong>{quoteStatusCounts.followUp}</strong></div>
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3"><p className="text-[10px] text-neutral-500">Revise</p><strong>{quoteStatusCounts.revise}</strong></div>
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3"><p className="text-[10px] text-neutral-500">Closed / Cancelled</p><strong>{quoteStatusCounts.closed}</strong></div>
        </div>
        <p className="text-[10px] leading-relaxed text-neutral-500">Invoice counts are derived from saved customer orders: GST-selected orders count as GST invoices; other orders count as non-GST sales invoices. Existing records are included.</p>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2"><Users className="h-4 w-4 text-orange-600" /><h3 className="text-sm font-extrabold text-neutral-900">Unified Customer &amp; Email Register</h3></div>
          <span className="text-[10px] text-neutral-500">{contacts.length} unique email contacts · {loadingMarketing ? 'Loading opt-ins…' : `${marketingLeads.length} email opt-ins`}</span>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, Gmail, phone, company or source..." className="w-full rounded-xl border border-neutral-300 bg-white py-3 pl-9 pr-3 text-xs outline-none focus:border-orange-500" />
        </div>
        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-neutral-50 text-[10px] uppercase tracking-wider text-neutral-500"><tr><th className="p-3">Customer</th><th className="p-3">Email</th><th className="p-3">Phone / Company</th><th className="p-3">Record Source</th><th className="p-3">Last Activity</th></tr></thead>
              <tbody className="divide-y divide-neutral-100">
                {filteredContacts.slice(0, 200).map((contact) => (
                  <tr key={contact.email}>
                    <td className="p-3 font-semibold text-neutral-900">{contact.name || 'Visitor / Guest'}</td>
                    <td className="p-3"><a href={`mailto:${contact.email}`} className="break-all font-medium text-blue-700 hover:underline">{contact.email}</a></td>
                    <td className="p-3 text-neutral-600">{contact.phone || '—'}{contact.company ? <span className="block text-[10px] text-neutral-400">{contact.company}</span> : null}</td>
                    <td className="p-3"><div className="flex max-w-[230px] flex-wrap gap-1">{contact.sources.map((source) => <span key={source} className="rounded-full bg-neutral-100 px-2 py-1 text-[9px] text-neutral-700">{source}</span>)}</div></td>
                    <td className="p-3 whitespace-nowrap text-neutral-500">{formatDate(contact.lastActivity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!filteredContacts.length && <p className="p-8 text-center text-xs text-neutral-500">No email contacts match this search.</p>}
          {filteredContacts.length > 200 && <p className="border-t border-neutral-100 p-2 text-center text-[10px] text-neutral-500">Showing first 200 of {filteredContacts.length} contacts. Refine the search to find more.</p>}
        </div>
      </section>

      <p className="text-[10px] leading-relaxed text-neutral-500">Privacy: anonymous traffic records contain a random session ID and page path only. Email addresses enter this register when a customer creates an account, submits a quotation/order, or voluntarily subscribes to email updates. Visitor Gmail accounts are never read automatically.</p>
    </div>
  );
};
