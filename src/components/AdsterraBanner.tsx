import React, { useEffect, useRef } from 'react';

const DESKTOP_AD = {
  key: '43df53ef9c9a26c6362639a55a9e409d',
  width: 728,
  height: 90,
};

const MOBILE_AD = {
  key: '0e6b84d0d1657077656421b1079c9274',
  width: 320,
  height: 50,
};

const AD_SCRIPT_BASE = 'https://bauval.org/22/';

declare global {
  interface Window {
    atOptions?: {
      key: string;
      format: 'iframe';
      height: number;
      width: number;
      params: Record<string, never>;
    };
  }
}

interface AdsterraBannerProps {
  className?: string;
}

/**
 * Responsive Adsterra placement:
 * - 728x90 desktop unit at viewport widths >= 1024px
 * - 320x50 mobile/tablet unit below 1024px
 *
 * The publisher's two script snippets are loaded in order for each slot.
 * Only one size is requested at a time.
 */
export const AdsterraBanner: React.FC<AdsterraBannerProps> = ({ className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const desktopQuery = window.matchMedia('(min-width: 1024px)');
    let configScript: HTMLScriptElement | null = null;
    let adScript: HTMLScriptElement | null = null;

    const unloadAd = () => {
      configScript?.remove();
      adScript?.remove();
      configScript = null;
      adScript = null;
      container.replaceChildren();
    };

    const loadAd = () => {
      if (configScript || adScript) return;

      const unit = desktopQuery.matches ? DESKTOP_AD : MOBILE_AD;
      const options = {
        key: unit.key,
        format: 'iframe' as const,
        height: unit.height,
        width: unit.width,
        params: {},
      };

      // Adsterra reads the global options immediately before its unit script.
      window.atOptions = options;
      container.style.width = `${unit.width}px`;
      container.style.height = `${unit.height}px`;
      container.style.minHeight = `${unit.height}px`;

      configScript = document.createElement('script');
      configScript.type = 'text/javascript';
      configScript.textContent = `window.atOptions = ${JSON.stringify(options)};`;

      adScript = document.createElement('script');
      adScript.type = 'text/javascript';
      adScript.setAttribute('data-cfasync', 'false');
      adScript.src = `${AD_SCRIPT_BASE}${unit.key}`;
      // Preserve the required options-script -> ad-script execution order
      // when several banner placements exist on the same page.
      adScript.async = false;

      container.append(configScript, adScript);
    };

    const handleBreakpointChange = () => {
      unloadAd();
      loadAd();
    };

    loadAd();
    desktopQuery.addEventListener('change', handleBreakpointChange);

    return () => {
      desktopQuery.removeEventListener('change', handleBreakpointChange);
      unloadAd();
    };
  }, []);

  return (
    <div
      className={`flex w-full justify-center overflow-hidden ${className}`}
      role="complementary"
      aria-label="Advertisement"
    >
      <div
        ref={containerRef}
        className="mx-auto flex max-w-full items-center justify-center overflow-hidden"
        style={{ width: 320, height: 50, minHeight: 50 }}
      />
    </div>
  );
};
