import type Database from 'better-sqlite3';
import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { pathToFileURL } from 'url';
import { hashPassword } from './auth.ts';

function getNodeRequire(): NodeRequire {
  const anchor =
    typeof __filename === 'string' && __filename
      ? pathToFileURL(__filename).href
      : pathToFileURL(path.join(process.cwd(), 'package.json')).href;
  return createRequire(anchor);
}

const DEFAULT_ADMIN_PASSCODE_HASH =
  '43e31ba9d8cc87e1ae36d6f037fa7aa2:891f98ecac844f524b6e2656fe2c557e38cbb507eea9fd17ccec91c8f5c852e6fdbc9cbfe46935290cbf39c42d3d818e90bfb73cf72c9e893d17f298849a39d8';

function resolveWritableDataDir(): string {
  const preferred = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : process.env.VERCEL
      ? '/tmp/opay-data'
      : path.join(process.cwd(), 'data');

  try {
    if (!fs.existsSync(preferred)) {
      fs.mkdirSync(preferred, { recursive: true });
    }
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = '/tmp/opay-data';
    if (!fs.existsSync(fallback)) {
      fs.mkdirSync(fallback, { recursive: true });
    }
    return fallback;
  }
}

let dbInstance: Database.Database | null = null;
let schemaInitialized = false;

function createSqliteInstance(): Database.Database {
  const dbPath = path.join(resolveWritableDataDir(), 'opay.sqlite');
  const nodeRequire = getNodeRequire();

  try {
    const BetterSqlite3 = nodeRequire('better-sqlite3');
    const instance = new BetterSqlite3(dbPath) as Database.Database;
    instance.pragma('journal_mode = WAL');
    instance.pragma('busy_timeout = 5000');
    instance.pragma('foreign_keys = ON');
    return instance;
  } catch (err) {
    console.warn('better-sqlite3 unavailable, falling back to node:sqlite:', (err as any)?.message || err);
    const { DatabaseSync } = nodeRequire('node:sqlite');
    const native = new DatabaseSync(dbPath);
    native.exec('PRAGMA journal_mode = WAL');
    native.exec('PRAGMA busy_timeout = 5000');
    native.exec('PRAGMA foreign_keys = ON');
    const shim = {
      exec: (sql: string) => native.exec(sql),
      prepare: (sql: string) => {
        const stmt = native.prepare(sql);
        return {
          get: (...params: any[]) => stmt.get(...params),
          all: (...params: any[]) => stmt.all(...params),
          run: (...params: any[]) => {
            const res = stmt.run(...params);
            return {
              changes: Number(res.changes),
              lastInsertRowid:
                typeof res.lastInsertRowid === 'bigint'
                  ? Number(res.lastInsertRowid)
                  : res.lastInsertRowid,
            };
          },
        };
      },
      pragma: (statement: string) => native.exec(`PRAGMA ${statement}`),
      transaction: <T extends (...args: any[]) => any>(fn: T): T => {
        return ((...args: any[]) => {
          native.exec('BEGIN');
          try {
            const res = fn(...args);
            native.exec('COMMIT');
            return res;
          } catch (txErr) {
            native.exec('ROLLBACK');
            throw txErr;
          }
        }) as T;
      },
    };
    return shim as unknown as Database.Database;
  }
}

function getDbInstance(): Database.Database {
  if (!dbInstance) {
    dbInstance = createSqliteInstance();
  }
  return dbInstance;
}

export const db: Database.Database = new Proxy({} as Database.Database, {
  get(_target, prop) {
    const instance = getDbInstance() as any;
    const value = instance[prop];
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});

export function initializeDatabase(): void {
  if (schemaInitialized) {
    return;
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS revoked_tokens (
      token_hash TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      parent_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
      description TEXT NOT NULL DEFAULT '',
      icon_name TEXT NOT NULL DEFAULT 'Layers',
      image_url TEXT NOT NULL DEFAULT '',
      banner_url TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_visible INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      subcategory_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      image_url TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL,
      discount_price REAL,
      stock_status TEXT NOT NULL DEFAULT 'in_stock' CHECK(stock_status IN ('in_stock', 'low_stock', 'out_of_stock')),
      product_type TEXT NOT NULL DEFAULT 'game_topup' CHECK(product_type IN ('game_topup', 'subscription', 'digital_product')),
      delivery_method TEXT NOT NULL DEFAULT 'manual' CHECK(delivery_method IN ('manual', 'digital_code', 'api_future')),
      estimated_delivery TEXT NOT NULL DEFAULT '5-15 Minutes',
      buy_button_text TEXT NOT NULL DEFAULT '',
      instructions TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'draft', 'archived')),
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_bestseller INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      required_fields_json TEXT NOT NULL DEFAULT '[]',
      packages_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS banners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      cta_text TEXT NOT NULL DEFAULT 'Explore Store',
      cta_link TEXT NOT NULL DEFAULT '#catalog',
      image_url TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payment_methods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      account_number TEXT NOT NULL DEFAULT '',
      account_type TEXT NOT NULL DEFAULT '',
      instructions TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      package_id TEXT,
      quantity INTEGER NOT NULL DEFAULT 1,
      custom_inputs_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL DEFAULT '',
      subtotal REAL NOT NULL,
      discount_total REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      payment_method_code TEXT NOT NULL,
      payment_method_name TEXT NOT NULL,
      transaction_id TEXT NOT NULL DEFAULT '',
      sender_number TEXT NOT NULL DEFAULT '',
      payment_note TEXT NOT NULL DEFAULT '',
      payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid', 'pending_review', 'verified', 'rejected')),
      order_status TEXT NOT NULL DEFAULT 'Pending Payment' CHECK(order_status IN ('Pending Payment', 'Payment Review', 'Paid', 'Processing', 'Completed', 'Cancelled', 'Refunded')),
      delivery_info TEXT NOT NULL DEFAULT '',
      admin_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      product_name TEXT NOT NULL,
      package_label TEXT NOT NULL DEFAULT '',
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      custom_inputs_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'in_progress', 'resolved')),
      admin_reply TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL,
      is_approved INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const productCols = db.prepare(`PRAGMA table_info(products)`).all() as Array<{ name: string }>;
  if (!productCols.some((col) => col.name === 'buy_button_text')) {
    db.exec(`ALTER TABLE products ADD COLUMN buy_button_text TEXT NOT NULL DEFAULT ''`);
  }

  seedInitialData();

  // Ensure newer settings keys exist on existing databases
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('logo_url', '/src/assets/images/opay_logo.jpg')`
  ).run();
  db.prepare(
    `UPDATE site_settings SET value = '/src/assets/images/opay_logo.jpg' WHERE key = 'logo_url' AND value IN ('', '/src/assets/images/opay_official_logo.png')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('facebook_url', 'https://www.facebook.com/OPayDigitalStore')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('instagram_url', 'https://www.instagram.com/opaydigitalstore')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('how_to_order_video_url', '')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('currency_space', 'false')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('popup_enabled', 'false')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('popup_mode', 'image_and_text')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('popup_image_url', '')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('popup_text', '')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('popup_button_enabled', 'false')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('popup_button_text', 'Click Here')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('popup_button_url', '')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('meta_pixel_id', '')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('whatsapp_number', '+8801540376510')`
  ).run();
  db.prepare(
    `UPDATE site_settings SET value = '+8801540376510' WHERE key = 'whatsapp_number' AND value IN ('', '+8801700000000', '01540376510')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('support_email', 'opaydigitalstoresupport@gmail.com')`
  ).run();
  db.prepare(
    `UPDATE site_settings SET value = 'opaydigitalstoresupport@gmail.com' WHERE key = 'support_email' AND value IN ('', 'support@opaystore.example')`
  ).run();
  db.prepare(
    `UPDATE site_settings SET value = 'false' WHERE key = 'announcement_active' AND EXISTS (SELECT 1 FROM site_settings s2 WHERE s2.key = 'announcement_text' AND s2.value = 'bKash, Nagad & Rocket verified checkout · Average digital delivery 5–15 mins')`
  ).run();
  db.prepare(
    `UPDATE site_settings SET value = '' WHERE key = 'announcement_text' AND value = 'bKash, Nagad & Rocket verified checkout · Average digital delivery 5–15 mins'`
  ).run();

  const initialPasscodeHash = (process.env.ADMIN_PASSCODE || '').trim()
    ? hashPassword(process.env.ADMIN_PASSCODE!.trim())
    : DEFAULT_ADMIN_PASSCODE_HASH;
  db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value) VALUES ('admin_passcode_hash', ?)`
  ).run(initialPasscodeHash);

  schemaInitialized = true;
}

function seedInitialData(): void {
  const pmCount = db.prepare('SELECT COUNT(*) as count FROM payment_methods').get() as { count: number };
  if (pmCount.count === 0) {
    // Bangladesh Payment Methods
    const insertPM = db.prepare(`
      INSERT INTO payment_methods (code, name, account_number, account_type, instructions, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `);

    insertPM.run(
      'bkash',
      'bKash',
      '01711-000111',
      'Personal (Send Money)',
      '1. Open the bKash App and select "Send Money".\n2. Enter 01711-000111 and send the exact BDT order total.\n3. Copy the 10-character Transaction ID (TrxID) and submit it below for verification.',
      1
    );

    insertPM.run(
      'nagad',
      'Nagad',
      '01811-000222',
      'Personal (Send Money)',
      '1. Open the Nagad App and tap "Send Money".\n2. Send the exact order total to 01811-000222.\n3. Enter your Nagad TxnID and sender mobile number below.',
      2
    );

    insertPM.run(
      'rocket',
      'Rocket',
      '01911-000333-4',
      'DBBL Personal',
      '1. Dial *322# or open the Rocket App.\n2. Select Send Money to 01911-000333-4.\n3. Submit the resulting Transaction ID below.',
      3
    );

    insertPM.run(
      'bank_transfer',
      'Bank Transfer (NPSB / BEFTN)',
      'City Bank · A/C 1402938471001 · Gulshan Branch',
      'Commercial Bank Account',
      'Transfer the exact BDT total via NPSB or BEFTN to O-Pay Digital Commerce and paste your bank transfer reference number below.',
      4
    );

    insertPM.run(
      'manual',
      'Manual / Agent Payment',
      'Support Desk Verification',
      'Assisted Deposit',
      'If you paid via an authorized cash-in agent or custom arrangement, enter the agent transaction reference and your contact number below.',
      5
    );
  }

  const settingCount = db.prepare('SELECT COUNT(*) as count FROM site_settings').get() as { count: number };
  if (settingCount.count === 0) {
    // Default Site Settings
    const insertSetting = db.prepare('INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, ?)');
    insertSetting.run('store_name', 'O-Pay');
    insertSetting.run('logo_url', '/src/assets/images/opay_logo.jpg');
    insertSetting.run('whatsapp_number', '+8801540376510');
    insertSetting.run('facebook_url', 'https://www.facebook.com/OPayDigitalStore');
    insertSetting.run('instagram_url', 'https://www.instagram.com/opaydigitalstore');
    insertSetting.run('how_to_order_video_url', '');
    insertSetting.run('support_email', 'opaydigitalstoresupport@gmail.com');
    insertSetting.run('currency_symbol', '৳');
    insertSetting.run('currency_space', 'false');
    insertSetting.run('announcement_text', '');
    insertSetting.run('announcement_active', 'false');
    insertSetting.run('popup_enabled', 'false');
    insertSetting.run('popup_mode', 'image_and_text');
    insertSetting.run('popup_image_url', '');
    insertSetting.run('popup_text', '');
    insertSetting.run('popup_button_enabled', 'false');
    insertSetting.run('popup_button_text', 'Click Here');
    insertSetting.run('popup_button_url', '');
    insertSetting.run('meta_pixel_id', '');
    insertSetting.run(
      'homepage_sections_json',
      JSON.stringify([
        { key: 'popular_topups', label: 'Popular Game Top-ups', enabled: true },
        { key: 'premium_subscriptions', label: 'Premium Subscriptions', enabled: true },
        { key: 'best_sellers', label: 'Best-Selling Products', enabled: true },
        { key: 'special_offers', label: 'Special Offers & Discounts', enabled: true },
        { key: 'recently_added', label: 'Recently Added Products', enabled: true }
      ])
    );
  }
}
