import React, { useEffect, useRef } from 'react';

const ADSTERra_KEY = '43df53ef9c9a26c6362639a55a9e409d';
const ADSTERra_SCRIPT_URL = `https://bauval.org/22/${ADSTERra_KEY}`;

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
 * Loads the publisher-provided 728x90 Adsterra banner only on approved
 * editorial screens. The fixed desktop unit is hidden on smaller screens;
 * use a separate 320x50 unit/code for mobile when available.
 */
export const AdsterraBanner: React.FC<AdsterraBannerProps> = ({ className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const mediaQuery = window.matchMedia('(min-width: 1024px)');
    let configScript: HTMLScriptElement | null = null;
    let adScript: HTMLScriptElement | null = null;

    const loadAd = () => {
      // Do not request a desktop-sized ad on mobile/tablet screens.
      if (!mediaQuery.matches || configScript || adScript) return;

      const options = {
        key: ADSTERra_KEY,
        format: 'iframe' as const,
        height: 90,
        width: 728,
        params: {},
      };

      // Match the two-step code supplied by Adsterra: set atOptions first,
      // then load the publisher's external ad script inside this ad slot.
      window.atOptions = options;

      configScript = document.createElement('script');
      configScript.type = 'text/javascript';
      configScript.textContent = `window.atOptions = ${JSON.stringify(options)};`;

      adScript = document.createElement('script');
      adScript.type = 'text/javascript';
      adScript.setAttribute('data-cfasync', 'false');
      adScript.src = ADSTERra_SCRIPT_URL;
      adScript.async = true;

      container.append(configScript, adScript);
    };

    const unloadAd = () => {
      configScript?.remove();
      adScript?.remove();
      configScript = null;
      adScript = null;
      container.replaceChildren();

      if (window.atOptions?.key === ADSTERra_KEY) {
        delete window.atOptions;
      }
    };

    loadAd();
    mediaQuery.addEventListener('change', () => {
      if (mediaQuery.matches) loadAd();
      else unloadAd();
    });

    return () => {
      mediaQuery.removeEventListener('change', () => {
        if (mediaQuery.matches) loadAd();
        else unloadAd();
      });
      unloadAd();
    };
  }, []);

  return (
    <div
      className={`hidden lg:flex w-full justify-center overflow-hidden ${className}`}
      role="complementary"
      aria-label="Advertisement"
    >
      <div
        ref={containerRef}
        className="flex h-[90px] w-[728px] max-w-full items-center justify-center overflow-hidden"
        style={{ minHeight: 90 }}
      />
    </div>
  );
};
