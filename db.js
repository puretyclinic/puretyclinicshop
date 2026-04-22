// ─── Purety Standalone Database ──────────────────────────────
const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'purety.db');
const db = new Database(DB_PATH);

// WAL mode for better concurrent reads
db.pragma('journal_mode = WAL');
db.pragma('busy_timeout = 5000');

// ─── Settings table (API keys, config) ──────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at TEXT DEFAULT (datetime('now'))
  );
`);

// ─── Purety Updates (project progress tracking) ─────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS purety_updates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    image_url TEXT,
    staging_link TEXT,
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending','approved','changes_requested')),
    birch_feedback TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

// ─── Products ───────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS purety_products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    price REAL,
    category TEXT,
    image_urls TEXT,
    stock_status TEXT DEFAULT 'in_stock' CHECK(stock_status IN ('in_stock','low_stock','out_of_stock')),
    analytes TEXT,
    proprietary INTEGER DEFAULT 0,
    source_url TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS purety_customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    email TEXT UNIQUE,
    phone TEXT,
    source TEXT,
    first_purchase TEXT,
    total_spent REAL DEFAULT 0,
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS purety_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER,
    product_id INTEGER,
    quantity INTEGER DEFAULT 1,
    total REAL,
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending','paid','shipped','delivered','refunded')),
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (customer_id) REFERENCES purety_customers(id),
    FOREIGN KEY (product_id) REFERENCES purety_products(id)
  );

  CREATE TABLE IF NOT EXISTS purety_inventory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER UNIQUE,
    current_stock INTEGER DEFAULT 0,
    reorder_threshold INTEGER DEFAULT 10,
    manufacturer_lead_days INTEGER DEFAULT 14,
    last_restock TEXT,
    notes TEXT,
    FOREIGN KEY (product_id) REFERENCES purety_products(id)
  );

  CREATE INDEX IF NOT EXISTS idx_purety_products_category ON purety_products(category);
  CREATE INDEX IF NOT EXISTS idx_purety_customers_email ON purety_customers(email);
  CREATE INDEX IF NOT EXISTS idx_purety_orders_customer ON purety_orders(customer_id);
  CREATE INDEX IF NOT EXISTS idx_purety_orders_product ON purety_orders(product_id);
  CREATE INDEX IF NOT EXISTS idx_purety_inventory_product ON purety_inventory(product_id);
`);

// ─── Contact Form ───────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS purety_contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    email TEXT NOT NULL,
    subject TEXT,
    message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// ─── FMT Consultation Requests ──────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS purety_fmt_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    condition TEXT,
    message TEXT,
    followup_sent INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// ─── Newsletter Subscribers ─────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS purety_subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    name TEXT,
    source TEXT DEFAULT 'footer',
    welcome_email_stage INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// ─── Product Reviews ─────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS purety_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
    comment TEXT,
    verified INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES purety_products(id)
  );
  CREATE INDEX IF NOT EXISTS idx_purety_reviews_product ON purety_reviews(product_id);
`);

// Add status column for moderation (idempotent migration)
try {
  const cols = db.prepare("PRAGMA table_info(purety_reviews)").all().map(c => c.name);
  if (!cols.includes('status')) {
    db.exec("ALTER TABLE purety_reviews ADD COLUMN status TEXT DEFAULT 'approved'");
    db.exec("UPDATE purety_reviews SET status = 'approved' WHERE status IS NULL");
  }
  if (!cols.includes('title')) {
    db.exec("ALTER TABLE purety_reviews ADD COLUMN title TEXT");
  }
} catch (e) { console.warn('[purety-db] reviews migration:', e.message); }

// ─── Page Views (analytics) ──────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS purety_pageviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    page TEXT NOT NULL,
    referrer TEXT,
    ua TEXT,
    ip TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_purety_pageviews_page ON purety_pageviews(page);
  CREATE INDEX IF NOT EXISTS idx_purety_pageviews_date ON purety_pageviews(created_at);
`);

// ─── Ad Drafts (Google Ads RSA format) ──────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS purety_ad_drafts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_name TEXT NOT NULL,
    ad_group TEXT NOT NULL,
    ad_type TEXT DEFAULT 'RESPONSIVE_SEARCH_AD',
    headlines TEXT NOT NULL,
    descriptions TEXT NOT NULL,
    final_url TEXT NOT NULL,
    path1 TEXT,
    path2 TEXT,
    sitelinks TEXT,
    callouts TEXT,
    keywords TEXT,
    match_type TEXT DEFAULT 'PHRASE',
    bid_strategy TEXT DEFAULT 'MAXIMIZE_CONVERSIONS',
    daily_budget REAL,
    target_locations TEXT,
    status TEXT DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','REVIEW','APPROVED','LIVE','PAUSED')),
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// ─── Chat Sessions ───────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS purety_chat_sessions (
    id TEXT PRIMARY KEY,
    messages TEXT DEFAULT '[]',
    page TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS purety_product_sections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    section_title TEXT NOT NULL,
    section_content TEXT,
    sort_order INTEGER DEFAULT 0,
    FOREIGN KEY (product_id) REFERENCES purety_products(id),
    UNIQUE(product_id, section_title)
  );
  CREATE INDEX IF NOT EXISTS idx_purety_product_sections_pid ON purety_product_sections(product_id);
`);

// ─── Migrations: add slug column + blog_posts table ─────────
try {
  const cols = db.prepare("PRAGMA table_info(purety_products)").all();
  if (!cols.some(c => c.name === 'slug')) {
    db.exec("ALTER TABLE purety_products ADD COLUMN slug TEXT");
    console.log('[purety-db] added slug column to purety_products');
  }
  if (!cols.some(c => c.name === 'meta_title')) {
    db.exec("ALTER TABLE purety_products ADD COLUMN meta_title TEXT");
    console.log('[purety-db] added meta_title column to purety_products');
  }
  if (!cols.some(c => c.name === 'meta_description')) {
    db.exec("ALTER TABLE purety_products ADD COLUMN meta_description TEXT");
    console.log('[purety-db] added meta_description column to purety_products');
  }
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_purety_products_slug_unique ON purety_products(slug) WHERE slug IS NOT NULL AND slug != ''");
} catch (e) { console.error('[purety-db] slug migration failed:', e.message); }

// ─── Blog Posts ─────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS purety_blog_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    excerpt TEXT,
    body TEXT,
    hero_image TEXT,
    author TEXT DEFAULT 'Dr. Dena & Jonathan Birch',
    status TEXT DEFAULT 'published' CHECK(status IN ('draft','published')),
    published_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_purety_blog_posts_status ON purety_blog_posts(status);
  CREATE INDEX IF NOT EXISTS idx_purety_blog_posts_published ON purety_blog_posts(published_at);
`);

try {
  const bcols = db.prepare("PRAGMA table_info(purety_blog_posts)").all();
  if (!bcols.some(c => c.name === 'meta_title')) {
    db.exec("ALTER TABLE purety_blog_posts ADD COLUMN meta_title TEXT");
    console.log('[purety-db] added meta_title column to purety_blog_posts');
  }
  if (!bcols.some(c => c.name === 'meta_description')) {
    db.exec("ALTER TABLE purety_blog_posts ADD COLUMN meta_description TEXT");
    console.log('[purety-db] added meta_description column to purety_blog_posts');
  }
} catch(e) { console.error('[purety-db] blog meta migration failed:', e.message); }

console.log('[purety-db] Database initialized at', DB_PATH);

module.exports = db;
