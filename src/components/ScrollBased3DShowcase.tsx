import React, { useRef } from 'react';
import { ArrowRight, MoveDown, Sparkles } from 'lucide-react';
import { motion, type MotionValue, useScroll, useTransform } from 'motion/react';
import type { Product } from '../types';
import { getProductRoute } from '../utils/seo';

interface ScrollBased3DShowcaseProps {
  products: Product[];
  navigate: (route: string) => void;
  formatPrice: (value?: number) => string;
}

interface ProductSceneProps {
  product: Product;
  index: number;
  total: number;
  progress: MotionValue<number>;
  navigate: (route: string) => void;
  formatPrice: (value?: number) => string;
}

const ProductScene: React.FC<ProductSceneProps> = ({
  product,
  index,
  total,
  progress,
  navigate,
  formatPrice,
}) => {
  let opacity: MotionValue<number>;

  if (total === 1) {
    opacity = useTransform(progress, [0, 1], [1, 1]);
  } else if (index === 0) {
    const nextStart = 1 / total;
    opacity = useTransform(
      progress,
      [0, 0.08, Math.max(0.09, nextStart - 0.08), Math.min(1, nextStart + 0.08)],
      [1, 1, 1, 0],
    );
  } else if (index === total - 1) {
    opacity = useTransform(
      progress,
      [Math.max(0, index / total - 0.08), Math.min(1, index / total + 0.08)],
      [0, 1],
    );
  } else {
    opacity = useTransform(
      progress,
      [
        Math.max(0, index / total - 0.08),
        Math.min(1, index / total + 0.08),
        Math.max(0, (index + 1) / total - 0.08),
        Math.min(1, (index + 1) / total + 0.08),
      ],
      [0, 1, 1, 0],
    );
  }

  const imageRotateY = useTransform(
    progress,
    [0, 1],
    [index % 2 === 0 ? -22 : 22, index % 2 === 0 ? 22 : -22],
  );
  const imageRotateX = useTransform(progress, [0, 0.5, 1], [8, -4, 8]);
  const imageY = useTransform(progress, [0, 0.5, 1], [18, -18, 18]);
  const sceneY = useTransform(progress, [0, 0.5, 1], [34, 0, -24]);
  const sceneScale = useTransform(progress, [0, 0.5, 1], [0.94, 1, 0.96]);
  const specs = Object.entries(product.specifications || {}).slice(0, 2);
  const imageUrl = product.images?.[0];

  return (
    <motion.article
      className="absolute inset-0 grid grid-cols-1 md:grid-cols-2 items-center gap-5 md:gap-10"
      style={{ opacity, y: sceneY, scale: sceneScale }}
      aria-label={product.title}
    >
      <div className="order-2 md:order-1 max-w-xl px-1 sm:px-4 md:px-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1.5 text-[10px] sm:text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">
          <Sparkles className="h-3.5 w-3.5" />
          {product.category || 'Industrial Instrument'}
        </div>

        <p className="mt-5 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.24em] text-orange-300">
          {product.brand || 'Gauge House'} <span className="mx-2 text-white/30">/</span> Precision Series
        </p>

        <h3 className="mt-3 max-w-xl text-2xl sm:text-3xl lg:text-5xl font-black leading-[1.08] tracking-tight text-white">
          {product.title}
        </h3>

        <p className="mt-4 max-w-lg text-xs sm:text-sm leading-6 text-slate-300">
          {(product.description || 'Reliable industrial instrumentation selected for demanding applications.').slice(0, 190)}
          {(product.description || '').length > 190 ? '…' : ''}
        </p>

        {specs.length > 0 && (
          <div className="mt-5 grid grid-cols-2 gap-2 max-w-md">
            {specs.map(([label, value]) => (
              <div key={label} className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                <span className="block text-[9px] uppercase tracking-[0.16em] text-slate-400">{label}</span>
                <span className="mt-1 block text-[11px] sm:text-xs font-semibold text-white line-clamp-1">{value}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <span className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
            {formatPrice(product.salePrice ?? product.price)}
          </span>
          <button
            type="button"
            onClick={() => navigate(getProductRoute(product))}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-xs sm:text-sm font-bold text-white shadow-lg shadow-orange-950/30 transition-all hover:-translate-y-0.5 hover:bg-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-300"
          >
            Explore Product <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="order-1 md:order-2 relative flex min-h-[210px] sm:min-h-[270px] md:min-h-[430px] items-center justify-center px-2 sm:px-8">
        <div className="absolute inset-4 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="absolute h-[min(72vw,390px)] w-[min(72vw,390px)] rounded-full border border-cyan-100/10 shadow-[0_0_90px_rgba(34,211,238,0.08)]" />
        <div className="absolute h-[min(58vw,310px)] w-[min(58vw,310px)] rounded-full border border-dashed border-white/10" />
        <motion.button
          type="button"
          onClick={() => navigate(getProductRoute(product))}
          aria-label={`View ${product.title}`}
          className="relative z-10 flex h-[230px] w-full max-w-[500px] items-center justify-center rounded-[28px] border border-white/10 bg-gradient-to-br from-white/[0.10] via-slate-800/40 to-cyan-950/30 p-5 shadow-[0_30px_100px_rgba(0,0,0,0.35)] backdrop-blur-sm sm:h-[300px] md:h-[420px] cursor-pointer"
          style={{ perspective: 1200, transformStyle: 'preserve-3d' }}
        >
          <motion.img
            src={imageUrl}
            alt={product.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="relative z-10 max-h-full max-w-full object-contain drop-shadow-[0_28px_32px_rgba(0,0,0,0.45)]"
            style={{
              rotateY: imageRotateY,
              rotateX: imageRotateX,
              y: imageY,
              transformStyle: 'preserve-3d',
            }}
          />
        </motion.button>
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.26em] text-cyan-100/50">
          Scroll to rotate · Discover the details
        </div>
      </div>
    </motion.article>
  );
};

export const ScrollBased3DShowcase: React.FC<ScrollBased3DShowcaseProps> = ({
  products,
  navigate,
  formatPrice,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  });

  const cameraScale = useTransform(scrollYProgress, [0, 0.5, 1], [1.02, 0.98, 1.04]);
  const cameraX = useTransform(scrollYProgress, [0, 1], [-8, 8]);
  const progressWidth = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);

  if (products.length === 0) return null;

  return (
    <section
      ref={sectionRef}
      aria-label="Scroll-driven industrial product showcase"
      className="relative h-[250vh] bg-[#061426] text-white"
    >
      <div className="sticky top-0 h-[100svh] min-h-[590px] overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_78%_48%,rgba(14,165,233,0.16),transparent_45%),radial-gradient(ellipse_at_12%_18%,rgba(249,115,22,0.10),transparent_34%)]" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(148,163,184,0.24)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.24)_1px,transparent_1px)] [background-size:54px_54px] [mask-image:linear-gradient(to_bottom,black,transparent_90%)]" />

        <div className="relative z-20 mx-auto flex max-w-7xl items-center justify-between px-5 pt-5 sm:px-8 sm:pt-7">
          <div>
            <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.28em] text-cyan-200/80">
              Gauge House · Instrument Showcase
            </p>
            <h2 className="mt-1 text-lg sm:text-2xl font-black tracking-tight text-white">
              Precision in <span className="text-orange-400">Motion.</span>
            </h2>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
            <MoveDown className="h-4 w-4 text-orange-300" />
            Scroll to explore
          </div>
        </div>

        <motion.div
          className="absolute inset-x-0 bottom-0 top-[88px] mx-auto max-w-7xl px-5 sm:top-[104px] sm:px-8"
          style={{ scale: cameraScale, x: cameraX }}
        >
          {products.map((product, index) => (
            <ProductScene
              key={product.id}
              product={product}
              index={index}
              total={products.length}
              progress={scrollYProgress}
              navigate={navigate}
              formatPrice={formatPrice}
            />
          ))}
        </motion.div>

        <div className="absolute inset-x-0 bottom-0 z-30">
          <div className="h-px w-full bg-white/10">
            <motion.div
              className="h-full origin-left bg-gradient-to-r from-orange-400 via-cyan-300 to-sky-400"
              style={{ width: progressWidth }}
            />
          </div>
          <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3 text-[9px] sm:px-8 sm:text-[10px]">
            <span className="font-semibold uppercase tracking-[0.2em] text-slate-400">
              Engineered for accuracy · Built for industry
            </span>
            <span className="font-mono tracking-widest text-cyan-100/70">
              0{Math.min(products.length, 3)} / 0{products.length}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
