import React, { useEffect, useRef } from 'react';
import type { Language } from '../types/game';

const NATIVE_CONTAINER_ID = 'container-a68aaf55ec2595db47934d34775f4c68';
const NATIVE_SCRIPT_SRC = 'https://bauval.org/21/a68aaf55ec2595db47934d34775f4c68';

const BANNER_320X50_HTML = `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        background: transparent;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 320px;
        height: 50px;
      }
    </style>
  </head>
  <body>
    <script>
      atOptions = {
        'key' : '7b25a7f811bdc5634d0b9526d09710ac',
        'format' : 'iframe',
        'height' : 50,
        'width' : 320,
        'params' : {}
      };
    </script>
    <script data-cfasync="false" src="https://bauval.org/22/7b25a7f811bdc5634d0b9526d09710ac"></script>
  </body>
</html>`;

const BANNER_728X90_HTML = `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        background: transparent;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 728px;
        height: 90px;
      }
    </style>
  </head>
  <body>
    <script>
      atOptions = {
        'key' : 'f3596654ca916159b03ae307705ea91f',
        'format' : 'iframe',
        'height' : 90,
        'width' : 728,
        'params' : {}
      };
    </script>
    <script data-cfasync="false" src="https://bauval.org/22/f3596654ca916159b03ae307705ea91f"></script>
  </body>
</html>`;

/**
 * Responsive Adsterra top banner inside sandboxed iframes:
 * - 320×50 on mobile
 * - 728×90 on tablet & desktop (md+)
 * Isolated so global atOptions / document.write never conflicts with React.
 */
export const AdsterraTopBanner: React.FC<{ language: Language }> = ({ language }) => {
  const ne = language === 'ne';
  return (
    <aside
      aria-label={ne ? 'विज्ञापन' : 'Advertisement'}
      className="mx-auto flex w-full max-w-6xl flex-col items-center justify-center px-4 pt-3"
    >
      <div className="mb-1 text-[10px] uppercase tracking-widest text-slate-500">
        {ne ? 'विज्ञापन' : 'Sponsored'}
      </div>

      {/* Mobile 320×50 */}
      <div className="flex h-[50px] w-[320px] max-w-full items-center justify-center overflow-hidden rounded-lg bg-slate-900/40 md:hidden">
        <iframe
          title="Adsterra 320x50 Banner"
          srcDoc={BANNER_320X50_HTML}
          width={320}
          height={50}
          scrolling="no"
          frameBorder={0}
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          className="h-[50px] w-[320px] border-0"
        />
      </div>

      {/* Desktop / Tablet 728×90 */}
      <div className="hidden h-[90px] w-[728px] max-w-full items-center justify-center overflow-hidden rounded-xl bg-slate-900/40 md:flex">
        <iframe
          title="Adsterra 728x90 Leaderboard"
          srcDoc={BANNER_728X90_HTML}
          width={728}
          height={90}
          scrolling="no"
          frameBorder={0}
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          className="h-[90px] w-[728px] border-0"
        />
      </div>
    </aside>
  );
};

/**
 * Reusable inline responsive Adsterra banner (320×50 mobile / 728×90 desktop)
 * safe to place inside scrollable sections between cards or views.
 */
export const AdsterraInlineBanner: React.FC<{ language: Language; className?: string }> = ({
  language,
  className = '',
}) => {
  const ne = language === 'ne';
  return (
    <aside
      aria-label={ne ? 'विज्ञापन' : 'Advertisement'}
      className={`flex w-full flex-col items-center justify-center py-1 ${className}`}
    >
      <div className="mb-1 text-[10px] uppercase tracking-widest text-slate-500">
        {ne ? 'विज्ञापन' : 'Sponsored'}
      </div>

      {/* Mobile 320×50 */}
      <div className="flex h-[50px] w-[320px] max-w-full items-center justify-center overflow-hidden rounded-lg bg-slate-900/40 md:hidden">
        <iframe
          title="Adsterra Inline 320x50 Banner"
          srcDoc={BANNER_320X50_HTML}
          width={320}
          height={50}
          scrolling="no"
          frameBorder={0}
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          className="h-[50px] w-[320px] border-0"
        />
      </div>

      {/* Desktop / Tablet 728×90 */}
      <div className="hidden h-[90px] w-[728px] max-w-full items-center justify-center overflow-hidden rounded-xl bg-slate-900/40 md:flex">
        <iframe
          title="Adsterra Inline 728x90 Leaderboard"
          srcDoc={BANNER_728X90_HTML}
          width={728}
          height={90}
          scrolling="no"
          frameBorder={0}
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          className="h-[90px] w-[728px] border-0"
        />
      </div>
    </aside>
  );
};

/**
 * Adsterra Native Banner slot injected cleanly via useEffect.
 * Re-initializes safely whenever the user returns from a game back to the hub.
 */
export const AdsterraNativeBanner: React.FC<{ language: Language }> = ({ language }) => {
  const ne = language === 'ne';
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    // Remove any previous injected instance so returning from a game re-renders cleanly
    const prevScript = document.querySelector<HTMLScriptElement>(
      `script[data-adsterra-native="true"]`,
    );
    if (prevScript) prevScript.remove();
    host.innerHTML = '';

    const container = document.createElement('div');
    container.id = NATIVE_CONTAINER_ID;
    host.appendChild(container);

    const script = document.createElement('script');
    script.async = true;
    script.setAttribute('fetchpriority', 'high');
    script.setAttribute('data-cfasync', 'false');
    script.setAttribute('data-adsterra-native', 'true');
    script.src = NATIVE_SCRIPT_SRC;
    host.appendChild(script);

    return () => {
      script.remove();
      host.innerHTML = '';
    };
  }, []);

  return (
    <aside
      aria-label={ne ? 'विज्ञापन' : 'Advertisement'}
      className="mx-auto w-full max-w-6xl px-4 pb-24 pt-2 md:px-6 md:pb-8"
    >
      <div className="mb-1.5 text-center text-[10px] uppercase tracking-widest text-slate-500">
        {ne ? 'विज्ञापन' : 'Sponsored'}
      </div>
      <div
        ref={hostRef}
        className="min-h-[60px] w-full overflow-hidden rounded-2xl bg-slate-900/40 px-2 py-2"
      />
    </aside>
  );
};
