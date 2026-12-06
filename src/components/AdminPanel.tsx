import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FolderTree,
  GripVertical,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Plus,
  Search,
  Settings,
  Shield,
  ShoppingCart,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  apiFetch,
  formatDateTime,
  formatMoney,
  resolveAssetUrl,
  resolveExternalImageUrl,
  setAuthToken,
} from '../lib/api';
import { ADMIN_BOOTSTRAP_EMAIL, firebaseAuth, signInWithGooglePopup, signOutFirebase } from '../firebase';
import { ensureAdminSeedDefaults, isFirebaseAdminUser } from '../lib/firestoreStore';
import { SafeImage } from './SafeImage';
import type {
  Banner,
  Category,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Product,
  ProductPackage,
  ProductRequiredField,
  Review,
  SiteSettings,
  SupportTicket,
  User,
} from '../types';

interface AdminPanelProps {
  user: User | null;
  onAuthenticated: (user: User, token: string) => void;
  onCatalogMutated: () => void;
  onExitAdmin?: () => void;
  onLogout?: () => void;
  storeUrl?: string;
  onStoreUrlChange?: (url: string) => void;
}

type AdminTab =
  | 'overview'
  | 'categories'
  | 'products'
  | 'banners'
  | 'orders'
  | 'payments'
  | 'customers'
  | 'settings';

export const AdminPanel: React.FC<AdminPanelProps> = ({
  user,
  onAuthenticated,
  onCatalogMutated,
  onExitAdmin,
  onLogout,
  storeUrl = '',
  onStoreUrlChange,
}) => {
  const [passcodeInput, setPasscodeInput] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(() => Boolean(onStoreUrlChange) && !storeUrl);
  const [serverUrlDraft, setServerUrlDraft] = useState(storeUrl);
  const [serverTestStatus, setServerTestStatus] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [serverTestMessage, setServerTestMessage] = useState('');
  const [newAdminPasscode, setNewAdminPasscode] = useState('');
  const [cloudConnected, setCloudConnected] = useState(false);
  const [cloudConnecting, setCloudConnecting] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Admin Data
  const [overview, setOverview] = useState<any>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderFilter, setOrderFilter] = useState<string>('All');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [editOrderStatus, setEditOrderStatus] = useState<OrderStatus>('Payment Review');
  const [editPayStatus, setEditPayStatus] = useState<PaymentStatus>('pending_review');
  const [editDeliveryInfo, setEditDeliveryInfo] = useState('');
  const [editAdminNotes, setEditAdminNotes] = useState('');

  const [categories, setCategories] = useState<Category[]>([]);
  const [dragCatId, setDragCatId] = useState<number | null>(null);
  const [catFormOpen, setCatFormOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [catName, setCatName] = useState('');
  const [catParentId, setCatParentId] = useState<string>('');
  const [catDesc, setCatDesc] = useState('');
  const [catIcon, setCatIcon] = useState('Layers');
  const [catImage, setCatImage] = useState('');
  const [catBanner, setCatBanner] = useState('');
  const [catVisible, setCatVisible] = useState(true);
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<number | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [productCatFilter, setProductCatFilter] = useState<string>('all');
  const [prodFormOpen, setProdFormOpen] = useState(false);
  const [editingProdId, setEditingProdId] = useState<number | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodCatId, setProdCatId] = useState<string>('');
  const [prodSubcatId, setProdSubcatId] = useState<string>('');
  const [prodImage, setProdImage] = useState('');
  const [prodPrice, setProdPrice] = useState('100');
  const [prodDiscount, setProdDiscount] = useState('');
  const [prodStock, setProdStock] = useState<'in_stock' | 'low_stock' | 'out_of_stock'>('in_stock');
  const [prodType, setProdType] = useState<'game_topup' | 'subscription' | 'digital_product'>('game_topup');
  const [prodDeliveryMethod, setProdDeliveryMethod] = useState<'manual' | 'digital_code' | 'api_future'>('manual');
  const [prodEstDelivery, setProdEstDelivery] = useState('5–15 Minutes');
  const [prodBuyButtonText, setProdBuyButtonText] = useState('');
  const [prodInstructions, setProdInstructions] = useState('');
  const [prodStatus, setProdStatus] = useState<'active' | 'draft' | 'archived'>('active');
  const [prodFeatured, setProdFeatured] = useState(false);
  const [prodBestseller, setProdBestseller] = useState(false);
  const [prodPackages, setProdPackages] = useState<ProductPackage[]>([]);
  const [prodFields, setProdFields] = useState<ProductRequiredField[]>([]);
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<number | null>(null);

  const [banners, setBanners] = useState<Banner[]>([]);
  const [bannerFormOpen, setBannerFormOpen] = useState(false);
  const [editingBannerId, setEditingBannerId] = useState<number | null>(null);
  const [bannerImage, setBannerImage] = useState('');
  const [bannerActive, setBannerActive] = useState(true);
  const [confirmDeleteBannerId, setConfirmDeleteBannerId] = useState<number | null>(null);

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(null);

  const navTabs: Array<{ id: AdminTab; label: string; icon: any; count?: number }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'categories', label: 'Categories', icon: FolderTree, count: categories.length },
    { id: 'products', label: 'Products', icon: Package, count: products.length },
    { id: 'banners', label: 'Banners', icon: ImageIcon, count: banners.length },
    { id: 'orders', label: 'Orders', icon: ShoppingCart, count: orders.length },
    { id: 'payments', label: 'Payment Methods', icon: CreditCard },
    { id: 'customers', label: 'Customers & Support', icon: Users },
    { id: 'settings', label: 'Store Settings', icon: Settings },
  ];

  const [prodImgStatus, setProdImgStatus] = useState<'empty' | 'loading' | 'loaded' | 'error'>('empty');
  const [prodImgHint, setProdImgHint] = useState('');
  const [bannerImgStatus, setBannerImgStatus] = useState<'empty' | 'loading' | 'loaded' | 'error'>('empty');
  const [bannerImgHint, setBannerImgHint] = useState('');
  const [logoImgHint, setLogoImgHint] = useState('');

  useEffect(() => {
    const activeTabInfo = navTabs.find((t) => t.id === tab);
    if (!user || user.role !== 'admin') {
      document.title = 'Admin Sign In - O-Pay';
    } else {
      document.title = `${activeTabInfo?.label || 'Dashboard'} - Admin Panel - O-Pay`;
    }
  }, [user?.role, tab]);

  useEffect(() => {
    const raw = prodImage.trim();
    if (!raw || !/^https?:\/\//i.test(raw)) {
      setProdImgHint('');
      return;
    }
    const normalized = resolveAssetUrl(raw);
    if (normalized !== raw) {
      setProdImage(normalized);
      return;
    }
    const looksLikeWebShare =
      /\/\/(?:www\.)?(?:ibb\.co|postimg\.cc|prnt\.sc|kommodo\.ai|imgur\.com\/(?!a\/|gallery\/)|drive\.google\.com|dropbox\.com|github\.com)\b/i.test(
        raw
      );
    if (!looksLikeWebShare && prodImgStatus !== 'error') {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const res = await resolveExternalImageUrl(raw);
      if (cancelled) return;
      if (res.ok && res.resolvedUrl && res.resolvedUrl !== raw) {
        setProdImage(res.resolvedUrl);
        setProdImgHint('');
      } else if (!res.ok && res.error) {
        setProdImgHint(res.error);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [prodImage, prodImgStatus]);

  useEffect(() => {
    const raw = bannerImage.trim();
    if (!raw || !/^https?:\/\//i.test(raw)) {
      setBannerImgHint('');
      return;
    }
    const normalized = resolveAssetUrl(raw);
    if (normalized !== raw) {
      setBannerImage(normalized);
      return;
    }
    const looksLikeWebShare =
      /\/\/(?:www\.)?(?:ibb\.co|postimg\.cc|prnt\.sc|kommodo\.ai|imgur\.com\/(?!a\/|gallery\/)|drive\.google\.com|dropbox\.com|github\.com)\b/i.test(
        raw
      );
    if (!looksLikeWebShare && bannerImgStatus !== 'error') {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const res = await resolveExternalImageUrl(raw);
      if (cancelled) return;
      if (res.ok && res.resolvedUrl && res.resolvedUrl !== raw) {
        setBannerImage(res.resolvedUrl);
        setBannerImgHint('');
      } else if (!res.ok && res.error) {
        setBannerImgHint(res.error);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [bannerImage, bannerImgStatus]);

  const loadAllAdminData = async () => {
    try {
      const [ov, ord, cat, prod, ban, pm, cust, sup, rev, set] = await Promise.all([
        apiFetch('/api/admin/overview'),
        apiFetch<{ orders: Order[] }>('/api/admin/orders'),
        apiFetch<{ categories: Category[] }>('/api/admin/categories'),
        apiFetch<{ products: Product[] }>('/api/admin/products'),
        apiFetch<{ banners: Banner[] }>('/api/admin/banners'),
        apiFetch<{ paymentMethods: PaymentMethod[] }>('/api/admin/payment-methods'),
        apiFetch<{ customers: any[] }>('/api/admin/customers'),
        apiFetch<{ tickets: SupportTicket[] }>('/api/admin/support'),
        apiFetch<{ reviews: Review[] }>('/api/admin/reviews'),
        apiFetch<{ settings: SiteSettings }>('/api/admin/settings'),
      ]);
      setOverview(ov);
      setOrders(ord.orders);
      setCategories(cat.categories);
      setProducts(prod.products);
      setBanners(ban.banners);
      setPaymentMethods(pm.paymentMethods);
      setCustomers(cust.customers);
      setTickets(sup.tickets);
      setReviews(rev.reviews);
      setSettings(set.settings);

      if (selectedOrder) {
        const refreshed = ord.orders.find((o) => o.id === selectedOrder.id) || null;
        if (refreshed) selectOrderForEdit(refreshed);
      } else if (ord.orders.length > 0) {
        selectOrderForEdit(ord.orders[0]);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to load admin console.');
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (fbUser) => {
      if (!fbUser || !fbUser.emailVerified) {
        setCloudConnected(false);
        return;
      }
      const isAdm = await isFirebaseAdminUser(fbUser);
      setCloudConnected(isAdm);
      if (isAdm && user?.role === 'admin') {
        await ensureAdminSeedDefaults().catch(() => undefined);
        await loadAllAdminData();
      }
    });
    return unsub;
  }, [user?.role]);

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAllAdminData();
    }
  }, [user?.id, user?.role]);

  const selectOrderForEdit = (o: Order) => {
    setSelectedOrder(o);
    setEditOrderStatus(o.order_status);
    setEditPayStatus(o.payment_status);
    setEditDeliveryInfo(o.delivery_info || '');
    setEditAdminNotes(o.admin_notes || '');
  };

  const notify = (msg: string) => {
    setErrorMessage('');
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(''), 4000);
  };

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCat = productCatFilter === 'all' || String(p.category_id) === productCatFilter;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category_name || '').toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [products, productSearch, productCatFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      const matchesStatus = orderFilter === 'All' || o.order_status === orderFilter;
      const matchesQuery =
        !q ||
        o.order_number.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        (o.transaction_id || '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [orders, orderFilter, orderSearch]);

  // Admin Auth Gate (Password Only)
  if (!user || user.role !== 'admin') {
    const handleTestConnection = async () => {
      if (!onStoreUrlChange) return;
      const candidate = serverUrlDraft.trim();
      if (!candidate) {
        setServerTestStatus('error');
        setServerTestMessage('Please enter your deployed O-Pay main store URL first.');
        return;
      }
      if (/localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(candidate) && !/localhost|127\.0\.0\.1/i.test(window.location.hostname)) {
        setServerTestStatus('error');
        setServerTestMessage('localhost only works locally. Deploy your main O-Pay store online (Cloud Run, Render, or Railway) and enter that live https:// URL.');
        return;
      }
      if (candidate.includes('ais-dev-')) {
        setServerTestStatus('error');
        setServerTestMessage('ais-dev URLs are private to Google AI Studio and block external sites. Deploy/Publish your main O-Pay store and use the public live URL.');
        return;
      }

      onStoreUrlChange(candidate);
      setServerTestStatus('testing');
      setServerTestMessage('');
      try {
        const health = await apiFetch<{ ok?: boolean; service?: string }>('/api/health');
        if (health?.ok) {
          setServerTestStatus('ok');
          setServerTestMessage('Connected to O-Pay Store Server!');
          setAuthError('');
        } else {
          setServerTestStatus('error');
          setServerTestMessage('This URL responded, but it is not an O-Pay Store API server.');
        }
      } catch (err: any) {
        setServerTestStatus('error');
        setServerTestMessage(err?.message || 'Could not reach Store Server.');
      }
    };

    const handleAdminLogin = async (e: React.FormEvent) => {
      e.preventDefault();
      setAuthLoading(true);
      setAuthError('');
      try {
        if (onStoreUrlChange) {
          onStoreUrlChange(serverUrlDraft.trim());
        }
        const res = await apiFetch<{ token: string; user: User }>('/api/auth/admin-passcode', {
          method: 'POST',
          body: JSON.stringify({ passcode: passcodeInput }),
        });
        try {
          window.localStorage.setItem('opay_admin_pass_unlocked', '1');
          window.sessionStorage.setItem('opay_admin_pass_unlocked', '1');
        } catch {
          // ignore
        }
        setAuthToken(res.token);
        onAuthenticated(res.user, res.token);

        if (firebaseAuth.currentUser && (await isFirebaseAdminUser(firebaseAuth.currentUser))) {
          setCloudConnected(true);
          ensureAdminSeedDefaults().catch(() => undefined);
        }
      } catch (err: any) {
        const msg = err?.message || 'Incorrect admin password.';
        setAuthError(msg);
        if (onStoreUrlChange && (msg.includes('Unable to reach') || msg.includes('Failed to fetch') || msg.includes('HTTP 404') || msg.includes('HTTP 405') || msg.includes('webpage'))) {
          setShowServerConfig(true);
        }
      } finally {
        setAuthLoading(false);
      }
    };

    return (
      <section className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center">
                <Shield className="w-4 h-4 text-blue-600" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900">O-Pay Admin Panel</h1>
                <p className="text-xs text-slate-500">Enter admin password to continue</p>
              </div>
            </div>
            {onExitAdmin ? (
              <button
                type="button"
                onClick={onExitAdmin}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-blue-600 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Storefront</span>
              </button>
            ) : storeUrl ? (
              <a
                href={storeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-blue-600 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Storefront</span>
              </a>
            ) : null}
          </div>

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Admin Password</label>
              <div className="relative">
                <input
                  type={showPasscode ? 'text' : 'password'}
                  required
                  autoFocus
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-10 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((v) => !v)}
                  aria-label={showPasscode ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {onStoreUrlChange && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowServerConfig((v) => !v)}
                  className="text-[11px] font-medium text-slate-500 hover:text-blue-600"
                >
                  {showServerConfig ? 'Hide Store Server URL' : 'Store Server URL Settings'}
                </button>
                {showServerConfig && (
                  <div className="mt-2 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Main O-Pay Website URL
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="url"
                        value={serverUrlDraft}
                        onChange={(e) => {
                          setServerUrlDraft(e.target.value);
                          setServerTestStatus('idle');
                          setServerTestMessage('');
                          onStoreUrlChange(e.target.value);
                        }}
                        placeholder="https://your-main-opay-site.vercel.app"
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleTestConnection}
                        disabled={serverTestStatus === 'testing'}
                        className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 whitespace-nowrap disabled:opacity-50"
                      >
                        {serverTestStatus === 'testing' ? 'Testing...' : 'Test'}
                      </button>
                    </div>
                    {serverTestMessage && (
                      <p
                        className={`text-[11px] font-medium ${
                          serverTestStatus === 'ok' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {serverTestMessage}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {authError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-sm font-semibold text-white shadow-sm disabled:opacity-50"
            >
              {authLoading ? 'Verifying...' : 'Unlock Admin Panel'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  const handleConnectCloudSync = async () => {
    setCloudConnecting(true);
    setErrorMessage('');
    try {
      const fbUser = await signInWithGooglePopup();
      const isAdm = await isFirebaseAdminUser(fbUser);
      if (!isAdm) {
        await signOutFirebase().catch(() => undefined);
        throw new Error(
          `Signed in as ${fbUser.email || 'another account'}, but only ${ADMIN_BOOTSTRAP_EMAIL} has cloud write access.`
        );
      }
      await ensureAdminSeedDefaults();
      setCloudConnected(true);
      await loadAllAdminData();
      notify('Cloud database synced! All edits save permanently.');
    } catch (err: any) {
      const code = String(err?.code || '');
      if (code === 'auth/unauthorized-domain') {
        setErrorMessage(
          `Domain "${window.location.hostname}" needs to be added under Firebase Console -> Authentication -> Settings -> Authorized domains.`
        );
      } else {
        setErrorMessage(err?.message || 'Could not connect Cloud Sync.');
      }
    } finally {
      setCloudConnecting(false);
    }
  };

  // Category Helpers
  const openCatForm = (cat?: Category, defaultParent?: number | null) => {
    if (cat) {
      setEditingCatId(cat.id);
      setCatName(cat.name);
      setCatParentId(cat.parent_id ? String(cat.parent_id) : '');
      setCatDesc(cat.description || '');
      setCatIcon(cat.icon_name || 'Layers');
      setCatImage(cat.image_url || '');
      setCatBanner(cat.banner_url || '');
      setCatVisible(cat.is_visible);
    } else {
      setEditingCatId(null);
      setCatName('');
      setCatParentId(defaultParent ? String(defaultParent) : '');
      setCatDesc('');
      setCatIcon('Layers');
      setCatImage('');
      setCatBanner('');
      setCatVisible(true);
    }
    setCatFormOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: catName,
        parent_id: catParentId ? Number(catParentId) : null,
        description: catDesc,
        icon_name: catIcon,
        image_url: catImage,
        banner_url: catBanner,
        is_visible: catVisible,
      };
      if (editingCatId) {
        await apiFetch(`/api/admin/categories/${editingCatId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify('Category updated successfully.');
      } else {
        await apiFetch('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Category added to storefront.');
      }
      setCatFormOpen(false);
      await loadAllAdminData();
      onCatalogMutated();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save category.');
    }
  };

  const handleReorderCategories = async (orderedIds: number[]) => {
    await apiFetch('/api/admin/categories/reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds }),
    });
    await loadAllAdminData();
    onCatalogMutated();
  };

  const moveCategoryStep = async (list: Category[], idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    const copy = [...list];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    await handleReorderCategories(copy.map((c) => c.id));
    notify('Category order updated.');
  };

  // Product Helpers
  const openProdForm = (p?: Product) => {
    if (p) {
      setEditingProdId(p.id);
      setProdName(p.name);
      setProdDesc(p.description);
      setProdCatId(String(p.category_id));
      setProdSubcatId(p.subcategory_id ? String(p.subcategory_id) : '');
      setProdImage(p.image_url);
      setProdPrice(String(p.price));
      setProdDiscount(p.discount_price !== null ? String(p.discount_price) : '');
      setProdStock(p.stock_status);
      setProdType(p.product_type);
      setProdDeliveryMethod(p.delivery_method);
      setProdEstDelivery(p.estimated_delivery || '5–15 Minutes');
      setProdBuyButtonText(p.buy_button_text || '');
      setProdInstructions(p.instructions || '');
      setProdStatus(p.status);
      setProdFeatured(p.is_featured);
      setProdBestseller(p.is_bestseller);
      setProdPackages(p.packages || []);
      setProdFields(p.required_fields || []);
    } else {
      setEditingProdId(null);
      setProdName('');
      setProdDesc('');
      setProdCatId(categories[0] ? String(categories[0].id) : '');
      setProdSubcatId('');
      setProdImage('');
      setProdPrice('100');
      setProdDiscount('');
      setProdStock('in_stock');
      setProdType('game_topup');
      setProdDeliveryMethod('manual');
      setProdEstDelivery('5–15 Minutes');
      setProdBuyButtonText('Buy Now');
      setProdInstructions('');
      setProdStatus('active');
      setProdFeatured(true);
      setProdBestseller(false);
      setProdPackages([
        {
          id: `pkg-${Date.now()}`,
          label: 'Standard Pack',
          price: 100,
          discount_price: null,
          duration_or_amount: 'Standard',
        },
      ]);
      setProdFields([]);
    }
    setProdFormOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodCatId) {
      setErrorMessage('Please create and select a category first.');
      return;
    }
    try {
      const firstPkg = prodPackages[0];
      const computedPrice = firstPkg ? Number(firstPkg.price) || 0 : Number(prodPrice) || 0;
      const computedDiscount =
        firstPkg && firstPkg.discount_price !== null
          ? Number(firstPkg.discount_price)
          : prodDiscount !== ''
          ? Number(prodDiscount)
          : null;

      const payload = {
        name: prodName,
        description: prodDesc,
        category_id: Number(prodCatId),
        subcategory_id: prodSubcatId ? Number(prodSubcatId) : null,
        image_url: resolveAssetUrl(prodImage),
        price: computedPrice,
        discount_price: computedDiscount,
        stock_status: prodStock,
        product_type: prodType,
        delivery_method: prodDeliveryMethod,
        estimated_delivery: prodEstDelivery,
        buy_button_text: prodBuyButtonText,
        instructions: prodInstructions,
        status: prodStatus,
        is_featured: prodFeatured,
        is_bestseller: prodBestseller,
        packages: prodPackages,
        required_fields: prodFields,
      };
      if (editingProdId) {
        await apiFetch(`/api/admin/products/${editingProdId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify('Product updated.');
      } else {
        await apiFetch('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Product published.');
      }
      setProdFormOpen(false);
      await loadAllAdminData();
      onCatalogMutated();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save product.');
    }
  };

  const moveProductInCategory = async (prod: Product, dir: -1 | 1) => {
    const sameCat = products.filter((p) => p.category_id === prod.category_id);
    const idx = sameCat.findIndex((p) => p.id === prod.id);
    const target = idx + dir;
    if (idx === -1 || target < 0 || target >= sameCat.length) return;
    const copy = [...sameCat];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    await apiFetch('/api/admin/products/reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds: copy.map((p) => p.id) }),
    });
    notify('Product order updated.');
    await loadAllAdminData();
    onCatalogMutated();
  };

  // Banner Helpers
  const openBannerForm = (b?: Banner) => {
    if (b) {
      setEditingBannerId(b.id);
      setBannerImage(b.image_url);
      setBannerActive(b.is_active);
    } else {
      setEditingBannerId(null);
      setBannerImage('');
      setBannerActive(true);
    }
    setBannerFormOpen(true);
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        image_url: resolveAssetUrl(bannerImage),
        is_active: bannerActive,
      };
      if (editingBannerId) {
        await apiFetch(`/api/admin/banners/${editingBannerId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify('Banner photo updated.');
      } else {
        await apiFetch('/api/admin/banners', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Banner photo added.');
      }
      setBannerFormOpen(false);
      await loadAllAdminData();
      onCatalogMutated();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save banner.');
    }
  };

  const moveBannerStep = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= banners.length) return;
    const copy = [...banners];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    await apiFetch('/api/admin/banners/reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds: copy.map((b) => b.id) }),
    });
    notify('Banner order updated.');
    await loadAllAdminData();
    onCatalogMutated();
  };

  // Order Update
  const handleUpdateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    try {
      await apiFetch(`/api/admin/orders/${selectedOrder.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          order_status: editOrderStatus,
          payment_status: editPayStatus,
          delivery_info: editDeliveryInfo,
          admin_notes: editAdminNotes,
        }),
      });
      notify(`Order ${selectedOrder.order_number} updated.`);
      await loadAllAdminData();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to update order.');
    }
  };

  const selectedParentCategory = categories.find((c) => String(c.id) === prodCatId);
  const currentTabInfo = navTabs.find((t) => t.id === tab);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar (260px fixed) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 border-r border-slate-200 bg-white">
        <div className="px-5 py-5 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-white flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">O-Pay Admin</p>
              <p className="text-xs text-slate-500 truncate">Store Administrator</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Admin sections">
          {navTabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-sky-50 text-blue-700 font-semibold border border-sky-200/80'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span className="text-xs tabular-nums text-slate-400 font-medium">{item.count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-1">
          {onExitAdmin ? (
            <button
              type="button"
              onClick={onExitAdmin}
              className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold text-slate-700 hover:text-blue-600 hover:bg-slate-50 transition-colors"
            >
              <ExternalLink className="w-4 h-4 text-slate-400" />
              <span>Open Main Store</span>
            </button>
          ) : storeUrl ? (
            <a
              href={storeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold text-slate-700 hover:text-blue-600 hover:bg-slate-50 transition-colors"
            >
              <ExternalLink className="w-4 h-4 text-slate-400" />
              <span>Open Main Store</span>
            </a>
          ) : null}
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Bar & Drawer */}
      <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Toggle admin menu"
            className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">
              {currentTabInfo?.label || 'Admin Panel'}
            </p>
            <p className="text-[11px] text-slate-500 truncate">O-Pay Admin</p>
          </div>
        </div>
        {onExitAdmin ? (
          <button
            type="button"
            onClick={onExitAdmin}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:text-blue-600 shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Store</span>
          </button>
        ) : storeUrl ? (
          <a
            href={storeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:text-blue-600 shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Store</span>
          </a>
        ) : null}
      </header>

      {mobileNavOpen && (
        <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-1.5">
          {navTabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                  active ? 'bg-sky-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span className="text-xs tabular-nums text-slate-400">{item.count}</span>
                )}
              </button>
            );
          })}
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-semibold text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Breadcrumb & Top Bar */}
        <div className="hidden lg:flex items-center justify-between gap-4 bg-white border-b border-slate-200 px-8 py-4">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-400">Admin Panel</span>
            <span className="text-slate-300">/</span>
            <span className="font-bold text-slate-900">{currentTabInfo?.label}</span>
          </div>
          <div className="flex items-center gap-2.5">
            {tab !== 'products' && (
              <button
                type="button"
                onClick={() => {
                  setTab('products');
                  if (categories.length > 0) openProdForm();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:border-blue-300 hover:text-blue-600 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Quick Add Product</span>
              </button>
            )}
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Visit Storefront</span>
            </button>
          </div>
        </div>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
          {!cloudConnected && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-slate-700">
              <span>
                Cloud sync isn&apos;t connected on this browser yet. Connect once ({ADMIN_BOOTSTRAP_EMAIL}) to load customer orders and auto-save edits permanently.
              </span>
              <button
                type="button"
                onClick={handleConnectCloudSync}
                disabled={cloudConnecting}
                className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {cloudConnecting ? 'Connecting...' : 'Connect Cloud Sync'}
              </button>
            </div>
          )}

          {/* Status / Error Notifications */}
          {statusMessage && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
              <span>{statusMessage}</span>
              <button
                type="button"
                onClick={() => setStatusMessage('')}
                className="text-emerald-700 hover:text-emerald-950"
                aria-label="Dismiss message"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {errorMessage && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
              <div className="space-y-1">
                <span>{errorMessage}</span>
                {errorMessage.includes('Authorized domains') && (
                  <div>
                    <a
                      href="https://console.firebase.google.com/project/airy-impact-qq6d2/authentication/settings"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block font-semibold text-blue-700 underline"
                    >
                      Open Firebase Authorized Domains
                    </a>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage('')}
                className="text-rose-700 hover:text-rose-950 shrink-0"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Store Overview</h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Manage categories, products, homepage banners, and store settings from one place.
                </p>
              </div>

              {/* Quick Setup / Action Shortcuts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setTab('categories');
                    openCatForm();
                  }}
                  className="text-left rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:shadow-xs p-4 space-y-1.5 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-lg bg-sky-50 text-blue-600 flex items-center justify-center">
                      <FolderTree className="w-4 h-4" />
                    </span>
                    <Plus className="w-4 h-4 text-slate-400" />
                  </div>
                  <p className="text-sm font-bold text-slate-900 pt-1">Add Category</p>
                  <p className="text-xs text-slate-500">Create a section like Game Top-up</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTab('products');
                    if (categories.length > 0) openProdForm();
                  }}
                  className="text-left rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:shadow-xs p-4 space-y-1.5 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-lg bg-sky-50 text-blue-600 flex items-center justify-center">
                      <Package className="w-4 h-4" />
                    </span>
                    <Plus className="w-4 h-4 text-slate-400" />
                  </div>
                  <p className="text-sm font-bold text-slate-900 pt-1">Add Product</p>
                  <p className="text-xs text-slate-500">Add image URL, packages &amp; buy button</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTab('banners');
                    openBannerForm();
                  }}
                  className="text-left rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:shadow-xs p-4 space-y-1.5 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-lg bg-sky-50 text-blue-600 flex items-center justify-center">
                      <ImageIcon className="w-4 h-4" />
                    </span>
                    <Plus className="w-4 h-4 text-slate-400" />
                  </div>
                  <p className="text-sm font-bold text-slate-900 pt-1">Add Banner</p>
                  <p className="text-xs text-slate-500">Add homepage slider photo URLs</p>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('settings')}
                  className="text-left rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:shadow-xs p-4 space-y-1.5 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-lg bg-sky-50 text-blue-600 flex items-center justify-center">
                      <Settings className="w-4 h-4" />
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 pt-1">Store Settings</p>
                  <p className="text-xs text-slate-500">WhatsApp, email, Facebook &amp; logo</p>
                </button>
              </div>

              {overview && (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {[
                    {
                      label: 'Active Categories',
                      value: String(categories.filter((c) => c.is_visible).length),
                      targetTab: 'categories' as AdminTab,
                    },
                    {
                      label: 'Active Products',
                      value: String(overview.activeProducts),
                      targetTab: 'products' as AdminTab,
                    },
                    {
                      label: 'Active Banners',
                      value: String(banners.filter((b) => b.is_active).length),
                      targetTab: 'banners' as AdminTab,
                    },
                    {
                      label: 'Verified Revenue',
                      value: formatMoney(overview.revenue, settings?.currency_symbol),
                      targetTab: 'orders' as AdminTab,
                    },
                    {
                      label: 'Total Orders',
                      value: String(overview.totalOrders),
                      targetTab: 'orders' as AdminTab,
                    },
                    {
                      label: 'Registered Customers',
                      value: String(overview.totalCustomers),
                      targetTab: 'customers' as AdminTab,
                    },
                  ].map((stat) => (
                    <button
                      key={stat.label}
                      type="button"
                      onClick={() => setTab(stat.targetTab)}
                      className="text-left rounded-xl border border-slate-200 bg-white hover:border-slate-300 p-5 transition-colors"
                    >
                      <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                      <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">{stat.value}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* CATEGORIES */}
          {tab === 'categories' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Categories</h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Create categories to group your products on the storefront. Drag or use arrows to reorder.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openCatForm()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-xs whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Category</span>
                </button>
              </div>

              {catFormOpen && (
                <form
                  onSubmit={handleSaveCategory}
                  className="rounded-xl border border-blue-200 bg-white p-5 sm:p-6 space-y-4 shadow-xs"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h2 className="text-base font-bold text-slate-900">
                      {editingCatId ? 'Edit Category' : 'New Category'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setCatFormOpen(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      aria-label="Close form"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Category Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={catName}
                        onChange={(e) => setCatName(e.target.value)}
                        placeholder="e.g. Game Top-up, Subscriptions"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Parent Category (Optional)
                      </label>
                      <select
                        value={catParentId}
                        onChange={(e) => setCatParentId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                      >
                        <option value="">Main Category (Top-Level)</option>
                        {categories
                          .filter((c) => c.id !== editingCatId)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              Subcategory of: {c.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Short Description (Optional)
                    </label>
                    <input
                      type="text"
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                      placeholder="Brief note about this category"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={catVisible}
                        onChange={(e) => setCatVisible(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Show on Storefront</span>
                    </label>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCatFormOpen(false)}
                        className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white"
                      >
                        {editingCatId ? 'Save Changes' : 'Create Category'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {categories.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-sky-50 text-blue-600 flex items-center justify-center mx-auto">
                    <FolderTree className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-slate-900">No categories yet</p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Add your first category (for example: Game Top-up or Subscriptions) before adding products.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCatForm()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 text-xs font-semibold text-white"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add First Category</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {categories.map((cat, idx) => (
                    <div
                      key={cat.id}
                      draggable
                      onDragStart={() => setDragCatId(cat.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={async () => {
                        if (dragCatId === null || dragCatId === cat.id) return;
                        const list = [...categories];
                        const from = list.findIndex((c) => c.id === dragCatId);
                        const to = list.findIndex((c) => c.id === cat.id);
                        if (from !== -1 && to !== -1) {
                          const [moved] = list.splice(from, 1);
                          list.splice(to, 0, moved);
                          await handleReorderCategories(list.map((c) => c.id));
                          notify('Category order updated.');
                        }
                        setDragCatId(null);
                      }}
                      className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-sm">
                              <span className="font-bold text-slate-900">{cat.name}</span>
                              <span className="text-xs text-slate-400">·</span>
                              <span className={`text-xs font-medium ${cat.is_visible ? 'text-emerald-600' : 'text-amber-600'}`}>
                                {cat.is_visible ? 'Visible' : 'Hidden'}
                              </span>
                            </div>
                            {cat.description && (
                              <p className="text-xs text-slate-500 mt-0.5 truncate">{cat.description}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => moveCategoryStep(categories, idx, -1)}
                            disabled={idx === 0}
                            aria-label="Move up"
                            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveCategoryStep(categories, idx, 1)}
                            disabled={idx === categories.length - 1}
                            aria-label="Move down"
                            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/categories/${cat.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ is_visible: !cat.is_visible }),
                              });
                              await loadAllAdminData();
                              onCatalogMutated();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {cat.is_visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            <span>{cat.is_visible ? 'Hide' : 'Show'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openCatForm(undefined, cat.id)}
                            className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-blue-600 hover:bg-sky-50"
                          >
                            + Subcategory
                          </button>
                          <button
                            type="button"
                            onClick={() => openCatForm(cat)}
                            className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Edit
                          </button>
                          {confirmDeleteCatId === cat.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiFetch(`/api/admin/categories/${cat.id}`, { method: 'DELETE' });
                                    setConfirmDeleteCatId(null);
                                    notify('Category deleted.');
                                    await loadAllAdminData();
                                    onCatalogMutated();
                                  } catch (err: any) {
                                    setConfirmDeleteCatId(null);
                                    setErrorMessage(err.message);
                                  }
                                }}
                                className="px-2.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCatId(null)}
                                className="px-2 py-2 rounded-lg border border-slate-200 text-xs text-slate-600"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCatId(cat.id)}
                              className="p-2 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50"
                              aria-label="Delete category"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {cat.subcategories && cat.subcategories.length > 0 && (
                        <div className="pl-7 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {cat.subcategories.map((sub, sIdx) => (
                            <div
                              key={sub.id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2"
                            >
                              <span className="text-xs font-medium text-slate-800 truncate">
                                {sub.name} {!sub.is_visible && '(Hidden)'}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => moveCategoryStep(cat.subcategories!, sIdx, -1)}
                                  className="p-1 text-slate-500 hover:text-slate-900"
                                  aria-label="Move subcategory up"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveCategoryStep(cat.subcategories!, sIdx, 1)}
                                  className="p-1 text-slate-500 hover:text-slate-900"
                                  aria-label="Move subcategory down"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openCatForm(sub)}
                                  className="text-xs font-medium text-blue-600 hover:underline px-1.5"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiFetch(`/api/admin/categories/${sub.id}`, { method: 'DELETE' });
                                    await loadAllAdminData();
                                    onCatalogMutated();
                                  }}
                                  className="p-1 text-rose-600 hover:text-rose-700"
                                  aria-label="Delete subcategory"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PRODUCTS */}
          {tab === 'products' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Products</h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Add products with photos, package prices, and custom buy button text.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={categories.length === 0}
                  onClick={() => openProdForm()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-xs disabled:opacity-50 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Product</span>
                </button>
              </div>

              {categories.length === 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-amber-900">Create a category first</p>
                    <p className="text-xs text-amber-800 mt-0.5">
                      Every product belongs to a category. Add at least one category before creating products.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('categories');
                      openCatForm();
                    }}
                    className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-xs font-semibold text-white"
                  >
                    Create Category Now
                  </button>
                </div>
              )}

              {prodFormOpen && (
                <form
                  onSubmit={handleSaveProduct}
                  className="rounded-xl border border-blue-200 bg-white p-5 sm:p-6 space-y-6 shadow-xs"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h2 className="text-base font-bold text-slate-900">
                      {editingProdId ? 'Edit Product' : 'Add New Product'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setProdFormOpen(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      aria-label="Close product form"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Step 1: Product Photo & Basic Info */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                    <div className="md:col-span-4 space-y-2.5">
                      <label className="block text-xs font-semibold text-slate-700">Product Image URL</label>
                      <div className="aspect-square max-w-[180px] rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center">
                        {prodImage ? (
                          <SafeImage
                            src={prodImage}
                            alt="Preview"
                            onLoadStatusChange={(st) => {
                              setProdImgStatus(st);
                              if (st === 'loaded') setProdImgHint('');
                            }}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-xs text-slate-400 px-4 text-center">Paste image URL below</span>
                        )}
                      </div>
                      <input
                        type="text"
                        value={prodImage}
                        onChange={(e) => {
                          setProdImgHint('');
                          setProdImage(e.target.value);
                        }}
                        placeholder="https://example.com/product-photo.jpg"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                      {prodImage && (prodImgStatus === 'error' || prodImgHint) ? (
                        <p className="text-[11px] text-rose-600 leading-relaxed">
                          {prodImgHint ||
                            'Photo could not load from this URL. Make sure it is a direct image link (right-click the image and choose "Copy image address", ending in .jpg, .png, or .webp).'}
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          Paste a direct image link (.jpg, .png, .webp) or Google Drive / ImgBB / Postimages link.
                        </p>
                      )}
                    </div>

                    <div className="md:col-span-8 space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Product Name *</label>
                        <input
                          type="text"
                          required
                          value={prodName}
                          onChange={(e) => setProdName(e.target.value)}
                          placeholder="e.g. Free Fire Diamonds, Netflix 4K"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
                          <select
                            required
                            value={prodCatId}
                            onChange={(e) => {
                              setProdCatId(e.target.value);
                              setProdSubcatId('');
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                          >
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {selectedParentCategory?.subcategories && selectedParentCategory.subcategories.length > 0 && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Subcategory (Optional)
                            </label>
                            <select
                              value={prodSubcatId}
                              onChange={(e) => setProdSubcatId(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                            >
                              <option value="">None</option>
                              {selectedParentCategory.subcategories.map((sc) => (
                                <option key={sc.id} value={sc.id}>
                                  {sc.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Short Description (Optional)
                        </label>
                        <textarea
                          rows={2}
                          value={prodDesc}
                          onChange={(e) => setProdDesc(e.target.value)}
                          placeholder="Brief details shown on the product page"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Buy Button Name
                          </label>
                          <input
                            type="text"
                            value={prodBuyButtonText}
                            onChange={(e) => setProdBuyButtonText(e.target.value)}
                            placeholder="e.g. Top-up Now, Buy Now"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Time</label>
                          <input
                            type="text"
                            value={prodEstDelivery}
                            onChange={(e) => setProdEstDelivery(e.target.value)}
                            placeholder="e.g. 5–15 Minutes"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Availability</label>
                          <select
                            value={prodStatus === 'active' ? prodStock : prodStatus}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === 'draft') {
                                setProdStatus('draft');
                              } else {
                                setProdStatus('active');
                                setProdStock(val as any);
                              }
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                          >
                            <option value="in_stock">Active · In Stock</option>
                            <option value="low_stock">Active · Low Stock</option>
                            <option value="out_of_stock">Active · Out of Stock</option>
                            <option value="draft">Hidden (Draft)</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Step 2: Packages / Pricing Options */}
                  <div className="space-y-3 pt-4 border-t border-slate-200">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Package Options &amp; Prices</h3>
                        <p className="text-xs text-slate-500">
                          Add all package options customers can choose on the product page.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setProdPackages((prev) => [
                            ...prev,
                            {
                              id: `pkg-${Date.now()}`,
                              label: '',
                              price: 100,
                              discount_price: null,
                              duration_or_amount: '',
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-blue-200 bg-sky-50 text-xs font-semibold text-blue-700 hover:bg-sky-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Option</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-1 text-[11px] font-semibold text-slate-500">
                        <span className="sm:col-span-5">Option Name (e.g. 115 Diamonds / 1 Month)</span>
                        <span className="sm:col-span-3">Price (৳)</span>
                        <span className="sm:col-span-3">Offer Price (Optional ৳)</span>
                        <span className="sm:col-span-1 text-right">Action</span>
                      </div>

                      {prodPackages.map((pkg, pIdx) => (
                        <div key={pkg.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            required
                            value={pkg.label}
                            onChange={(e) => {
                              const copy = [...prodPackages];
                              copy[pIdx] = {
                                ...pkg,
                                label: e.target.value,
                                duration_or_amount: e.target.value,
                              };
                              setProdPackages(copy);
                            }}
                            placeholder="Option name (e.g. 115 Diamonds)"
                            className="sm:col-span-5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                          />
                          <input
                            type="number"
                            required
                            min={0}
                            value={pkg.price}
                            onChange={(e) => {
                              const copy = [...prodPackages];
                              copy[pIdx] = { ...pkg, price: Number(e.target.value) };
                              setProdPackages(copy);
                            }}
                            placeholder="Price (৳)"
                            className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-500 focus:outline-none"
                          />
                          <input
                            type="number"
                            min={0}
                            value={pkg.discount_price ?? ''}
                            onChange={(e) => {
                              const copy = [...prodPackages];
                              copy[pIdx] = {
                                ...pkg,
                                discount_price: e.target.value !== '' ? Number(e.target.value) : null,
                              };
                              setProdPackages(copy);
                            }}
                            placeholder="Offer price (optional)"
                            className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-500 focus:outline-none"
                          />
                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              disabled={prodPackages.length <= 1}
                              onClick={() => setProdPackages((prev) => prev.filter((_, i) => i !== pIdx))}
                              className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                              aria-label="Remove option"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setProdFormOpen(false)}
                      className="px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white"
                    >
                      {editingProdId ? 'Save Product Changes' : 'Publish Product'}
                    </button>
                  </div>
                </form>
              )}

              {/* Search & Filter Bar */}
              {products.length > 0 && (
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search products by name..."
                      className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <select
                    value={productCatFilter}
                    onChange={(e) => setProductCatFilter(e.target.value)}
                    aria-label="Filter by category"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="all">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {products.length === 0 ? (
                categories.length > 0 && (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
                    <div className="w-11 h-11 rounded-xl bg-sky-50 text-blue-600 flex items-center justify-center mx-auto">
                      <Package className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-slate-900">No products yet</p>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        Add your first product with an image, package options, and custom buy button label.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openProdForm()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 text-xs font-semibold text-white"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add First Product</span>
                    </button>
                  </div>
                )
              ) : filteredProducts.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                  No products match your search.
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
                  {filteredProducts.map((p) => (
                    <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                          <SafeImage src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-bold text-slate-900 truncate">{p.name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {p.category_name}
                            {p.subcategory_name ? ` / ${p.subcategory_name}` : ''} ·{' '}
                            <span className="tabular-nums font-medium text-slate-700">
                              {p.packages.length} {p.packages.length === 1 ? 'option' : 'options'}
                            </span>{' '}
                            · Button: {p.buy_button_text || (p.product_type === 'game_topup' ? 'Top-up Now' : 'Buy Now')} ·{' '}
                            <span className={p.status === 'active' ? 'text-emerald-600 font-medium' : 'text-amber-600 font-medium'}>
                              {p.status === 'active' ? p.stock_status.replace('_', ' ') : p.status}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveProductInCategory(p, -1)}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                          aria-label="Move product up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveProductInCategory(p, 1)}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                          aria-label="Move product down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openProdForm(p)}
                          className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        {confirmDeleteProdId === p.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
                                setConfirmDeleteProdId(null);
                                notify('Product removed.');
                                await loadAllAdminData();
                                onCatalogMutated();
                              }}
                              className="px-2.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProdId(null)}
                              className="px-2 py-2 rounded-lg border border-slate-200 text-xs text-slate-600"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProdId(p.id)}
                            className="p-2 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50"
                            aria-label="Delete product"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* BANNERS */}
          {tab === 'banners' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Homepage Banners</h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Upload banner photos only. Multiple active banners slide automatically on the homepage.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openBannerForm()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-xs whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Banner Photo</span>
                </button>
              </div>

              {bannerFormOpen && (
                <form
                  onSubmit={handleSaveBanner}
                  className="rounded-xl border border-blue-200 bg-white p-5 sm:p-6 space-y-4 shadow-xs"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h2 className="text-base font-bold text-slate-900">
                      {editingBannerId ? 'Edit Banner Photo' : 'New Banner Photo'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setBannerFormOpen(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      aria-label="Close banner form"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-3">
                    <label className="block text-xs font-semibold text-slate-700">Banner Photo URL *</label>
                    <input
                      type="text"
                      required
                      value={bannerImage}
                      onChange={(e) => {
                        setBannerImgHint('');
                        setBannerImage(e.target.value);
                      }}
                      placeholder="https://example.com/banner-photo.jpg"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                    {bannerImage && (bannerImgStatus === 'error' || bannerImgHint) ? (
                      <p className="text-[11px] text-rose-600 leading-relaxed">
                        {bannerImgHint ||
                          'Banner photo could not load from this URL. Make sure it is a direct image link (right-click the image and choose "Copy image address", ending in .jpg, .png, or .webp).'}
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        Paste a direct image link (.jpg, .png, .webp) or Google Drive / ImgBB / Postimages link.
                      </p>
                    )}

                    {bannerImage && (
                      <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 max-w-lg aspect-[16/5]">
                        <SafeImage
                          src={bannerImage}
                          alt="Banner Preview"
                          onLoadStatusChange={(st) => {
                            setBannerImgStatus(st);
                            if (st === 'loaded') setBannerImgHint('');
                          }}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bannerActive}
                        onChange={(e) => setBannerActive(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span>Show on Homepage</span>
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setBannerFormOpen(false)}
                        className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white"
                      >
                        Save Banner
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {banners.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-sky-50 text-blue-600 flex items-center justify-center mx-auto">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-slate-900">No homepage banners yet</p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Upload promotional photos for your homepage slider. They will slide automatically.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openBannerForm()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 text-xs font-semibold text-white"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Upload First Banner</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {banners.map((b, idx) => (
                    <div
                      key={b.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-40 h-20 rounded-lg overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                          <SafeImage src={b.image_url} alt={`Banner ${idx + 1}`} className="w-full h-full object-cover" />
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-sm font-bold text-slate-900">Banner Photo #{idx + 1}</p>
                          <p className={`text-xs font-medium ${b.is_active ? 'text-emerald-600' : 'text-amber-600'}`}>
                            {b.is_active ? 'Active on Homepage' : 'Hidden'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => moveBannerStep(idx, -1)}
                          disabled={idx === 0}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                          aria-label="Move banner up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveBannerStep(idx, 1)}
                          disabled={idx === banners.length - 1}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                          aria-label="Move banner down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/banners/${b.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ is_active: !b.is_active }),
                            });
                            await loadAllAdminData();
                            onCatalogMutated();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {b.is_active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          <span>{b.is_active ? 'Hide' : 'Show'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openBannerForm(b)}
                          className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        {confirmDeleteBannerId === b.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/admin/banners/${b.id}`, { method: 'DELETE' });
                                setConfirmDeleteBannerId(null);
                                notify('Banner deleted.');
                                await loadAllAdminData();
                                onCatalogMutated();
                              }}
                              className="px-2.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBannerId(null)}
                              className="px-2 py-2 rounded-lg border border-slate-200 text-xs text-slate-600"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBannerId(b.id)}
                            className="p-2 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50"
                            aria-label="Delete banner"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ORDERS */}
          {tab === 'orders' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Orders &amp; Payments</h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Review customer orders, verify TrxIDs, and update order status.
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search order #, customer, TrxID"
                    className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {['All', 'Payment Review', 'Pending Payment', 'Paid', 'Processing', 'Completed', 'Cancelled'].map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderFilter(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        orderFilter === st
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st}
                    </button>
                  )
                )}
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-5 space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
                  {filteredOrders.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                      No orders found.
                    </div>
                  ) : (
                    filteredOrders.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => selectOrderForEdit(o)}
                        className={`w-full text-left p-4 rounded-xl border transition-colors ${
                          selectedOrder?.id === o.id
                            ? 'border-blue-500 bg-sky-50/70'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-mono font-bold text-slate-900">{o.order_number}</span>
                          <span className="text-xs font-semibold text-blue-600">{o.order_status}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          {o.customer_name} · {o.payment_method_name}
                        </p>
                        <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                          <span className="font-mono">
                            {o.transaction_id ? `TrxID: ${o.transaction_id}` : 'Awaiting TrxID'}
                          </span>
                          <span className="text-slate-900 font-bold tabular-nums">
                            {formatMoney(o.total_amount)}
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                <div className="xl:col-span-7">
                  {selectedOrder ? (
                    <form
                      onSubmit={handleUpdateOrder}
                      className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
                    >
                      <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                        <div>
                          <h2 className="text-base font-mono font-bold text-slate-900">
                            {selectedOrder.order_number}
                          </h2>
                          <p className="text-xs text-slate-500">
                            {selectedOrder.customer_name} ({selectedOrder.customer_email}) ·{' '}
                            {selectedOrder.customer_phone || 'No phone'}
                          </p>
                        </div>
                        <span className="text-lg font-bold text-slate-900 tabular-nums">
                          {formatMoney(selectedOrder.total_amount)}
                        </span>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                        {selectedOrder.items.map((it) => (
                          <div key={it.id} className="space-y-1">
                            <div className="flex justify-between font-semibold text-slate-900">
                              <span>
                                {it.product_name} ({it.package_label}) × {it.quantity}
                              </span>
                              <span className="tabular-nums">{formatMoney(it.unit_price * it.quantity)}</span>
                            </div>
                            {Object.entries(it.custom_inputs).map(([k, v]) => (
                              <div key={k} className="font-mono text-blue-700">
                                {k}: {v}
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Payment Method</span>
                          <span className="text-slate-900 font-semibold">{selectedOrder.payment_method_name}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Transaction ID</span>
                          <span className="text-slate-900 font-mono">{selectedOrder.transaction_id || '—'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Sender Number</span>
                          <span className="text-slate-900 font-mono">{selectedOrder.sender_number || '—'}</span>
                        </div>
                        {selectedOrder.payment_note && (
                          <div className="text-slate-600 pt-1">Customer Note: {selectedOrder.payment_note}</div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Payment Verification
                          </label>
                          <select
                            value={editPayStatus}
                            onChange={(e) => setEditPayStatus(e.target.value as PaymentStatus)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                          >
                            <option value="unpaid">Unpaid</option>
                            <option value="pending_review">Pending Review</option>
                            <option value="verified">Verified</option>
                            <option value="rejected">Rejected</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Order Status</label>
                          <select
                            value={editOrderStatus}
                            onChange={(e) => setEditOrderStatus(e.target.value as OrderStatus)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                          >
                            <option value="Pending Payment">Pending Payment</option>
                            <option value="Payment Review">Payment Review</option>
                            <option value="Paid">Paid</option>
                            <option value="Processing">Processing</option>
                            <option value="Completed">Completed</option>
                            <option value="Cancelled">Cancelled</option>
                            <option value="Refunded">Refunded</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Private Delivery Details (Visible to customer)
                        </label>
                        <textarea
                          rows={2}
                          value={editDeliveryInfo}
                          onChange={(e) => setEditDeliveryInfo(e.target.value)}
                          placeholder="Paste voucher code, invite link, or confirmation..."
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Note</label>
                        <input
                          type="text"
                          value={editAdminNotes}
                          onChange={(e) => setEditAdminNotes(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditPayStatus('verified');
                            setEditOrderStatus('Paid');
                          }}
                          className="px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          Quick Verify
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditPayStatus('rejected');
                            setEditOrderStatus('Pending Payment');
                          }}
                          className="px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          Reject TxID
                        </button>
                        <button
                          type="submit"
                          className="ml-auto px-5 py-2 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white"
                        >
                          Save Order Update
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                      Select an order from the list to view or update details.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PAYMENT METHODS */}
          {tab === 'payments' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Payment Methods</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure bKash, Nagad, Rocket, and bank account numbers and instructions.
                </p>
              </div>
              <div className="space-y-4">
                {paymentMethods.map((pm, idx) => (
                  <div key={pm.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-900">{pm.name}</span>
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pm.is_active}
                          onChange={(e) => {
                            const copy = [...paymentMethods];
                            copy[idx] = { ...pm, is_active: e.target.checked };
                            setPaymentMethods(copy);
                          }}
                        />
                        <span>Active</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Account Number</label>
                        <input
                          type="text"
                          value={pm.account_number}
                          onChange={(e) => {
                            const copy = [...paymentMethods];
                            copy[idx] = { ...pm, account_number: e.target.value };
                            setPaymentMethods(copy);
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Account Type</label>
                        <input
                          type="text"
                          value={pm.account_type}
                          onChange={(e) => {
                            const copy = [...paymentMethods];
                            copy[idx] = { ...pm, account_type: e.target.value };
                            setPaymentMethods(copy);
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Instructions</label>
                      <textarea
                        rows={2}
                        value={pm.instructions}
                        onChange={(e) => {
                          const copy = [...paymentMethods];
                          copy[idx] = { ...pm, instructions: e.target.value };
                          setPaymentMethods(copy);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/payment-methods/${pm.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify(pm),
                        });
                        notify(`${pm.name} updated.`);
                        onCatalogMutated();
                      }}
                      className="px-4 py-2 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white"
                    >
                      Save {pm.name}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CUSTOMERS, SUPPORT & REVIEWS */}
          {tab === 'customers' && (
            <div className="space-y-8">
              <div className="space-y-4">
                <h1 className="text-xl font-bold text-slate-900">Customer Accounts</h1>
                <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
                  {customers.map((c) => (
                    <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                      <div>
                        <p className="font-bold text-slate-900">
                          {c.name} <span className="text-slate-500 font-normal">({c.role})</span>
                        </p>
                        <p className="text-slate-500 mt-0.5">
                          {c.email} · {c.phone || 'No phone'} · {c.order_count} orders ·{' '}
                          <span className="tabular-nums font-semibold text-slate-900">
                            {formatMoney(c.total_spent)}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {c.role !== 'admin' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/customers/${c.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ is_active: !c.is_active }),
                              });
                              await loadAllAdminData();
                            }}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                              c.is_active
                                ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {c.is_active ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {tickets.length > 0 && (
                <div className="space-y-4">
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-blue-600" />
                    <span>Support Tickets</span>
                  </h2>
                  <div className="space-y-3">
                    {tickets.map((t, idx) => (
                      <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="font-bold text-slate-900">{t.subject}</span>
                          <span className="text-slate-500">{formatDateTime(t.created_at)}</span>
                        </div>
                        <p className="text-slate-500">
                          From: {t.name} ({t.email}) {t.order_number ? `· Order ${t.order_number}` : ''}
                        </p>
                        <p className="text-slate-700">{t.message}</p>
                        <div className="flex flex-col sm:flex-row gap-2 pt-2">
                          <input
                            type="text"
                            value={t.admin_reply}
                            onChange={(e) => {
                              const copy = [...tickets];
                              copy[idx] = { ...t, admin_reply: e.target.value };
                              setTickets(copy);
                            }}
                            placeholder="Write reply to customer..."
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                          />
                          <select
                            value={t.status}
                            onChange={(e) => {
                              const copy = [...tickets];
                              copy[idx] = { ...t, status: e.target.value as any };
                              setTickets(copy);
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                          >
                            <option value="open">Open</option>
                            <option value="in_progress">In Progress</option>
                            <option value="resolved">Resolved</option>
                          </select>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/support/${t.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: t.status, admin_reply: t.admin_reply }),
                              });
                              notify('Ticket updated.');
                            }}
                            className="px-4 py-2 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 text-white font-semibold"
                          >
                            Save Reply
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {reviews.length > 0 && (
                <div className="space-y-4">
                  <h2 className="text-lg font-bold text-slate-900">Customer Reviews</h2>
                  <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
                    {reviews.map((r) => (
                      <div key={r.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                        <div>
                          <p className="font-bold text-slate-900">
                            {r.customer_name} · {r.rating}/5 {r.product_name ? `· ${r.product_name}` : ''}
                          </p>
                          <p className="text-slate-600 mt-1">{r.comment}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/reviews/${r.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ is_approved: !r.is_approved }),
                              });
                              await loadAllAdminData();
                              onCatalogMutated();
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-medium"
                          >
                            {r.is_approved ? 'Hide' : 'Approve'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/reviews/${r.id}`, { method: 'DELETE' });
                              await loadAllAdminData();
                              onCatalogMutated();
                            }}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* WEBSITE SETTINGS */}
          {tab === 'settings' && settings && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    const normalizedSettings = {
                      ...settings,
                      logo_url: resolveAssetUrl(settings.logo_url) || settings.logo_url,
                    };
                    setSettings(normalizedSettings);
                    await apiFetch('/api/admin/settings', {
                      method: 'PUT',
                      body: JSON.stringify(normalizedSettings),
                    });
                    notify('Store settings saved.');
                    onCatalogMutated();
                  } catch (err: any) {
                    setErrorMessage(err.message || 'Failed to save store settings.');
                  }
                }}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-6"
              >
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Store Settings</h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Update store name, support contacts, logo, and announcement strip.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Store Name</label>
                    <input
                      type="text"
                      value={settings.store_name}
                      onChange={(e) => setSettings({ ...settings, store_name: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Support Number</label>
                    <input
                      type="text"
                      value={settings.whatsapp_number}
                      onChange={(e) => setSettings({ ...settings, whatsapp_number: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Support Email</label>
                    <input
                      type="email"
                      value={settings.support_email}
                      onChange={(e) => setSettings({ ...settings, support_email: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Currency Symbol</label>
                    <input
                      type="text"
                      value={settings.currency_symbol}
                      onChange={(e) => setSettings({ ...settings, currency_symbol: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                    />
                  </div>
                </div>

                <div className="space-y-3 pt-4 border-t border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">Store Logo &amp; Favicon URL</h2>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    {settings.logo_url && (
                      <div className="h-11 w-11 rounded-full overflow-hidden border border-slate-200 shrink-0">
                        <SafeImage
                          src={settings.logo_url}
                          alt="Official Logo Preview"
                          onLoadStatusChange={(st) => {
                            if (st === 'loaded') setLogoImgHint('');
                            else if (st === 'error') {
                              setLogoImgHint(
                                'Logo could not load from this URL. Paste a direct image link (.png, .jpg, .webp).'
                              );
                            }
                          }}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <input
                      type="text"
                      value={settings.logo_url}
                      onChange={(e) => {
                        setLogoImgHint('');
                        setSettings({ ...settings, logo_url: e.target.value });
                      }}
                      placeholder="https://example.com/logo.png"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900"
                    />
                  </div>
                  {logoImgHint && <p className="text-[11px] text-rose-600">{logoImgHint}</p>}
                </div>

                <div className="space-y-3 pt-4 border-t border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">Social Media &amp; Announcement Bar</h2>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Official Facebook Page URL</label>
                    <input
                      type="url"
                      value={settings.facebook_url}
                      onChange={(e) => setSettings({ ...settings, facebook_url: e.target.value })}
                      placeholder="https://www.facebook.com/OPayDigitalStore"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Official Instagram URL</label>
                    <input
                      type="url"
                      value={settings.instagram_url}
                      onChange={(e) => setSettings({ ...settings, instagram_url: e.target.value })}
                      placeholder="https://www.instagram.com/opaydigitalstore"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Top Announcement Text (Optional)
                    </label>
                    <input
                      type="text"
                      value={settings.announcement_text}
                      onChange={(e) => setSettings({ ...settings, announcement_text: e.target.value })}
                      placeholder="Leave empty or toggle off to hide"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                    />
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.announcement_active}
                        onChange={(e) => setSettings({ ...settings, announcement_active: e.target.checked })}
                      />
                      <span>Show Announcement Bar on Storefront</span>
                    </label>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-xs"
                  >
                    <Check className="w-4 h-4" />
                    <span>Save Store Settings</span>
                  </button>
                </div>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiFetch('/api/admin/change-passcode', {
                      method: 'POST',
                      body: JSON.stringify({ newPasscode: newAdminPasscode }),
                    });
                    setNewAdminPasscode('');
                    notify('Admin login password updated.');
                  } catch (err: any) {
                    setErrorMessage(err.message || 'Could not update admin password.');
                  }
                }}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900">Change Admin Login Password</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Update the password used to unlock the Admin Panel.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={newAdminPasscode}
                    onChange={(e) => setNewAdminPasscode(e.target.value)}
                    placeholder="Enter new admin password (min 4 chars)"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    Update Password
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
