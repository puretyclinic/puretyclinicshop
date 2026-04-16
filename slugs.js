// ─── Slug utilities for clean URLs ──────────────────────────
const db = require('./db');

function slugify(str) {
  return (str || '')
    .toString()
    .toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 80);
}

function ensureUniqueProductSlug(baseSlug, productId) {
  let slug = baseSlug || 'product';
  let i = 2;
  const stmt = db.prepare('SELECT id FROM purety_products WHERE slug = ? AND id != ?');
  while (stmt.get(slug, productId || 0)) {
    slug = `${baseSlug}-${i++}`;
  }
  return slug;
}

function populateProductSlugs() {
  const rows = db.prepare('SELECT id, name, slug FROM purety_products').all();
  const update = db.prepare('UPDATE purety_products SET slug = ? WHERE id = ?');
  let updated = 0;
  for (const r of rows) {
    if (!r.slug || r.slug.trim() === '') {
      const base = slugify(r.name);
      const unique = ensureUniqueProductSlug(base, r.id);
      update.run(unique, r.id);
      updated++;
    }
  }
  if (updated > 0) console.log(`[slugs] populated ${updated} product slugs`);
}

// Category slug map (bi-directional)
function getCategorySlugMap() {
  const cats = db.prepare("SELECT DISTINCT category FROM purety_products WHERE category IS NOT NULL AND category != ''").all();
  const toSlug = {};
  const fromSlug = {};
  cats.forEach(c => {
    const s = slugify(c.category);
    toSlug[c.category] = s;
    fromSlug[s] = c.category;
  });
  return { toSlug, fromSlug };
}

function productBySlug(slug) {
  return db.prepare('SELECT * FROM purety_products WHERE slug = ?').get(slug);
}

module.exports = { slugify, ensureUniqueProductSlug, populateProductSlugs, getCategorySlugMap, productBySlug };
