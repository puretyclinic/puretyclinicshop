const fetch = require('node-fetch');

let _db = null;

function setDb(db) { _db = db; }

function getStoreDomain() {
  return 'puretyclinicshop.com';
}

async function fetchAllProducts() {
  let allProducts = [];
  let page = 1;
  while (true) {
    const url = `https://${getStoreDomain()}/products.json?limit=250&page=${page}`;
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'PuretySync/1.0' }
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`Shopify storefront ${resp.status}: ${text.substring(0, 200)}`);
    }
    const data = await resp.json();
    if (!data.products || data.products.length === 0) break;
    allProducts = allProducts.concat(data.products);
    if (data.products.length < 250) break;
    page++;
  }
  return allProducts;
}

function normalizeTitle(str) {
  return (str || '').toLowerCase().replace(/[®™©\-–—''""]/g, '').replace(/\s+/g, ' ').trim();
}

function findMatch(shopifyTitle, localProducts) {
  const norm = normalizeTitle(shopifyTitle);
  for (const lp of localProducts) {
    const localNorm = normalizeTitle(lp.name);
    if (localNorm === norm) return lp;
    if (localNorm.includes(norm) || norm.includes(localNorm)) return lp;
  }
  const shopifyWords = norm.split(' ').filter(w => w.length > 3);
  if (shopifyWords.length >= 2) {
    for (const lp of localProducts) {
      const localNorm = normalizeTitle(lp.name);
      const matchCount = shopifyWords.filter(w => localNorm.includes(w)).length;
      if (matchCount >= Math.ceil(shopifyWords.length * 0.7)) return lp;
    }
  }
  return null;
}

async function syncInventory() {
  if (!_db) return { success: false, error: 'No database' };

  try {
    console.log('[shopify] Starting inventory sync from public storefront...');
    const shopifyProducts = await fetchAllProducts();
    console.log(`[shopify] Fetched ${shopifyProducts.length} products from Shopify`);

    let synced = 0, skipped = 0, errors = 0;
    const syncDetails = [];
    const localProducts = _db.prepare('SELECT id, name, price, stock_status FROM purety_products').all();

    for (const sp of shopifyProducts) {
      const variant = sp.variants && sp.variants[0];
      if (!variant) { skipped++; continue; }

      const match = findMatch(sp.title, localProducts);
      if (!match) { skipped++; continue; }

      try {
        const available = variant.available !== false;
        let stockStatus = available ? 'in_stock' : 'out_of_stock';

        _db.prepare("UPDATE purety_products SET stock_status = ?, updated_at = datetime('now') WHERE id = ?")
          .run(stockStatus, match.id);

        const shopifyPrice = parseFloat(variant.price);
        if (shopifyPrice && Math.abs(shopifyPrice - match.price) > 0.01) {
          _db.prepare("UPDATE purety_products SET price = ?, updated_at = datetime('now') WHERE id = ?")
            .run(shopifyPrice, match.id);
        }

        syncDetails.push({
          shopify: sp.title,
          local: match.name,
          localId: match.id,
          status: stockStatus,
          price: shopifyPrice
        });
        synced++;
      } catch (e) {
        errors++;
        console.error(`[shopify] Error syncing ${sp.title}:`, e.message);
      }
    }

    const result = {
      success: true,
      shopify_products: shopifyProducts.length,
      local_products: localProducts.length,
      synced,
      skipped,
      errors,
      details: syncDetails,
      timestamp: new Date().toISOString()
    };

    console.log(`[shopify] Sync complete: ${synced} synced, ${skipped} skipped, ${errors} errors`);

    try {
      _db.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('shopify_last_sync', ?, datetime('now'))")
        .run(JSON.stringify({ ...result, details: undefined }));
    } catch(e) {}

    return result;
  } catch (e) {
    console.error('[shopify] Sync failed:', e.message);
    return { success: false, error: e.message };
  }
}

async function testConnection() {
  try {
    const resp = await fetch(`https://${getStoreDomain()}/products.json?limit=1`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    return {
      connected: true,
      store: getStoreDomain(),
      products: data.products ? data.products.length : 0,
      method: 'public_storefront'
    };
  } catch (e) {
    return { connected: false, error: e.message };
  }
}

function getStatus() {
  let lastSync = null;
  if (_db) {
    try {
      const row = _db.prepare("SELECT value FROM settings WHERE key = 'shopify_last_sync'").get();
      if (row) lastSync = JSON.parse(row.value);
    } catch(e) {}
  }
  return {
    domain: getStoreDomain(),
    method: 'public_storefront',
    lastSync
  };
}

module.exports = { setDb, syncInventory, testConnection, getStatus };
