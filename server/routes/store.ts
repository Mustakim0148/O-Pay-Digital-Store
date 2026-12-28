import { Router } from 'express';
import { db } from '../db.ts';
import { generateOrderNumber } from '../auth.ts';
import { rateLimit, requireAuth, sanitizeText } from '../middleware.ts';
import type { Category, Product, ProductPackage, ProductRequiredField, SiteSettings } from '../../src/types.ts';

export const storeRouter = Router();

export function mapProductRow(row: any): Product {
  let requiredFields: ProductRequiredField[] = [];
  let packages: ProductPackage[] = [];
  try {
    requiredFields = JSON.parse(row.required_fields_json || '[]');
  } catch {
    requiredFields = [];
  }
  try {
    packages = JSON.parse(row.packages_json || '[]');
  } catch {
    packages = [];
  }

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    category_id: row.category_id,
    subcategory_id: row.subcategory_id,
    category_name: row.category_name || undefined,
    subcategory_name: row.subcategory_name || undefined,
    image_url: row.image_url,
    price: Number(row.price),
    discount_price: row.discount_price !== null && row.discount_price !== undefined ? Number(row.discount_price) : null,
    stock_status: row.stock_status,
    product_type: row.product_type,
    delivery_method: row.delivery_method,
    estimated_delivery: row.estimated_delivery,
    buy_button_text: row.buy_button_text || '',
    instructions: row.instructions,
    status: row.status,
    is_featured: row.is_featured === 1,
    is_bestseller: row.is_bestseller === 1,
    sort_order: row.sort_order,
    required_fields: requiredFields,
    packages,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function buildCategoryTree(onlyVisible: boolean): Category[] {
  const rows = db
    .prepare(
      `SELECT * FROM categories
       ${onlyVisible ? 'WHERE is_visible = 1' : ''}
       ORDER BY sort_order ASC, id ASC`
    )
    .all() as any[];

  const map = new Map<number, Category>();
  const roots: Category[] = [];

  for (const r of rows) {
    map.set(r.id, {
      id: r.id,
      name: r.name,
      slug: r.slug,
      parent_id: r.parent_id,
      description: r.description,
      icon_name: r.icon_name,
      image_url: r.image_url,
      banner_url: r.banner_url,
      sort_order: r.sort_order,
      is_visible: r.is_visible === 1,
      created_at: r.created_at,
      subcategories: [],
    });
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

export function getSiteSettings(): SiteSettings {
  const rows = db.prepare('SELECT key, value FROM site_settings').all() as { key: string; value: string }[];
  const record: Record<string, string> = {};
  for (const r of rows) {
    record[r.key] = r.value;
  }

  let homepageSections = [
    { key: 'popular_topups', label: 'Popular Game Top-ups', enabled: true },
    { key: 'premium_subscriptions', label: 'Premium Subscriptions', enabled: true },
    { key: 'best_sellers', label: 'Best-Selling Products', enabled: true },
    { key: 'special_offers', label: 'Special Offers & Discounts', enabled: true },
    { key: 'recently_added', label: 'Recently Added Products', enabled: true },
  ];
  if (record.homepage_sections_json) {
    try {
      homepageSections = JSON.parse(record.homepage_sections_json);
    } catch {
      // Keep defaults
    }
  }

  return {
    store_name: record.store_name || 'O-Pay',
    logo_url: record.logo_url || '/src/assets/images/opay_logo.jpg',
    whatsapp_number: record.whatsapp_number || '+8801540376510',
    facebook_url: record.facebook_url || 'https://www.facebook.com/OPayDigitalStore',
    instagram_url:
      record.instagram_url !== undefined
        ? record.instagram_url
        : 'https://www.instagram.com/opaydigitalstore',
    how_to_order_video_url: record.how_to_order_video_url || '',
    support_email: record.support_email || 'opaydigitalstoresupport@gmail.com',
    currency_symbol: record.currency_symbol || '৳',
    currency_space: record.currency_space === 'true',
    announcement_text: record.announcement_text || '',
    announcement_active: record.announcement_active === 'true',
    popup_enabled: record.popup_enabled === 'true',
    popup_mode:
      record.popup_mode === 'image_only' ||
      record.popup_mode === 'image_and_text' ||
      record.popup_mode === 'text_only'
        ? record.popup_mode
        : 'image_and_text',
    popup_image_url: record.popup_image_url || '',
    popup_text: record.popup_text || '',
    popup_button_enabled: record.popup_button_enabled === 'true',
    popup_button_text: record.popup_button_text || 'Click Here',
    popup_button_url: record.popup_button_url || '',
    meta_pixel_id: String(record.meta_pixel_id || '').replace(/\D+/g, '').slice(0, 25),
    homepage_sections: homepageSections,
  };
}

function hydrateOrders(orderRows: any[]) {
  if (orderRows.length === 0) return [];
  const itemStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC');
  return orderRows.map((o) => {
    const items = (itemStmt.all(o.id) as any[]).map((it) => {
      let customInputs: Record<string, string> = {};
      try {
        customInputs = JSON.parse(it.custom_inputs_json || '{}');
      } catch {
        customInputs = {};
      }
      return {
        id: it.id,
        order_id: it.order_id,
        product_id: it.product_id,
        product_name: it.product_name,
        package_label: it.package_label,
        unit_price: Number(it.unit_price),
        quantity: it.quantity,
        custom_inputs: customInputs,
      };
    });

    return {
      id: o.id,
      order_number: o.order_number,
      user_id: o.user_id,
      customer_name: o.customer_name,
      customer_email: o.customer_email,
      customer_phone: o.customer_phone,
      subtotal: Number(o.subtotal),
      discount_total: Number(o.discount_total),
      total_amount: Number(o.total_amount),
      payment_method_code: o.payment_method_code,
      payment_method_name: o.payment_method_name,
      transaction_id: o.transaction_id,
      sender_number: o.sender_number,
      payment_note: o.payment_note,
      payment_status: o.payment_status,
      order_status: o.order_status,
      delivery_info: o.delivery_info,
      admin_notes: o.admin_notes,
      created_at: o.created_at,
      updated_at: o.updated_at,
      items,
    };
  });
}

storeRouter.get('/bootstrap', (_req, res) => {
  const banners = (
    db.prepare('SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all() as any[]
  ).map((b) => ({
    id: b.id,
    title: b.title,
    subtitle: b.subtitle,
    cta_text: b.cta_text,
    cta_link: b.cta_link,
    image_url: b.image_url,
    sort_order: b.sort_order,
    is_active: b.is_active === 1,
    created_at: b.created_at,
  }));

  const categories = buildCategoryTree(true);

  const productRows = db
    .prepare(
      `SELECT p.*, c.name as category_name, sc.name as subcategory_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN categories sc ON sc.id = p.subcategory_id
       WHERE p.status = 'active' AND c.is_visible = 1
       ORDER BY c.sort_order ASC, p.sort_order ASC, p.id DESC`
    )
    .all() as any[];

  const products = productRows.map(mapProductRow);

  const paymentMethods = (
    db.prepare('SELECT * FROM payment_methods WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all() as any[]
  ).map((pm) => ({
    id: pm.id,
    code: pm.code,
    name: pm.name,
    account_number: pm.account_number,
    account_type: pm.account_type,
    instructions: pm.instructions,
    is_active: pm.is_active === 1,
    sort_order: pm.sort_order,
  }));

  const reviews = db
    .prepare(
      `SELECT r.*, p.name as product_name
       FROM reviews r
       LEFT JOIN products p ON p.id = r.product_id
       WHERE r.is_approved = 1
       ORDER BY r.id DESC
       LIMIT 12`
    )
    .all() as any[];

  const settings = getSiteSettings();

  res.json({
    banners,
    categories,
    products,
    paymentMethods,
    reviews: reviews.map((r) => ({
      id: r.id,
      user_id: r.user_id,
      customer_name: r.customer_name,
      product_id: r.product_id,
      product_name: r.product_name || undefined,
      rating: r.rating,
      comment: r.comment,
      is_approved: r.is_approved === 1,
      created_at: r.created_at,
    })),
    settings,
  });
});

storeRouter.get('/products', (req, res) => {
  const search = sanitizeText(req.query.search, 120).toLowerCase();
  const categorySlug = sanitizeText(req.query.category, 80);
  const subcategorySlug = sanitizeText(req.query.subcategory, 80);
  const sort = sanitizeText(req.query.sort, 30);

  let sql = `
    SELECT p.*, c.name as category_name, c.slug as category_slug, sc.name as subcategory_name, sc.slug as subcategory_slug
    FROM products p
    JOIN categories c ON c.id = p.category_id
    LEFT JOIN categories sc ON sc.id = p.subcategory_id
    WHERE p.status = 'active' AND c.is_visible = 1
  `;
  const params: any[] = [];

  if (categorySlug) {
    sql += ' AND c.slug = ?';
    params.push(categorySlug);
  }
  if (subcategorySlug) {
    sql += ' AND sc.slug = ?';
    params.push(subcategorySlug);
  }
  if (search) {
    sql += ' AND (LOWER(p.name) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(c.name) LIKE ?)';
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern);
  }

  switch (sort) {
    case 'price_asc':
      sql += ' ORDER BY COALESCE(p.discount_price, p.price) ASC';
      break;
    case 'price_desc':
      sql += ' ORDER BY COALESCE(p.discount_price, p.price) DESC';
      break;
    case 'newest':
      sql += ' ORDER BY p.created_at DESC, p.id DESC';
      break;
    case 'discount':
      sql += ' ORDER BY (CASE WHEN p.discount_price IS NOT NULL THEN (p.price - p.discount_price) ELSE 0 END) DESC';
      break;
    default:
      sql += ' ORDER BY p.is_bestseller DESC, p.sort_order ASC, p.id DESC';
  }

  const rows = db.prepare(sql).all(...params) as any[];
  res.json({ products: rows.map(mapProductRow) });
});

// Customer Shopping Cart (SQLite-backed)
storeRouter.get('/cart', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT ci.*, p.*, c.name as category_name, sc.name as subcategory_name,
              ci.id as cart_id, ci.quantity as cart_quantity
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN categories sc ON sc.id = p.subcategory_id
       WHERE ci.user_id = ? AND p.status = 'active'
       ORDER BY ci.id DESC`
    )
    .all(req.user!.id) as any[];

  const items = rows.map((r) => {
    let customInputs = {};
    try {
      customInputs = JSON.parse(r.custom_inputs_json || '{}');
    } catch {
      customInputs = {};
    }
    return {
      id: r.cart_id,
      product_id: r.product_id,
      package_id: r.package_id,
      quantity: r.cart_quantity,
      custom_inputs: customInputs,
      product: mapProductRow(r),
    };
  });

  res.json({ items });
});

storeRouter.post('/cart', requireAuth, (req, res) => {
  const productId = Number(req.body?.product_id);
  const packageId = req.body?.package_id ? sanitizeText(req.body.package_id, 64) : null;
  const quantity = Math.max(1, Math.min(20, Math.floor(Number(req.body?.quantity) || 1)));
  const customInputs = req.body?.custom_inputs && typeof req.body.custom_inputs === 'object' ? req.body.custom_inputs : {};

  const product = db.prepare(`SELECT * FROM products WHERE id = ? AND status = 'active'`).get(productId) as any;
  if (!product) {
    res.status(404).json({ error: 'Product not found or unavailable.' });
    return;
  }
  if (product.stock_status === 'out_of_stock') {
    res.status(400).json({ error: 'This product is currently out of stock.' });
    return;
  }

  const sanitizedInputs: Record<string, string> = {};
  for (const [k, v] of Object.entries(customInputs)) {
    const cleanKey = sanitizeText(k, 40);
    if (cleanKey) {
      sanitizedInputs[cleanKey] = sanitizeText(String(v ?? ''), 160);
    }
  }

  const info = db
    .prepare(
      `INSERT INTO cart_items (user_id, product_id, package_id, quantity, custom_inputs_json)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(req.user!.id, productId, packageId, quantity, JSON.stringify(sanitizedInputs));

  res.status(201).json({ id: info.lastInsertRowid });
});

storeRouter.patch('/cart/:id', requireAuth, (req, res) => {
  const cartId = Number(req.params.id);
  const quantity = Math.max(1, Math.min(20, Math.floor(Number(req.body?.quantity) || 1)));
  const info = db
    .prepare('UPDATE cart_items SET quantity = ? WHERE id = ? AND user_id = ?')
    .run(quantity, cartId, req.user!.id);

  if (info.changes === 0) {
    res.status(404).json({ error: 'Cart item not found.' });
    return;
  }
  res.json({ ok: true });
});

storeRouter.delete('/cart/:id', requireAuth, (req, res) => {
  const cartId = Number(req.params.id);
  db.prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?').run(cartId, req.user!.id);
  res.json({ ok: true });
});

// Order Creation (Authoritative Server Pricing)
storeRouter.post('/orders', requireAuth, rateLimit(15 * 60 * 1000, 25), (req, res) => {
  const mode = req.body?.mode === 'cart' ? 'cart' : 'direct';
  const paymentMethodCode = sanitizeText(req.body?.payment_method_code, 40);
  const customerPhone = sanitizeText(req.body?.customer_phone, 30) || req.user!.phone || '';

  const paymentMethod = db
    .prepare('SELECT * FROM payment_methods WHERE code = ? AND is_active = 1')
    .get(paymentMethodCode) as any;

  if (!paymentMethod) {
    res.status(400).json({ error: 'Please select an active payment method.' });
    return;
  }

  type RawOrderRequestItem = {
    product_id: number;
    package_id: string | null;
    quantity: number;
    custom_inputs: Record<string, string>;
  };

  let requestedItems: RawOrderRequestItem[] = [];

  if (mode === 'cart') {
    const cartRows = db
      .prepare('SELECT * FROM cart_items WHERE user_id = ? ORDER BY id ASC')
      .all(req.user!.id) as any[];
    if (cartRows.length === 0) {
      res.status(400).json({ error: 'Your shopping cart is empty.' });
      return;
    }
    requestedItems = cartRows.map((c) => {
      let inputs = {};
      try {
        inputs = JSON.parse(c.custom_inputs_json || '{}');
      } catch {
        inputs = {};
      }
      return {
        product_id: c.product_id,
        package_id: c.package_id,
        quantity: c.quantity,
        custom_inputs: inputs,
      };
    });
  } else {
    const item = req.body?.item;
    if (!item || !item.product_id) {
      res.status(400).json({ error: 'Product selection is required.' });
      return;
    }
    requestedItems = [
      {
        product_id: Number(item.product_id),
        package_id: item.package_id ? sanitizeText(item.package_id, 64) : null,
        quantity: Math.max(1, Math.min(20, Math.floor(Number(item.quantity) || 1))),
        custom_inputs:
          item.custom_inputs && typeof item.custom_inputs === 'object' ? item.custom_inputs : {},
      },
    ];
  }

  let subtotal = 0;
  let discountTotal = 0;

  const preparedItems: Array<{
    product_id: number;
    product_name: string;
    package_label: string;
    unit_price: number;
    quantity: number;
    custom_inputs_json: string;
  }> = [];

  for (const reqItem of requestedItems) {
    const prodRow = db
      .prepare(`SELECT * FROM products WHERE id = ? AND status = 'active'`)
      .get(reqItem.product_id) as any;

    if (!prodRow) {
      res.status(404).json({ error: 'One or more selected products are no longer available.' });
      return;
    }
    if (prodRow.stock_status === 'out_of_stock') {
      res.status(400).json({ error: `${prodRow.name} is currently out of stock.` });
      return;
    }

    const product = mapProductRow(prodRow);

    // Validate required product-specific inputs
    const sanitizedInputs: Record<string, string> = {};
    for (const field of product.required_fields) {
      const rawVal = reqItem.custom_inputs?.[field.key];
      const cleanVal = sanitizeText(typeof rawVal === 'string' ? rawVal : String(rawVal ?? ''), 160);
      if (field.required && !cleanVal) {
        res.status(400).json({
          error: `Please enter "${field.label}" for ${product.name}.`,
        });
        return;
      }
      if (cleanVal) {
        sanitizedInputs[field.label] = cleanVal;
      }
    }

    let originalUnitPrice = product.price;
    let effectiveUnitPrice = product.discount_price !== null ? product.discount_price : product.price;
    let packageLabel = 'Standard';

    if (product.packages.length > 0) {
      const selectedPkg =
        product.packages.find((pkg) => pkg.id === reqItem.package_id) || product.packages[0];
      originalUnitPrice = Number(selectedPkg.price);
      effectiveUnitPrice =
        selectedPkg.discount_price !== null && selectedPkg.discount_price !== undefined
          ? Number(selectedPkg.discount_price)
          : Number(selectedPkg.price);
      packageLabel = selectedPkg.label;
    }

    const qty = Math.max(1, Math.min(20, Math.floor(reqItem.quantity || 1)));
    subtotal += originalUnitPrice * qty;
    discountTotal += Math.max(0, originalUnitPrice - effectiveUnitPrice) * qty;

    preparedItems.push({
      product_id: product.id,
      product_name: product.name,
      package_label: packageLabel,
      unit_price: effectiveUnitPrice,
      quantity: qty,
      custom_inputs_json: JSON.stringify(sanitizedInputs),
    });
  }

  const totalAmount = Math.max(0, subtotal - discountTotal);
  const orderNumber = generateOrderNumber();

  const createTx = db.transaction(() => {
    const orderInfo = db
      .prepare(
        `INSERT INTO orders (
          order_number, user_id, customer_name, customer_email, customer_phone,
          subtotal, discount_total, total_amount, payment_method_code, payment_method_name,
          payment_status, order_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', 'Pending Payment')`
      )
      .run(
        orderNumber,
        req.user!.id,
        req.user!.name,
        req.user!.email,
        customerPhone,
        subtotal,
        discountTotal,
        totalAmount,
        paymentMethod.code,
        paymentMethod.name
      );

    const orderId = orderInfo.lastInsertRowid as number;
    const itemInsert = db.prepare(
      `INSERT INTO order_items (
        order_id, product_id, product_name, package_label, unit_price, quantity, custom_inputs_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    for (const pi of preparedItems) {
      itemInsert.run(
        orderId,
        pi.product_id,
        pi.product_name,
        pi.package_label,
        pi.unit_price,
        pi.quantity,
        pi.custom_inputs_json
      );
    }

    if (mode === 'cart') {
      db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user!.id);
    }

    db.prepare(
      `INSERT INTO notifications (user_id, order_id, title, message)
       VALUES (?, ?, ?, ?)`
    ).run(
      req.user!.id,
      orderId,
      `Order ${orderNumber} Created`,
      `Submit your ${paymentMethod.name} Transaction ID to begin payment verification.`
    );

    return orderId;
  });

  const orderId = createTx();
  const createdOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
  res.status(201).json({ order: hydrateOrders([createdOrder])[0] });
});

storeRouter.get('/orders', requireAuth, (req, res) => {
  const status = sanitizeText(req.query.status, 40);
  let sql = 'SELECT * FROM orders WHERE user_id = ?';
  const params: any[] = [req.user!.id];

  if (status && status !== 'All') {
    sql += ' AND order_status = ?';
    params.push(status);
  }
  sql += ' ORDER BY id DESC';

  const rows = db.prepare(sql).all(...params) as any[];
  res.json({ orders: hydrateOrders(rows) });
});

storeRouter.get('/orders/:id', requireAuth, (req, res) => {
  const orderId = Number(req.params.id);
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
  if (!row) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (row.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden: You can only view your own orders.' });
    return;
  }
  res.json({ order: hydrateOrders([row])[0] });
});

storeRouter.post('/orders/:id/submit-payment', requireAuth, rateLimit(15 * 60 * 1000, 20), (req, res) => {
  const orderId = Number(req.params.id);
  const transactionId = sanitizeText(req.body?.transaction_id, 80);
  const senderNumber = sanitizeText(req.body?.sender_number, 40);
  const paymentNote = sanitizeText(req.body?.payment_note, 300);

  if (!transactionId || transactionId.length < 4) {
    res.status(400).json({ error: 'Please enter a valid Transaction ID / Reference.' });
    return;
  }
  if (!senderNumber || senderNumber.length < 6) {
    res.status(400).json({ error: 'Please enter the sender phone/account number.' });
    return;
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (order.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Forbidden: You do not own this order.' });
    return;
  }
  if (!['Pending Payment'].includes(order.order_status) && order.payment_status !== 'rejected') {
    res.status(400).json({ error: 'Payment has already been submitted or processed for this order.' });
    return;
  }

  db.prepare(
    `UPDATE orders
     SET transaction_id = ?, sender_number = ?, payment_note = ?,
         payment_status = 'pending_review', order_status = 'Payment Review',
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(transactionId, senderNumber, paymentNote, orderId);

  db.prepare(
    `INSERT INTO notifications (user_id, order_id, title, message)
     VALUES (?, ?, ?, ?)`
  ).run(
    req.user!.id,
    orderId,
    `Payment Submitted for ${order.order_number}`,
    `Transaction ${transactionId} is now awaiting admin verification.`
  );

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
  res.json({ order: hydrateOrders([updated])[0] });
});

// Customer Notifications
storeRouter.get('/notifications', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 40')
    .all(req.user!.id) as any[];
  res.json({
    notifications: rows.map((n) => ({
      id: n.id,
      user_id: n.user_id,
      order_id: n.order_id,
      title: n.title,
      message: n.message,
      is_read: n.is_read === 1,
      created_at: n.created_at,
    })),
  });
});

storeRouter.post('/notifications/read-all', requireAuth, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

// Reviews
storeRouter.post('/reviews', requireAuth, rateLimit(15 * 60 * 1000, 10), (req, res) => {
  const productId = Number(req.body?.product_id);
  const rating = Math.max(1, Math.min(5, Math.floor(Number(req.body?.rating) || 5)));
  const comment = sanitizeText(req.body?.comment, 400);

  if (!comment || comment.length < 8) {
    res.status(400).json({ error: 'Please write at least 8 characters for your review.' });
    return;
  }

  const verifiedOrder = db
    .prepare(
      `SELECT o.id FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = ? AND oi.product_id = ? AND o.order_status = 'Completed'
       LIMIT 1`
    )
    .get(req.user!.id, productId);

  if (!verifiedOrder) {
    res.status(403).json({ error: 'You can review products after completing a verified purchase.' });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO reviews (user_id, customer_name, product_id, rating, comment, is_approved)
       VALUES (?, ?, ?, ?, ?, 1)`
    )
    .run(req.user!.id, req.user!.name, productId, rating, comment);

  res.status(201).json({ id: info.lastInsertRowid });
});

// Support Tickets & Contact Form
storeRouter.get('/support', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT st.*, o.order_number
       FROM support_tickets st
       LEFT JOIN orders o ON o.id = st.order_id
       WHERE st.user_id = ?
       ORDER BY st.id DESC`
    )
    .all(req.user!.id) as any[];
  res.json({ tickets: rows });
});

storeRouter.post('/support', rateLimit(15 * 60 * 1000, 15), (req, res) => {
  const name = sanitizeText(req.body?.name, 80) || req.user?.name || '';
  const email = (sanitizeText(req.body?.email, 160) || req.user?.email || '').toLowerCase();
  const subject = sanitizeText(req.body?.subject, 140);
  const message = sanitizeText(req.body?.message, 1200);
  let orderId: number | null = req.body?.order_id ? Number(req.body.order_id) : null;

  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Valid name and email address are required.' });
    return;
  }
  if (!subject || !message) {
    res.status(400).json({ error: 'Subject and message are required.' });
    return;
  }

  if (orderId) {
    if (!req.user) {
      orderId = null;
    } else {
      const ownOrder = db
        .prepare('SELECT id FROM orders WHERE id = ? AND user_id = ?')
        .get(orderId, req.user.id);
      if (!ownOrder) {
        res.status(403).json({ error: 'Invalid order reference.' });
        return;
      }
    }
  }

  const info = db
    .prepare(
      `INSERT INTO support_tickets (user_id, order_id, name, email, subject, message, status)
       VALUES (?, ?, ?, ?, ?, ?, 'open')`
    )
    .run(req.user?.id || null, orderId, name, email, subject, message);

  res.status(201).json({ id: info.lastInsertRowid });
});
