import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallBannerProps {
  storeName?: string;
}

const DISMISS_KEY = 'opay_pwa_banner_dismissed';

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({ storeName = 'O-Pay' }) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (isInstalled || dismissed || !isInstallable) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    await install();
  };

  return (
    <div
      role="region"
      aria-label={`Install ${storeName} App`}
      className="fixed bottom-20 sm:bottom-5 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-40 sm:w-auto sm:min-w-[380px] sm:max-w-[440px]"
    >
      <div className="opay-slide-up flex items-center gap-3 rounded-2xl border border-slate-100 bg-white px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-[0_12px_36px_rgba(15,23,42,0.14)]">
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#e6f3ff] text-[#0088ff] flex items-center justify-center shrink-0">
          <Download className="w-5 h-5" strokeWidth={2} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900 leading-tight truncate">
            Install App
          </p>
          <p className="text-xs text-slate-500 leading-snug truncate mt-0.5">
            Install the app for better experience
          </p>
        </div>

        <button
          type="button"
          onClick={handleInstallClick}
          className="px-4 sm:px-5 py-2 rounded-xl bg-[#0088ff] hover:bg-[#0074dc] active:bg-[#0064c2] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Install
        </button>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install banner"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

