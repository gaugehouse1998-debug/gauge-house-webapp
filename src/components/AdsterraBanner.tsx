import React, { useEffect, useRef } from 'react';

const AD_UNITS = {
  content: {
    desktop: { key: '43df53ef9c9a26c6362639a55a9e409d', width: 728, height: 90 },
    mobile: { key: '0e6b84d0d1657077656421b1079c9274', width: 320, height: 50 },
  },
  // Add unique Adsterra zone keys here after creating the new banner units.
  header: {
    desktop: { key: '', width: 728, height: 90 },
    mobile: { key: '', width: 320, height: 50 },
  },
  footer: {
    desktop: { key: '', width: 728, height: 90 },
    mobile: { key: '', width: 320, height: 50 },
  },
} as const;

type AdsterraPlacement = keyof typeof AD_UNITS;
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
  placement?: AdsterraPlacement;
}

/**
 * Existing in-content banner stays active. Header/footer slots stay collapsed
 * until their own unique desktop and mobile Adsterra zone keys are configured.
 */
export const AdsterraBanner: React.FC<AdsterraBannerProps> = ({
  className = '',
  placement = 'content',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const placementUnits = AD_UNITS[placement];
  const hasConfiguredUnit = Boolean(placementUnits.desktop.key || placementUnits.mobile.key);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !hasConfiguredUnit) return;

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
      const unit = desktopQuery.matches ? placementUnits.desktop : placementUnits.mobile;

      if (!unit.key) {
        container.style.width = '0px';
        container.style.height = '0px';
        container.style.minHeight = '0px';
        return;
      }

      const options = {
        key: unit.key,
        format: 'iframe' as const,
        height: unit.height,
        width: unit.width,
        params: {},
      };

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
  }, [hasConfiguredUnit, placement, placementUnits]);

  if (!hasConfiguredUnit) return null;

  return (
    <div className={`flex w-full justify-center overflow-hidden ${className}`} role="complementary" aria-label="Advertisement">
      <div
        ref={containerRef}
        className="mx-auto flex max-w-full items-center justify-center overflow-hidden"
        style={{ width: 320, height: 50, minHeight: 50 }}
      />
    </div>
  );
};
