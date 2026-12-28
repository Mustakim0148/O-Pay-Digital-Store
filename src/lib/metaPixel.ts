declare global {
  interface Window {
    fbq?: ((...args: any[]) => void) & {
      callMethod?: (...args: any[]) => void;
      queue?: any[][];
      loaded?: boolean;
      version?: string;
      push?: (...args: any[]) => void;
    };
    _fbq?: any;
  }
}

const META_PIXEL_SCRIPT_ID = 'opay-meta-pixel-script';
let initializedPixelId: string | null = null;
let lastTrackedPageKey: string | null = null;

export function sanitizeMetaPixelId(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  return /^\d{5,25}$/.test(digits) ? digits : '';
}

export function resolveMetaPixelId(settingsPixelId?: string | null): string {
  const fromSettings = sanitizeMetaPixelId(settingsPixelId);
  if (fromSettings) return fromSettings;
  const fromEnv =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_META_PIXEL_ID as string | undefined)
      : undefined;
  return sanitizeMetaPixelId(fromEnv);
}

function ensureFbqStub(): void {
  if (typeof window === 'undefined' || window.fbq) return;
  const fbq: any = function (...args: any[]) {
    if (fbq.callMethod) {
      fbq.callMethod.apply(fbq, args);
    } else {
      fbq.queue.push(args);
    }
  };
  if (!window._fbq) window._fbq = fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = '2.0';
  fbq.queue = [];
  window.fbq = fbq;
}

export function initMetaPixel(rawPixelId?: string | null): boolean {
  if (typeof window === 'undefined') return false;
  const pixelId = sanitizeMetaPixelId(rawPixelId);
  if (!pixelId) return false;

  if (initializedPixelId === pixelId && window.fbq) {
    return true;
  }

  ensureFbqStub();

  if (!document.getElementById(META_PIXEL_SCRIPT_ID)) {
    const script = document.createElement('script');
    script.id = META_PIXEL_SCRIPT_ID;
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    const firstScript = document.getElementsByTagName('script')[0];
    if (firstScript?.parentNode) {
      firstScript.parentNode.insertBefore(script, firstScript);
    } else {
      document.head.appendChild(script);
    }
  }

  window.fbq?.('init', pixelId);
  initializedPixelId = pixelId;
  lastTrackedPageKey = null;
  return true;
}

export function trackMetaPageView(pageKey?: string): void {
  if (typeof window === 'undefined' || !initializedPixelId || !window.fbq) return;
  const key = pageKey || window.location.pathname;
  if (lastTrackedPageKey === key) return;
  lastTrackedPageKey = key;
  window.fbq('track', 'PageView');
}

export function trackMetaViewContent(params: {
  id: string | number;
  name: string;
  category?: string;
  value: number;
  currency?: string;
}): void {
  if (typeof window === 'undefined' || !initializedPixelId || !window.fbq) return;
  window.fbq('track', 'ViewContent', {
    content_ids: [String(params.id)],
    content_name: params.name,
    content_category: params.category || undefined,
    content_type: 'product',
    value: Number.isFinite(params.value) ? Number(params.value) : 0,
    currency: params.currency || 'BDT',
  });
}

export function trackMetaInitiateCheckout(params: {
  id: string | number;
  name: string;
  category?: string;
  value: number;
  currency?: string;
}): void {
  if (typeof window === 'undefined' || !initializedPixelId || !window.fbq) return;
  window.fbq('track', 'InitiateCheckout', {
    content_ids: [String(params.id)],
    content_name: params.name,
    content_category: params.category || undefined,
    content_type: 'product',
    num_items: 1,
    value: Number.isFinite(params.value) ? Number(params.value) : 0,
    currency: params.currency || 'BDT',
  });
}

export function trackMetaContact(channel: string): void {
  if (typeof window === 'undefined' || !initializedPixelId || !window.fbq) return;
  window.fbq('track', 'Contact', {
    content_name: channel,
  });
}
