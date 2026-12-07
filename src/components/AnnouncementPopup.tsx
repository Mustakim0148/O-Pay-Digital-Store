import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { SafeImage } from './SafeImage';
import type { SiteSettings } from '../types';

interface AnnouncementPopupProps {
  open: boolean;
  settings: SiteSettings;
  onClose: () => void;
  onNavigatePath?: (path: string) => void;
}

function getSafePopupHref(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^(?:javascript|vbscript|data):/i.test(trimmed)) return '';
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export const AnnouncementPopup: React.FC<AnnouncementPopupProps> = ({
  open,
  settings,
  onClose,
  onNavigatePath,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || !settings.popup_enabled) return null;

  const mode = settings.popup_mode || 'image_and_text';
  const hasImage = (mode === 'image_only' || mode === 'image_and_text') && Boolean(settings.popup_image_url?.trim());
  const hasText = (mode === 'text_only' || mode === 'image_and_text') && Boolean(settings.popup_text?.trim());
  const showButton = Boolean(settings.popup_button_enabled && settings.popup_button_text?.trim());

  if (!hasImage && !hasText && !showButton) {
    return null;
  }

  const safeHref = getSafePopupHref(settings.popup_button_url);
  const isExternal = /^https?:\/\//i.test(safeHref);
  const buttonLabel = settings.popup_button_text?.trim() || 'Click Here';

  const renderCtaButton = () => {
    if (!showButton) return null;
    if (safeHref) {
      if (isExternal) {
        return (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
          >
            {buttonLabel}
          </a>
        );
      }
      return (
        <button
          type="button"
          onClick={() => {
            onNavigatePath?.(safeHref);
            onClose();
          }}
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
        >
          {buttonLabel}
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={onClose}
        className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
      >
        {buttonLabel}
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Store Announcement"
      onClick={onClose}
    >
      <div
        className={`relative w-full ${
          mode === 'image_and_text' && hasImage ? 'max-w-2xl' : 'max-w-md sm:max-w-lg'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top-Right Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close announcement"
          className="absolute -top-3 -right-3 z-20 w-8 h-8 rounded-full bg-white text-slate-900 hover:bg-slate-100 border border-slate-200 shadow-md flex items-center justify-center transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <X className="w-4 h-4 stroke-[2.5]" />
        </button>

        {/* Modal Body */}
        <div className="bg-white rounded-xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
          {mode === 'image_only' ? (
            <div className="flex flex-col">
              {hasImage && (
                <div className="w-full bg-slate-50">
                  <SafeImage
                    src={settings.popup_image_url}
                    alt="Store Announcement"
                    className="w-full max-h-[75vh] object-contain"
                  />
                </div>
              )}
              {showButton && (
                <div className="px-5 py-4 bg-white border-t border-slate-100 flex justify-center">
                  {renderCtaButton()}
                </div>
              )}
            </div>
          ) : mode === 'text_only' || !hasImage ? (
            <div className="p-6 sm:p-8 space-y-5 text-center">
              {hasText && (
                <p className="text-sm sm:text-base text-slate-800 leading-relaxed whitespace-pre-line font-medium">
                  {settings.popup_text}
                </p>
              )}
              {showButton && <div className="pt-1 flex justify-center">{renderCtaButton()}</div>}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="bg-slate-100 min-h-[200px] max-h-[360px]">
                <SafeImage
                  src={settings.popup_image_url}
                  alt="Store Announcement"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 sm:p-6 flex flex-col justify-center items-start gap-4 bg-white">
                {hasText && (
                  <p className="text-sm sm:text-[15px] text-slate-800 leading-relaxed whitespace-pre-line font-medium">
                    {settings.popup_text}
                  </p>
                )}
                {renderCtaButton()}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
