import React, { useMemo } from 'react';

const ADSTERra_SCRIPT_BASE = 'https://bauval.org/22/';

interface SideRailUnit {
  key: string;
  width: number;
  height: number;
}

const LEFT_UNIT: SideRailUnit = {
  key: '5369740bd7d813eecdf67272329c8b27',
  width: 160,
  height: 600,
};

const RIGHT_UNIT: SideRailUnit = {
  key: 'a413435e520c100c8e3dc0f310144d81',
  width: 160,
  height: 300,
};

const createAdDocument = (unit: SideRailUnit) => {
  const options = {
    key: unit.key,
    format: 'iframe',
    height: unit.height,
    width: unit.width,
    params: {},
  };

  return `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=${unit.width}, initial-scale=1">
    <style>
      html, body { margin: 0; padding: 0; width: ${unit.width}px; height: ${unit.height}px; overflow: hidden; background: transparent; }
    </style>
  </head>
  <body>
    <script type="text/javascript">var atOptions = ${JSON.stringify(options)};</script>
    <script data-cfasync="false" type="text/javascript" src="${ADSTERra_SCRIPT_BASE}${unit.key}"></script>
  </body>
</html>`;
};

/**
 * Uses the two newly supplied vertical Adsterra units in desktop side rails.
 * The rails only appear on very wide screens, outside the 1280px storefront
 * content area, so they never cover navigation or product content.
 */
export const AdsterraSideRails: React.FC = () => {
  const leftDocument = useMemo(() => createAdDocument(LEFT_UNIT), []);
  const rightDocument = useMemo(() => createAdDocument(RIGHT_UNIT), []);

  return (
    <>
      <aside
        className="hidden min-[1640px]:block fixed z-30"
        style={{
          top: '140px',
          left: 'calc((100vw - 1280px) / 2 - 170px)',
          width: LEFT_UNIT.width,
          height: LEFT_UNIT.height,
        }}
        aria-label="Advertisement"
      >
        <iframe
          title="Gauge House left sidebar advertisement"
          srcDoc={leftDocument}
          width={LEFT_UNIT.width}
          height={LEFT_UNIT.height}
          loading="lazy"
          scrolling="no"
          style={{ border: 0, display: 'block', overflow: 'hidden' }}
        />
      </aside>

      <aside
        className="hidden min-[1640px]:block fixed z-30"
        style={{
          top: '210px',
          right: 'calc((100vw - 1280px) / 2 - 170px)',
          width: RIGHT_UNIT.width,
          height: RIGHT_UNIT.height,
        }}
        aria-label="Advertisement"
      >
        <iframe
          title="Gauge House right sidebar advertisement"
          srcDoc={rightDocument}
          width={RIGHT_UNIT.width}
          height={RIGHT_UNIT.height}
          loading="lazy"
          scrolling="no"
          style={{ border: 0, display: 'block', overflow: 'hidden' }}
        />
      </aside>
    </>
  );
};
