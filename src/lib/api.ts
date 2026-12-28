import {
  createAdminBanner,
  createAdminCategory,
  createAdminProduct,
  createCustomerOrder,
  createCustomerReview,
  createCustomerSupportTicket,
  deleteAdminBanner,
  deleteAdminCategory,
  deleteAdminProduct,
  deleteAdminReview,
  fetchAdminBanners,
  fetchAdminCategories,
  fetchAdminCustomers,
  fetchAdminOrders,
  fetchAdminOverview,
  fetchAdminPaymentMethods,
  fetchAdminProducts,
  fetchAdminReviews,
  fetchAdminSettings,
  fetchAdminSupportTickets,
  fetchCustomerNotifications,
  fetchCustomerOrders,
  fetchCustomerSupportTickets,
  fetchPublicBootstrap,
  markAllCustomerNotificationsRead,
  reorderAdminBanners,
  reorderAdminCategories,
  reorderAdminProducts,
  submitCustomerOrderPayment,
  updateAdminBanner,
  updateAdminCategory,
  updateAdminCustomer,
  updateAdminOrder,
  updateAdminPaymentMethod,
  updateAdminProduct,
  updateAdminReview,
  updateAdminSettings,
  updateAdminSupportTicket,
  updateCurrentCustomerProfile,
  updateCustomerNotificationReadState,
} from './firestoreStore';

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
  let trimmed = url.trim().replace(/^["']+|["']+$/g, '');
  if (!trimmed) return '';
  if (/^(?:javascript|vbscript|data:text\/html):/i.test(trimmed)) return '';

  // Normalize Google Drive sharing links -> direct Google CDN image URL
  const driveFileMatch = trimmed.match(/^https?:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (driveFileMatch?.[1]) {
    return `https://lh3.googleusercontent.com/d/${driveFileMatch[1]}`;
  }
  const driveIdMatch = trimmed.match(/^https?:\/\/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i);
  if (driveIdMatch?.[1]) {
    return `https://lh3.googleusercontent.com/d/${driveIdMatch[1]}`;
  }

  // Normalize Dropbox sharing links -> raw=1
  if (/^https?:\/\/(?:www\.)?dropbox\.com\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      parsed.searchParams.delete('dl');
      parsed.searchParams.set('raw', '1');
      return parsed.toString();
    } catch {
      return trimmed;
    }
  }

  // Normalize GitHub blob links -> raw.githubusercontent.com
  const ghBlobMatch = trimmed.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i);
  if (ghBlobMatch) {
    return `https://raw.githubusercontent.com/${ghBlobMatch[1]}/${ghBlobMatch[2]}/${ghBlobMatch[3]}`;
  }

  // Normalize single Imgur page URL -> direct i.imgur.com image
  const imgurMatch = trimmed.match(/^https?:\/\/(?:www\.)?imgur\.com\/([a-zA-Z0-9]{5,12})\/?$/i);
  if (imgurMatch?.[1]) {
    return `https://i.imgur.com/${imgurMatch[1]}.jpg`;
  }

  if (/^(https?:)?\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  if (apiBaseUrl && trimmed.startsWith('/')) {
    return `${apiBaseUrl}${trimmed}`;
  }
  return trimmed;
}

export function getImageProxyUrl(url?: string | null): string {
  const resolved = resolveAssetUrl(url);
  if (!/^https?:\/\//i.test(resolved)) return '';
  if (resolved.includes('/api/media/proxy')) return resolved;
  const path = `/api/media/proxy?url=${encodeURIComponent(resolved)}`;
  return apiBaseUrl ? `${apiBaseUrl}${path}` : path;
}

export async function resolveExternalImageUrl(
  rawUrl: string
): Promise<{ ok: boolean; resolvedUrl?: string; changed?: boolean; error?: string }> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please paste an image URL.' };
  }
  const normalized = resolveAssetUrl(trimmed);
  if (!/^https?:\/\//i.test(normalized)) {
    return { ok: true, resolvedUrl: normalized, changed: normalized !== trimmed };
  }
  try {
    const endpoint = apiBaseUrl ? `${apiBaseUrl}/api/media/resolve` : '/api/media/resolve';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: normalized }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok && data?.resolvedUrl) {
      return {
        ok: true,
        resolvedUrl: String(data.resolvedUrl),
        changed: Boolean(data.changed) || String(data.resolvedUrl) !== trimmed,
      };
    }
    return {
      ok: false,
      error: data?.error || 'Could not load image from this URL.',
    };
  } catch {
    return { ok: true, resolvedUrl: normalized, changed: normalized !== trimmed };
  }
}

function parseJsonBody(body: BodyInit | null | undefined): any {
  if (typeof body !== 'string') return {};
  try {
    return JSON.parse(body);
  } catch {
    return {};
  }
}

function formatFirestoreClientError(err: unknown): Error {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed?.error) {
        const msg = String(parsed.error);
        if (msg.includes('Missing or insufficient permissions')) {
          return new Error(
            'Cloud database permission check failed. Please sign in with your Google Admin account to save changes.'
          );
        }
        return new Error(msg);
      }
    } catch {
      // Not a JSON FirestoreErrorInfo string
    }
    return err;
  }
  return new Error(String(err || 'Database request failed.'));
}

async function dispatchFirestoreRoute(path: string, options: RequestInit): Promise<{ handled: boolean; data?: any }> {
  const method = (options.method || 'GET').toUpperCase();
  const cleanPath = path.split('?')[0];
  const body = parseJsonBody(options.body);

  // Storefront Public & Customer Routes
  if (cleanPath === '/api/store/bootstrap' && method === 'GET') {
    return { handled: true, data: await fetchPublicBootstrap() };
  }
  if (cleanPath === '/api/store/orders' && method === 'GET') {
    return { handled: true, data: await fetchCustomerOrders() };
  }
  if (cleanPath === '/api/store/notifications' && method === 'GET') {
    return { handled: true, data: await fetchCustomerNotifications() };
  }
  if (cleanPath === '/api/store/notifications/read-all' && method === 'POST') {
    return { handled: true, data: await markAllCustomerNotificationsRead() };
  }
  let match = cleanPath.match(/^\/api\/store\/notifications\/(\d+)$/);
  if (match && method === 'PATCH') {
    return { handled: true, data: await updateCustomerNotificationReadState(Number(match[1]), Boolean(body?.is_read)) };
  }
  if (cleanPath === '/api/store/support' && method === 'GET') {
    return { handled: true, data: await fetchCustomerSupportTickets() };
  }
  if (cleanPath === '/api/store/support' && method === 'POST') {
    return { handled: true, data: await createCustomerSupportTicket(body) };
  }
  if (cleanPath === '/api/store/reviews' && method === 'POST') {
    return { handled: true, data: await createCustomerReview(body) };
  }
  if (cleanPath === '/api/orders' && method === 'POST') {
    return { handled: true, data: await createCustomerOrder(body) };
  }
  match = cleanPath.match(/^\/api\/(?:store\/)?orders\/(\d+)\/submit-payment$/);
  if (match && method === 'POST') {
    return { handled: true, data: await submitCustomerOrderPayment(Number(match[1]), body) };
  }
  if (cleanPath === '/api/auth/profile' && method === 'PATCH') {
    return { handled: true, data: await updateCurrentCustomerProfile(body?.name || '', body?.phone || '') };
  }

  // Admin Overview & Categories
  if (cleanPath === '/api/admin/overview' && method === 'GET') {
    return { handled: true, data: await fetchAdminOverview() };
  }
  if (cleanPath === '/api/admin/categories' && method === 'GET') {
    return { handled: true, data: await fetchAdminCategories() };
  }
  if (cleanPath === '/api/admin/categories' && method === 'POST') {
    return { handled: true, data: await createAdminCategory(body) };
  }
  if (cleanPath === '/api/admin/categories/reorder' && method === 'POST') {
    return { handled: true, data: await reorderAdminCategories(body?.orderedIds || []) };
  }
  match = cleanPath.match(/^\/api\/admin\/categories\/(\d+)$/);
  if (match) {
    const id = Number(match[1]);
    if (method === 'PATCH') return { handled: true, data: await updateAdminCategory(id, body) };
    if (method === 'DELETE') return { handled: true, data: await deleteAdminCategory(id) };
  }

  // Admin Products
  if (cleanPath === '/api/admin/products' && method === 'GET') {
    return { handled: true, data: await fetchAdminProducts() };
  }
  if (cleanPath === '/api/admin/products' && method === 'POST') {
    return { handled: true, data: await createAdminProduct(body) };
  }
  if (cleanPath === '/api/admin/products/reorder' && method === 'POST') {
    return { handled: true, data: await reorderAdminProducts(body?.orderedIds || []) };
  }
  match = cleanPath.match(/^\/api\/admin\/products\/(\d+)$/);
  if (match) {
    const id = Number(match[1]);
    if (method === 'PATCH') return { handled: true, data: await updateAdminProduct(id, body) };
    if (method === 'DELETE') return { handled: true, data: await deleteAdminProduct(id) };
  }

  // Admin Banners
  if (cleanPath === '/api/admin/banners' && method === 'GET') {
    return { handled: true, data: await fetchAdminBanners() };
  }
  if (cleanPath === '/api/admin/banners' && method === 'POST') {
    return { handled: true, data: await createAdminBanner(body) };
  }
  if (cleanPath === '/api/admin/banners/reorder' && method === 'POST') {
    return { handled: true, data: await reorderAdminBanners(body?.orderedIds || []) };
  }
  match = cleanPath.match(/^\/api\/admin\/banners\/(\d+)$/);
  if (match) {
    const id = Number(match[1]);
    if (method === 'PATCH') return { handled: true, data: await updateAdminBanner(id, body) };
    if (method === 'DELETE') return { handled: true, data: await deleteAdminBanner(id) };
  }

  // Admin Payment Methods
  if (cleanPath === '/api/admin/payment-methods' && method === 'GET') {
    return { handled: true, data: await fetchAdminPaymentMethods() };
  }
  match = cleanPath.match(/^\/api\/admin\/payment-methods\/(\d+)$/);
  if (match && method === 'PATCH') {
    return { handled: true, data: await updateAdminPaymentMethod(Number(match[1]), body) };
  }

  // Admin Orders
  if (cleanPath === '/api/admin/orders' && method === 'GET') {
    return { handled: true, data: await fetchAdminOrders() };
  }
  match = cleanPath.match(/^\/api\/admin\/orders\/(\d+)$/);
  if (match && method === 'PATCH') {
    return { handled: true, data: await updateAdminOrder(Number(match[1]), body) };
  }

  // Admin Customers
  if (cleanPath === '/api/admin/customers' && method === 'GET') {
    return { handled: true, data: await fetchAdminCustomers() };
  }
  match = cleanPath.match(/^\/api\/admin\/customers\/(\d+)$/);
  if (match && method === 'PATCH') {
    return { handled: true, data: await updateAdminCustomer(Number(match[1]), body) };
  }

  // Admin Support
  if (cleanPath === '/api/admin/support' && method === 'GET') {
    return { handled: true, data: await fetchAdminSupportTickets() };
  }
  match = cleanPath.match(/^\/api\/admin\/support\/(\d+)$/);
  if (match && method === 'PATCH') {
    return { handled: true, data: await updateAdminSupportTicket(Number(match[1]), body) };
  }

  // Admin Reviews
  if (cleanPath === '/api/admin/reviews' && method === 'GET') {
    return { handled: true, data: await fetchAdminReviews() };
  }
  match = cleanPath.match(/^\/api\/admin\/reviews\/(\d+)$/);
  if (match) {
    const id = Number(match[1]);
    if (method === 'PATCH') return { handled: true, data: await updateAdminReview(id, body) };
    if (method === 'DELETE') return { handled: true, data: await deleteAdminReview(id) };
  }

  // Admin Settings
  if (cleanPath === '/api/admin/settings' && method === 'GET') {
    return { handled: true, data: await fetchAdminSettings() };
  }
  if (cleanPath === '/api/admin/settings' && (method === 'PATCH' || method === 'PUT')) {
    return { handled: true, data: await updateAdminSettings(body) };
  }

  return { handled: false };
}

export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  try {
    const fsRes = await dispatchFirestoreRoute(path, options);
    if (fsRes.handled) {
      return fsRes.data as T;
    }
  } catch (err) {
    throw formatFirestoreClientError(err);
  }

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

let defaultCurrencySpace = false;

export function setCurrencySpace(withSpace: boolean): void {
  defaultCurrencySpace = Boolean(withSpace);
}

export function formatMoney(amount: number, symbol = '৳', withSpace = defaultCurrencySpace): string {
  const spacer = withSpace ? ' ' : '';
  return `${symbol}${spacer}${Number(amount || 0).toLocaleString('en-BD', {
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
