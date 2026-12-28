import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  Clock,
  CreditCard,
  HeadphonesIcon,
  Lock,
  MessageCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { apiFetch, getWhatsappUrl, setAuthToken, setCurrencySpace } from './lib/api';
import { firebaseAuth, signOutFirebase } from './firebase';
import {
  buildFallbackUserFromFirebase,
  isFirebaseAdminUser,
  syncFirebaseUserProfile,
} from './lib/firestoreStore';
import { Header, type ActivePage } from './components/Header';
import { HeroSlider } from './components/HeroSlider';
import { ProductCard } from './components/ProductCard';
import { ProductPurchasePage } from './components/ProductPurchasePage';
import { AuthModal } from './components/AuthModal';
import { AnnouncementPopup } from './components/AnnouncementPopup';
import { CustomerDashboard } from './components/CustomerDashboard';
import { AdminPanel } from './components/AdminPanel';
import { SupportPages } from './components/SupportPages';
import { OPayLogo } from './components/OPayLogo';
import { FacebookIcon } from './components/FacebookIcon';
import { InstagramIcon } from './components/InstagramIcon';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  initMetaPixel,
  resolveMetaPixelId,
  trackMetaContact,
  trackMetaPageView,
} from './lib/metaPixel';
import type {
  Banner,
  Category,
  NotificationItem,
  PaymentMethod,
  Product,
  SiteSettings,
  User,
} from './types';

interface BootstrapPayload {
  banners: Banner[];
  categories: Category[];
  products: Product[];
  paymentMethods: PaymentMethod[];
  settings: SiteSettings;
}

const DEFAULT_SETTINGS: SiteSettings = {
  store_name: 'O-Pay',
  logo_url: '/src/assets/images/opay_logo.jpg',
  whatsapp_number: '+8801540376510',
  facebook_url: 'https://www.facebook.com/OPayDigitalStore',
  instagram_url: 'https://www.instagram.com/opaydigitalstore',
  how_to_order_video_url: '',
  support_email: 'opaydigitalstoresupport@gmail.com',
  currency_symbol: '৳',
  currency_space: false,
  announcement_text: '',
  announcement_active: false,
  popup_enabled: false,
  popup_mode: 'image_and_text',
  popup_image_url: '',
  popup_text: '',
  popup_button_enabled: false,
  popup_button_text: 'Click Here',
  popup_button_url: '',
  meta_pixel_id: '',
  homepage_sections: [
    { key: 'popular_topups', label: 'Popular Game Top-ups', enabled: true },
    { key: 'premium_subscriptions', label: 'Premium Subscriptions', enabled: true },
    { key: 'best_sellers', label: 'Best-Selling Products', enabled: true },
    { key: 'special_offers', label: 'Special Offers & Discounts', enabled: true },
    { key: 'recently_added', label: 'Recently Added Products', enabled: true },
  ],
};

const PAGE_PATH_MAP: Record<ActivePage, string> = {
  home: '/',
  catalog: '/services',
  topups: '/game-top-up',
  subscriptions: '/subscriptions',
  offers: '/offers',
  contact: '/contact',
  faq: '/faq',
  terms: '/terms',
  privacy: '/privacy',
  refund: '/refund',
  dashboard: '/account',
};

const PAGE_NAME_MAP: Record<ActivePage, string> = {
  home: 'Home',
  catalog: 'Services',
  topups: 'Game Top-ups',
  subscriptions: 'Premium Subscriptions',
  offers: 'Special Offers',
  contact: 'Contact Us',
  faq: 'FAQ',
  terms: 'Terms & Conditions',
  privacy: 'Privacy Policy',
  refund: 'Refund Policy',
  dashboard: 'My Account',
};

function parseRouteFromLocation(): {
  isAdmin: boolean;
  page: ActivePage;
  productSlug: string | null;
} {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/admin' || path.startsWith('/admin/') || window.location.hash === '#/admin') {
    return { isAdmin: true, page: 'home', productSlug: null };
  }
  if (path.startsWith('/product/')) {
    const slug = decodeURIComponent(path.slice('/product/'.length));
    return { isAdmin: false, page: 'home', productSlug: slug || null };
  }
  const matchedEntry = (Object.entries(PAGE_PATH_MAP) as Array<[ActivePage, string]>).find(
    ([, routePath]) => routePath === path
  );
  if (matchedEntry) {
    return { isAdmin: false, page: matchedEntry[0], productSlug: null };
  }
  if (path === '/catalog') {
    return { isAdmin: false, page: 'catalog', productSlug: null };
  }
  return { isAdmin: false, page: 'home', productSlug: null };
}

export default function App() {
  const initialRoute = parseRouteFromLocation();

  const [loading, setLoading] = useState(true);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [entryPopupOpen, setEntryPopupOpen] = useState(false);

  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(initialRoute.isAdmin);
  const [activePage, setActivePage] = useState<ActivePage>(initialRoute.page);
  const [pendingProductSlug, setPendingProductSlug] = useState<string | null>(initialRoute.productSlug);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'popular' | 'newest' | 'discount' | 'price_asc' | 'price_desc'>('popular');

  // Auth & User State (Bearer token held strictly in memory via api.ts)
  const [user, setUser] = useState<User | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authHint, setAuthHint] = useState<string | undefined>(undefined);

  // Product Detail Page State
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);

  const loadStorefront = async () => {
    try {
      const data = await apiFetch<BootstrapPayload>('/api/store/bootstrap');
      setBanners(data.banners);
      setCategories(data.categories);
      setProducts(data.products);
      setPaymentMethods(data.paymentMethods);
      setSettings(data.settings);
      setCurrencySpace(Boolean(data.settings.currency_space));
    } catch {
      // Keep current state if transient error
    } finally {
      setLoading(false);
    }
  };

  const loadUserNotifications = async () => {
    try {
      const notifRes = await apiFetch<{ notifications: NotificationItem[] }>('/api/store/notifications');
      setUnreadNotifications(notifRes.notifications.filter((n) => !n.is_read).length);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadStorefront();

    const hydrateUserFromFirebase = async (
      fbUser: NonNullable<typeof firebaseAuth.currentUser>,
      onAdminPage: boolean
    ) => {
      let passUnlocked = false;
      try {
        passUnlocked =
          window.localStorage.getItem('opay_admin_pass_unlocked') === '1' ||
          window.sessionStorage.getItem('opay_admin_pass_unlocked') === '1';
      } catch {
        passUnlocked = false;
      }

      if (!onAdminPage) {
        setUser((prev) => prev || buildFallbackUserFromFirebase(fbUser, false));
      }

      try {
        const isAdm = await isFirebaseAdminUser(fbUser);
        const token = await fbUser.getIdToken();
        setAuthToken(token);

        if (onAdminPage) {
          if (passUnlocked && isAdm) {
            setUser((prev) => (prev?.role === 'admin' ? prev : buildFallbackUserFromFirebase(fbUser, true)));
            const profile = await syncFirebaseUserProfile(fbUser, true);
            setUser(profile);
          }
        } else {
          const profile = await syncFirebaseUserProfile(fbUser, false);
          if (profile.role !== 'admin' && !profile.is_active) {
            await signOutFirebase().catch(() => undefined);
            setAuthToken(null);
            setUser(null);
            setUnreadNotifications(0);
            setAuthHint('This account has been suspended. Contact support for assistance.');
            return;
          }
          setUser(profile);
          await loadUserNotifications();
        }
      } catch {
        if (!onAdminPage) {
          setUser((prev) => prev || buildFallbackUserFromFirebase(fbUser, false));
        }
      }
    };

    const syncRoute = () => {
      const parsed = parseRouteFromLocation();
      setIsAdminRoute(parsed.isAdmin);
      if (!parsed.isAdmin) {
        setActivePage(parsed.page);
        setPendingProductSlug(parsed.productSlug);
        if (!parsed.productSlug) {
          setActiveProduct(null);
        }
      }
      if (firebaseAuth.currentUser) {
        void hydrateUserFromFirebase(firebaseAuth.currentUser, parsed.isAdmin);
      }
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);

    const unsubscribeAuth = onAuthStateChanged(firebaseAuth, async (fbUser) => {
      const routeNow = parseRouteFromLocation();
      if (!fbUser) {
        if (!routeNow.isAdmin) {
          setAuthToken(null);
          setUser(null);
        } else {
          setUser((prev) => (prev?.role === 'admin' ? prev : null));
        }
        setUnreadNotifications(0);
        return;
      }
      await hydrateUserFromFirebase(fbUser, routeNow.isAdmin);
    });

    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
      unsubscribeAuth();
    };
  }, []);

  // Resolve product from URL when products load or browser navigates
  useEffect(() => {
    if (!pendingProductSlug || products.length === 0) return;
    const found = products.find(
      (p) => p.slug === pendingProductSlug || String(p.id) === pendingProductSlug
    );
    if (found) {
      setActiveProduct(found);
      setPendingProductSlug(null);
    }
  }, [pendingProductSlug, products]);

  // Dynamically display the active page or product name in the browser tab title
  useEffect(() => {
    if (isAdminRoute) return;
    const storeName = settings.store_name || 'O-Pay';
    if (activeProduct) {
      document.title = `${activeProduct.name} - ${storeName}`;
    } else {
      const pageName = PAGE_NAME_MAP[activePage] || 'Home';
      document.title = `${pageName} - ${storeName}`;
    }
  }, [isAdminRoute, activeProduct, activePage, settings.store_name]);

  // Initialize Meta Pixel (Facebook & Instagram) and track PageViews on storefront routes only
  useEffect(() => {
    if (isAdminRoute) return;
    const pixelId = resolveMetaPixelId(settings.meta_pixel_id);
    if (!pixelId) return;
    if (initMetaPixel(pixelId)) {
      const routeKey = activeProduct
        ? `/product/${activeProduct.slug || activeProduct.id}`
        : PAGE_PATH_MAP[activePage] || '/';
      trackMetaPageView(routeKey);
    }
  }, [isAdminRoute, settings.meta_pixel_id, activePage, activeProduct]);

  useEffect(() => {
    setCurrencySpace(Boolean(settings.currency_space));
  }, [settings.currency_space]);

  useEffect(() => {
    if (loading || isAdminRoute || !settings.popup_enabled) {
      if (!settings.popup_enabled) setEntryPopupOpen(false);
      return;
    }
    try {
      if (window.sessionStorage.getItem('opay_entry_popup_dismissed') === '1') {
        return;
      }
    } catch {
      // ignore storage errors
    }
    setEntryPopupOpen(true);
  }, [loading, isAdminRoute, settings.popup_enabled]);

  // Sync website favicon with circular official logo
  useEffect(() => {
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }

    if (!settings.logo_url || settings.logo_url === '/src/assets/images/opay_logo.jpg') {
      link.type = 'image/png';
      link.href = '/src/assets/images/opay_favicon.png';
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          link!.href = settings.logo_url;
          return;
        }
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        link!.type = 'image/png';
        link!.href = canvas.toDataURL('image/png');
      } catch {
        link!.href = settings.logo_url;
      }
    };
    img.onerror = () => {
      link!.href = '/src/assets/images/opay_favicon.png';
    };
    img.src = settings.logo_url;
  }, [settings.logo_url]);

  const handleNavigate = (page: ActivePage, categorySlugOverride?: string) => {
    setActiveProduct(null);
    setPendingProductSlug(null);
    setActivePage(page);
    const targetPath = PAGE_PATH_MAP[page] || '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    if (categorySlugOverride) {
      setSelectedCategorySlug(categorySlugOverride);
    } else if (page === 'topups') {
      const topupCat = categories.find((c) => c.slug.includes('top-up') || c.slug.includes('topup'));
      setSelectedCategorySlug(topupCat ? topupCat.slug : 'all');
    } else if (page === 'subscriptions') {
      const subCat = categories.find((c) => c.slug.includes('subscription'));
      setSelectedCategorySlug(subCat ? subCat.slug : 'all');
    } else if (page === 'offers') {
      setSelectedCategorySlug('all');
      setSortBy('discount');
    } else if (page === 'catalog') {
      setSelectedCategorySlug('all');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectProduct = (product: Product) => {
    setActiveProduct(product);
    setPendingProductSlug(null);
    const productPath = `/product/${encodeURIComponent(product.slug || String(product.id))}`;
    if (window.location.pathname !== productPath) {
      window.history.pushState({}, '', productPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCloseProduct = () => {
    setActiveProduct(null);
    setPendingProductSlug(null);
    const targetPath = PAGE_PATH_MAP[activePage] || '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthenticated = async (authedUser: User, token: string) => {
    setAuthToken(token);
    setUser(authedUser);
    setAuthModalOpen(false);
    setAuthHint(undefined);

    if (authedUser.role !== 'admin') {
      await loadUserNotifications();
    }
  };

  const handleLogout = async () => {
    try {
      window.localStorage.removeItem('opay_admin_pass_unlocked');
      window.sessionStorage.removeItem('opay_admin_pass_unlocked');
    } catch {
      // ignore
    }
    try {
      await signOutFirebase();
    } catch {
      // ignore
    }
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setUnreadNotifications(0);
    setActivePage('home');
  };

  const sortedProducts = useMemo(() => {
    let list = [...products];

    if (activePage === 'offers') {
      list = list.filter(
        (p) =>
          (p.discount_price !== null && p.discount_price < p.price) ||
          p.packages.some((pk) => pk.discount_price !== null && pk.discount_price < pk.price)
      );
    }

    const effectivePrice = (p: Product) => {
      if (p.packages.length > 0) {
        const pk = p.packages[0];
        return pk.discount_price ?? pk.price;
      }
      return p.discount_price ?? p.price;
    };

    switch (sortBy) {
      case 'price_asc':
        list.sort((a, b) => effectivePrice(a) - effectivePrice(b));
        break;
      case 'price_desc':
        list.sort((a, b) => effectivePrice(b) - effectivePrice(a));
        break;
      case 'newest':
        list.sort((a, b) => b.id - a.id);
        break;
      case 'discount':
        list.sort((a, b) => {
          const discA = (a.packages[0]?.price ?? a.price) - effectivePrice(a);
          const discB = (b.packages[0]?.price ?? b.price) - effectivePrice(b);
          return discB - discA;
        });
        break;
      default:
        list.sort((a, b) => a.sort_order - b.sort_order || Number(b.is_bestseller) - Number(a.is_bestseller));
    }

    return list;
  }, [products, activePage, sortBy]);

  const serviceCategorySections = useMemo(() => {
    const visibleCategories =
      selectedCategorySlug === 'all'
        ? categories
        : categories.filter((c) => c.slug === selectedCategorySlug);

    return visibleCategories
      .map((cat) => ({
        category: cat,
        items: sortedProducts.filter((p) => p.category_id === cat.id),
      }))
      .filter((section) => section.items.length > 0);
  }, [categories, selectedCategorySlug, sortedProducts]);

  const whatsappUrl = getWhatsappUrl(settings.whatsapp_number || '+8801540376510');

  const isCatalogView =
    activePage === 'catalog' ||
    activePage === 'topups' ||
    activePage === 'subscriptions' ||
    activePage === 'offers';

  const exitAdminPortal = () => {
    window.history.pushState({}, '', '/');
    setIsAdminRoute(false);
    setActiveProduct(null);
    setPendingProductSlug(null);
    setActivePage('home');
    const currentFbUser = firebaseAuth.currentUser;
    if (currentFbUser && !user) {
      setUser(buildFallbackUserFromFirebase(currentFbUser, false));
      syncFirebaseUserProfile(currentFbUser, false)
        .then((profile) => setUser(profile))
        .catch(() => undefined);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (isAdminRoute) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
        <AdminPanel
          user={user}
          onAuthenticated={handleAuthenticated}
          onCatalogMutated={loadStorefront}
          onExitAdmin={exitAdminPortal}
          onLogout={handleLogout}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Optional Admin-Configured Announcement Strip */}
      {settings.announcement_active && settings.announcement_text && !announcementDismissed && (
        <div className="bg-sky-50 border-b border-sky-200 px-4 py-1.5 text-center relative">
          <p className="text-xs text-sky-900 font-medium pr-6 truncate">
            {settings.announcement_text}
          </p>
          <button
            type="button"
            onClick={() => setAnnouncementDismissed(true)}
            aria-label="Dismiss announcement"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-sky-700 hover:text-slate-900"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <Header
        storeName={settings.store_name}
        logoUrl={settings.logo_url}
        activePage={activePage}
        onNavigate={handleNavigate}
        user={user}
        unreadNotifications={unreadNotifications}
        onOpenAuth={() => {
          setAuthHint(undefined);
          setAuthModalOpen(true);
        }}
      />

      <main className="flex-1">
        {!loading && (activeProduct || activePage !== 'home') && (
          <div className="bg-slate-50/90 border-b border-slate-200/80">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-1.5 text-xs text-slate-500 overflow-x-auto whitespace-nowrap">
              <button
                type="button"
                onClick={() => handleNavigate('home')}
                className="hover:text-blue-600 font-medium transition-colors"
              >
                Home
              </button>
              {activeProduct ? (
                <>
                  {activeProduct.category_name && (
                    <>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <button
                        type="button"
                        onClick={() => {
                          const matchedCat = categories.find((c) => c.id === activeProduct.category_id);
                          handleNavigate('catalog', matchedCat?.slug || 'all');
                        }}
                        className="hover:text-blue-600 font-medium transition-colors"
                      >
                        {activeProduct.category_name}
                      </button>
                    </>
                  )}
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-semibold text-slate-900 truncate">{activeProduct.name}</span>
                </>
              ) : (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-semibold text-slate-900">{PAGE_NAME_MAP[activePage]}</span>
                </>
              )}
            </div>
          </div>
        )}

        {loading ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20 text-center text-sm text-slate-500">
            Loading O-Pay Digital Store...
          </div>
        ) : activePage === 'dashboard' ? (
          user ? (
            <CustomerDashboard
              user={user}
              whatsappNumber={settings.whatsapp_number}
              onUserUpdated={setUser}
              onLogout={handleLogout}
              onNotificationsRead={() => setUnreadNotifications(0)}
              onUnreadCountChange={setUnreadNotifications}
            />
          ) : (
            <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
              <h1 className="text-xl font-bold text-slate-900">Sign in to view your account</h1>
              <p className="text-xs text-slate-600">
                Access your private order tracking, payment status, and digital deliveries.
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-xs font-semibold text-white shadow-sm"
              >
                Sign In with Google
              </button>
            </div>
          )
        ) : activeProduct ? (
          <ProductPurchasePage
            product={activeProduct}
            user={user}
            currencySymbol={settings.currency_symbol}
            whatsappNumber={settings.whatsapp_number}
            howToOrderVideoUrl={settings.how_to_order_video_url}
            storeName={settings.store_name}
            onBack={handleCloseProduct}
            onRequireSignIn={() => {
              setAuthHint('Please sign in with Google to continue with your order.');
              setAuthModalOpen(true);
            }}
          />
        ) : activePage === 'contact' ||
          activePage === 'faq' ||
          activePage === 'terms' ||
          activePage === 'privacy' ||
          activePage === 'refund' ? (
          <SupportPages mode={activePage} settings={settings} />
        ) : isCatalogView ? (
          /* SERVICES PAGE: SAME CENTERED CATEGORY NAME ON TOP + PRODUCTS GRID BELOW */
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                  {activePage === 'topups'
                    ? 'Game Top-ups'
                    : activePage === 'subscriptions'
                    ? 'Premium Subscriptions'
                    : activePage === 'offers'
                    ? 'Special Offers & Discounts'
                    : 'Services'}
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Browse verified game top-ups, streaming memberships, and digital services organized by category.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  aria-label="Sort products"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                >
                  <option value="popular">Sort: Admin Order</option>
                  <option value="newest">Sort: Newest</option>
                  <option value="discount">Sort: Best Discount</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                </select>
              </div>
            </div>

            {serviceCategorySections.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-12 text-center space-y-2 shadow-xs">
                <p className="text-base font-semibold text-slate-900">No services available right now</p>
                <p className="text-xs text-slate-500">
                  Please check back soon or view all categories.
                </p>
                {selectedCategorySlug !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategorySlug('all')}
                    className="mt-2 px-4 py-2 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 text-xs font-semibold text-white"
                  >
                    Show All Services
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-10">
                {serviceCategorySections.map(({ category, items }) => (
                  <section key={category.id} className="space-y-5">
                    {/* Centered Category Name on Top */}
                    <div className="text-center space-y-1.5">
                      <h2 className="text-lg sm:text-xl font-bold tracking-wide text-slate-900 uppercase">
                        {category.name}
                      </h2>
                      <div className="w-12 h-1 rounded-full bg-gradient-to-r from-sky-400 to-blue-600 mx-auto" />
                    </div>

                    {/* Product Row Below */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
                      {items.map((product) => (
                        <ProductCard
                          key={product.id}
                          product={product}
                          onSelect={handleSelectProduct}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </section>
        ) : (
          /* TRYSHOP-INSPIRED CLEAN WHITE HOMEPAGE */
          <>
            {/* 1. Light Promotional Hero Slider */}
            <HeroSlider banners={banners} />

            {/* 2. Dynamic Admin-Ordered Centered Categories with Compact Product Rows */}
            {categories.some((cat) => products.some((p) => p.category_id === cat.id)) && (
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 space-y-10">
                {categories.map((cat) => {
                  const catProducts = products.filter((p) => p.category_id === cat.id);
                  if (catProducts.length === 0) return null;

                  return (
                    <section key={cat.id} className="space-y-5">
                      {/* Centered Category Title */}
                      <div className="text-center space-y-1.5">
                        <h2 className="text-lg sm:text-xl font-bold tracking-wide text-slate-900 uppercase">
                          {cat.name}
                        </h2>
                        <div className="w-12 h-1 rounded-full bg-gradient-to-r from-sky-400 to-blue-600 mx-auto" />
                      </div>

                      {/* Clean Compact Product Row (5-6 desktop, 2-3 mobile) */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
                        {catProducts.map((product) => (
                          <ProductCard
                            key={product.id}
                            product={product}
                            onSelect={handleSelectProduct}
                          />
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}

            {/* 3. Why Choose O-Pay */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8 border-t border-slate-200 mt-4">
              <div className="text-center space-y-1.5">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900">Why Choose {settings.store_name}</h2>
                <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto">
                  Fast, transparent digital purchases across Bangladesh with strict account protection.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    icon: Clock,
                    title: '5–15 Minute Fulfillment',
                    desc: 'Orders enter instant verification as soon as your bKash or Nagad TrxID is submitted.',
                  },
                  {
                    icon: Lock,
                    title: '100% Account & Password Security',
                    desc: 'Your password, account access, and personal details always remain completely safe and secure with O-Pay.',
                  },
                  {
                    icon: CreditCard,
                    title: 'Local Bangladesh Payments',
                    desc: 'Pay directly in BDT using bKash or Nagad with clear instructions.',
                  },
                  {
                    icon: ShieldCheck,
                    title: 'Private Order Tracking',
                    desc: 'Track every stage from Payment Review to Completed and receive delivery codes in your account.',
                  },
                ].map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div
                      key={feat.title}
                      className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 shadow-2xs"
                    >
                      <div className="w-8 h-8 rounded-lg bg-sky-50 flex items-center justify-center">
                        <Icon className="w-4 h-4 text-blue-600" strokeWidth={1.75} />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">{feat.title}</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{feat.desc}</p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 4. Contact & Support Callout */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-10">
              <div className="rounded-2xl border border-sky-200/80 bg-gradient-to-r from-white via-sky-50/70 to-blue-50/80 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xs">
                <div className="space-y-1.5 max-w-xl">
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-600">
                    <HeadphonesIcon className="w-4 h-4" />
                    <span>Need Assistance?</span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                    Direct Support via WhatsApp, Facebook &amp; Instagram
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Questions about an order ID, server region, or manual payment verification? Reach our team anytime.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleNavigate('contact')}
                    className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors"
                  >
                    Contact Us
                  </button>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackMetaContact('whatsapp')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp Support</span>
                  </a>
                  {settings.facebook_url && (
                    <a
                      href={settings.facebook_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackMetaContact('facebook')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-xs font-semibold text-white transition-colors"
                    >
                      <FacebookIcon className="w-4 h-4" />
                      <span>Follow Us on Facebook</span>
                    </a>
                  )}
                  {settings.instagram_url && (
                    <a
                      href={settings.instagram_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackMetaContact('instagram')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] hover:opacity-95 text-xs font-semibold text-white transition-opacity"
                    >
                      <InstagramIcon className="w-4 h-4" />
                      <span>Follow Us on Instagram</span>
                    </a>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Social Media Bar */}
      <section className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs font-medium text-slate-600">
            Connect with {settings.store_name} for offers, restocks, and order updates
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {settings.facebook_url && (
              <a
                href={settings.facebook_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Follow Us on Facebook"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:border-[#1877F2]/50 hover:bg-sky-50/50 text-xs font-semibold text-slate-800 transition-colors"
              >
                <FacebookIcon className="w-4 h-4 text-[#1877F2]" />
                <span>Follow Us on Facebook</span>
              </a>
            )}
            {settings.instagram_url && (
              <a
                href={settings.instagram_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Follow Us on Instagram"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:border-[#E1306C]/50 hover:bg-pink-50/50 text-xs font-semibold text-slate-800 transition-colors"
              >
                <InstagramIcon className="w-4 h-4 text-[#E1306C]" />
                <span>Follow Us on Instagram</span>
              </a>
            )}
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp Support"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:border-emerald-500/50 hover:bg-emerald-50/50 text-xs font-semibold text-slate-800 transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-emerald-600" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </section>

      {/* Clean White Footer */}
      <footer className="border-t border-slate-200 bg-white py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              aria-label={`${settings.store_name} Home`}
              className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-full"
            >
              <OPayLogo storeName={settings.store_name} logoUrl={settings.logo_url} size="footer" />
            </button>
            <p className="text-xs text-slate-500 leading-relaxed max-w-xs">
              Digital gaming top-ups, premium subscriptions, and instant digital codes with verified bKash and Nagad checkout.
            </p>
            {(settings.facebook_url || settings.instagram_url) && (
              <div className="pt-1 flex flex-col items-start gap-2">
                {settings.facebook_url && (
                  <a
                    href={settings.facebook_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-[#1877F2] transition-colors"
                  >
                    <FacebookIcon className="w-4 h-4 text-[#1877F2]" />
                    <span>Follow Us on Facebook</span>
                  </a>
                )}
                {settings.instagram_url && (
                  <a
                    href={settings.instagram_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-[#E1306C] transition-colors"
                  >
                    <InstagramIcon className="w-4 h-4 text-[#E1306C]" />
                    <span>Follow Us on Instagram</span>
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-900">Storefront</h3>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li>
                <button type="button" onClick={() => handleNavigate('catalog')} className="hover:text-blue-600">
                  Services
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNavigate('topups')} className="hover:text-blue-600">
                  Game Top-up
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNavigate('subscriptions')} className="hover:text-blue-600">
                  Premium Subscriptions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNavigate('offers')} className="hover:text-blue-600">
                  Special Offers
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-900">Customer Care</h3>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li>
                <button type="button" onClick={() => handleNavigate('contact')} className="hover:text-blue-600">
                  Contact Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNavigate('faq')} className="hover:text-blue-600">
                  FAQ
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNavigate('refund')} className="hover:text-blue-600">
                  Refund Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNavigate('terms')} className="hover:text-blue-600">
                  Terms &amp; Conditions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNavigate('privacy')} className="hover:text-blue-600">
                  Privacy Policy
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-900">Account &amp; Management</h3>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li>
                <button
                  type="button"
                  onClick={() => (user ? handleNavigate('dashboard') : setAuthModalOpen(true))}
                  className="hover:text-blue-600"
                >
                  {user ? 'Customer Dashboard' : 'Customer Sign In'}
                </button>
              </li>
              <li className="pt-1">
                <a
                  href={`mailto:${settings.support_email}`}
                  className="text-slate-500 hover:text-blue-600 font-mono transition-colors break-all"
                >
                  {settings.support_email}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8 pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>© {new Date().getFullYear()} {settings.store_name} Digital Store. All rights reserved.</span>
          <span>bKash · Nagad</span>
        </div>
      </footer>

      {/* Auth Modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthHint(undefined);
        }}
        onAuthenticated={handleAuthenticated}
        contextHint={authHint}
      />

      {/* Entry Announcement Popup Modal */}
      <AnnouncementPopup
        open={entryPopupOpen}
        settings={settings}
        onClose={() => {
          setEntryPopupOpen(false);
          try {
            window.sessionStorage.setItem('opay_entry_popup_dismissed', '1');
          } catch {
            // ignore
          }
        }}
        onNavigatePath={(targetPath) => {
          const matched = (Object.entries(PAGE_PATH_MAP) as Array<[ActivePage, string]>).find(
            ([, routePath]) => routePath === targetPath
          );
          if (matched) {
            handleNavigate(matched[0]);
          } else {
            handleNavigate('home');
          }
        }}
      />

      <PWAInstallBanner storeName={settings.store_name} />
      <OfflineIndicator />

      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackMetaContact('whatsapp_floating')}
        title={`WhatsApp Support (${settings.whatsapp_number || '+8801540376510'})`}
        aria-label={`WhatsApp Support ${settings.whatsapp_number || '+8801540376510'}`}
        className="fixed bottom-5 right-5 z-40 w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shadow-lg hover:shadow-xl hover:scale-105 ring-4 ring-emerald-500/20 transition-all"
      >
        <MessageCircle className="w-6 h-6" />
      </a>
    </div>
  );
}
