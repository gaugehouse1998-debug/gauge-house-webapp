import React, { useMemo, useState } from 'react';
import { ArrowRight, Calculator, CheckCircle2, Search, ShieldAlert, Wrench } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { getProductRoute } from '../utils/seo';
import { SEOHead } from './SEOHead';

type Unit = 'bar' | 'psi' | 'kPa' | 'MPa' | 'kg/cm2' | 'inH2O';
const TO_PASCAL: Record<Unit, number> = { bar: 100000, psi: 6894.757293, kPa: 1000, MPa: 1000000, 'kg/cm2': 98066.5, inH2O: 249.08891 };
const UNIT_LABELS: Unit[] = ['bar', 'psi', 'kPa', 'MPa', 'kg/cm2', 'inH2O'];

export const IndustrialToolsPage: React.FC<{ navigate: (route: string) => void }> = ({ navigate }) => {
  const { publishedProducts } = useStore();
  const [value, setValue] = useState('1');
  const [fromUnit, setFromUnit] = useState<Unit>('bar');
  const [toUnit, setToUnit] = useState<Unit>('psi');
  const [category, setCategory] = useState('');
  const [range, setRange] = useState('');
  const [dial, setDial] = useState('');
  const [application, setApplication] = useState('');
  const [medium, setMedium] = useState('');
  const [material, setMaterial] = useState('');
  const converted = useMemo(() => {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric * TO_PASCAL[fromUnit] / TO_PASCAL[toUnit] : null;
  }, [value, fromUnit, toUnit]);
  const categories = useMemo(() => Array.from(new Set(publishedProducts.map((product) => product.category).filter(Boolean))).sort(), [publishedProducts]);
  const candidates = useMemo(() => publishedProducts.filter((product) => {
    const specs = Object.entries(product.specifications || {}).map(([key, val]) => key + ' ' + val).join(' ').toLowerCase();
    const catMatch = !category || product.category === category;
    const rangeMatch = !range || specs.includes(range.toLowerCase());
    const dialMatch = !dial || specs.includes(dial.toLowerCase()) || (product.variantDimensions || []).some((dim) => /dial/i.test(dim.name) && dim.options.some((option) => option.toLowerCase() === dial.toLowerCase()));
    return product.published && product.stock > 0 && catMatch && rangeMatch && dialMatch;
  }).slice(0, 12), [publishedProducts, category, range, dial]);
  const compatibilityMatches = useMemo(() => publishedProducts.filter((product) => {
    if (!product.published || product.stock <= 0) return false;
    const searchable = [product.title, product.description, ...Object.entries(product.specifications || {}).flat()].join(' ').toLowerCase();
    const terms = [medium, material].filter(Boolean).join(' ').toLowerCase().split(/\s+/).filter((word) => word.length > 2);
    return (!application || searchable.includes(application.toLowerCase()) || product.category.toLowerCase().includes(application.toLowerCase())) && terms.every((word) => searchable.includes(word));
  }).slice(0, 8), [publishedProducts, application, medium, material]);

  return <div className="min-h-screen bg-neutral-50 py-8 sm:py-10">
    <SEOHead title="Industrial Instrument Tools & Pressure Converter | Gauge House" description="Free pressure unit converter, instrument finder and preliminary compatibility checklist from Gauge House Pakistan." canonicalPath="/industrial-tools" />
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="mb-7 rounded-3xl bg-neutral-900 p-6 text-white sm:p-9"><span className="mb-3 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-300"><Wrench className="h-4 w-4" /> Engineering Toolkit</span><h1 className="text-3xl font-black sm:text-4xl">Industrial Instrument Tools</h1><p className="mt-3 max-w-3xl text-sm leading-relaxed text-neutral-300">Convert pressure units, narrow down available instruments and review preliminary catalogue matches before requesting a technical recommendation.</p></div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"><div className="mb-4 flex items-center gap-2"><Calculator className="h-5 w-5 text-orange-600" /><h2 className="text-lg font-extrabold">Pressure Unit Converter</h2></div><label className="block text-xs font-bold">Value<input type="number" min="0" step="any" value={value} onChange={(event) => setValue(event.target.value)} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-3 text-base" /></label><div className="mt-3 grid grid-cols-2 gap-3"><label className="text-xs font-bold">From<select value={fromUnit} onChange={(event) => setFromUnit(event.target.value as Unit)} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-3 text-sm">{UNIT_LABELS.map((unit) => <option key={unit}>{unit}</option>)}</select></label><label className="text-xs font-bold">To<select value={toUnit} onChange={(event) => setToUnit(event.target.value as Unit)} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-3 text-sm">{UNIT_LABELS.map((unit) => <option key={unit}>{unit}</option>)}</select></label></div><div className="mt-4 rounded-xl bg-orange-50 p-4"><p className="text-xs font-bold uppercase tracking-wider text-orange-800">Converted result</p><p className="mt-1 break-all text-2xl font-black text-neutral-900">{converted === null ? 'Enter a valid number' : converted.toLocaleString(undefined, { maximumFractionDigits: 6 }) + ' ' + toUnit}</p></div><p className="mt-3 text-[11px] leading-relaxed text-neutral-500">Reference conversions use standard pressure-unit factors. Confirm gauge vs. absolute pressure and process conditions before selecting an instrument.</p></section>
        <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"><div className="mb-4 flex items-center gap-2"><Search className="h-5 w-5 text-orange-600" /><h2 className="text-lg font-extrabold">Instrument Selection Assistant</h2></div><p className="mb-4 text-sm text-neutral-500">Filter published catalogue items by instrument family, range and dial size.</p><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-bold">Instrument Family<select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-3 text-sm"><option value="">All families</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label><label className="text-xs font-bold">Dial Size<input value={dial} onChange={(event) => setDial(event.target.value)} placeholder="e.g. 4 inch" className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-3 text-sm" /></label><label className="text-xs font-bold sm:col-span-2">Pressure Range / Specification<input value={range} onChange={(event) => setRange(event.target.value)} placeholder="e.g. 0–10 bar" className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-3 text-sm" /></label></div><div className="mt-4 space-y-2">{candidates.map((product) => <button key={product.id} onClick={() => navigate(getProductRoute(product))} className="flex w-full items-center justify-between gap-3 rounded-xl border border-neutral-200 p-3 text-left hover:border-orange-300 hover:bg-orange-50"><span><strong className="block text-sm">{product.title}</strong><small className="text-xs text-neutral-500">SKU: {product.sku || 'Not listed'} · {product.category}</small></span><ArrowRight className="h-4 w-4 text-orange-600" /></button>)}{candidates.length === 0 && <p className="rounded-xl bg-neutral-50 p-3 text-xs text-neutral-500">No exact match. Remove a filter or send your requirement to Gauge House.</p>}</div></section>
      </div>
      <section className="mt-5 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"><div className="mb-2 flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-orange-600" /><h2 className="text-lg font-extrabold">Preliminary Compatibility Checker</h2></div><p className="mb-4 text-sm text-neutral-500">Shortlist catalogue items by application and material terms. This is not certified chemical-compatibility calculation or engineering approval.</p><div className="grid gap-3 sm:grid-cols-3"><label className="text-xs font-bold">Application<input value={application} onChange={(event) => setApplication(event.target.value)} placeholder="e.g. boiler, HVAC" className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-3 text-sm" /></label><label className="text-xs font-bold">Process Medium<input value={medium} onChange={(event) => setMedium(event.target.value)} placeholder="e.g. water, air, steam" className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-3 text-sm" /></label><label className="text-xs font-bold">Required Material<input value={material} onChange={(event) => setMaterial(event.target.value)} placeholder="e.g. SS316, brass" className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-3 text-sm" /></label></div><div className="mt-4 grid gap-3 md:grid-cols-2">{compatibilityMatches.map((product) => <button key={product.id} onClick={() => navigate(getProductRoute(product))} className="flex items-center justify-between rounded-xl border border-neutral-200 p-3 text-left hover:border-orange-300"><span><strong className="block text-sm">{product.title}</strong><small className="text-xs text-neutral-500">{product.brand} · {product.sku}</small></span><CheckCircle2 className="h-4 w-4 text-emerald-600" /></button>)}{compatibilityMatches.length === 0 && <p className="text-xs text-neutral-500">Enter one or more terms to find published products with matching catalogue text.</p>}</div><div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900"><strong>Engineering caution:</strong> Matching only searches product descriptions and listed specifications. It does not establish chemical resistance, temperature limits, pressure safety, wetted-part suitability or code compliance. Have Gauge House confirm complete process conditions before purchase.</div><button onClick={() => navigate('/portal')} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-bold text-white">Request technical assistance <ArrowRight className="h-4 w-4" /></button></section>
    </div>
  </div>;
};
