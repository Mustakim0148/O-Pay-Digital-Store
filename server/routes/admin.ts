import { Router } from 'express';
import crypto from 'crypto';
import multer from 'multer';
import { db } from '../db.ts';
import { hashPassword } from '../auth.ts';
import { isValidSafeUrl, requireAdmin, requireAuth, sanitizeText, slugify } from '../middleware.ts';
import { storageProvider } from '../storage.ts';
import { buildCategoryTree, getSiteSettings, mapProductRow } from './store.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

// Overview Stats
adminRouter.get('/overview', (_req, res) => {
  const revenueRow = db
    .prepare(
      `SELECT COALESCE(SUM(total_amount), 0) as total
       FROM orders
       WHERE order_status IN ('Paid', 'Processing', 'Completed')`
    )
    .get() as { total: number };

  const pendingReviews = db
    .prepare(`SELECT COUNT(*) as count FROM orders WHERE payment_status = 'pending_review'`)
    .get() as { count: number };

  const totalOrders = db.prepare('SELECT COUNT(*) as count FROM orders').get() as { count: number };
  const totalCustomers = db.prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'customer'`).get() as { count: number };
  const openTickets = db.prepare(`SELECT COUNT(*) as count FROM support_tickets WHERE status != 'resolved'`).get() as { count: number };
  const activeProducts = db.prepare(`SELECT COUNT(*) as count FROM products WHERE status = 'active'`).get() as { count: number };

  res.json({
    revenue: Number(revenueRow.total),
    pendingReviews: pendingReviews.count,
    totalOrders: totalOrders.count,
    totalCustomers: totalCustomers.count,
    openTickets: openTickets.count,
    activeProducts: activeProducts.count,
  });
});

// Local Upload Endpoint
adminRouter.post('/upload', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No image file provided.' });
      return;
    }
    const stored = await storageProvider.saveFile(req.file.buffer, req.file.originalname, req.file.mimetype);
    res.status(201).json({ url: stored.url, filename: stored.filename });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Image upload failed.' });
  }
});

// Categories & Subcategories Management
adminRouter.get('/categories', (_req, res) => {
  res.json({ categories: buildCategoryTree(false) });
});

adminRouter.post('/categories', (req, res) => {
  const name = sanitizeText(req.body?.name, 80);
  const parentId = req.body?.parent_id ? Number(req.body.parent_id) : null;
  const description = sanitizeText(req.body?.description, 300);
  const iconName = sanitizeText(req.body?.icon_name, 40) || 'Layers';
  const imageUrl = sanitizeText(req.body?.image_url, 300);
  const bannerUrl = sanitizeText(req.body?.banner_url, 300);
  const isVisible = req.body?.is_visible !== false ? 1 : 0;

  if (!name) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  if (!isValidSafeUrl(imageUrl) || !isValidSafeUrl(bannerUrl)) {
    res.status(400).json({ error: 'Invalid image or banner URL.' });
    return;
  }

  let slug = slugify(name);
  const dup = db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug);
  if (dup) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }

  const maxOrderRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) as maxOrder FROM categories WHERE parent_id IS ?')
    .get(parentId) as { maxOrder: number };

  const info = db
    .prepare(
      `INSERT INTO categories (name, slug, parent_id, description, icon_name, image_url, banner_url, sort_order, is_visible)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(name, slug, parentId, description, iconName, imageUrl, bannerUrl, maxOrderRow.maxOrder + 1, isVisible);

  res.status(201).json({ id: info.lastInsertRowid });
});

adminRouter.patch('/categories/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }

  const name = req.body?.name !== undefined ? sanitizeText(req.body.name, 80) : existing.name;
  const parentId =
    req.body?.parent_id !== undefined
      ? req.body.parent_id === null || req.body.parent_id === ''
        ? null
        : Number(req.body.parent_id)
      : existing.parent_id;
  if (parentId === id) {
    res.status(400).json({ error: 'A category cannot be its own parent.' });
    return;
  }

  const description = req.body?.description !== undefined ? sanitizeText(req.body.description, 300) : existing.description;
  const iconName = req.body?.icon_name !== undefined ? sanitizeText(req.body.icon_name, 40) : existing.icon_name;
  const imageUrl = req.body?.image_url !== undefined ? sanitizeText(req.body.image_url, 300) : existing.image_url;
  const bannerUrl = req.body?.banner_url !== undefined ? sanitizeText(req.body.banner_url, 300) : existing.banner_url;
  const isVisible = req.body?.is_visible !== undefined ? (req.body.is_visible ? 1 : 0) : existing.is_visible;

  if (!isValidSafeUrl(imageUrl) || !isValidSafeUrl(bannerUrl)) {
    res.status(400).json({ error: 'Invalid image or banner URL.' });
    return;
  }

  db.prepare(
    `UPDATE categories
     SET name = ?, parent_id = ?, description = ?, icon_name = ?, image_url = ?, banner_url = ?, is_visible = ?
     WHERE id = ?`
  ).run(name, parentId, description, iconName, imageUrl, bannerUrl, isVisible, id);

  res.json({ ok: true });
});

adminRouter.delete('/categories/:id', (req, res) => {
  const id = Number(req.params.id);
  const productRef = db
    .prepare('SELECT COUNT(*) as count FROM products WHERE category_id = ?')
    .get(id) as { count: number };

  if (productRef.count > 0) {
    res.status(400).json({
      error: 'Cannot delete a category that still contains products. Reassign or delete its products first.',
    });
    return;
  }

  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ ok: true });
});

adminRouter.post('/categories/reorder', (req, res) => {
  const orderedIds: number[] | undefined = Array.isArray(req.body?.orderedIds)
    ? req.body.orderedIds.map(Number)
    : undefined;
  const direction = req.body?.direction as 'top_to_bottom' | 'bottom_to_top' | undefined;
  const parentId = req.body?.parent_id !== undefined && req.body.parent_id !== null ? Number(req.body.parent_id) : null;

  const tx = db.transaction(() => {
    if (orderedIds && orderedIds.length > 0) {
      const stmt = db.prepare('UPDATE categories SET sort_order = ? WHERE id = ?');
      orderedIds.forEach((catId, index) => {
        stmt.run(index + 1, catId);
      });
      return;
    }

    if (direction === 'top_to_bottom' || direction === 'bottom_to_top') {
      const rows = db
        .prepare('SELECT id FROM categories WHERE parent_id IS ? ORDER BY sort_order ASC, id ASC')
        .all(parentId) as { id: number }[];
      const ordered = direction === 'bottom_to_top' ? [...rows].reverse() : rows;
      const stmt = db.prepare('UPDATE categories SET sort_order = ? WHERE id = ?');
      ordered.forEach((row, idx) => stmt.run(idx + 1, row.id));
    }
  });

  tx();
  res.json({ categories: buildCategoryTree(false) });
});

// Products CRUD & Reordering
adminRouter.get('/products', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, c.name as category_name, sc.name as subcategory_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN categories sc ON sc.id = p.subcategory_id
       ORDER BY p.category_id ASC, p.sort_order ASC, p.id DESC`
    )
    .all() as any[];
  res.json({ products: rows.map(mapProductRow) });
});

adminRouter.post('/products', (req, res) => {
  const name = sanitizeText(req.body?.name, 140);
  const description = sanitizeText(req.body?.description, 2000);
  const categoryId = Number(req.body?.category_id);
  const subcategoryId = req.body?.subcategory_id ? Number(req.body.subcategory_id) : null;
  const imageUrl = sanitizeText(req.body?.image_url, 300);
  const price = Math.max(0, Number(req.body?.price) || 0);
  const discountPrice =
    req.body?.discount_price !== null && req.body?.discount_price !== '' && req.body?.discount_price !== undefined
      ? Math.max(0, Number(req.body.discount_price))
      : null;
  const stockStatus = ['in_stock', 'low_stock', 'out_of_stock'].includes(req.body?.stock_status)
    ? req.body.stock_status
    : 'in_stock';
  const productType = ['game_topup', 'subscription', 'digital_product'].includes(req.body?.product_type)
    ? req.body.product_type
    : 'game_topup';
  const deliveryMethod = ['manual', 'digital_code', 'api_future'].includes(req.body?.delivery_method)
    ? req.body.delivery_method
    : 'manual';
  const estimatedDelivery = sanitizeText(req.body?.estimated_delivery, 80) || '5-15 Minutes';
  const buyButtonText = sanitizeText(req.body?.buy_button_text, 60);
  const instructions = sanitizeText(req.body?.instructions, 1000);
  const status = ['active', 'draft', 'archived'].includes(req.body?.status) ? req.body.status : 'active';
  const isFeatured = req.body?.is_featured ? 1 : 0;
  const isBestseller = req.body?.is_bestseller ? 1 : 0;
  const requiredFields = Array.isArray(req.body?.required_fields) ? req.body.required_fields : [];
  const packages = Array.isArray(req.body?.packages) ? req.body.packages : [];

  if (!name || !categoryId) {
    res.status(400).json({ error: 'Product name and category are required.' });
    return;
  }
  if (!isValidSafeUrl(imageUrl)) {
    res.status(400).json({ error: 'Invalid product image URL.' });
    return;
  }

  let slug = slugify(name);
  const dup = db.prepare('SELECT id FROM products WHERE slug = ?').get(slug);
  if (dup) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }

  const maxOrder = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM products WHERE category_id = ?')
    .get(categoryId) as { m: number };

  const info = db
    .prepare(
      `INSERT INTO products (
        name, slug, description, category_id, subcategory_id, image_url,
        price, discount_price, stock_status, product_type, delivery_method,
        estimated_delivery, buy_button_text, instructions, status, is_featured, is_bestseller,
        sort_order, required_fields_json, packages_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      name,
      slug,
      description,
      categoryId,
      subcategoryId,
      imageUrl,
      price,
      discountPrice,
      stockStatus,
      productType,
      deliveryMethod,
      estimatedDelivery,
      buyButtonText,
      instructions,
      status,
      isFeatured,
      isBestseller,
      maxOrder.m + 1,
      JSON.stringify(requiredFields),
      JSON.stringify(packages)
    );

  res.status(201).json({ id: info.lastInsertRowid });
});

adminRouter.patch('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const name = req.body?.name !== undefined ? sanitizeText(req.body.name, 140) : existing.name;
  const description = req.body?.description !== undefined ? sanitizeText(req.body.description, 2000) : existing.description;
  const categoryId = req.body?.category_id !== undefined ? Number(req.body.category_id) : existing.category_id;
  const subcategoryId =
    req.body?.subcategory_id !== undefined
      ? req.body.subcategory_id
        ? Number(req.body.subcategory_id)
        : null
      : existing.subcategory_id;
  const imageUrl = req.body?.image_url !== undefined ? sanitizeText(req.body.image_url, 300) : existing.image_url;
  const price = req.body?.price !== undefined ? Math.max(0, Number(req.body.price) || 0) : existing.price;
  const discountPrice =
    req.body?.discount_price !== undefined
      ? req.body.discount_price !== null && req.body.discount_price !== ''
        ? Math.max(0, Number(req.body.discount_price))
        : null
      : existing.discount_price;
  const stockStatus = ['in_stock', 'low_stock', 'out_of_stock'].includes(req.body?.stock_status)
    ? req.body.stock_status
    : existing.stock_status;
  const productType = ['game_topup', 'subscription', 'digital_product'].includes(req.body?.product_type)
    ? req.body.product_type
    : existing.product_type;
  const deliveryMethod = ['manual', 'digital_code', 'api_future'].includes(req.body?.delivery_method)
    ? req.body.delivery_method
    : existing.delivery_method;
  const estimatedDelivery =
    req.body?.estimated_delivery !== undefined
      ? sanitizeText(req.body.estimated_delivery, 80)
      : existing.estimated_delivery;
  const buyButtonText =
    req.body?.buy_button_text !== undefined
      ? sanitizeText(req.body.buy_button_text, 60)
      : (existing.buy_button_text || '');
  const instructions =
    req.body?.instructions !== undefined ? sanitizeText(req.body.instructions, 1000) : existing.instructions;
  const status = ['active', 'draft', 'archived'].includes(req.body?.status) ? req.body.status : existing.status;
  const isFeatured = req.body?.is_featured !== undefined ? (req.body.is_featured ? 1 : 0) : existing.is_featured;
  const isBestseller = req.body?.is_bestseller !== undefined ? (req.body.is_bestseller ? 1 : 0) : existing.is_bestseller;
  const requiredFieldsJson = Array.isArray(req.body?.required_fields)
    ? JSON.stringify(req.body.required_fields)
    : existing.required_fields_json;
  const packagesJson = Array.isArray(req.body?.packages)
    ? JSON.stringify(req.body.packages)
    : existing.packages_json;

  if (!isValidSafeUrl(imageUrl)) {
    res.status(400).json({ error: 'Invalid product image URL.' });
    return;
  }

  db.prepare(
    `UPDATE products
     SET name = ?, description = ?, category_id = ?, subcategory_id = ?, image_url = ?,
         price = ?, discount_price = ?, stock_status = ?, product_type = ?, delivery_method = ?,
         estimated_delivery = ?, buy_button_text = ?, instructions = ?, status = ?, is_featured = ?, is_bestseller = ?,
         required_fields_json = ?, packages_json = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    name,
    description,
    categoryId,
    subcategoryId,
    imageUrl,
    price,
    discountPrice,
    stockStatus,
    productType,
    deliveryMethod,
    estimatedDelivery,
    buyButtonText,
    instructions,
    status,
    isFeatured,
    isBestseller,
    requiredFieldsJson,
    packagesJson,
    id
  );

  res.json({ ok: true });
});

adminRouter.delete('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const orderRef = db.prepare('SELECT COUNT(*) as count FROM order_items WHERE product_id = ?').get(id) as { count: number };
  if (orderRef.count > 0) {
    db.prepare(`UPDATE products SET status = 'archived', updated_at = datetime('now') WHERE id = ?`).run(id);
    res.json({ ok: true, archived: true });
    return;
  }
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  res.json({ ok: true });
});

adminRouter.post('/products/reorder', (req, res) => {
  const orderedIds: number[] = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds.map(Number) : [];
  const tx = db.transaction(() => {
    const stmt = db.prepare('UPDATE products SET sort_order = ? WHERE id = ?');
    orderedIds.forEach((id, idx) => stmt.run(idx + 1, id));
  });
  tx();
  res.json({ ok: true });
});

// Banners CRUD & Reordering
adminRouter.get('/banners', (_req, res) => {
  const rows = db.prepare('SELECT * FROM banners ORDER BY sort_order ASC, id ASC').all() as any[];
  res.json({
    banners: rows.map((b) => ({
      ...b,
      is_active: b.is_active === 1,
    })),
  });
});

adminRouter.post('/banners', (req, res) => {
  const title = sanitizeText(req.body?.title, 140) || 'Banner';
  const subtitle = '';
  const ctaText = '';
  const ctaLink = '#catalog';
  const imageUrl = sanitizeText(req.body?.image_url, 300);
  const isActive = req.body?.is_active !== false ? 1 : 0;

  if (!imageUrl || !isValidSafeUrl(imageUrl)) {
    res.status(400).json({ error: 'Please provide a valid banner photo URL or upload an image.' });
    return;
  }

  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM banners').get() as { m: number };
  const info = db
    .prepare(
      `INSERT INTO banners (title, subtitle, cta_text, cta_link, image_url, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(title, subtitle, ctaText, ctaLink, imageUrl, maxOrder.m + 1, isActive);

  res.status(201).json({ id: info.lastInsertRowid });
});

adminRouter.patch('/banners/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM banners WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Banner not found.' });
    return;
  }

  const title = req.body?.title !== undefined ? (sanitizeText(req.body.title, 140) || 'Banner') : existing.title;
  const subtitle = '';
  const ctaText = '';
  const ctaLink = '#catalog';
  const imageUrl = req.body?.image_url !== undefined ? sanitizeText(req.body.image_url, 300) : existing.image_url;
  const isActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

  if (!imageUrl || !isValidSafeUrl(imageUrl)) {
    res.status(400).json({ error: 'Invalid banner photo URL.' });
    return;
  }

  db.prepare(
    `UPDATE banners SET title = ?, subtitle = ?, cta_text = ?, cta_link = ?, image_url = ?, is_active = ? WHERE id = ?`
  ).run(title, subtitle, ctaText, ctaLink, imageUrl, isActive, id);

  res.json({ ok: true });
});

adminRouter.delete('/banners/:id', (req, res) => {
  db.prepare('DELETE FROM banners WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.post('/banners/reorder', (req, res) => {
  const orderedIds: number[] = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds.map(Number) : [];
  const tx = db.transaction(() => {
    const stmt = db.prepare('UPDATE banners SET sort_order = ? WHERE id = ?');
    orderedIds.forEach((id, idx) => stmt.run(idx + 1, id));
  });
  tx();
  res.json({ ok: true });
});

// Payment Methods Management
adminRouter.get('/payment-methods', (_req, res) => {
  const rows = db.prepare('SELECT * FROM payment_methods ORDER BY sort_order ASC, id ASC').all() as any[];
  res.json({
    paymentMethods: rows.map((pm) => ({ ...pm, is_active: pm.is_active === 1 })),
  });
});

adminRouter.patch('/payment-methods/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Payment method not found.' });
    return;
  }

  const name = req.body?.name !== undefined ? sanitizeText(req.body.name, 80) : existing.name;
  const accountNumber =
    req.body?.account_number !== undefined ? sanitizeText(req.body.account_number, 160) : existing.account_number;
  const accountType =
    req.body?.account_type !== undefined ? sanitizeText(req.body.account_type, 80) : existing.account_type;
  const instructions =
    req.body?.instructions !== undefined ? sanitizeText(req.body.instructions, 1000) : existing.instructions;
  const isActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

  db.prepare(
    `UPDATE payment_methods SET name = ?, account_number = ?, account_type = ?, instructions = ?, is_active = ? WHERE id = ?`
  ).run(name, accountNumber, accountType, instructions, isActive, id);

  res.json({ ok: true });
});

// Orders & Manual Payment Verification
adminRouter.get('/orders', (req, res) => {
  const status = sanitizeText(req.query.status, 40);
  let sql = 'SELECT * FROM orders';
  const params: any[] = [];
  if (status && status !== 'All') {
    sql += ' WHERE order_status = ?';
    params.push(status);
  }
  sql += ' ORDER BY id DESC';

  const orderRows = db.prepare(sql).all(...params) as any[];
  const itemStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC');

  const orders = orderRows.map((o) => {
    const items = (itemStmt.all(o.id) as any[]).map((it) => {
      let customInputs = {};
      try {
        customInputs = JSON.parse(it.custom_inputs_json || '{}');
      } catch {
        customInputs = {};
      }
      return {
        ...it,
        unit_price: Number(it.unit_price),
        custom_inputs: customInputs,
      };
    });
    return {
      ...o,
      subtotal: Number(o.subtotal),
      discount_total: Number(o.discount_total),
      total_amount: Number(o.total_amount),
      items,
    };
  });

  res.json({ orders });
});

adminRouter.patch('/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const allowedPaymentStatuses = ['unpaid', 'pending_review', 'verified', 'rejected'];
  const allowedOrderStatuses = [
    'Pending Payment',
    'Payment Review',
    'Paid',
    'Processing',
    'Completed',
    'Cancelled',
    'Refunded',
  ];

  const paymentStatus = allowedPaymentStatuses.includes(req.body?.payment_status)
    ? req.body.payment_status
    : existing.payment_status;
  const orderStatus = allowedOrderStatuses.includes(req.body?.order_status)
    ? req.body.order_status
    : existing.order_status;
  const deliveryInfo =
    req.body?.delivery_info !== undefined ? sanitizeText(req.body.delivery_info, 1500) : existing.delivery_info;
  const adminNotes =
    req.body?.admin_notes !== undefined ? sanitizeText(req.body.admin_notes, 600) : existing.admin_notes;

  db.prepare(
    `UPDATE orders
     SET payment_status = ?, order_status = ?, delivery_info = ?, admin_notes = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(paymentStatus, orderStatus, deliveryInfo, adminNotes, id);

  if (
    orderStatus !== existing.order_status ||
    paymentStatus !== existing.payment_status ||
    (deliveryInfo && deliveryInfo !== existing.delivery_info)
  ) {
    let notifTitle = `Order ${existing.order_number} Updated`;
    let notifMessage = `Status is now ${orderStatus} (Payment: ${paymentStatus}).`;
    if (orderStatus === 'Completed' && deliveryInfo) {
      notifTitle = `Order ${existing.order_number} Completed`;
      notifMessage = 'Your digital delivery details are now available inside your Order Details.';
    } else if (paymentStatus === 'rejected') {
      notifTitle = `Payment Rejected for ${existing.order_number}`;
      notifMessage = adminNotes || 'Please check your Transaction ID and resubmit payment details.';
    }

    db.prepare(
      `INSERT INTO notifications (user_id, order_id, title, message) VALUES (?, ?, ?, ?)`
    ).run(existing.user_id, id, notifTitle, notifMessage);
  }

  res.json({ ok: true });
});

// Customer Accounts & One-Time Password Reset Code Generator
adminRouter.get('/customers', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.is_active, u.created_at,
              (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) as order_count,
              (SELECT COALESCE(SUM(total_amount), 0) FROM orders o WHERE o.user_id = u.id AND o.order_status IN ('Paid', 'Processing', 'Completed')) as total_spent
       FROM users u
       ORDER BY u.id DESC`
    )
    .all() as any[];

  res.json({
    customers: rows.map((r) => ({
      ...r,
      is_active: r.is_active === 1,
      total_spent: Number(r.total_spent),
    })),
  });
});

adminRouter.patch('/customers/:id', (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user!.id) {
    res.status(400).json({ error: 'You cannot deactivate your own active admin session.' });
    return;
  }
  const isActive = req.body?.is_active ? 1 : 0;
  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(isActive, id);
  if (!isActive) {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  }
  res.json({ ok: true });
});

// Support Tickets & Reviews Moderation
adminRouter.get('/support', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT st.*, o.order_number
       FROM support_tickets st
       LEFT JOIN orders o ON o.id = st.order_id
       ORDER BY st.id DESC`
    )
    .all() as any[];
  res.json({ tickets: rows });
});

adminRouter.patch('/support/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }

  const status = ['open', 'in_progress', 'resolved'].includes(req.body?.status)
    ? req.body.status
    : existing.status;
  const adminReply =
    req.body?.admin_reply !== undefined ? sanitizeText(req.body.admin_reply, 1200) : existing.admin_reply;

  db.prepare(
    `UPDATE support_tickets SET status = ?, admin_reply = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(status, adminReply, id);

  if (existing.user_id && adminReply && adminReply !== existing.admin_reply) {
    db.prepare(
      `INSERT INTO notifications (user_id, order_id, title, message)
       VALUES (?, ?, ?, ?)`
    ).run(existing.user_id, existing.order_id || null, `Support Reply: ${existing.subject}`, adminReply);
  }

  res.json({ ok: true });
});

adminRouter.get('/reviews', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT r.*, p.name as product_name
       FROM reviews r
       LEFT JOIN products p ON p.id = r.product_id
       ORDER BY r.id DESC`
    )
    .all() as any[];
  res.json({
    reviews: rows.map((r) => ({ ...r, is_approved: r.is_approved === 1 })),
  });
});

adminRouter.patch('/reviews/:id', (req, res) => {
  const id = Number(req.params.id);
  const isApproved = req.body?.is_approved ? 1 : 0;
  db.prepare('UPDATE reviews SET is_approved = ? WHERE id = ?').run(isApproved, id);
  res.json({ ok: true });
});

adminRouter.delete('/reviews/:id', (req, res) => {
  db.prepare('DELETE FROM reviews WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// Site Settings
adminRouter.get('/settings', (_req, res) => {
  res.json({ settings: getSiteSettings() });
});

adminRouter.put('/settings', (req, res) => {
  const upsert = db.prepare(
    `INSERT INTO site_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  );

  if (req.body?.logo_url !== undefined) {
    const cleanLogo = sanitizeText(req.body.logo_url, 300);
    if (!isValidSafeUrl(cleanLogo)) {
      res.status(400).json({ error: 'Invalid logo URL.' });
      return;
    }
  }
  if (req.body?.facebook_url !== undefined) {
    const cleanFb = sanitizeText(req.body.facebook_url, 300);
    if (cleanFb && !isValidSafeUrl(cleanFb)) {
      res.status(400).json({ error: 'Invalid Facebook page URL.' });
      return;
    }
  }
  if (req.body?.instagram_url !== undefined) {
    const cleanIg = sanitizeText(req.body.instagram_url, 300);
    if (cleanIg && !isValidSafeUrl(cleanIg)) {
      res.status(400).json({ error: 'Invalid Instagram URL.' });
      return;
    }
  }
  if (req.body?.how_to_order_video_url !== undefined) {
    const cleanVideoUrl = sanitizeText(req.body.how_to_order_video_url, 500);
    if (cleanVideoUrl && !isValidSafeUrl(cleanVideoUrl)) {
      res.status(400).json({ error: 'Invalid How to Order video URL.' });
      return;
    }
  }
  if (req.body?.popup_image_url !== undefined) {
    const cleanPopupImg = sanitizeText(req.body.popup_image_url, 2048);
    if (cleanPopupImg && !isValidSafeUrl(cleanPopupImg)) {
      res.status(400).json({ error: 'Invalid popup image URL.' });
      return;
    }
  }
  if (req.body?.popup_button_url !== undefined) {
    const cleanPopupBtnUrl = sanitizeText(req.body.popup_button_url, 500);
    if (cleanPopupBtnUrl && !isValidSafeUrl(cleanPopupBtnUrl)) {
      res.status(400).json({ error: 'Invalid popup button URL.' });
      return;
    }
  }
  if (req.body?.meta_pixel_id !== undefined) {
    const rawPixel = String(req.body.meta_pixel_id || '').trim();
    if (rawPixel && !/^\d{5,25}$/.test(rawPixel.replace(/\D+/g, ''))) {
      res.status(400).json({ error: 'Meta Pixel ID must contain 5 to 25 digits only.' });
      return;
    }
  }

  const tx = db.transaction(() => {
    if (req.body?.store_name !== undefined) {
      upsert.run('store_name', sanitizeText(req.body.store_name, 60) || 'O-Pay');
    }
    if (req.body?.logo_url !== undefined) {
      upsert.run('logo_url', sanitizeText(req.body.logo_url, 300));
    }
    if (req.body?.whatsapp_number !== undefined) {
      upsert.run('whatsapp_number', sanitizeText(req.body.whatsapp_number, 30));
    }
    if (req.body?.facebook_url !== undefined) {
      upsert.run(
        'facebook_url',
        sanitizeText(req.body.facebook_url, 300) || 'https://www.facebook.com/OPayDigitalStore'
      );
    }
    if (req.body?.instagram_url !== undefined) {
      upsert.run('instagram_url', sanitizeText(req.body.instagram_url, 300));
    }
    if (req.body?.how_to_order_video_url !== undefined) {
      upsert.run('how_to_order_video_url', sanitizeText(req.body.how_to_order_video_url, 500));
    }
    if (req.body?.support_email !== undefined) {
      upsert.run('support_email', sanitizeText(req.body.support_email, 120));
    }
    if (req.body?.currency_symbol !== undefined) {
      upsert.run('currency_symbol', sanitizeText(req.body.currency_symbol, 10) || '৳');
    }
    if (req.body?.currency_space !== undefined) {
      upsert.run('currency_space', req.body.currency_space ? 'true' : 'false');
    }
    if (req.body?.announcement_text !== undefined) {
      upsert.run('announcement_text', sanitizeText(req.body.announcement_text, 240));
    }
    if (req.body?.announcement_active !== undefined) {
      upsert.run('announcement_active', req.body.announcement_active ? 'true' : 'false');
    }
    if (req.body?.popup_enabled !== undefined) {
      upsert.run('popup_enabled', req.body.popup_enabled ? 'true' : 'false');
    }
    if (
      req.body?.popup_mode === 'image_only' ||
      req.body?.popup_mode === 'image_and_text' ||
      req.body?.popup_mode === 'text_only'
    ) {
      upsert.run('popup_mode', req.body.popup_mode);
    }
    if (req.body?.popup_image_url !== undefined) {
      upsert.run('popup_image_url', sanitizeText(req.body.popup_image_url, 2048));
    }
    if (req.body?.popup_text !== undefined) {
      upsert.run('popup_text', sanitizeText(req.body.popup_text, 1000));
    }
    if (req.body?.popup_button_enabled !== undefined) {
      upsert.run('popup_button_enabled', req.body.popup_button_enabled ? 'true' : 'false');
    }
    if (req.body?.popup_button_text !== undefined) {
      upsert.run('popup_button_text', sanitizeText(req.body.popup_button_text, 80));
    }
    if (req.body?.popup_button_url !== undefined) {
      upsert.run('popup_button_url', sanitizeText(req.body.popup_button_url, 500));
    }
    if (req.body?.meta_pixel_id !== undefined) {
      const digits = String(req.body.meta_pixel_id || '').replace(/\D+/g, '').slice(0, 25);
      upsert.run('meta_pixel_id', /^\d{5,25}$/.test(digits) ? digits : '');
    }
    if (Array.isArray(req.body?.homepage_sections)) {
      upsert.run('homepage_sections_json', JSON.stringify(req.body.homepage_sections));
    }
  });

  tx();
  res.json({ settings: getSiteSettings() });
});

adminRouter.post('/change-passcode', (req, res) => {
  const newPasscode = typeof req.body?.newPasscode === 'string' ? req.body.newPasscode.trim() : '';
  if (newPasscode.length < 4 || newPasscode.length > 128) {
    res.status(400).json({ error: 'Password must be between 4 and 128 characters.' });
    return;
  }

  const nextHash = hashPassword(newPasscode);
  db.prepare(
    `INSERT INTO site_settings (key, value) VALUES ('admin_passcode_hash', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(nextHash);

  res.json({ ok: true });
});
