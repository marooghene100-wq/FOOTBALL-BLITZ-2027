import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => {
          void install();
        }}
        className={`flex items-center justify-center gap-1.5 rounded-xl border-2 border-emerald-400/70 bg-gradient-to-b from-emerald-500 to-emerald-700 font-display font-extrabold tracking-wider text-white shadow-[0_3px_0_#064e3b] hover:brightness-110 active:translate-y-0.5 transition-transform cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'min-h-[40px] px-3.5 py-2 text-sm'
        }`}
      >
        <Download className="h-4 w-4" strokeWidth={2.5} />
        <span>INSTALL OFFLINE APP</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          data-testid="pwa-install-ios-btn"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 font-display font-extrabold tracking-wider text-sky-200 hover:bg-sky-500/25 transition-colors cursor-pointer ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'min-h-[40px] px-3.5 py-2 text-sm'
          }`}
        >
          <Download className="h-4 w-4" strokeWidth={2.4} />
          <span>INSTALL ON IOS</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border-2 border-[#3b608f] bg-[#0f1c33] p-5 text-left shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display text-2xl font-extrabold tracking-wide text-white">
                INSTALL FOOTBALL BLITZ 2027
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-slate-200 leading-relaxed">
                1. Tap the <strong className="text-sky-300">Share</strong> button in Safari.
                <br />
                2. Scroll down and tap{' '}
                <strong className="text-sky-300">Add to Home Screen</strong> for full offline play.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl bg-sky-400 py-2 font-display text-base font-extrabold tracking-wider text-[#071525] cursor-pointer"
              >
                GOT IT
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
