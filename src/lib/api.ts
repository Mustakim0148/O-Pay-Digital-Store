let inMemoryToken: string | null = null;
let apiBaseUrl = '';

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function setApiBaseUrl(url: string): void {
  let cleaned = url.trim().replace(/\/+$/, '');
  if (cleaned && !/^https?:\/\//i.test(cleaned)) {
    cleaned = `https://${cleaned}`;
  }
  apiBaseUrl = cleaned;
}

export function getApiBaseUrl(): string {
  return apiBaseUrl;
}

export function resolveAssetUrl(url?: string | null): string {
  if (!url) return '';
  if (/^(https?:)?\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  if (apiBaseUrl && url.startsWith('/')) {
    return `${apiBaseUrl}${url}`;
  }
  return url;
}

export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (inMemoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const targetUrl =
    apiBaseUrl && path.startsWith('/') ? `${apiBaseUrl}${path}` : path;

  let res: Response;
  try {
    res = await fetch(targetUrl, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(
      'Unable to reach the Store Server API. Check that your live O-Pay Store Server URL is online and publicly accessible.'
    );
  }

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json() : await res.text();

  if (!res.ok) {
    const message =
      typeof data === 'object' && data && 'error' in data
        ? String((data as any).error)
        : `Store server returned HTTP ${res.status}. Make sure your main O-Pay backend is deployed at this URL.`;
    throw new Error(message);
  }

  if (path.startsWith('/api/') && !isJson) {
    throw new Error(
      'This URL returned a webpage instead of the O-Pay Store API. Enter your main O-Pay backend URL.'
    );
  }

  return data as T;
}

export function formatMoney(amount: number, symbol = '৳'): string {
  return `${symbol}${Number(amount || 0).toLocaleString('en-BD', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function formatDateTime(iso: string): string {
  if (!iso) return '';
  const normalized = iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-BD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getWhatsappUrl(phone?: string | null, message?: string): string {
  const digits = (phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '#';
  const normalized = digits.startsWith('0') && digits.length === 11 ? `88${digits}` : digits;
  if (message && message.trim()) {
    return `https://wa.me/${normalized}?text=${encodeURIComponent(message.trim())}`;
  }
  return `https://wa.me/${normalized}`;
}

export function buildProductWhatsappMessage(params: {
  storeName?: string;
  productName: string;
  packageLabel?: string | null;
  quantity?: number;
  totalPrice?: number;
  currencySymbol?: string;
  customInputs?: Record<string, string>;
}): string {
  const {
    storeName = 'O-Pay',
    productName,
    packageLabel,
    quantity = 1,
    totalPrice,
    currencySymbol = '৳',
    customInputs,
  } = params;

  const lines = [`Hello ${storeName}, I want to buy:`, `Product: ${productName}`];
  if (packageLabel) lines.push(`Package: ${packageLabel}`);
  if (quantity > 1) lines.push(`Quantity: ${quantity}`);
  if (typeof totalPrice === 'number') {
    lines.push(`Price: ${formatMoney(totalPrice, currencySymbol)}`);
  }
  if (customInputs) {
    const entries = Object.entries(customInputs).filter(([, v]) => v && v.trim());
    if (entries.length > 0) {
      lines.push(`Details: ${entries.map(([k, v]) => `${k}: ${v.trim()}`).join(', ')}`);
    }
  }
  return lines.join('\n');
}
