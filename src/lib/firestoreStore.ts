import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  firebaseAuth,
  firestore,
  handleFirestoreError,
  OperationType,
  signInWithGooglePopup,
  signOutFirebase,
} from '../firebase';
import type {
  Banner,
  Category,
  HomepageSectionConfig,
  NotificationItem,
  Order,
  OrderItem,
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

let idCounter = 0;
function nextNumericId(): number {
  idCounter = (idCounter + 1) % 1000;
  return Date.now() * 1000 + idCounter;
}

function clampStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\0/g, '').trim().slice(0, maxLen);
}

function slugifyText(value: string): string {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (base || `item-${Date.now()}`).slice(0, 120);
}

export function uidToNumericId(uid: string): number {
  let hash = 0;
  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  return Math.max(1, hash);
}

export const DEFAULT_HOMEPAGE_SECTIONS: HomepageSectionConfig[] = [
  { key: 'popular_topups', label: 'Popular Game Top-ups', enabled: true },
  { key: 'premium_subscriptions', label: 'Premium Subscriptions', enabled: true },
  { key: 'best_sellers', label: 'Best-Selling Products', enabled: true },
  { key: 'special_offers', label: 'Special Offers & Discounts', enabled: true },
  { key: 'recently_added', label: 'Recently Added Products', enabled: true },
];

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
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
  homepage_sections: DEFAULT_HOMEPAGE_SECTIONS,
};

export const DEFAULT_PAYMENT_METHODS: PaymentMethod[] = [
  {
    id: 1,
    code: 'bkash',
    name: 'bKash',
    account_number: '01711-000111',
    account_type: 'Personal (Send Money)',
    instructions:
      '1. Open the bKash App and select "Send Money".\n2. Enter 01711-000111 and send the exact BDT order total.\n3. Copy the 10-character Transaction ID (TrxID) and submit it below for verification.',
    is_active: true,
    sort_order: 1,
  },
  {
    id: 2,
    code: 'nagad',
    name: 'Nagad',
    account_number: '01811-000222',
    account_type: 'Personal (Send Money)',
    instructions:
      '1. Open the Nagad App and tap "Send Money".\n2. Send the exact order total to 01811-000222.\n3. Enter your Nagad TxnID and sender mobile number below.',
    is_active: true,
    sort_order: 2,
  },
  {
    id: 3,
    code: 'rocket',
    name: 'Rocket',
    account_number: '01911-000333-4',
    account_type: 'DBBL Personal',
    instructions:
      '1. Dial *322# or open the Rocket App.\n2. Select Send Money to 01911-000333-4.\n3. Submit the resulting Transaction ID below.',
    is_active: true,
    sort_order: 3,
  },
  {
    id: 4,
    code: 'bank_transfer',
    name: 'Bank Transfer (NPSB / BEFTN)',
    account_number: 'City Bank · A/C 1402938471001 · Gulshan Branch',
    account_type: 'Commercial Bank Account',
    instructions:
      'Transfer the exact BDT total via NPSB or BEFTN to O-Pay Digital Commerce and paste your bank transfer reference number below.',
    is_active: true,
    sort_order: 4,
  },
  {
    id: 5,
    code: 'manual',
    name: 'Manual / Agent Payment',
    account_number: 'Support Desk Verification',
    account_type: 'Assisted Deposit',
    instructions:
      'If you paid via an authorized cash-in agent or custom arrangement, enter the agent transaction reference and your contact number below.',
    is_active: true,
    sort_order: 5,
  },
];

export async function isFirebaseAdminUser(fbUser: FirebaseUser | null): Promise<boolean> {
  if (!fbUser || !fbUser.emailVerified) return false;
  if (fbUser.email === ADMIN_BOOTSTRAP_EMAIL) return true;
  try {
    const snap = await getDoc(doc(firestore, 'admins', fbUser.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

function buildCategoryTreeFromList(flatRows: Category[]): Category[] {
  const sorted = [...flatRows].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  const map = new Map<number, Category>();
  const roots: Category[] = [];

  for (const r of sorted) {
    map.set(r.id, { ...r, subcategories: [] });
  }
  for (const cat of map.values()) {
    if (cat.parent_id && map.has(cat.parent_id)) {
      map.get(cat.parent_id)!.subcategories!.push(cat);
    } else if (!cat.parent_id) {
      roots.push(cat);
    }
  }
  return roots;
}

function normalizeProductDoc(data: any, categoryNameMap?: Map<number, string>): Product {
  const catId = Number(data.category_id);
  const subId = data.subcategory_id !== null && data.subcategory_id !== undefined ? Number(data.subcategory_id) : null;
  return {
    id: Number(data.id),
    name: String(data.name || ''),
    slug: String(data.slug || ''),
    description: String(data.description || ''),
    category_id: catId,
    subcategory_id: subId,
    category_name: categoryNameMap?.get(catId) || data.category_name || undefined,
    subcategory_name: subId ? categoryNameMap?.get(subId) || data.subcategory_name || undefined : undefined,
    image_url: String(data.image_url || ''),
    price: Number(data.price || 0),
    discount_price:
      data.discount_price !== null && data.discount_price !== undefined ? Number(data.discount_price) : null,
    stock_status: data.stock_status || 'in_stock',
    product_type: data.product_type || 'game_topup',
    delivery_method: data.delivery_method || 'manual',
    estimated_delivery: String(data.estimated_delivery || '5-15 Minutes'),
    buy_button_text: String(data.buy_button_text || ''),
    instructions: String(data.instructions || ''),
    status: data.status || 'active',
    is_featured: Boolean(data.is_featured),
    is_bestseller: Boolean(data.is_bestseller),
    sort_order: Number(data.sort_order || 0),
    required_fields: Array.isArray(data.required_fields) ? data.required_fields : [],
    packages: Array.isArray(data.packages) ? data.packages : [],
    created_at: String(data.created_at || ''),
    updated_at: String(data.updated_at || ''),
  };
}

export async function ensureAdminSeedDefaults(): Promise<void> {
  const fbUser = firebaseAuth.currentUser;
  if (!(await isFirebaseAdminUser(fbUser))) return;

  try {
    const settingsRef = doc(firestore, 'site_settings', 'main');
    const settingsSnap = await getDoc(settingsRef);
    if (!settingsSnap.exists()) {
      await setDoc(settingsRef, {
        ...DEFAULT_SITE_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }

    const pmSnap = await getDocs(query(collection(firestore, 'payment_methods'), limit(5)));
    if (pmSnap.empty) {
      const batch = writeBatch(firestore);
      for (const pm of DEFAULT_PAYMENT_METHODS) {
        batch.set(doc(firestore, 'payment_methods', String(pm.id)), {
          ...pm,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'site_settings/main');
  }
}

export async function fetchPublicBootstrap() {
  try {
    const [catSnap, prodSnap, banSnap, pmSnap, settingsSnap, revSnap] = await Promise.all([
      getDocs(query(collection(firestore, 'categories'), where('is_visible', '==', true), limit(200))),
      getDocs(query(collection(firestore, 'products'), where('status', '==', 'active'), limit(300))),
      getDocs(query(collection(firestore, 'banners'), where('is_active', '==', true), limit(50))),
      getDocs(query(collection(firestore, 'payment_methods'), where('is_active', '==', true), limit(25))),
      getDoc(doc(firestore, 'site_settings', 'main')),
      getDocs(query(collection(firestore, 'reviews'), where('is_approved', '==', true), limit(12))),
    ]);

    const flatCats: Category[] = catSnap.docs.map((d) => {
      const r = d.data();
      return {
        id: Number(r.id),
        name: String(r.name || ''),
        slug: String(r.slug || ''),
        parent_id: r.parent_id !== null && r.parent_id !== undefined ? Number(r.parent_id) : null,
        description: String(r.description || ''),
        icon_name: String(r.icon_name || 'Layers'),
        image_url: String(r.image_url || ''),
        banner_url: String(r.banner_url || ''),
        sort_order: Number(r.sort_order || 0),
        is_visible: Boolean(r.is_visible),
        created_at: String(r.created_at || ''),
      };
    });

    const catOrderMap = new Map<number, number>();
    const catNameMap = new Map<number, string>();
    for (const c of flatCats) {
      catOrderMap.set(c.id, c.sort_order);
      catNameMap.set(c.id, c.name);
    }

    const categories = buildCategoryTreeFromList(flatCats);

    const products = prodSnap.docs
      .map((d) => normalizeProductDoc(d.data(), catNameMap))
      .filter((p) => catNameMap.has(p.category_id))
      .sort((a, b) => {
        const ca = catOrderMap.get(a.category_id) ?? 0;
        const cb = catOrderMap.get(b.category_id) ?? 0;
        if (ca !== cb) return ca - cb;
        if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
        return b.id - a.id;
      });

    const banners: Banner[] = banSnap.docs
      .map((d) => {
        const b = d.data();
        return {
          id: Number(b.id),
          title: String(b.title || ''),
          subtitle: String(b.subtitle || ''),
          cta_text: String(b.cta_text || 'Explore Store'),
          cta_link: String(b.cta_link || '#catalog'),
          image_url: String(b.image_url || ''),
          sort_order: Number(b.sort_order || 0),
          is_active: Boolean(b.is_active),
          created_at: String(b.created_at || ''),
        };
      })
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);

    const paymentMethodsFromDb: PaymentMethod[] = pmSnap.docs
      .map((d) => {
        const pm = d.data();
        return {
          id: Number(pm.id),
          code: String(pm.code || ''),
          name: String(pm.name || ''),
          account_number: String(pm.account_number || ''),
          account_type: String(pm.account_type || ''),
          instructions: String(pm.instructions || ''),
          is_active: Boolean(pm.is_active),
          sort_order: Number(pm.sort_order || 0),
        };
      })
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);

    const paymentMethods =
      paymentMethodsFromDb.length > 0 ? paymentMethodsFromDb : DEFAULT_PAYMENT_METHODS;

    const settingsData = settingsSnap.exists() ? settingsSnap.data() : null;
    const settings: SiteSettings = settingsData
      ? {
          store_name: String(settingsData.store_name || DEFAULT_SITE_SETTINGS.store_name),
          logo_url: String(settingsData.logo_url || DEFAULT_SITE_SETTINGS.logo_url),
          whatsapp_number: String(settingsData.whatsapp_number || DEFAULT_SITE_SETTINGS.whatsapp_number),
          facebook_url: String(settingsData.facebook_url || DEFAULT_SITE_SETTINGS.facebook_url),
          instagram_url:
            settingsData.instagram_url !== undefined
              ? String(settingsData.instagram_url)
              : DEFAULT_SITE_SETTINGS.instagram_url,
          how_to_order_video_url: String(settingsData.how_to_order_video_url || ''),
          support_email: String(settingsData.support_email || DEFAULT_SITE_SETTINGS.support_email),
          currency_symbol: String(settingsData.currency_symbol || DEFAULT_SITE_SETTINGS.currency_symbol),
          currency_space: Boolean(settingsData.currency_space),
          announcement_text: String(settingsData.announcement_text || ''),
          announcement_active: Boolean(settingsData.announcement_active),
          popup_enabled: Boolean(settingsData.popup_enabled),
          popup_mode:
            settingsData.popup_mode === 'image_only' ||
            settingsData.popup_mode === 'image_and_text' ||
            settingsData.popup_mode === 'text_only'
              ? settingsData.popup_mode
              : 'image_and_text',
          popup_image_url: String(settingsData.popup_image_url || ''),
          popup_text: String(settingsData.popup_text || ''),
          popup_button_enabled: Boolean(settingsData.popup_button_enabled),
          popup_button_text: String(settingsData.popup_button_text || 'Click Here'),
          popup_button_url: String(settingsData.popup_button_url || ''),
          meta_pixel_id: String(settingsData.meta_pixel_id || '').replace(/\D+/g, '').slice(0, 25),
          homepage_sections:
            Array.isArray(settingsData.homepage_sections) && settingsData.homepage_sections.length > 0
              ? settingsData.homepage_sections
              : DEFAULT_HOMEPAGE_SECTIONS,
        }
      : DEFAULT_SITE_SETTINGS;

    const reviews: Review[] = revSnap.docs
      .map((d) => {
        const r = d.data();
        return {
          id: Number(r.id),
          user_id: r.user_id !== null && r.user_id !== undefined ? Number(r.user_id) : null,
          customer_name: String(r.customer_name || ''),
          product_id: r.product_id !== null && r.product_id !== undefined ? Number(r.product_id) : null,
          product_name: r.product_name ? String(r.product_name) : undefined,
          rating: Number(r.rating || 5),
          comment: String(r.comment || ''),
          is_approved: Boolean(r.is_approved),
          created_at: String(r.created_at || ''),
        };
      })
      .sort((a, b) => b.id - a.id);

    return {
      banners,
      categories,
      products,
      paymentMethods,
      reviews,
      settings,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'categories');
  }
}

export function buildFallbackUserFromFirebase(
  fbUser: FirebaseUser,
  isAdmin = false
): User {
  return {
    id: uidToNumericId(fbUser.uid),
    name: clampStr(fbUser.displayName || fbUser.email?.split('@')[0] || 'O-Pay User', 100) || 'O-Pay User',
    email: clampStr(fbUser.email || `${fbUser.uid}@opay.local`, 160),
    phone: clampStr(fbUser.phoneNumber || '', 40),
    role: isAdmin || fbUser.email === ADMIN_BOOTSTRAP_EMAIL ? 'admin' : 'customer',
    is_active: true,
    created_at: new Date().toISOString(),
  };
}

export async function syncFirebaseUserProfile(
  fbUser: FirebaseUser,
  forceAdmin = false
): Promise<User> {
  const ref = doc(firestore, 'users', fbUser.uid);
  const nowIso = new Date().toISOString();
  const isAdm = forceAdmin || (await isFirebaseAdminUser(fbUser));

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        id: Number(data.id),
        name: String(data.name || fbUser.displayName || 'O-Pay User'),
        email: String(data.email || fbUser.email || ''),
        phone: String(data.phone || ''),
        role: isAdm ? 'admin' : (data.role as 'customer' | 'admin') || 'customer',
        is_active: data.is_active !== false,
        created_at: String(data.created_at || nowIso),
      };
    }

    const numericId = uidToNumericId(fbUser.uid);
    const profilePayload = {
      id: numericId,
      uid: fbUser.uid,
      name: clampStr(fbUser.displayName || fbUser.email?.split('@')[0] || 'O-Pay User', 100) || 'O-Pay User',
      email: clampStr(fbUser.email || `${fbUser.uid}@opay.local`, 160),
      phone: clampStr(fbUser.phoneNumber || '', 40),
      role: isAdm ? 'admin' : 'customer',
      is_active: true,
      created_at: nowIso,
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, profilePayload);
    return {
      id: numericId,
      name: profilePayload.name,
      email: profilePayload.email,
      phone: profilePayload.phone,
      role: profilePayload.role as 'customer' | 'admin',
      is_active: true,
      created_at: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${fbUser.uid}`);
  }
}

export async function updateCurrentCustomerProfile(name: string, phone: string): Promise<{ user: User }> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser) throw new Error('Authentication required. Please sign in to continue.');

  const cleanedName = clampStr(name, 80);
  const cleanedPhone = clampStr(phone, 30);
  if (cleanedName.length < 2) {
    throw new Error('Name must be at least 2 characters.');
  }

  try {
    const ref = doc(firestore, 'users', fbUser.uid);
    await updateDoc(ref, {
      name: cleanedName,
      phone: cleanedPhone,
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(ref);
    const data = snap.data()!;
    return {
      user: {
        id: Number(data.id),
        name: String(data.name),
        email: String(data.email),
        phone: String(data.phone || ''),
        role: (data.role as 'customer' | 'admin') || 'customer',
        is_active: Boolean(data.is_active),
        created_at: String(data.created_at || ''),
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${fbUser.uid}`);
  }
}

// ==========================================
// ADMIN CRUD OPERATIONS
// ==========================================

async function hasConnectedCloudAdmin(): Promise<boolean> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return false;
  return isFirebaseAdminUser(fbUser);
}

async function ensureCloudAdminReady(): Promise<FirebaseUser> {
  const current = firebaseAuth.currentUser;
  if (current && current.emailVerified && (await isFirebaseAdminUser(current))) {
    return current;
  }

  let fbUser: FirebaseUser;
  try {
    fbUser = await signInWithGooglePopup();
  } catch (err: any) {
    const code = String(err?.code || '');
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        `Domain "${window.location.hostname}" is not authorized in Firebase yet. Add it under Firebase Console -> Authentication -> Settings -> Authorized domains.`
      );
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error(
        `Google owner popup was closed. Sign in once with ${ADMIN_BOOTSTRAP_EMAIL} to save changes permanently.`
      );
    }
    throw err;
  }

  const isAdm = await isFirebaseAdminUser(fbUser);
  if (!isAdm) {
    await signOutFirebase().catch(() => undefined);
    throw new Error(
      `Signed in as ${fbUser.email || 'another account'}, but only ${ADMIN_BOOTSTRAP_EMAIL} can save changes to Cloud Database.`
    );
  }

  await ensureAdminSeedDefaults();
  return fbUser;
}

export async function fetchAdminOverview() {
  if (!(await hasConnectedCloudAdmin())) {
    const bootstrap = await fetchPublicBootstrap();
    return {
      revenue: 0,
      pendingReviews: 0,
      totalOrders: 0,
      totalCustomers: 0,
      openTickets: 0,
      activeProducts: bootstrap.products.length,
    };
  }
  try {
    const [ordSnap, prodSnap, custSnap, tickSnap] = await Promise.all([
      getDocs(query(collection(firestore, 'orders'), limit(300))),
      getDocs(query(collection(firestore, 'products'), limit(500))),
      getDocs(query(collection(firestore, 'users'), limit(300))),
      getDocs(query(collection(firestore, 'support_tickets'), limit(200))),
    ]);

    let revenue = 0;
    let pendingReviews = 0;
    for (const d of ordSnap.docs) {
      const o = d.data();
      if (o.order_status === 'Paid' || o.order_status === 'Processing' || o.order_status === 'Completed') {
        revenue += Number(o.total_amount || 0);
      }
      if (o.payment_status === 'pending_review') {
        pendingReviews += 1;
      }
    }

    const totalCustomers = custSnap.docs.filter((d) => d.data().role === 'customer').length;
    const openTickets = tickSnap.docs.filter((d) => d.data().status !== 'resolved').length;
    const activeProducts = prodSnap.docs.filter((d) => d.data().status === 'active').length;

    return {
      revenue,
      pendingReviews,
      totalOrders: ordSnap.size,
      totalCustomers,
      openTickets,
      activeProducts,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export async function fetchAdminCategories(): Promise<{ categories: Category[] }> {
  if (!(await hasConnectedCloudAdmin())) {
    const bootstrap = await fetchPublicBootstrap();
    return { categories: bootstrap.categories };
  }
  try {
    const snap = await getDocs(query(collection(firestore, 'categories'), limit(300)));
    const flat: Category[] = snap.docs.map((d) => {
      const r = d.data();
      return {
        id: Number(r.id),
        name: String(r.name || ''),
        slug: String(r.slug || ''),
        parent_id: r.parent_id !== null && r.parent_id !== undefined ? Number(r.parent_id) : null,
        description: String(r.description || ''),
        icon_name: String(r.icon_name || 'Layers'),
        image_url: String(r.image_url || ''),
        banner_url: String(r.banner_url || ''),
        sort_order: Number(r.sort_order || 0),
        is_visible: Boolean(r.is_visible),
        created_at: String(r.created_at || ''),
      };
    });
    return { categories: buildCategoryTreeFromList(flat) };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'categories');
  }
}

export async function createAdminCategory(body: any): Promise<{ id: number }> {
  await ensureCloudAdminReady();
  const name = clampStr(body?.name, 80);
  if (!name) throw new Error('Category name is required.');

  const parentId = body?.parent_id ? Number(body.parent_id) : null;
  const description = clampStr(body?.description || '', 500);
  const iconName = clampStr(body?.icon_name || 'Layers', 40) || 'Layers';
  const imageUrl = clampStr(body?.image_url || '', 2048);
  const bannerUrl = clampStr(body?.banner_url || '', 2048);
  const isVisible = body?.is_visible !== false;

  try {
    const snap = await getDocs(query(collection(firestore, 'categories'), limit(300)));
    const existingSlugs = new Set(snap.docs.map((d) => String(d.data().slug || '')));
    let slug = slugifyText(name);
    if (existingSlugs.has(slug)) {
      slug = `${slug}-${Date.now().toString(36)}`.slice(0, 120);
    }

    let maxOrder = 0;
    for (const d of snap.docs) {
      const row = d.data();
      if ((row.parent_id ?? null) === parentId) {
        maxOrder = Math.max(maxOrder, Number(row.sort_order || 0));
      }
    }

    const id = nextNumericId();
    const nowIso = new Date().toISOString();
    await setDoc(doc(firestore, 'categories', String(id)), {
      id,
      name,
      slug,
      parent_id: parentId,
      description,
      icon_name: iconName,
      image_url: imageUrl,
      banner_url: bannerUrl,
      sort_order: maxOrder + 1,
      is_visible: isVisible,
      created_at: nowIso,
      updatedAt: serverTimestamp(),
    });
    return { id };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'categories');
  }
}

export async function updateAdminCategory(id: number, body: any): Promise<{ ok: boolean }> {
  await ensureCloudAdminReady();
  const ref = doc(firestore, 'categories', String(id));
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Category not found.');
    const existing = snap.data();

    const parentId =
      body?.parent_id !== undefined
        ? body.parent_id === null || body.parent_id === ''
          ? null
          : Number(body.parent_id)
        : (existing.parent_id ?? null);

    if (parentId === id) {
      throw new Error('A category cannot be its own parent.');
    }

    await setDoc(ref, {
      id: Number(existing.id),
      name: body?.name !== undefined ? clampStr(body.name, 80) || existing.name : existing.name,
      slug: String(existing.slug),
      parent_id: parentId,
      description: body?.description !== undefined ? clampStr(body.description, 500) : String(existing.description || ''),
      icon_name: body?.icon_name !== undefined ? clampStr(body.icon_name, 40) || 'Layers' : String(existing.icon_name || 'Layers'),
      image_url: body?.image_url !== undefined ? clampStr(body.image_url, 2048) : String(existing.image_url || ''),
      banner_url: body?.banner_url !== undefined ? clampStr(body.banner_url, 2048) : String(existing.banner_url || ''),
      sort_order: body?.sort_order !== undefined ? Number(body.sort_order) : Number(existing.sort_order || 0),
      is_visible: body?.is_visible !== undefined ? Boolean(body.is_visible) : Boolean(existing.is_visible),
      created_at: String(existing.created_at || ''),
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `categories/${id}`);
  }
}

export async function deleteAdminCategory(id: number): Promise<{ ok: boolean }> {
  await ensureCloudAdminReady();
  try {
    const prodSnap = await getDocs(query(collection(firestore, 'products'), limit(500)));
    const linked = prodSnap.docs.some((d) => Number(d.data().category_id) === id);
    if (linked) {
      throw new Error('Cannot delete category because products are still assigned to it. Reassign or delete those products first.');
    }

    const catSnap = await getDocs(query(collection(firestore, 'categories'), limit(300)));
    const batch = writeBatch(firestore);
    batch.delete(doc(firestore, 'categories', String(id)));
    for (const d of catSnap.docs) {
      if (Number(d.data().parent_id) === id) {
        batch.delete(d.ref);
      }
    }
    await batch.commit();
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message.includes('Cannot delete category')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.DELETE, `categories/${id}`);
  }
}

export async function reorderAdminCategories(orderedIds: number[]): Promise<{ ok: boolean }> {
  await ensureCloudAdminReady();
  if (!Array.isArray(orderedIds)) throw new Error('orderedIds array required.');
  try {
    const snap = await getDocs(query(collection(firestore, 'categories'), limit(300)));
    const docMap = new Map(snap.docs.map((d) => [Number(d.data().id), d]));
    const batch = writeBatch(firestore);
    orderedIds.forEach((cid, idx) => {
      const target = docMap.get(Number(cid));
      if (target) {
        const data = target.data();
        batch.set(target.ref, {
          ...data,
          sort_order: idx + 1,
          updatedAt: serverTimestamp(),
        });
      }
    });
    await batch.commit();
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'categories');
  }
}

function sanitizePackages(raw: unknown): ProductPackage[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 40).map((pk: any, idx) => ({
    id: clampStr(String(pk?.id || `pkg-${idx + 1}`), 64) || `pkg-${idx + 1}`,
    label: clampStr(String(pk?.label || 'Standard'), 100) || 'Standard',
    price: Math.max(0, Number(pk?.price || 0)),
    discount_price:
      pk?.discount_price !== null && pk?.discount_price !== undefined && pk?.discount_price !== ''
        ? Math.max(0, Number(pk.discount_price))
        : null,
    duration_or_amount: clampStr(String(pk?.duration_or_amount || ''), 80),
  }));
}

function sanitizeRequiredFields(raw: unknown): ProductRequiredField[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 15).map((f: any, idx) => {
    const item: ProductRequiredField = {
      key: clampStr(String(f?.key || `field_${idx + 1}`), 60) || `field_${idx + 1}`,
      label: clampStr(String(f?.label || 'Input'), 80) || 'Input',
      placeholder: clampStr(String(f?.placeholder || ''), 120),
      required: Boolean(f?.required),
      type: (['text', 'email', 'number', 'select'].includes(f?.type) ? f.type : 'text') as ProductRequiredField['type'],
    };
    if (Array.isArray(f?.options) && f.options.length > 0) {
      item.options = f.options.slice(0, 20).map((o: any) => clampStr(String(o), 60)).filter(Boolean);
    }
    return item;
  });
}

export async function fetchAdminProducts(): Promise<{ products: Product[] }> {
  if (!(await hasConnectedCloudAdmin())) {
    const bootstrap = await fetchPublicBootstrap();
    return { products: bootstrap.products };
  }
  try {
    const [catSnap, prodSnap] = await Promise.all([
      getDocs(query(collection(firestore, 'categories'), limit(300))),
      getDocs(query(collection(firestore, 'products'), limit(500))),
    ]);
    const catOrderMap = new Map<number, number>();
    const catNameMap = new Map<number, string>();
    for (const d of catSnap.docs) {
      const c = d.data();
      catOrderMap.set(Number(c.id), Number(c.sort_order || 0));
      catNameMap.set(Number(c.id), String(c.name || ''));
    }

    const products = prodSnap.docs
      .map((d) => normalizeProductDoc(d.data(), catNameMap))
      .sort((a, b) => {
        const ca = catOrderMap.get(a.category_id) ?? 0;
        const cb = catOrderMap.get(b.category_id) ?? 0;
        if (ca !== cb) return ca - cb;
        if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
        return b.id - a.id;
      });
    return { products };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'products');
  }
}

export async function createAdminProduct(body: any): Promise<{ id: number }> {
  await ensureCloudAdminReady();
  const name = clampStr(body?.name, 120);
  const categoryId = Number(body?.category_id);
  const price = Number(body?.price);
  if (!name || !categoryId || Number.isNaN(price) || price < 0) {
    throw new Error('Product name, category, and valid price are required.');
  }

  try {
    const [catSnap, prodSnap] = await Promise.all([
      getDocs(query(collection(firestore, 'categories'), limit(300))),
      getDocs(query(collection(firestore, 'products'), limit(500))),
    ]);
    const catMap = new Map(catSnap.docs.map((d) => [Number(d.data().id), String(d.data().name || '')]));
    if (!catMap.has(categoryId)) {
      throw new Error('Selected category does not exist.');
    }

    const existingSlugs = new Set(prodSnap.docs.map((d) => String(d.data().slug || '')));
    let slug = slugifyText(name);
    if (existingSlugs.has(slug)) {
      slug = `${slug}-${Date.now().toString(36)}`.slice(0, 160);
    }

    let maxOrder = 0;
    for (const d of prodSnap.docs) {
      if (Number(d.data().category_id) === categoryId) {
        maxOrder = Math.max(maxOrder, Number(d.data().sort_order || 0));
      }
    }

    const subId = body?.subcategory_id ? Number(body.subcategory_id) : null;
    const id = nextNumericId();
    const nowIso = new Date().toISOString();

    await setDoc(doc(firestore, 'products', String(id)), {
      id,
      name,
      slug,
      description: clampStr(body?.description || '', 3000),
      category_id: categoryId,
      subcategory_id: subId,
      category_name: clampStr(catMap.get(categoryId) || '', 100),
      subcategory_name: subId ? clampStr(catMap.get(subId) || '', 100) : '',
      image_url: clampStr(body?.image_url || '', 2048),
      price,
      discount_price:
        body?.discount_price !== null && body?.discount_price !== undefined && body?.discount_price !== ''
          ? Math.max(0, Number(body.discount_price))
          : null,
      stock_status: ['in_stock', 'low_stock', 'out_of_stock'].includes(body?.stock_status)
        ? body.stock_status
        : 'in_stock',
      product_type: ['game_topup', 'subscription', 'digital_product'].includes(body?.product_type)
        ? body.product_type
        : 'game_topup',
      delivery_method: ['manual', 'digital_code', 'api_future'].includes(body?.delivery_method)
        ? body.delivery_method
        : 'manual',
      estimated_delivery: clampStr(body?.estimated_delivery || '5-15 Minutes', 100) || '5-15 Minutes',
      buy_button_text: clampStr(body?.buy_button_text || '', 60),
      instructions: clampStr(body?.instructions || '', 2000),
      status: ['active', 'draft', 'archived'].includes(body?.status) ? body.status : 'active',
      is_featured: Boolean(body?.is_featured),
      is_bestseller: Boolean(body?.is_bestseller),
      sort_order: maxOrder + 1,
      required_fields: sanitizeRequiredFields(body?.required_fields),
      packages: sanitizePackages(body?.packages),
      created_at: nowIso,
      updated_at: nowIso,
      updatedAt: serverTimestamp(),
    });
    return { id };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'products');
  }
}

export async function updateAdminProduct(id: number, body: any): Promise<{ ok: boolean }> {
  await ensureCloudAdminReady();
  const ref = doc(firestore, 'products', String(id));
  try {
    const [snap, catSnap] = await Promise.all([
      getDoc(ref),
      getDocs(query(collection(firestore, 'categories'), limit(300))),
    ]);
    if (!snap.exists()) throw new Error('Product not found.');
    const existing = snap.data();
    const catMap = new Map(catSnap.docs.map((d) => [Number(d.data().id), String(d.data().name || '')]));

    const nextCatId = body?.category_id !== undefined ? Number(body.category_id) : Number(existing.category_id);
    const nextSubId =
      body?.subcategory_id !== undefined
        ? body.subcategory_id
          ? Number(body.subcategory_id)
          : null
        : existing.subcategory_id !== undefined
        ? existing.subcategory_id
        : null;

    await setDoc(ref, {
      id: Number(existing.id),
      name: body?.name !== undefined ? clampStr(body.name, 120) || existing.name : existing.name,
      slug: String(existing.slug),
      description: body?.description !== undefined ? clampStr(body.description, 3000) : String(existing.description || ''),
      category_id: nextCatId,
      subcategory_id: nextSubId,
      category_name: clampStr(catMap.get(nextCatId) || existing.category_name || '', 100),
      subcategory_name: nextSubId ? clampStr(catMap.get(nextSubId) || existing.subcategory_name || '', 100) : '',
      image_url: body?.image_url !== undefined ? clampStr(body.image_url, 2048) : String(existing.image_url || ''),
      price: body?.price !== undefined ? Math.max(0, Number(body.price)) : Number(existing.price || 0),
      discount_price:
        body?.discount_price !== undefined
          ? body.discount_price === null || body.discount_price === ''
            ? null
            : Math.max(0, Number(body.discount_price))
          : existing.discount_price ?? null,
      stock_status: body?.stock_status ?? existing.stock_status,
      product_type: body?.product_type ?? existing.product_type,
      delivery_method: body?.delivery_method ?? existing.delivery_method,
      estimated_delivery:
        body?.estimated_delivery !== undefined
          ? clampStr(body.estimated_delivery, 100)
          : String(existing.estimated_delivery || ''),
      buy_button_text:
        body?.buy_button_text !== undefined
          ? clampStr(body.buy_button_text, 60)
          : String(existing.buy_button_text || ''),
      instructions:
        body?.instructions !== undefined ? clampStr(body.instructions, 2000) : String(existing.instructions || ''),
      status: body?.status ?? existing.status,
      is_featured: body?.is_featured !== undefined ? Boolean(body.is_featured) : Boolean(existing.is_featured),
      is_bestseller: body?.is_bestseller !== undefined ? Boolean(body.is_bestseller) : Boolean(existing.is_bestseller),
      sort_order: body?.sort_order !== undefined ? Number(body.sort_order) : Number(existing.sort_order || 0),
      required_fields:
        body?.required_fields !== undefined
          ? sanitizeRequiredFields(body.required_fields)
          : existing.required_fields || [],
      packages: body?.packages !== undefined ? sanitizePackages(body.packages) : existing.packages || [],
      created_at: String(existing.created_at || ''),
      updated_at: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${id}`);
  }
}

export async function deleteAdminProduct(id: number): Promise<{ ok: boolean }> {
  await ensureCloudAdminReady();
  try {
    await deleteDoc(doc(firestore, 'products', String(id)));
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${id}`);
  }
}

export async function reorderAdminProducts(orderedIds: number[]): Promise<{ ok: boolean }> {
  await ensureCloudAdminReady();
  if (!Array.isArray(orderedIds)) throw new Error('orderedIds array required.');
  try {
    const snap = await getDocs(query(collection(firestore, 'products'), limit(500)));
    const docMap = new Map(snap.docs.map((d) => [Number(d.data().id), d]));
    const batch = writeBatch(firestore);
    orderedIds.forEach((pid, idx) => {
      const target = docMap.get(Number(pid));
      if (target) {
        batch.set(target.ref, {
          ...target.data(),
          sort_order: idx + 1,
          updated_at: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });
      }
    });
    await batch.commit();
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'products');
  }
}

export async function fetchAdminBanners(): Promise<{ banners: Banner[] }> {
  if (!(await hasConnectedCloudAdmin())) {
    const bootstrap = await fetchPublicBootstrap();
    return { banners: bootstrap.banners };
  }
  try {
    const snap = await getDocs(query(collection(firestore, 'banners'), limit(100)));
    const banners = snap.docs
      .map((d) => {
        const b = d.data();
        return {
          id: Number(b.id),
          title: String(b.title || ''),
          subtitle: String(b.subtitle || ''),
          cta_text: String(b.cta_text || 'Explore Store'),
          cta_link: String(b.cta_link || '#catalog'),
          image_url: String(b.image_url || ''),
          sort_order: Number(b.sort_order || 0),
          is_active: Boolean(b.is_active),
          created_at: String(b.created_at || ''),
        };
      })
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    return { banners };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'banners');
  }
}

export async function createAdminBanner(body: any): Promise<{ id: number }> {
  await ensureCloudAdminReady();
  const imageUrl = clampStr(body?.image_url || '', 2048);
  if (!imageUrl) throw new Error('Banner photo URL or uploaded image is required.');

  try {
    const snap = await getDocs(query(collection(firestore, 'banners'), limit(100)));
    let maxOrder = 0;
    for (const d of snap.docs) {
      maxOrder = Math.max(maxOrder, Number(d.data().sort_order || 0));
    }
    const id = nextNumericId();
    const nowIso = new Date().toISOString();
    await setDoc(doc(firestore, 'banners', String(id)), {
      id,
      title: clampStr(body?.title || '', 150),
      subtitle: clampStr(body?.subtitle || '', 300),
      cta_text: clampStr(body?.cta_text || '', 80),
      cta_link: clampStr(body?.cta_link || '#catalog', 500) || '#catalog',
      image_url: imageUrl,
      sort_order: maxOrder + 1,
      is_active: body?.is_active !== false,
      created_at: nowIso,
      updatedAt: serverTimestamp(),
    });
    return { id };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'banners');
  }
}

export async function updateAdminBanner(id: number, body: any): Promise<{ ok: boolean }> {
  await ensureCloudAdminReady();
  const ref = doc(firestore, 'banners', String(id));
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Banner not found.');
    const existing = snap.data();

    await setDoc(ref, {
      id: Number(existing.id),
      title: body?.title !== undefined ? clampStr(body.title, 150) : String(existing.title || ''),
      subtitle: body?.subtitle !== undefined ? clampStr(body.subtitle, 300) : String(existing.subtitle || ''),
      cta_text: body?.cta_text !== undefined ? clampStr(body.cta_text, 80) : String(existing.cta_text || ''),
      cta_link: body?.cta_link !== undefined ? clampStr(body.cta_link, 500) : String(existing.cta_link || '#catalog'),
      image_url: body?.image_url !== undefined ? clampStr(body.image_url, 2048) : String(existing.image_url || ''),
      sort_order: body?.sort_order !== undefined ? Number(body.sort_order) : Number(existing.sort_order || 0),
      is_active: body?.is_active !== undefined ? Boolean(body.is_active) : Boolean(existing.is_active),
      created_at: String(existing.created_at || ''),
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `banners/${id}`);
  }
}

export async function deleteAdminBanner(id: number): Promise<{ ok: boolean }> {
  await ensureCloudAdminReady();
  try {
    await deleteDoc(doc(firestore, 'banners', String(id)));
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `banners/${id}`);
  }
}

export async function reorderAdminBanners(orderedIds: number[]): Promise<{ ok: boolean }> {
  await ensureCloudAdminReady();
  if (!Array.isArray(orderedIds)) throw new Error('orderedIds array required.');
  try {
    const snap = await getDocs(query(collection(firestore, 'banners'), limit(100)));
    const docMap = new Map(snap.docs.map((d) => [Number(d.data().id), d]));
    const batch = writeBatch(firestore);
    orderedIds.forEach((bid, idx) => {
      const target = docMap.get(Number(bid));
      if (target) {
        batch.set(target.ref, {
          ...target.data(),
          sort_order: idx + 1,
          updatedAt: serverTimestamp(),
        });
      }
    });
    await batch.commit();
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'banners');
  }
}

export async function fetchAdminPaymentMethods(): Promise<{ paymentMethods: PaymentMethod[] }> {
  if (!(await hasConnectedCloudAdmin())) {
    const bootstrap = await fetchPublicBootstrap();
    return { paymentMethods: bootstrap.paymentMethods };
  }
  try {
    const snap = await getDocs(query(collection(firestore, 'payment_methods'), limit(50)));
    if (snap.empty) {
      await ensureAdminSeedDefaults();
      const seededSnap = await getDocs(query(collection(firestore, 'payment_methods'), limit(50)));
      return {
        paymentMethods: seededSnap.docs
          .map((d) => d.data() as PaymentMethod)
          .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id),
      };
    }
    return {
      paymentMethods: snap.docs
        .map((d) => d.data() as PaymentMethod)
        .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payment_methods');
  }
}

export async function updateAdminPaymentMethod(id: number, body: any): Promise<{ ok: boolean }> {
  await ensureCloudAdminReady();
  const ref = doc(firestore, 'payment_methods', String(id));
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Payment method not found.');
    const existing = snap.data();

    await setDoc(ref, {
      id: Number(existing.id),
      code: String(existing.code),
      name: body?.name !== undefined ? clampStr(body.name, 80) || existing.name : existing.name,
      account_number:
        body?.account_number !== undefined
          ? clampStr(body.account_number, 160)
          : String(existing.account_number || ''),
      account_type:
        body?.account_type !== undefined
          ? clampStr(body.account_type, 80)
          : String(existing.account_type || ''),
      instructions:
        body?.instructions !== undefined
          ? clampStr(body.instructions, 1500)
          : String(existing.instructions || ''),
      is_active: body?.is_active !== undefined ? Boolean(body.is_active) : Boolean(existing.is_active),
      sort_order: Number(existing.sort_order || 0),
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payment_methods/${id}`);
  }
}

export async function fetchAdminOrders(): Promise<{ orders: Order[] }> {
  if (!(await hasConnectedCloudAdmin())) {
    return { orders: [] };
  }
  try {
    const snap = await getDocs(query(collection(firestore, 'orders'), limit(300)));
    const orders = snap.docs
      .map((d) => d.data() as Order)
      .sort((a, b) => b.id - a.id);
    return { orders };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export async function updateAdminOrder(id: number, body: any): Promise<{ order: Order }> {
  await ensureCloudAdminReady();
  const ref = doc(firestore, 'orders', String(id));
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Order not found.');
    const existing = snap.data() as Order & { user_uid: string };

    const nextOrderStatus: OrderStatus = body?.order_status || existing.order_status;
    const nextPayStatus: PaymentStatus = body?.payment_status || existing.payment_status;
    const deliveryInfo =
      body?.delivery_info !== undefined ? clampStr(body.delivery_info, 2000) : existing.delivery_info || '';
    const adminNotes =
      body?.admin_notes !== undefined ? clampStr(body.admin_notes, 1000) : existing.admin_notes || '';
    const nowIso = new Date().toISOString();

    const updatedPayload = {
      ...existing,
      payment_status: nextPayStatus,
      order_status: nextOrderStatus,
      delivery_info: deliveryInfo,
      admin_notes: adminNotes,
      updated_at: nowIso,
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, updatedPayload);

    if (existing.user_uid) {
      const notifId = nextNumericId();
      let notifTitle = `Order ${existing.order_number} Updated`;
      let notifMessage = `Status is now ${nextOrderStatus} (Payment: ${nextPayStatus}).`;
      if (nextOrderStatus === 'Completed') {
        notifTitle = `Order ${existing.order_number} Completed`;
        notifMessage = deliveryInfo
          ? `Your digital order is completed! Delivery info: ${deliveryInfo.slice(0, 140)}`
          : 'Your digital order has been fulfilled. Check your order dashboard for delivery details.';
      } else if (nextPayStatus === 'rejected') {
        notifTitle = `Payment Rejected for ${existing.order_number}`;
        notifMessage = adminNotes || 'Your payment reference could not be verified. Please contact support or resubmit.';
      }
      await setDoc(doc(firestore, 'notifications', String(notifId)), {
        id: notifId,
        user_uid: existing.user_uid,
        user_id: Number(existing.user_id),
        order_id: Number(existing.id),
        title: clampStr(notifTitle, 160),
        message: clampStr(notifMessage, 1000),
        is_read: false,
        created_at: nowIso,
        updatedAt: serverTimestamp(),
      });
    }

    const refreshed = (await getDoc(ref)).data() as Order;
    return { order: refreshed };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${id}`);
  }
}

export async function fetchAdminCustomers(): Promise<{ customers: any[] }> {
  if (!(await hasConnectedCloudAdmin())) {
    return { customers: [] };
  }
  try {
    const [userSnap, ordSnap] = await Promise.all([
      getDocs(query(collection(firestore, 'users'), limit(300))),
      getDocs(query(collection(firestore, 'orders'), limit(300))),
    ]);

    const orderStats = new Map<string, { count: number; spent: number }>();
    for (const d of ordSnap.docs) {
      const o = d.data();
      const key = String(o.user_uid || '');
      const cur = orderStats.get(key) || { count: 0, spent: 0 };
      cur.count += 1;
      if (o.order_status !== 'Cancelled' && o.order_status !== 'Refunded') {
        cur.spent += Number(o.total_amount || 0);
      }
      orderStats.set(key, cur);
    }

    const customers = userSnap.docs
      .map((d) => {
        const u = d.data();
        const stats = orderStats.get(String(u.uid || d.id)) || { count: 0, spent: 0 };
        return {
          id: Number(u.id),
          uid: String(u.uid || d.id),
          name: String(u.name || ''),
          email: String(u.email || ''),
          phone: String(u.phone || ''),
          role: String(u.role || 'customer'),
          is_active: u.is_active !== false,
          created_at: String(u.created_at || ''),
          order_count: stats.count,
          total_spent: stats.spent,
        };
      })
      .filter((u) => u.role === 'customer')
      .sort((a, b) => b.id - a.id);

    return { customers };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function updateAdminCustomer(id: number, body: any): Promise<{ ok: boolean; is_active: boolean }> {
  await ensureCloudAdminReady();
  try {
    let targetDocRef: ReturnType<typeof doc> | null = null;
    let existing: Record<string, any> | null = null;

    const uid = typeof body?.uid === 'string' ? body.uid.trim() : '';
    if (uid) {
      const directRef = doc(firestore, 'users', uid);
      const directSnap = await getDoc(directRef);
      if (directSnap.exists()) {
        targetDocRef = directRef;
        existing = directSnap.data();
      }
    }

    if (!targetDocRef || !existing) {
      const snap = await getDocs(
        query(collection(firestore, 'users'), where('id', '==', Number(id)), limit(1))
      );
      if (!snap.empty) {
        targetDocRef = snap.docs[0].ref;
        existing = snap.docs[0].data();
      }
    }

    if (!targetDocRef || !existing) {
      throw new Error('Customer not found.');
    }

    const nextIsActive =
      body?.is_active !== undefined ? Boolean(body.is_active) : existing.is_active === false;

    const resolvedUid = clampStr(String(existing.uid || targetDocRef.id), 128) || targetDocRef.id;
    const resolvedEmail =
      clampStr(String(existing.email || `${resolvedUid}@opay.local`), 160) || `${resolvedUid}@opay.local`;
    const resolvedName =
      clampStr(String(existing.name || resolvedEmail.split('@')[0] || 'O-Pay User'), 100) || 'O-Pay User';
    const resolvedRole = existing.role === 'admin' ? 'admin' : 'customer';

    await setDoc(targetDocRef, {
      id: Number(existing.id) || Number(id),
      uid: resolvedUid,
      name: resolvedName,
      email: resolvedEmail,
      phone: clampStr(String(existing.phone || ''), 40),
      role: resolvedRole,
      is_active: nextIsActive,
      created_at: clampStr(String(existing.created_at || new Date().toISOString()), 64),
      updatedAt: serverTimestamp(),
    });
    return { ok: true, is_active: nextIsActive };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${id}`);
  }
}

export async function fetchAdminSupportTickets(): Promise<{ tickets: SupportTicket[] }> {
  if (!(await hasConnectedCloudAdmin())) {
    return { tickets: [] };
  }
  try {
    const snap = await getDocs(query(collection(firestore, 'support_tickets'), limit(200)));
    const tickets = snap.docs
      .map((d) => d.data() as SupportTicket)
      .sort((a, b) => b.id - a.id);
    return { tickets };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'support_tickets');
  }
}

export async function updateAdminSupportTicket(id: number, body: any): Promise<{ ok: boolean }> {
  await ensureCloudAdminReady();
  const ref = doc(firestore, 'support_tickets', String(id));
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Support ticket not found.');
    const existing = snap.data();
    const nowIso = new Date().toISOString();

    const nextStatus = ['open', 'in_progress', 'resolved'].includes(body?.status)
      ? body.status
      : existing.status;
    const adminReply =
      body?.admin_reply !== undefined ? clampStr(body.admin_reply, 2000) : String(existing.admin_reply || '');

    await setDoc(ref, {
      id: Number(existing.id) || Number(id),
      user_uid: existing.user_uid ? String(existing.user_uid) : '',
      user_id: existing.user_id === null || existing.user_id === undefined ? null : Number(existing.user_id),
      order_id: existing.order_id === null || existing.order_id === undefined ? null : Number(existing.order_id),
      order_number: existing.order_number ? clampStr(String(existing.order_number), 40) : null,
      name: clampStr(String(existing.name || 'Customer'), 100) || 'Customer',
      email: clampStr(String(existing.email || 'customer@opay.local'), 160) || 'customer@opay.local',
      subject: clampStr(String(existing.subject || 'Support Request'), 200) || 'Support Request',
      message: clampStr(String(existing.message || '-'), 2000) || '-',
      status: nextStatus,
      admin_reply: adminReply,
      created_at: clampStr(String(existing.created_at || nowIso), 64),
      updated_at: nowIso,
      updatedAt: serverTimestamp(),
    });

    if (existing.user_uid && adminReply) {
      const notifId = nextNumericId();
      await setDoc(doc(firestore, 'notifications', String(notifId)), {
        id: notifId,
        user_uid: String(existing.user_uid),
        user_id: Number(existing.user_id || 0),
        order_id: existing.order_id ?? null,
        title: clampStr(`Support Reply: ${existing.subject}`, 160),
        message: clampStr(adminReply, 1000),
        is_read: false,
        created_at: nowIso,
        updatedAt: serverTimestamp(),
      });
    }
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `support_tickets/${id}`);
  }
}

export async function fetchAdminReviews(): Promise<{ reviews: Review[] }> {
  if (!(await hasConnectedCloudAdmin())) {
    const bootstrap = await fetchPublicBootstrap();
    return { reviews: bootstrap.reviews };
  }
  try {
    const snap = await getDocs(query(collection(firestore, 'reviews'), limit(200)));
    const reviews = snap.docs
      .map((d) => d.data() as Review)
      .sort((a, b) => b.id - a.id);
    return { reviews };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reviews');
  }
}

export async function updateAdminReview(id: number, body: any): Promise<{ ok: boolean }> {
  await ensureCloudAdminReady();
  const ref = doc(firestore, 'reviews', String(id));
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Review not found.');
    const existing = snap.data();
    await setDoc(ref, {
      ...existing,
      is_approved: Boolean(body?.is_approved),
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reviews/${id}`);
  }
}

export async function deleteAdminReview(id: number): Promise<{ ok: boolean }> {
  await ensureCloudAdminReady();
  try {
    await deleteDoc(doc(firestore, 'reviews', String(id)));
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `reviews/${id}`);
  }
}

export async function fetchAdminSettings(): Promise<{ settings: SiteSettings }> {
  if (!(await hasConnectedCloudAdmin())) {
    const bootstrap = await fetchPublicBootstrap();
    return { settings: bootstrap.settings };
  }
  try {
    const snap = await getDoc(doc(firestore, 'site_settings', 'main'));
    if (!snap.exists()) {
      await ensureAdminSeedDefaults();
      return { settings: DEFAULT_SITE_SETTINGS };
    }
    const d = snap.data();
    return {
      settings: {
        store_name: String(d.store_name || DEFAULT_SITE_SETTINGS.store_name),
        logo_url: String(d.logo_url || DEFAULT_SITE_SETTINGS.logo_url),
        whatsapp_number: String(d.whatsapp_number || DEFAULT_SITE_SETTINGS.whatsapp_number),
        facebook_url: String(d.facebook_url || DEFAULT_SITE_SETTINGS.facebook_url),
        instagram_url:
          d.instagram_url !== undefined ? String(d.instagram_url) : DEFAULT_SITE_SETTINGS.instagram_url,
        how_to_order_video_url: String(d.how_to_order_video_url || ''),
        support_email: String(d.support_email || DEFAULT_SITE_SETTINGS.support_email),
        currency_symbol: String(d.currency_symbol || DEFAULT_SITE_SETTINGS.currency_symbol),
        currency_space: Boolean(d.currency_space),
        announcement_text: String(d.announcement_text || ''),
        announcement_active: Boolean(d.announcement_active),
        popup_enabled: Boolean(d.popup_enabled),
        popup_mode:
          d.popup_mode === 'image_only' ||
          d.popup_mode === 'image_and_text' ||
          d.popup_mode === 'text_only'
            ? d.popup_mode
            : 'image_and_text',
        popup_image_url: String(d.popup_image_url || ''),
        popup_text: String(d.popup_text || ''),
        popup_button_enabled: Boolean(d.popup_button_enabled),
        popup_button_text: String(d.popup_button_text || 'Click Here'),
        popup_button_url: String(d.popup_button_url || ''),
        meta_pixel_id: String(d.meta_pixel_id || '').replace(/\D+/g, '').slice(0, 25),
        homepage_sections:
          Array.isArray(d.homepage_sections) && d.homepage_sections.length > 0
            ? d.homepage_sections
            : DEFAULT_HOMEPAGE_SECTIONS,
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'site_settings/main');
  }
}

export async function updateAdminSettings(body: any): Promise<{ settings: SiteSettings }> {
  await ensureCloudAdminReady();
  const ref = doc(firestore, 'site_settings', 'main');
  try {
    const current = (await fetchAdminSettings()).settings;
    const next: SiteSettings = {
      store_name: body?.store_name !== undefined ? clampStr(body.store_name, 80) || 'O-Pay' : current.store_name,
      logo_url: body?.logo_url !== undefined ? clampStr(body.logo_url, 2048) : current.logo_url,
      whatsapp_number:
        body?.whatsapp_number !== undefined ? clampStr(body.whatsapp_number, 40) : current.whatsapp_number,
      facebook_url: body?.facebook_url !== undefined ? clampStr(body.facebook_url, 500) : current.facebook_url,
      instagram_url: body?.instagram_url !== undefined ? clampStr(body.instagram_url, 500) : current.instagram_url,
      how_to_order_video_url:
        body?.how_to_order_video_url !== undefined
          ? clampStr(body.how_to_order_video_url, 500)
          : current.how_to_order_video_url,
      support_email: body?.support_email !== undefined ? clampStr(body.support_email, 160) : current.support_email,
      currency_symbol:
        body?.currency_symbol !== undefined ? clampStr(body.currency_symbol, 10) || '৳' : current.currency_symbol,
      currency_space:
        body?.currency_space !== undefined ? Boolean(body.currency_space) : current.currency_space,
      announcement_text:
        body?.announcement_text !== undefined ? clampStr(body.announcement_text, 400) : current.announcement_text,
      announcement_active:
        body?.announcement_active !== undefined ? Boolean(body.announcement_active) : current.announcement_active,
      popup_enabled:
        body?.popup_enabled !== undefined ? Boolean(body.popup_enabled) : current.popup_enabled,
      popup_mode:
        body?.popup_mode === 'image_only' ||
        body?.popup_mode === 'image_and_text' ||
        body?.popup_mode === 'text_only'
          ? body.popup_mode
          : current.popup_mode,
      popup_image_url:
        body?.popup_image_url !== undefined ? clampStr(body.popup_image_url, 2048) : current.popup_image_url,
      popup_text:
        body?.popup_text !== undefined ? clampStr(body.popup_text, 1000) : current.popup_text,
      popup_button_enabled:
        body?.popup_button_enabled !== undefined
          ? Boolean(body.popup_button_enabled)
          : current.popup_button_enabled,
      popup_button_text:
        body?.popup_button_text !== undefined ? clampStr(body.popup_button_text, 80) : current.popup_button_text,
      popup_button_url:
        body?.popup_button_url !== undefined ? clampStr(body.popup_button_url, 500) : current.popup_button_url,
      meta_pixel_id:
        body?.meta_pixel_id !== undefined
          ? (() => {
              const raw = String(body.meta_pixel_id || '').trim();
              if (!raw) return '';
              const digits = raw.replace(/\D+/g, '');
              if (!/^\d{5,25}$/.test(digits)) {
                throw new Error('Meta Pixel ID must contain 5 to 25 digits only.');
              }
              return digits;
            })()
          : current.meta_pixel_id,
      homepage_sections: Array.isArray(body?.homepage_sections)
        ? body.homepage_sections.slice(0, 15).map((s: any) => ({
            key: clampStr(String(s?.key || ''), 60),
            label: clampStr(String(s?.label || ''), 80),
            enabled: Boolean(s?.enabled),
          }))
        : current.homepage_sections,
    };

    await setDoc(ref, {
      ...next,
      updatedAt: serverTimestamp(),
    });
    return { settings: next };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'site_settings/main');
  }
}

// ==========================================
// CUSTOMER ORDERS, SUPPORT, NOTIFICATIONS & REVIEWS
// ==========================================

export async function fetchCustomerOrders(): Promise<{ orders: Order[] }> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser) return { orders: [] };
  try {
    const snap = await getDocs(
      query(collection(firestore, 'orders'), where('user_uid', '==', fbUser.uid), limit(100))
    );
    const orders = snap.docs
      .map((d) => d.data() as Order)
      .sort((a, b) => b.id - a.id);
    return { orders };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export async function createCustomerOrder(body: any): Promise<{ order: Order }> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser) throw new Error('Authentication required. Please sign in to continue.');

  try {
    const userProfile = await syncFirebaseUserProfile(fbUser);
    if (userProfile.role !== 'admin' && !userProfile.is_active) {
      throw new Error('This account has been suspended. Contact support for assistance.');
    }
    const paymentMethodCode = clampStr(body?.payment_method_code, 40);
    if (!paymentMethodCode) throw new Error('Please choose a valid payment method.');

    const pmSnap = await getDocs(
      query(
        collection(firestore, 'payment_methods'),
        where('code', '==', paymentMethodCode),
        where('is_active', '==', true),
        limit(1)
      )
    );
    const paymentMethod = pmSnap.empty
      ? DEFAULT_PAYMENT_METHODS.find((m) => m.code === paymentMethodCode)
      : (pmSnap.docs[0].data() as PaymentMethod);

    if (!paymentMethod) {
      throw new Error('Please choose a valid active payment method.');
    }

    const directItem = body?.item;
    if (!directItem?.product_id) {
      throw new Error('Product selection is required.');
    }

    const prodSnap = await getDoc(doc(firestore, 'products', String(directItem.product_id)));
    if (!prodSnap.exists()) {
      throw new Error('Selected product is not available.');
    }
    const product = normalizeProductDoc(prodSnap.data());
    if (product.status !== 'active') {
      throw new Error('Selected product is currently unavailable.');
    }
    if (product.stock_status === 'out_of_stock') {
      throw new Error(`${product.name} is currently out of stock.`);
    }

    const qty = Math.min(20, Math.max(1, Number(directItem.quantity) || 1));
    let unitPrice =
      product.discount_price !== null && product.discount_price < product.price
        ? product.discount_price
        : product.price;
    let origPrice = product.price;
    let pkgLabel = 'Standard';

    if (directItem.package_id && product.packages.length > 0) {
      const foundPkg = product.packages.find((pk) => pk.id === directItem.package_id);
      if (foundPkg) {
        origPrice = Number(foundPkg.price);
        unitPrice =
          foundPkg.discount_price !== null && foundPkg.discount_price < origPrice
            ? Number(foundPkg.discount_price)
            : origPrice;
        pkgLabel = foundPkg.label;
      }
    }

    const subtotal = origPrice * qty;
    const discountTotal = Math.max(0, origPrice - unitPrice) * qty;
    const totalAmount = unitPrice * qty;
    const now = new Date();
    const orderNumber = `OPY-${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(
      now.getUTCDate()
    ).padStart(2, '0')}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

    const orderId = nextNumericId();
    const nowIso = now.toISOString();
    const orderItems: OrderItem[] = [
      {
        id: nextNumericId(),
        order_id: orderId,
        product_id: product.id,
        product_name: product.name,
        package_label: pkgLabel,
        unit_price: unitPrice,
        quantity: qty,
        custom_inputs: typeof directItem.custom_inputs === 'object' && directItem.custom_inputs ? directItem.custom_inputs : {},
      },
    ];

    const orderPayload = {
      id: orderId,
      order_number: orderNumber,
      user_uid: fbUser.uid,
      user_id: userProfile.id,
      customer_name: userProfile.name,
      customer_email: userProfile.email,
      customer_phone: clampStr(body?.customer_phone || userProfile.phone || '', 40),
      subtotal,
      discount_total: discountTotal,
      total_amount: totalAmount,
      payment_method_code: paymentMethod.code,
      payment_method_name: paymentMethod.name,
      transaction_id: '',
      sender_number: '',
      payment_note: '',
      payment_status: 'unpaid' as PaymentStatus,
      order_status: 'Pending Payment' as OrderStatus,
      delivery_info: '',
      admin_notes: '',
      items: orderItems,
      created_at: nowIso,
      updated_at: nowIso,
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(firestore, 'orders', String(orderId)), orderPayload);

    const notifId = nextNumericId();
    await setDoc(doc(firestore, 'notifications', String(notifId)), {
      id: notifId,
      user_uid: fbUser.uid,
      user_id: userProfile.id,
      order_id: orderId,
      title: `Order ${orderNumber} Created`,
      message: `Submit your ${paymentMethod.name} Transaction ID to begin payment verification.`,
      is_read: false,
      created_at: nowIso,
      updatedAt: serverTimestamp(),
    });

    return { order: orderPayload as unknown as Order };
  } catch (err) {
    if (err instanceof Error && (err.message.includes('stock') || err.message.includes('Selected product') || err.message.includes('payment method'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, 'orders');
  }
}

export async function submitCustomerOrderPayment(orderId: number, body: any): Promise<{ order: Order }> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser) throw new Error('Authentication required. Please sign in to continue.');

  const transactionId = clampStr(body?.transaction_id, 100);
  const senderNumber = clampStr(body?.sender_number, 40);
  const paymentNote = clampStr(body?.payment_note || '', 500);
  if (!transactionId || transactionId.length < 4 || !senderNumber || senderNumber.length < 6) {
    throw new Error('Valid Transaction ID and Sender Number are required.');
  }

  const ref = doc(firestore, 'orders', String(orderId));
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Order not found.');
    const existing = snap.data();
    const nowIso = new Date().toISOString();

    await updateDoc(ref, {
      transaction_id: transactionId,
      sender_number: senderNumber,
      payment_note: paymentNote,
      payment_status: 'pending_review',
      order_status: 'Payment Review',
      updated_at: nowIso,
      updatedAt: serverTimestamp(),
    });

    const notifId = nextNumericId();
    await setDoc(doc(firestore, 'notifications', String(notifId)), {
      id: notifId,
      user_uid: fbUser.uid,
      user_id: Number(existing.user_id),
      order_id: orderId,
      title: `Payment Submitted for ${existing.order_number}`,
      message: `Transaction ${transactionId} is now awaiting admin verification.`,
      is_read: false,
      created_at: nowIso,
      updatedAt: serverTimestamp(),
    });

    const refreshed = (await getDoc(ref)).data() as Order;
    return { order: refreshed };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function fetchCustomerNotifications(): Promise<{ notifications: NotificationItem[] }> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser) return { notifications: [] };
  try {
    const snap = await getDocs(
      query(collection(firestore, 'notifications'), where('user_uid', '==', fbUser.uid), limit(100))
    );
    const notifications = snap.docs
      .map((d) => d.data() as NotificationItem)
      .sort((a, b) => b.id - a.id);
    return { notifications };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function updateCustomerNotificationReadState(
  id: number,
  isRead: boolean
): Promise<{ ok: boolean }> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser) throw new Error('Authentication required. Please sign in to continue.');
  try {
    const ref = doc(firestore, 'notifications', String(id));
    await updateDoc(ref, {
      is_read: Boolean(isRead),
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function markAllCustomerNotificationsRead(): Promise<{ ok: boolean }> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser) return { ok: true };
  try {
    const snap = await getDocs(
      query(collection(firestore, 'notifications'), where('user_uid', '==', fbUser.uid), limit(100))
    );
    const batch = writeBatch(firestore);
    for (const d of snap.docs) {
      if (!d.data().is_read) {
        batch.update(d.ref, {
          is_read: true,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

export async function fetchCustomerSupportTickets(): Promise<{ tickets: SupportTicket[] }> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser) return { tickets: [] };
  try {
    const snap = await getDocs(
      query(collection(firestore, 'support_tickets'), where('user_uid', '==', fbUser.uid), limit(100))
    );
    const tickets = snap.docs
      .map((d) => d.data() as SupportTicket)
      .sort((a, b) => b.id - a.id);
    return { tickets };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'support_tickets');
  }
}

export async function createCustomerSupportTicket(body: any): Promise<{ id: number }> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser) throw new Error('Authentication required. Please sign in to submit a support request.');

  const subject = clampStr(body?.subject, 200);
  const message = clampStr(body?.message, 2000);
  if (!subject || !message) {
    throw new Error('Subject and message are required.');
  }

  try {
    const userProfile = await syncFirebaseUserProfile(fbUser);
    if (userProfile.role !== 'admin' && !userProfile.is_active) {
      throw new Error('This account has been suspended. Contact support for assistance.');
    }
    const id = nextNumericId();
    const nowIso = new Date().toISOString();
    const orderId = body?.order_id ? Number(body.order_id) : null;
    await setDoc(doc(firestore, 'support_tickets', String(id)), {
      id,
      user_uid: fbUser.uid,
      user_id: userProfile.id,
      order_id: orderId,
      order_number: null,
      name: clampStr(body?.name || userProfile.name, 100),
      email: clampStr(body?.email || userProfile.email, 160),
      subject,
      message,
      status: 'open',
      admin_reply: '',
      created_at: nowIso,
      updated_at: nowIso,
      updatedAt: serverTimestamp(),
    });
    return { id };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'support_tickets');
  }
}

export async function createCustomerReview(body: any): Promise<{ ok: boolean }> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser) throw new Error('Authentication required. Please sign in to post a review.');

  const productId = body?.product_id ? Number(body.product_id) : null;
  const rating = Number(body?.rating);
  const comment = clampStr(body?.comment, 1000);
  if (!rating || rating < 1 || rating > 5 || !comment) {
    throw new Error('Rating (1-5) and comment are required.');
  }

  try {
    const userProfile = await syncFirebaseUserProfile(fbUser);
    if (userProfile.role !== 'admin' && !userProfile.is_active) {
      throw new Error('This account has been suspended. Contact support for assistance.');
    }
    let productName = '';
    if (productId) {
      const prodSnap = await getDoc(doc(firestore, 'products', String(productId)));
      if (prodSnap.exists()) {
        productName = clampStr(String(prodSnap.data().name || ''), 120);
      }
    }
    const id = nextNumericId();
    const nowIso = new Date().toISOString();
    await setDoc(doc(firestore, 'reviews', String(id)), {
      id,
      user_uid: fbUser.uid,
      user_id: userProfile.id,
      customer_name: userProfile.name,
      product_id: productId,
      product_name: productName,
      rating,
      comment,
      is_approved: true,
      created_at: nowIso,
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'reviews');
  }
}
