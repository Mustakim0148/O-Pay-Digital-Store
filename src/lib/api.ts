let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (inMemoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const message =
      typeof data === 'object' && data && 'error' in data
        ? String((data as any).error)
        : `Request failed (${res.status})`;
    throw new Error(message);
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
