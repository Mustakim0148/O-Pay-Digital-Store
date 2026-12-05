import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CreditCard,
  Eye,
  EyeOff,
  FolderTree,
  GripVertical,
  Image as ImageIcon,
  LayoutDashboard,
  MessageSquare,
  Package,
  Plus,
  Settings,
  Shield,
  ShoppingCart,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { apiFetch, formatDateTime, formatMoney, setAuthToken } from '../lib/api';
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
  onExitAdmin: () => void;
  onLogout?: () => void;
}

type AdminTab =
  | 'overview'
  | 'orders'
  | 'categories'
  | 'products'
  | 'banners'
  | 'payments'
  | 'customers'
  | 'settings';

export const AdminPanel: React.FC<AdminPanelProps> = ({
  user,
  onAuthenticated,
  onCatalogMutated,
  onExitAdmin,
  onLogout,
}) => {
  const [adminStatus, setAdminStatus] = useState<{ claimed: boolean; envConfigured: boolean } | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'passcode'>('login');
  const [claimName, setClaimName] = useState('Store Administrator');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Admin Data
  const [overview, setOverview] = useState<any>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderFilter, setOrderFilter] = useState<string>('All');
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

  const [products, setProducts] = useState<Product[]>([]);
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
  const [prodEstDelivery, setProdEstDelivery] = useState('5-15 Minutes');
  const [prodBuyButtonText, setProdBuyButtonText] = useState('');
  const [prodInstructions, setProdInstructions] = useState('');
  const [prodStatus, setProdStatus] = useState<'active' | 'draft' | 'archived'>('active');
  const [prodFeatured, setProdFeatured] = useState(false);
  const [prodBestseller, setProdBestseller] = useState(false);
  const [prodPackages, setProdPackages] = useState<ProductPackage[]>([]);
  const [prodFields, setProdFields] = useState<ProductRequiredField[]>([]);

  const [banners, setBanners] = useState<Banner[]>([]);
  const [bannerFormOpen, setBannerFormOpen] = useState(false);
  const [editingBannerId, setEditingBannerId] = useState<number | null>(null);
  const [bannerImage, setBannerImage] = useState('');
  const [bannerActive, setBannerActive] = useState(true);

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(null);

  useEffect(() => {
    const tabLabels: Record<AdminTab, string> = {
      overview: 'Overview',
      orders: 'Orders & Payments',
      categories: 'Categories',
      products: 'Products',
      banners: 'Banners',
      payments: 'Payment Methods',
      customers: 'Customers & Support',
      settings: 'Store Settings',
    };
    if (!user || user.role !== 'admin') {
      document.title = 'Admin Panel — O-Pay';
    } else {
      document.title = `${tabLabels[tab]} — Admin Panel — O-Pay`;
    }
  }, [user?.role, tab]);

  useEffect(() => {
    apiFetch<{ claimed: boolean; envConfigured: boolean }>('/api/auth/admin-status')
      .then((res) => {
        setAdminStatus(res);
        if (res.envConfigured) setAuthMode('passcode');
      })
      .catch(() => {});
  }, []);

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
    setTimeout(() => setStatusMessage(''), 3500);
  };

  const uploadLocalImage = async (file: File): Promise<string> => {
    const fd = new FormData();
    fd.append('image', file);
    const res = await apiFetch<{ url: string }>('/api/admin/upload', {
      method: 'POST',
      body: fd,
    });
    return res.url;
  };

  // Admin Auth Gate
  if (!user || user.role !== 'admin') {
    const needsFirstRunClaim = adminStatus && !adminStatus.claimed && !adminStatus.envConfigured;

    const handleClaim = async (e: React.FormEvent) => {
      e.preventDefault();
      setAuthLoading(true);
      setAuthError('');
      try {
        const res = await apiFetch<{ token: string; user: User }>('/api/auth/admin-claim', {
          method: 'POST',
          body: JSON.stringify({ name: claimName, email: claimEmail, password: claimPassword }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, res.token);
      } catch (err: any) {
        setAuthError(err.message || 'Admin setup failed.');
      } finally {
        setAuthLoading(false);
      }
    };

    const handleAdminLogin = async (e: React.FormEvent) => {
      e.preventDefault();
      setAuthLoading(true);
      setAuthError('');
      try {
        const res =
          authMode === 'passcode'
            ? await apiFetch<{ token: string; user: User }>('/api/auth/admin-passcode', {
                method: 'POST',
                body: JSON.stringify({ passcode: passcodeInput }),
              })
            : await apiFetch<{ token: string; user: User }>('/api/auth/login', {
                method: 'POST',
                body: JSON.stringify({ email: claimEmail, password: claimPassword }),
              });
        if (res.user.role !== 'admin') {
          setAuthError('This account does not have administrator privileges.');
          return;
        }
        setAuthToken(res.token);
        onAuthenticated(res.user, res.token);
      } catch (err: any) {
        setAuthError(err.message || 'Sign in failed.');
      } finally {
        setAuthLoading(false);
      }
    };

    return (
      <section className="max-w-lg mx-auto px-4 py-14">
        <div className="rounded-2xl border border-white/15 bg-[#0D1322] p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Shield className="w-5 h-5 text-indigo-400" />
              <h1 className="text-xl font-bold text-white">
                {needsFirstRunClaim ? 'Claim Store Admin Access' : 'O-Pay Admin Panel'}
              </h1>
            </div>
            <button
              type="button"
              onClick={onExitAdmin}
              className="text-xs text-slate-400 hover:text-white"
            >
              Back to Store
            </button>
          </div>

          {user && user.role !== 'admin' && (
            <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
              Signed in as customer ({user.email}). Authenticate with an administrator account below to access the Admin Panel.
            </p>
          )}

          {needsFirstRunClaim ? (
            <form onSubmit={handleClaim} className="space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                No administrator has been configured yet. Create the primary store administrator account below to manage categories, products, banners, and Bangladesh payments.
              </p>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Admin Name</label>
                <input
                  type="text"
                  required
                  value={claimName}
                  onChange={(e) => setClaimName(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Admin Email</label>
                <input
                  type="email"
                  required
                  value={claimEmail}
                  onChange={(e) => setClaimEmail(e.target.value)}
                  placeholder="owner@opaystore.example"
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Admin Password (8+ characters)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={claimPassword}
                  onChange={(e) => setClaimPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              {authError && <p className="text-xs text-rose-400">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white"
              >
                {authLoading ? 'Initializing...' : 'Initialize Admin Account'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              {adminStatus?.envConfigured && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#070B14] border border-white/10">
                  <button
                    type="button"
                    onClick={() => setAuthMode('passcode')}
                    className={`py-2 text-xs font-semibold rounded-md ${
                      authMode === 'passcode' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    Admin Passcode
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={`py-2 text-xs font-semibold rounded-md ${
                      authMode === 'login' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    Email Login
                  </button>
                </div>
              )}

              {authMode === 'passcode' && adminStatus?.envConfigured ? (
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Server Admin Passcode</label>
                  <input
                    type="password"
                    required
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Admin Email</label>
                    <input
                      type="email"
                      required
                      value={claimEmail}
                      onChange={(e) => setClaimEmail(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Password</label>
                    <input
                      type="password"
                      required
                      value={claimPassword}
                      onChange={(e) => setClaimPassword(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </>
              )}

              {authError && <p className="text-xs text-rose-400">{authError}</p>}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white"
              >
                {authLoading ? 'Signing in...' : 'Open Admin Console'}
              </button>
            </form>
          )}
        </div>
      </section>
    );
  }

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
        notify('Category updated.');
      } else {
        await apiFetch('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Category created.');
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

  const handleReverseCategories = async (direction: 'top_to_bottom' | 'bottom_to_top') => {
    await apiFetch('/api/admin/categories/reorder', {
      method: 'POST',
      body: JSON.stringify({ direction, parent_id: null }),
    });
    notify('Category order flipped.');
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
    notify('Category position updated.');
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
      setProdEstDelivery(p.estimated_delivery);
      setProdBuyButtonText(p.buy_button_text || '');
      setProdInstructions(p.instructions);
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
      setProdEstDelivery('5-15 Minutes');
      setProdBuyButtonText('');
      setProdInstructions('');
      setProdStatus('active');
      setProdFeatured(true);
      setProdBestseller(false);
      setProdPackages([
        { id: `pkg-${Date.now()}`, label: 'Standard Pack', price: 100, discount_price: null, duration_or_amount: 'Standard' },
      ]);
      setProdFields([
        { key: 'player_id', label: 'Player ID', placeholder: 'Enter Player ID', required: true, type: 'text' },
      ]);
    }
    setProdFormOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: prodName,
        description: prodDesc,
        category_id: Number(prodCatId),
        subcategory_id: prodSubcatId ? Number(prodSubcatId) : null,
        image_url: prodImage,
        price: Number(prodPrice) || 0,
        discount_price: prodDiscount !== '' ? Number(prodDiscount) : null,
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
        notify('Product created.');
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
        image_url: bannerImage,
        is_active: bannerActive,
      };
      if (editingBannerId) {
        await apiFetch(`/api/admin/banners/${editingBannerId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify('Banner updated.');
      } else {
        await apiFetch('/api/admin/banners', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Banner added.');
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

  const navTabs: Array<{ id: AdminTab; label: string; icon: any }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders & Payments', icon: ShoppingCart },
    { id: 'categories', label: 'Categories', icon: FolderTree },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'banners', label: 'Banners', icon: ImageIcon },
    { id: 'payments', label: 'Payment Methods', icon: CreditCard },
    { id: 'customers', label: 'Customers & Support', icon: Users },
    { id: 'settings', label: 'Store Settings', icon: Settings },
  ];

  const filteredOrders = orders.filter((o) =>
    orderFilter === 'All' ? true : o.order_status === orderFilter
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Admin Sidebar */}
        <aside className="lg:w-60 shrink-0 space-y-2">
          <div className="pb-3 mb-2 border-b border-white/10">
            <h1 className="text-base font-bold text-white">O-Pay Admin Panel</h1>
            <p className="text-xs text-slate-400 truncate">{user.email}</p>
          </div>
          <nav className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0">
            {navTabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
          <div className="pt-4 border-t border-white/10 space-y-1">
            <button
              type="button"
              onClick={onExitAdmin}
              className="w-full text-left px-3.5 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-white/5"
            >
              Visit Main Store
            </button>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="w-full text-left px-3.5 py-2 rounded-lg text-xs font-medium text-rose-400 hover:text-rose-300 hover:bg-rose-500/10"
              >
                Sign Out
              </button>
            )}
          </div>
        </aside>

        {/* Admin Main Viewport */}
        <div className="flex-1 min-w-0 space-y-6">
          {statusMessage && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
              {statusMessage}
            </div>
          )}
          {errorMessage && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
              {errorMessage}
            </div>
          )}

          {/* OVERVIEW */}
          {tab === 'overview' && overview && (
            <div className="space-y-6">
              <h2 className="text-xl font-bold text-white">Store Performance Overview</h2>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {[
                  { label: 'Verified Revenue', value: formatMoney(overview.revenue, settings?.currency_symbol) },
                  { label: 'Pending Payment Reviews', value: String(overview.pendingReviews) },
                  { label: 'Total Orders', value: String(overview.totalOrders) },
                  { label: 'Active Products', value: String(overview.activeProducts) },
                  { label: 'Registered Customers', value: String(overview.totalCustomers) },
                  { label: 'Open Support Tickets', value: String(overview.openTickets) },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl border border-white/10 bg-[#0D1322] p-5">
                    <p className="text-xs text-slate-400">{stat.label}</p>
                    <p className="text-2xl font-bold text-white tabular-nums mt-1.5">{stat.value}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ORDERS & MANUAL PAYMENT VERIFICATION */}
          {tab === 'orders' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-white">Orders &amp; Payment Verification</h2>
                <div className="flex flex-wrap gap-1.5">
                  {['All', 'Payment Review', 'Pending Payment', 'Paid', 'Processing', 'Completed', 'Cancelled'].map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setOrderFilter(st)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                          orderFilter === st
                            ? 'bg-white text-[#070B14]'
                            : 'bg-[#0D1322] border border-white/10 text-slate-300'
                        }`}
                      >
                        {st}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-5 space-y-2.5 max-h-[650px] overflow-y-auto pr-1">
                  {filteredOrders.length === 0 ? (
                    <div className="rounded-xl border border-white/10 bg-[#0D1322] p-8 text-center text-xs text-slate-400">
                      No orders matching filter.
                    </div>
                  ) : (
                    filteredOrders.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => selectOrderForEdit(o)}
                        className={`w-full text-left p-4 rounded-xl border transition-colors ${
                          selectedOrder?.id === o.id
                            ? 'border-indigo-500 bg-indigo-600/10'
                            : 'border-white/10 bg-[#0D1322] hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-mono font-semibold text-white">{o.order_number}</span>
                          <span className="text-xs font-semibold text-indigo-300">{o.order_status}</span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1">
                          {o.customer_name} · {o.payment_method_name}
                        </p>
                        <div className="mt-1.5 flex justify-between text-[11px] text-slate-400">
                          <span className="font-mono">
                            {o.transaction_id ? `TrxID: ${o.transaction_id}` : 'Awaiting TrxID'}
                          </span>
                          <span className="text-white font-semibold tabular-nums">
                            {formatMoney(o.total_amount)}
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                <div className="xl:col-span-7">
                  {selectedOrder && (
                    <form
                      onSubmit={handleUpdateOrder}
                      className="rounded-xl border border-white/10 bg-[#0D1322] p-6 space-y-5"
                    >
                      <div className="flex items-start justify-between border-b border-white/10 pb-4">
                        <div>
                          <h3 className="text-base font-mono font-bold text-white">
                            {selectedOrder.order_number}
                          </h3>
                          <p className="text-xs text-slate-400">
                            {selectedOrder.customer_name} ({selectedOrder.customer_email}) ·{' '}
                            {selectedOrder.customer_phone || 'No phone'}
                          </p>
                        </div>
                        <span className="text-lg font-bold text-white tabular-nums">
                          {formatMoney(selectedOrder.total_amount)}
                        </span>
                      </div>

                      <div className="rounded-lg border border-white/10 bg-[#070B14] p-4 space-y-2 text-xs">
                        {selectedOrder.items.map((it) => (
                          <div key={it.id} className="space-y-1">
                            <div className="flex justify-between font-medium text-white">
                              <span>
                                {it.product_name} ({it.package_label}) × {it.quantity}
                              </span>
                              <span className="tabular-nums">{formatMoney(it.unit_price * it.quantity)}</span>
                            </div>
                            {Object.entries(it.custom_inputs).map(([k, v]) => (
                              <div key={k} className="font-mono text-indigo-300">
                                {k}: {v}
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>

                      <div className="rounded-lg border border-white/10 bg-[#070B14] p-4 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Payment Method</span>
                          <span className="text-white font-semibold">{selectedOrder.payment_method_name}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Transaction ID</span>
                          <span className="text-white font-mono">{selectedOrder.transaction_id || '—'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Sender Number</span>
                          <span className="text-white font-mono">{selectedOrder.sender_number || '—'}</span>
                        </div>
                        {selectedOrder.payment_note && (
                          <div className="text-slate-300 pt-1">Customer Note: {selectedOrder.payment_note}</div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs text-slate-300 mb-1">Payment Verification</label>
                          <select
                            value={editPayStatus}
                            onChange={(e) => setEditPayStatus(e.target.value as PaymentStatus)}
                            className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                          >
                            <option value="unpaid">Unpaid</option>
                            <option value="pending_review">Pending Review</option>
                            <option value="verified">Verified</option>
                            <option value="rejected">Rejected</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-slate-300 mb-1">Order Status</label>
                          <select
                            value={editOrderStatus}
                            onChange={(e) => setEditOrderStatus(e.target.value as OrderStatus)}
                            className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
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
                        <label className="block text-xs text-slate-300 mb-1">
                          Private Digital Delivery Information (Visible only to this customer)
                        </label>
                        <textarea
                          rows={3}
                          value={editDeliveryInfo}
                          onChange={(e) => setEditDeliveryInfo(e.target.value)}
                          placeholder="Paste voucher code, invite confirmation, or top-up reference..."
                          className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs font-mono text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Admin Note (Visible to customer if rejected/updated)</label>
                        <input
                          type="text"
                          value={editAdminNotes}
                          onChange={(e) => setEditAdminNotes(e.target.value)}
                          className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditPayStatus('verified');
                            setEditOrderStatus('Paid');
                          }}
                          className="px-3 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-300"
                        >
                          Quick Verify Payment
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditPayStatus('rejected');
                            setEditOrderStatus('Pending Payment');
                          }}
                          className="px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs font-semibold text-rose-300"
                        >
                          Reject TxID
                        </button>
                        <button
                          type="submit"
                          className="ml-auto px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
                        >
                          Save Order Update
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* DYNAMIC CATEGORIES & DRAG-AND-DROP ORDERING */}
          {tab === 'categories' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-white">Dynamic Categories &amp; Ordering</h2>
                  <p className="text-xs text-slate-400">
                    Drag rows to reorder, or flip Top-to-Bottom / Bottom-to-Top. Changes update the live storefront immediately.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleReverseCategories('top_to_bottom')}
                    className="px-3 py-2 rounded-lg border border-white/15 text-xs font-medium text-slate-200 hover:border-white/30"
                  >
                    Normalize Top → Bottom
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReverseCategories('bottom_to_top')}
                    className="px-3 py-2 rounded-lg border border-white/15 text-xs font-medium text-slate-200 hover:border-white/30"
                  >
                    Flip Bottom → Top
                  </button>
                  <button
                    type="button"
                    onClick={() => openCatForm()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Category</span>
                  </button>
                </div>
              </div>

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
                        notify('Category order updated via drag & drop.');
                      }
                      setDragCatId(null);
                    }}
                    className="rounded-xl border border-white/10 bg-[#0D1322] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <GripVertical className="w-4 h-4 text-slate-500 cursor-grab" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white">{cat.name}</span>
                            {!cat.is_visible && (
                              <span className="text-[11px] text-amber-300">(Hidden)</span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400">{cat.description}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => moveCategoryStep(categories, idx, -1)}
                          aria-label="Move up"
                          className="p-1.5 rounded-md border border-white/10 text-slate-300 hover:text-white"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveCategoryStep(categories, idx, 1)}
                          aria-label="Move down"
                          className="p-1.5 rounded-md border border-white/10 text-slate-300 hover:text-white"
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
                          aria-label="Toggle visibility"
                          className="p-1.5 rounded-md border border-white/10 text-slate-300 hover:text-white"
                        >
                          {cat.is_visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => openCatForm(undefined, cat.id)}
                          className="px-2.5 py-1.5 rounded-md border border-white/10 text-xs text-indigo-300 hover:border-indigo-500/40"
                        >
                          + Subcategory
                        </button>
                        <button
                          type="button"
                          onClick={() => openCatForm(cat)}
                          className="px-2.5 py-1.5 rounded-md border border-white/10 text-xs text-slate-200 hover:border-white/30"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/admin/categories/${cat.id}`, { method: 'DELETE' });
                              notify('Category deleted.');
                              await loadAllAdminData();
                              onCatalogMutated();
                            } catch (err: any) {
                              setErrorMessage(err.message);
                            }
                          }}
                          className="p-1.5 rounded-md border border-white/10 text-rose-400 hover:border-rose-500/40"
                          aria-label="Delete category"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {cat.subcategories && cat.subcategories.length > 0 && (
                      <div className="pl-7 pt-2 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {cat.subcategories.map((sub, sIdx) => (
                          <div
                            key={sub.id}
                            className="flex items-center justify-between gap-2 rounded-lg bg-[#070B14] border border-white/10 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <span className="text-xs font-medium text-slate-200 truncate block">
                                {sub.name} {!sub.is_visible && '(Hidden)'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => moveCategoryStep(cat.subcategories!, sIdx, -1)}
                                className="p-1 text-slate-400 hover:text-white"
                                aria-label="Move subcategory up"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveCategoryStep(cat.subcategories!, sIdx, 1)}
                                className="p-1 text-slate-400 hover:text-white"
                                aria-label="Move subcategory down"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openCatForm(sub)}
                                className="text-[11px] text-indigo-300 hover:underline px-1.5"
                              >
                                Edit / Move
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiFetch(`/api/admin/categories/${sub.id}`, { method: 'DELETE' });
                                  await loadAllAdminData();
                                  onCatalogMutated();
                                }}
                                className="p-1 text-rose-400"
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

              {catFormOpen && (
                <form
                  onSubmit={handleSaveCategory}
                  className="rounded-xl border border-indigo-500/40 bg-[#0D1322] p-6 space-y-4"
                >
                  <h3 className="text-base font-semibold text-white">
                    {editingCatId ? 'Edit Category / Move Subcategory' : 'Add Category / Subcategory'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Name *</label>
                      <input
                        type="text"
                        required
                        value={catName}
                        onChange={(e) => setCatName(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        Parent Category (Leave empty for top-level, or select parent to move)
                      </label>
                      <select
                        value={catParentId}
                        onChange={(e) => setCatParentId(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      >
                        <option value="">None (Top-Level Category)</option>
                        {categories
                          .filter((c) => c.id !== editingCatId)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Description</label>
                    <input
                      type="text"
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Category Image URL or Upload</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={catImage}
                          onChange={(e) => setCatImage(e.target.value)}
                          placeholder="/uploads/..."
                          className="flex-1 rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                        />
                        <label className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-white/15 bg-[#070B14] text-xs text-slate-200 cursor-pointer hover:border-white/30">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const url = await uploadLocalImage(file);
                              setCatImage(url);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Category Banner URL or Upload</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={catBanner}
                          onChange={(e) => setCatBanner(e.target.value)}
                          placeholder="/uploads/..."
                          className="flex-1 rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                        />
                        <label className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-white/15 bg-[#070B14] text-xs text-slate-200 cursor-pointer hover:border-white/30">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const url = await uploadLocalImage(file);
                              setCatBanner(url);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={catVisible}
                      onChange={(e) => setCatVisible(e.target.checked)}
                    />
                    <span>Visible on Storefront</span>
                  </label>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setCatFormOpen(false)}
                      className="px-4 py-2 rounded-lg border border-white/15 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
                    >
                      Save Category
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* PRODUCTS CRUD */}
          {tab === 'products' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-white">Products &amp; Packages</h2>
                <button
                  type="button"
                  onClick={() => openProdForm()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Product</span>
                </button>
              </div>

              {prodFormOpen && (
                <form
                  onSubmit={handleSaveProduct}
                  className="rounded-xl border border-indigo-500/40 bg-[#0D1322] p-6 space-y-5"
                >
                  <h3 className="text-base font-semibold text-white">
                    {editingProdId ? 'Edit Product' : 'Create Product'}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-slate-300 mb-1">Product Name *</label>
                      <input
                        type="text"
                        required
                        value={prodName}
                        onChange={(e) => setProdName(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Product Type</label>
                      <select
                        value={prodType}
                        onChange={(e) => setProdType(e.target.value as any)}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      >
                        <option value="game_topup">Game Top-up</option>
                        <option value="subscription">Premium Subscription</option>
                        <option value="digital_product">Digital Product</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Category *</label>
                      <select
                        required
                        value={prodCatId}
                        onChange={(e) => {
                          setProdCatId(e.target.value);
                          setProdSubcatId('');
                        }}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Subcategory</label>
                      <select
                        value={prodSubcatId}
                        onChange={(e) => setProdSubcatId(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      >
                        <option value="">None</option>
                        {(selectedParentCategory?.subcategories || []).map((sc) => (
                          <option key={sc.id} value={sc.id}>
                            {sc.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Description</label>
                    <textarea
                      rows={2}
                      value={prodDesc}
                      onChange={(e) => setProdDesc(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Base Price (BDT)</label>
                      <input
                        type="number"
                        required
                        value={prodPrice}
                        onChange={(e) => setProdPrice(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Discount Price</label>
                      <input
                        type="number"
                        value={prodDiscount}
                        onChange={(e) => setProdDiscount(e.target.value)}
                        placeholder="Optional"
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Stock Status</label>
                      <select
                        value={prodStock}
                        onChange={(e) => setProdStock(e.target.value as any)}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      >
                        <option value="in_stock">In Stock</option>
                        <option value="low_stock">Low Stock</option>
                        <option value="out_of_stock">Out of Stock</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Visibility</label>
                      <select
                        value={prodStatus}
                        onChange={(e) => setProdStatus(e.target.value as any)}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      >
                        <option value="active">Active</option>
                        <option value="draft">Draft</option>
                        <option value="archived">Archived</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Delivery Method</label>
                      <select
                        value={prodDeliveryMethod}
                        onChange={(e) => setProdDeliveryMethod(e.target.value as any)}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      >
                        <option value="manual">Manual Delivery by Admin</option>
                        <option value="digital_code">Digital Code Delivery</option>
                        <option value="api_future">Automated API (Future)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Estimated Delivery Time</label>
                      <input
                        type="text"
                        value={prodEstDelivery}
                        onChange={(e) => setProdEstDelivery(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Image URL or Local Upload</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={prodImage}
                          onChange={(e) => setProdImage(e.target.value)}
                          className="flex-1 min-w-0 rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                        />
                        <label className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-white/15 bg-[#070B14] text-xs text-slate-200 cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const url = await uploadLocalImage(file);
                              setProdImage(url);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Buy Button Text (optional)</label>
                      <input
                        type="text"
                        value={prodBuyButtonText}
                        onChange={(e) => setProdBuyButtonText(e.target.value)}
                        placeholder="e.g. Top-up Now, Buy Now, Order Now"
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Product Instructions</label>
                      <input
                        type="text"
                        value={prodInstructions}
                        onChange={(e) => setProdInstructions(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-6">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={prodFeatured}
                        onChange={(e) => setProdFeatured(e.target.checked)}
                      />
                      <span>Featured Product</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={prodBestseller}
                        onChange={(e) => setProdBestseller(e.target.checked)}
                      />
                      <span>Best-Seller</span>
                    </label>
                  </div>

                  {/* Packages Builder */}
                  <div className="space-y-2 pt-3 border-t border-white/10">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">Package Options / Durations</span>
                      <button
                        type="button"
                        onClick={() =>
                          setProdPackages((prev) => [
                            ...prev,
                            {
                              id: `pkg-${Date.now()}`,
                              label: 'New Package',
                              price: 200,
                              discount_price: null,
                              duration_or_amount: '1 Month / Pack',
                            },
                          ])
                        }
                        className="text-xs text-indigo-300 hover:underline"
                      >
                        + Add Package
                      </button>
                    </div>
                    {prodPackages.map((pkg, pIdx) => (
                      <div key={pkg.id} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
                        <input
                          type="text"
                          value={pkg.label}
                          onChange={(e) => {
                            const copy = [...prodPackages];
                            copy[pIdx] = { ...pkg, label: e.target.value };
                            setProdPackages(copy);
                          }}
                          placeholder="Label"
                          className="rounded-lg border border-white/15 bg-[#070B14] px-2.5 py-1.5 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={pkg.duration_or_amount}
                          onChange={(e) => {
                            const copy = [...prodPackages];
                            copy[pIdx] = { ...pkg, duration_or_amount: e.target.value };
                            setProdPackages(copy);
                          }}
                          placeholder="Duration/Amount"
                          className="rounded-lg border border-white/15 bg-[#070B14] px-2.5 py-1.5 text-xs text-white"
                        />
                        <input
                          type="number"
                          value={pkg.price}
                          onChange={(e) => {
                            const copy = [...prodPackages];
                            copy[pIdx] = { ...pkg, price: Number(e.target.value) };
                            setProdPackages(copy);
                          }}
                          placeholder="Price"
                          className="rounded-lg border border-white/15 bg-[#070B14] px-2.5 py-1.5 text-xs text-white"
                        />
                        <input
                          type="number"
                          value={pkg.discount_price ?? ''}
                          onChange={(e) => {
                            const copy = [...prodPackages];
                            copy[pIdx] = {
                              ...pkg,
                              discount_price: e.target.value !== '' ? Number(e.target.value) : null,
                            };
                            setProdPackages(copy);
                          }}
                          placeholder="Discount"
                          className="rounded-lg border border-white/15 bg-[#070B14] px-2.5 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setProdPackages((prev) => prev.filter((_, i) => i !== pIdx))}
                          className="text-xs text-rose-400 hover:underline text-left"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Required Custom Fields Builder */}
                  <div className="space-y-2 pt-3 border-t border-white/10">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">
                        Customer Input Fields (e.g. Player ID, Server ID, Email)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setProdFields((prev) => [
                            ...prev,
                            {
                              key: `field_${Date.now()}`,
                              label: 'Server ID',
                              placeholder: 'Enter Server ID',
                              required: true,
                              type: 'text',
                            },
                          ])
                        }
                        className="text-xs text-indigo-300 hover:underline"
                      >
                        + Add Field
                      </button>
                    </div>
                    {prodFields.map((fld, fIdx) => (
                      <div key={fIdx} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
                        <input
                          type="text"
                          value={fld.label}
                          onChange={(e) => {
                            const copy = [...prodFields];
                            copy[fIdx] = {
                              ...fld,
                              label: e.target.value,
                              key: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_') || fld.key,
                            };
                            setProdFields(copy);
                          }}
                          placeholder="Field Label"
                          className="rounded-lg border border-white/15 bg-[#070B14] px-2.5 py-1.5 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={fld.placeholder}
                          onChange={(e) => {
                            const copy = [...prodFields];
                            copy[fIdx] = { ...fld, placeholder: e.target.value };
                            setProdFields(copy);
                          }}
                          placeholder="Placeholder"
                          className="rounded-lg border border-white/15 bg-[#070B14] px-2.5 py-1.5 text-xs text-white"
                        />
                        <select
                          value={fld.type}
                          onChange={(e) => {
                            const copy = [...prodFields];
                            copy[fIdx] = { ...fld, type: e.target.value as any };
                            setProdFields(copy);
                          }}
                          className="rounded-lg border border-white/15 bg-[#070B14] px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="text">Text</option>
                          <option value="email">Email</option>
                          <option value="number">Number</option>
                        </select>
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                          <input
                            type="checkbox"
                            checked={fld.required}
                            onChange={(e) => {
                              const copy = [...prodFields];
                              copy[fIdx] = { ...fld, required: e.target.checked };
                              setProdFields(copy);
                            }}
                          />
                          <span>Required</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setProdFields((prev) => prev.filter((_, i) => i !== fIdx))}
                          className="text-xs text-rose-400 hover:underline text-left"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setProdFormOpen(false)}
                      className="px-4 py-2 rounded-lg border border-white/15 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
                    >
                      Save Product
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-xl border border-white/10 bg-[#0D1322] divide-y divide-white/10">
                {products.map((p) => (
                  <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-16 h-12 rounded-lg overflow-hidden bg-[#070B14] shrink-0">
                        <SafeImage src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{p.name}</p>
                        <p className="text-xs text-slate-400 truncate">
                          {p.category_name} {p.subcategory_name ? `/ ${p.subcategory_name}` : ''} ·{' '}
                          {formatMoney(p.discount_price ?? p.price)} · {p.status} · {p.stock_status.replace('_', ' ')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveProductInCategory(p, -1)}
                        className="p-1.5 rounded-md border border-white/10 text-slate-300 hover:text-white"
                        aria-label="Move product up in category"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveProductInCategory(p, 1)}
                        className="p-1.5 rounded-md border border-white/10 text-slate-300 hover:text-white"
                        aria-label="Move product down in category"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openProdForm(p)}
                        className="px-3 py-1.5 rounded-md border border-white/10 text-xs text-slate-200 hover:border-white/30"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
                          notify('Product removed.');
                          await loadAllAdminData();
                          onCatalogMutated();
                        }}
                        className="p-1.5 rounded-md border border-white/10 text-rose-400"
                        aria-label="Delete product"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* DYNAMIC BANNERS */}
          {tab === 'banners' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-white">Homepage Banners</h2>
                <button
                  type="button"
                  onClick={() => openBannerForm()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Banner</span>
                </button>
              </div>

              {bannerFormOpen && (
                <form
                  onSubmit={handleSaveBanner}
                  className="rounded-xl border border-indigo-500/40 bg-[#0D1322] p-6 space-y-4"
                >
                  <h3 className="text-base font-semibold text-white">
                    {editingBannerId ? 'Edit Banner Photo' : 'New Homepage Banner Photo'}
                  </h3>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Banner Photo (URL or Upload) *</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        value={bannerImage}
                        onChange={(e) => setBannerImage(e.target.value)}
                        placeholder="Paste image URL or upload a photo"
                        className="flex-1 min-w-0 rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                      />
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 bg-[#070B14] text-xs text-slate-200 cursor-pointer hover:border-indigo-400">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Photo</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const url = await uploadLocalImage(file);
                            setBannerImage(url);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  {bannerImage && (
                    <div className="rounded-lg overflow-hidden border border-white/10 bg-[#070B14] max-w-md h-32">
                      <SafeImage src={bannerImage} alt="Banner Preview" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={bannerActive}
                      onChange={(e) => setBannerActive(e.target.checked)}
                    />
                    <span>Active on Homepage</span>
                  </label>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setBannerFormOpen(false)}
                      className="px-4 py-2 rounded-lg border border-white/15 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
                    >
                      Save Banner
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-3">
                {banners.map((b, idx) => (
                  <div
                    key={b.id}
                    className="rounded-xl border border-white/10 bg-[#0D1322] p-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-40 h-20 rounded-lg overflow-hidden bg-[#070B14] shrink-0 border border-white/10">
                        <SafeImage src={b.image_url} alt={`Banner ${idx + 1}`} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white">
                          Banner #{idx + 1}{' '}
                          {!b.is_active && <span className="text-xs text-amber-300 ml-1">(Inactive)</span>}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => moveBannerStep(idx, -1)}
                        className="p-1.5 rounded-md border border-white/10 text-slate-300"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveBannerStep(idx, 1)}
                        className="p-1.5 rounded-md border border-white/10 text-slate-300"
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
                        className="p-1.5 rounded-md border border-white/10 text-slate-300"
                      >
                        {b.is_active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openBannerForm(b)}
                        className="px-3 py-1.5 rounded-md border border-white/10 text-xs text-slate-200"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/banners/${b.id}`, { method: 'DELETE' });
                          await loadAllAdminData();
                          onCatalogMutated();
                        }}
                        className="p-1.5 rounded-md border border-white/10 text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PAYMENT METHODS */}
          {tab === 'payments' && (
            <div className="space-y-5">
              <h2 className="text-xl font-bold text-white">Bangladesh Payment Methods &amp; Instructions</h2>
              <div className="space-y-4">
                {paymentMethods.map((pm, idx) => (
                  <div key={pm.id} className="rounded-xl border border-white/10 bg-[#0D1322] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white">{pm.name}</span>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-300">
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
                        <label className="block text-xs text-slate-400 mb-1">Account Number / Details</label>
                        <input
                          type="text"
                          value={pm.account_number}
                          onChange={(e) => {
                            const copy = [...paymentMethods];
                            copy[idx] = { ...pm, account_number: e.target.value };
                            setPaymentMethods(copy);
                          }}
                          className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">Account Type</label>
                        <input
                          type="text"
                          value={pm.account_type}
                          onChange={(e) => {
                            const copy = [...paymentMethods];
                            copy[idx] = { ...pm, account_type: e.target.value };
                            setPaymentMethods(copy);
                          }}
                          className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Customer Payment Instructions</label>
                      <textarea
                        rows={2}
                        value={pm.instructions}
                        onChange={(e) => {
                          const copy = [...paymentMethods];
                          copy[idx] = { ...pm, instructions: e.target.value };
                          setPaymentMethods(copy);
                        }}
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/payment-methods/${pm.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify(pm),
                        });
                        notify(`${pm.name} settings saved.`);
                        onCatalogMutated();
                      }}
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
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
                <h2 className="text-xl font-bold text-white">Customer Accounts</h2>
                <div className="rounded-xl border border-white/10 bg-[#0D1322] divide-y divide-white/10">
                  {customers.map((c) => (
                    <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                      <div>
                        <p className="font-semibold text-white">
                          {c.name} <span className="text-slate-400 font-normal">({c.role})</span>
                        </p>
                        <p className="text-slate-400">
                          {c.email} · {c.phone || 'No phone'} · {c.order_count} orders ·{' '}
                          <span className="tabular-nums text-white">{formatMoney(c.total_spent)}</span>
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
                                ? 'border-rose-500/40 text-rose-300'
                                : 'border-emerald-500/40 text-emerald-300'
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

              <div className="space-y-4">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-indigo-400" />
                  <span>Support Tickets</span>
                </h2>
                <div className="space-y-3">
                  {tickets.map((t, idx) => (
                    <div key={t.id} className="rounded-xl border border-white/10 bg-[#0D1322] p-4 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="font-semibold text-white">{t.subject}</span>
                        <span className="text-slate-400">{formatDateTime(t.created_at)}</span>
                      </div>
                      <p className="text-slate-400">
                        From: {t.name} ({t.email}) {t.order_number ? `· Order ${t.order_number}` : ''}
                      </p>
                      <p className="text-slate-200">{t.message}</p>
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
                          className="flex-1 rounded-lg border border-white/15 bg-[#070B14] px-3 py-1.5 text-xs text-white"
                        />
                        <select
                          value={t.status}
                          onChange={(e) => {
                            const copy = [...tickets];
                            copy[idx] = { ...t, status: e.target.value as any };
                            setTickets(copy);
                          }}
                          className="rounded-lg border border-white/15 bg-[#070B14] px-3 py-1.5 text-xs text-white"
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
                          className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold"
                        >
                          Save Reply
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <h2 className="text-lg font-bold text-white">Customer Reviews Moderation</h2>
                <div className="rounded-xl border border-white/10 bg-[#0D1322] divide-y divide-white/10">
                  {reviews.map((r) => (
                    <div key={r.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                      <div>
                        <p className="font-semibold text-white">
                          {r.customer_name} · {r.rating}/5 {r.product_name ? `· ${r.product_name}` : ''}
                        </p>
                        <p className="text-slate-300 mt-1">{r.comment}</p>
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
                          className="px-3 py-1.5 rounded-lg border border-white/15 text-slate-200"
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
                          className="p-1.5 text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* WEBSITE SETTINGS */}
          {tab === 'settings' && settings && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch('/api/admin/settings', {
                  method: 'PUT',
                  body: JSON.stringify(settings),
                });
                notify('Website settings saved.');
                onCatalogMutated();
              }}
              className="rounded-xl border border-white/10 bg-[#0D1322] p-6 space-y-5"
            >
              <h2 className="text-xl font-bold text-white">Storefront &amp; Support Settings</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Store Name</label>
                  <input
                    type="text"
                    value={settings.store_name}
                    onChange={(e) => setSettings({ ...settings, store_name: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">WhatsApp Support Number</label>
                  <input
                    type="text"
                    value={settings.whatsapp_number}
                    onChange={(e) => setSettings({ ...settings, whatsapp_number: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Support Email</label>
                  <input
                    type="email"
                    value={settings.support_email}
                    onChange={(e) => setSettings({ ...settings, support_email: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Currency Symbol</label>
                  <input
                    type="text"
                    value={settings.currency_symbol}
                    onChange={(e) => setSettings({ ...settings, currency_symbol: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              {/* Official Brand Logo */}
              <div className="space-y-3 pt-3 border-t border-white/10">
                <h3 className="text-xs font-semibold text-white">Official O-Pay Brand Logo &amp; Favicon</h3>
                <p className="text-xs text-slate-400">
                  Upload the official O-Pay logo (transparent PNG, WEBP, or JPG). It displays unmodified in the header, footer, and favicon.
                </p>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    type="text"
                    value={settings.logo_url}
                    onChange={(e) => setSettings({ ...settings, logo_url: e.target.value })}
                    placeholder="Uploaded logo URL (or paste image path)"
                    className="flex-1 rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/15 bg-[#070B14] text-xs font-medium text-slate-200 cursor-pointer hover:border-white/30 shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Official Logo</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const url = await uploadLocalImage(file);
                          setSettings({ ...settings, logo_url: url });
                        } catch (err: any) {
                          setErrorMessage(err.message || 'Logo upload failed.');
                        }
                      }}
                    />
                  </label>
                  {settings.logo_url && (
                    <button
                      type="button"
                      onClick={() => setSettings({ ...settings, logo_url: '' })}
                      className="px-3 py-2 rounded-lg border border-white/10 text-xs text-rose-300 hover:border-rose-500/40"
                    >
                      Remove
                    </button>
                  )}
                </div>
                {settings.logo_url && (
                  <div className="inline-flex items-center gap-3 rounded-lg border border-white/10 bg-[#070B14] px-4 py-2.5">
                    <img
                      src={settings.logo_url}
                      alt="Official Logo Preview"
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded-full object-cover border border-white/15"
                    />
                    <span className="text-[11px] text-slate-400">Live Preview</span>
                  </div>
                )}
              </div>

              {/* Social Media Links */}
              <div className="space-y-3 pt-3 border-t border-white/10">
                <h3 className="text-xs font-semibold text-white">Social Media Links</h3>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Official Facebook Page URL</label>
                  <input
                    type="url"
                    value={settings.facebook_url}
                    onChange={(e) => setSettings({ ...settings, facebook_url: e.target.value })}
                    placeholder="https://www.facebook.com/OPayDigitalStore"
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-white/10">
                <label className="block text-xs text-slate-300">Top Announcement Bar Text</label>
                <input
                  type="text"
                  value={settings.announcement_text}
                  onChange={(e) => setSettings({ ...settings, announcement_text: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                />
                <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={settings.announcement_active}
                    onChange={(e) => setSettings({ ...settings, announcement_active: e.target.checked })}
                  />
                  <span>Show Announcement Bar</span>
                </label>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-white/10">
                <h3 className="text-xs font-semibold text-white">Homepage Sections Visibility &amp; Order</h3>
                {settings.homepage_sections.map((sec, idx) => (
                  <div
                    key={sec.key}
                    className="flex items-center justify-between rounded-lg bg-[#070B14] border border-white/10 px-3.5 py-2.5 text-xs"
                  >
                    <label className="inline-flex items-center gap-2.5 text-slate-200">
                      <input
                        type="checkbox"
                        checked={sec.enabled}
                        onChange={(e) => {
                          const copy = [...settings.homepage_sections];
                          copy[idx] = { ...sec, enabled: e.target.checked };
                          setSettings({ ...settings, homepage_sections: copy });
                        }}
                      />
                      <span>{sec.label}</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (idx === 0) return;
                          const copy = [...settings.homepage_sections];
                          const [m] = copy.splice(idx, 1);
                          copy.splice(idx - 1, 0, m);
                          setSettings({ ...settings, homepage_sections: copy });
                        }}
                        className="p-1 text-slate-400 hover:text-white"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (idx === settings.homepage_sections.length - 1) return;
                          const copy = [...settings.homepage_sections];
                          const [m] = copy.splice(idx, 1);
                          copy.splice(idx + 1, 0, m);
                          setSettings({ ...settings, homepage_sections: copy });
                        }}
                        className="p-1 text-slate-400 hover:text-white"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Save All Settings</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
