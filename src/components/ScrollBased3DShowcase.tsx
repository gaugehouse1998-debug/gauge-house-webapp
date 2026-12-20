import React, { useRef, useState } from 'react';
import { ArrowRight, MoveDown, Sparkles } from 'lucide-react';
import {
  motion,
  type MotionValue,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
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
  isActive: boolean;
  navigate: (route: string) => void;
  formatPrice: (value?: number) => string;
}

const ProductScene: React.FC<ProductSceneProps> = ({
  product,
  index,
  total,
  progress,
  isActive,
  navigate,
  formatPrice,
}) => {
  const opacity = useTransform(
    progress,
    [0, 0.43, 0.57, 1],
    total === 1 ? [1, 1, 1, 1] : index === 0 ? [1, 1, 0, 0] : [0, 0, 1, 1],
  );
  const imageRotateY = useTransform(
    progress,
    [0, 0.5, 1],
    index === 0 ? [-5, 0, 3] : [5, 0, -3],
  );
  const imageRotateX = useTransform(progress, [0, 0.5, 1], [2, 0, -2]);
  const imageY = useTransform(progress, [0, 0.5, 1], [8, 0, -8]);
  const sceneY = useTransform(
    progress,
    [0, 0.5, 1],
    index === 0 ? [0, 0, -8] : [8, 0, 0],
  );
  const sceneScale = useTransform(progress, [0, 0.5, 1], [0.995, 1, 1.005]);
  const specs = Object.entries(product.specifications || {}).slice(0, 2);
  const isMagnehelicProduct = [
    product.title,
    product.category,
    product.brand,
    product.slug,
    product.sku,
    ...(product.tags || []),
  ]
    .join(' ')
    .toLowerCase()
    .replace(/\\s+/g, '')
    .includes('magnehelic') ||
    [
      product.title,
      product.category,
      product.brand,
      product.slug,
      product.sku,
      ...(product.tags || []),
    ]
      .join(' ')
      .toLowerCase()
      .replace(/\\s+/g, '')
      .includes('megnahelic');
  const imageUrl = product.images?.[0];
  const showProductImage = !isMagnehelicProduct;

  return (
    <motion.article
      className={`absolute inset-0 grid grid-cols-1 items-center gap-2 ${showProductImage ? 'md:grid-cols-[0.9fr_1.1fr] md:gap-10' : 'md:grid-cols-1'}`}
      style={{
        opacity,
        y: sceneY,
        scale: sceneScale,
        pointerEvents: isActive ? 'auto' : 'none',
        willChange: 'transform, opacity',
      }}
      aria-label={product.title}
      aria-hidden={!isActive}
    >
      <div className={`order-2 w-full px-1 pb-16 sm:px-4 md:order-1 md:pb-0 ${showProductImage ? 'max-w-2xl md:pl-10 lg:pl-16' : 'mx-auto max-w-4xl md:px-10'}`}>
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-cyan-200/[0.08] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-100 sm:text-xs">
          <Sparkles className="h-3.5 w-3.5" />
          {product.category || 'Industrial Instrument'}
        </div>

        <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.24em] text-orange-300 sm:mt-6 sm:text-xs">
          {product.brand || 'Gauge House'} <span className="mx-2 text-white/30">/</span> Precision Series
        </p>

        <h3 className="mt-3 max-w-2xl text-[clamp(1.8rem,3.5vw,4.8rem)] font-black leading-[1.04] tracking-tight text-white">
          {product.title}
        </h3>

        <p className="mt-3 max-w-xl text-xs leading-6 text-slate-300 sm:mt-5 sm:text-sm sm:leading-7">
          {(product.description || 'Reliable industrial instrumentation selected for demanding applications.').slice(0, 190)}
          {(product.description || '').length > 190 ? '…' : ''}
        </p>

        {specs.length > 0 && (
          <div className="mt-4 grid max-w-lg grid-cols-2 gap-2 sm:mt-6">
            {specs.map(([label, value]) => (
              <div key={label} className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 sm:px-4 sm:py-3">
                <span className="block text-[9px] uppercase tracking-[0.16em] text-slate-400">{label}</span>
                <span className="mt-1 block text-[11px] font-semibold text-white sm:text-xs">{value}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-4 sm:mt-7">
          <span className="text-lg font-extrabold tracking-tight text-white sm:text-2xl">
            {formatPrice(product.salePrice ?? product.price)}
          </span>
          <button
            type="button"
            onClick={() => navigate(getProductRoute(product))}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-xs font-bold text-white shadow-lg shadow-orange-950/30 transition-colors hover:bg-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-300 sm:px-5 sm:text-sm"
          >
            Explore Product <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showProductImage && (
        <div className="order-1 relative flex min-h-[230px] items-center justify-center px-2 pt-1 sm:min-h-[300px] md:order-2 md:min-h-0 md:h-[min(76vh,900px)] md:px-6">
          <div className="pointer-events-none absolute h-[min(66vw,620px)] w-[min(66vw,620px)] rounded-full bg-cyan-400/[0.08] blur-3xl" />
          <div className="pointer-events-none absolute h-[min(62vw,600px)] w-[min(62vw,600px)] rounded-full border border-cyan-100/[0.10]" />
          <div className="pointer-events-none absolute h-[min(49vw,470px)] w-[min(49vw,470px)] rounded-full border border-dashed border-white/[0.10]" />
  
          <motion.button
            type="button"
            onClick={() => navigate(getProductRoute(product))}
            aria-label={`View ${product.title}`}
            className="relative z-10 flex h-[245px] w-full max-w-[780px] items-center justify-center rounded-[26px] border border-white/[0.08] bg-gradient-to-br from-white/[0.07] via-slate-800/[0.22] to-cyan-950/[0.20] p-4 shadow-[0_30px_90px_rgba(0,0,0,0.28)] sm:h-[330px] sm:p-6 md:h-full md:max-h-[820px] md:rounded-[36px] md:p-10"
            style={{ perspective: 1600, transformStyle: 'preserve-3d', willChange: 'transform' }}
          >
            <motion.img
              src={imageUrl}
              alt={product.title}
              loading={index === 0 ? 'eager' : 'lazy'}
              decoding="async"
              fetchPriority={index === 0 ? 'high' : 'auto'}
              referrerPolicy="no-referrer"
              className="relative z-10 max-h-full max-w-full select-none object-contain drop-shadow-[0_28px_35px_rgba(0,0,0,0.42)]"
              style={{
                rotateY: imageRotateY,
                rotateX: imageRotateX,
                y: imageY,
                transformStyle: 'preserve-3d',
                willChange: 'transform',
                imageRendering: 'auto',
              }}
              draggable={false}
            />
          </motion.button>
  
      )}
    </motion.article>
  );
};

export const ScrollBased3DShowcase: React.FC<ScrollBased3DShowcaseProps> = ({
  products,
  navigate,
  formatPrice,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  });
  // A damped spring filters tiny scroll-wheel/touchpad jumps to prevent visual judder.
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 95,
    damping: 28,
    mass: 0.22,
    restDelta: 0.001,
  });

  useMotionValueEvent(smoothProgress, 'change', (latest) => {
    const next = products.length < 2 || latest < 0.5 ? 0 : 1;
    setActiveIndex((current) => (current === next ? current : next));
  });

  const cameraScale = useTransform(smoothProgress, [0, 0.5, 1], [1, 1.006, 1]);
  const progressWidth = useTransform(smoothProgress, [0, 1], ['0%', '100%']);

  if (products.length === 0) return null;

  return (
    <section
      ref={sectionRef}
      aria-label="Gauge House 4-inch and Magnehelic instrument showcase"
      className="relative h-[205vh] bg-[#061426] text-white"
    >
      <div className="sticky top-0 h-[100svh] min-h-[580px] overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_76%_48%,rgba(14,165,233,0.16),transparent_46%),radial-gradient(ellipse_at_12%_18%,rgba(249,115,22,0.09),transparent_35%)]" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:linear-gradient(rgba(148,163,184,0.2)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.2)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_90%)]" />

        <div className="relative z-20 mx-auto flex max-w-[1900px] items-center justify-between px-5 pt-5 sm:px-8 sm:pt-7 lg:px-12">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[0.28em] text-cyan-200/80 sm:text-[10px]">
              Gauge House · Precision Instruments
            </p>
            <h2 className="mt-1 text-lg font-black tracking-tight text-white sm:text-2xl lg:text-3xl">
              Precision in <span className="text-orange-400">Motion.</span>
            </h2>
          </div>
          <div className="hidden items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 sm:flex">
            <MoveDown className="h-4 w-4 text-orange-300" />
            Scroll to explore
          </div>
        </div>

        <motion.div
          className="absolute inset-x-0 bottom-0 top-[84px] mx-auto max-w-[1900px] px-5 sm:top-[104px] sm:px-8 lg:px-12"
          style={{ scale: cameraScale, transformOrigin: 'center center' }}
        >
          {products.map((product, index) => (
            <ProductScene
              key={product.id}
              product={product}
              index={index}
              total={products.length}
              progress={smoothProgress}
              isActive={activeIndex === index}
              navigate={navigate}
              formatPrice={formatPrice}
            />
          ))}
        </motion.div>

        <div className="absolute inset-x-0 bottom-0 z-30">
          <div className="h-px w-full bg-white/10">
            <motion.div
              className="h-full bg-gradient-to-r from-orange-400 via-cyan-300 to-sky-400"
              style={{ width: progressWidth }}
            />
          </div>
          <div className="mx-auto flex max-w-[1900px] items-center justify-between px-5 py-3 sm:px-8 lg:px-12">
            <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400 sm:text-[10px] sm:tracking-[0.2em]">
              Engineered for accuracy · Built for industry
            </span>
            <span className="font-mono text-[10px] tracking-widest text-cyan-100/70 sm:text-xs">
              0{activeIndex + 1} / 0{products.length}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
