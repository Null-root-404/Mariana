import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [showSharePreview, setShowSharePreview] = useState(false);

  return (
    <div className="space-y-2.5 pt-1">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          App &amp; Share Preview
        </p>
      </div>

      {/* App icon card so users can preview the Android home-screen icon */}
      <div className="p-3 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-2.5">
        <div className="flex items-center gap-3">
          <img
            src="/pwa-192x192.png"
            alt="Mariana app icon"
            className="w-12 h-12 rounded-[14px] shadow-sm border border-slate-200/60 dark:border-slate-700/60 shrink-0 object-cover"
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight truncate">
              Mariana
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
              Android home-screen icon &amp; app
            </p>
          </div>
        </div>

        {isInstalled ? (
          <div className="w-full px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200/70 dark:border-emerald-900/60 text-xs text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Installed as an app
          </div>
        ) : isInstallable ? (
          <button
            type="button"
            onClick={() => void install()}
            className="w-full h-10 px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer shadow-sm"
          >
            <Download className="w-4 h-4" />
            Install Mariana App
          </button>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="w-full h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              {isAndroid
                ? 'Add to Android Home Screen'
                : isIOS
                ? 'Install on iPhone / iPad'
                : 'Install as App'}
            </button>
            {showGuide && (
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                {isIOS ? (
                  <>
                    1. Tap the <strong>Share</strong> button in Safari.
                    <br />
                    2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  </>
                ) : (
                  <>
                    1. Open Chrome menu (<strong>⋮</strong>) in the top corner.
                    <br />
                    2. Tap <strong>Install app</strong> or{' '}
                    <strong>Add to Home screen</strong>.
                    <br />
                    3. Launch Mariana directly from your phone icon.
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* Collapsible Share Link Card Preview */}
        <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => setShowSharePreview((v) => !v)}
            className="w-full flex items-center justify-between py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <span>Preview shared link card</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                showSharePreview ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showSharePreview && (
            <div className="mt-2 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0d1117]">
              <img
                src="/og-image.jpg"
                alt="Mariana shared link banner"
                className="w-full aspect-[1200/630] object-cover block"
              />
              <div className="p-2.5 space-y-0.5">
                <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  Mariana — AI Chat &amp; Live Voice Assistant
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  Chat and talk naturally with Mariana in Urdu, Hindi, and English. Fast AI assistant for live voice, coding, math, physics, writing, and photo analysis.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
