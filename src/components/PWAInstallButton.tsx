import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import type { Language } from '../types/game';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { soundFx } from '../utils/sound';

interface PWAInstallButtonProps {
  language: Language;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  language,
  compact = false,
}) => {
  const ne = language === 'ne';
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    soundFx.tap();
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label={ne ? 'एप इन्स्टल गर्नुहोस्' : 'Install Mero Sathi App'}
        className={
          compact
            ? 'inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-amber-500/15 px-3 text-xs font-semibold text-amber-300 ring-1 ring-amber-400/35 hover:bg-amber-500/25 whitespace-nowrap shrink-0'
            : 'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 text-xs font-semibold text-amber-300 ring-1 ring-amber-400/35 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0'
        }
      >
        <Download className="h-3.5 w-3.5" />
        <span>{ne ? 'इन्स्टल' : 'Install'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-slate-900 p-6 text-left shadow-2xl ring-1 ring-amber-400/35"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Mero Sathi"
                  className="h-12 w-12 rounded-xl ring-1 ring-amber-400/30"
                />
                <div>
                  <h3 className="font-display text-lg font-bold text-white leading-tight">
                    {ne ? 'Mero Sathi इन्स्टल गर्नुहोस्' : 'Install Mero Sathi'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {isIOS
                      ? ne
                        ? 'iPhone / iPad Safari'
                        : 'iPhone / iPad Safari'
                      : ne
                        ? 'Android / Desktop Chrome'
                        : 'Android / Desktop Browser'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 list-inside list-decimal space-y-2 text-xs leading-relaxed text-slate-200">
                <li>
                  {ne
                    ? 'Safari को तलको Share बटन (□↑) थिच्नुहोस्।'
                    : 'Tap the Share button (□↑) in Safari toolbar.'}
                </li>
                <li>
                  {ne
                    ? 'तल स्क्रोल गरेर "Add to Home Screen" छान्नुहोस्।'
                    : 'Scroll down and tap "Add to Home Screen".'}
                </li>
                <li>
                  {ne
                    ? 'माथि दायाँ "Add" थिच्नुहोस् — अब एप होम स्क्रिनमा आउँछ।'
                    : 'Tap "Add" — Mero Sathi now opens like a native app.'}
                </li>
              </ol>
            ) : (
              <ol className="mt-4 list-inside list-decimal space-y-2 text-xs leading-relaxed text-slate-200">
                <li>
                  {ne
                    ? 'ब्राउजरको दायाँ माथि रहेको तीन थोप्ला (⋮) मेनु थिच्नुहोस्।'
                    : 'Open the browser menu (⋮) in the top-right corner.'}
                </li>
                <li>
                  {ne
                    ? '"Install app" वा "Add to Home screen" छान्नुहोस्।'
                    : 'Select "Install app" or "Add to Home screen".'}
                </li>
                <li>
                  {ne
                    ? '"Install" पुष्टि गर्नुहोस् — अफलाइनमा पनि खेल चल्नेछ!'
                    : 'Confirm "Install" — games will even open offline!'}
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-amber-500 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              {ne ? 'बुझें' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
