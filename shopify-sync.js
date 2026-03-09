const fetch = require('node-fetch');
const crypto = require('crypto');

const SHOPIFY_CLIENT_ID = '3f438e934b93b60d87c04f7414cc5be7';
const SCOPES = 'read_products,read_inventory';

let _db = null;

function setDb(db) { _db = db; }

function getStoreDomain() {
  if (_db) {
    try {
      const row = _db.prepare("SELECT value FROM settings WHERE key = 'shopify_store_domain'").get();
      if (row && row.value) return row.value;
    } catch(e) {}
  }
  return process.env.SHOPIFY_STORE_DOMAIN || '';
}

function getAccessToken() {
  if (_db) {
    try {
      const row = _db.prepare("SELECT value FROM settings WHERE key = 'shopify_access_token'").get();
      if (row && row.value) return row.value;
    } catch(e) {}
  }
  return '';
}

function getClientSecret() {
  if (_db) {
    try {
      const row = _db.prepare("SELECT value FROM settings WHERE key = 'shopify_client_secret'").get();
      if (row && row.value) return row.value;
    } catch(e) {}
  }
  return process.env.SHOPIFY_CLIENT_SECRET || '';
}

function saveAccessToken(token) {
  if (!_db) return;
  try {
    _db.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('shopify_access_token', ?, datetime('now'))").run(token);
    console.log('[shopify] Access token saved to DB');
  } catch(e) { console.error('[shopify] Failed to save token:', e.message); }
}

function getOAuthUrl(baseUrl) {
  const domain = getStoreDomain();
  if (!domain) return null;
  const nonce = crypto.randomBytes(16).toString('hex');
  if (_db) {
    try {
      _db.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('shopify_oauth_nonce', ?, datetime('now'))").run(nonce);
    } catch(e) {}
  }
  const redirectUri = `${baseUrl}/api/shopify/callback`;
  return `https://${domain}/admin/oauth/authorize?client_id=${SHOPIFY_CLIENT_ID}&scope=${SCOPES}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${nonce}`;
}

async function exchangeCodeForToken(code, baseUrl) {
  const domain = getStoreDomain();
  if (!domain) throw new Error('Store domain not set');
  const clientSecret = getClientSecret();
  if (!clientSecret) throw new Error('Client secret not available');

  const redirectUri = `${baseUrl}/api/shopify/callback`;
  const resp = await fetch(`https://${domain}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: SHOPIFY_CLIENT_ID,
      client_secret: clientSecret,
      code: code
    })
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Token exchange failed: ${resp.status} ${text}`);
  }

  const data = await resp.json();
  if (data.access_token) {
    saveAccessToken(data.access_token);
    return data.access_token;
  }
  throw new Error('No access_token in response');
}

async function shopifyAdminGet(endpoint) {
  const domain = getStoreDomain();
  const token = getAccessToken();
  if (!domain) throw new Error('Shopify store domain not configured');
  if (!token) throw new Error('No Shopify access token — use /api/shopify/connect to authorize');

  const url = `https://${domain}/admin/api/2024-01/${endpoint}`;
  const resp = await fetch(url, {
    headers: { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' }
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Shopify API ${resp.status}: ${text}`);
  }
  return resp.json();
}

async function fetchAllProducts() {
  let allProducts = [];
  let url = 'products.json?limit=250';
  while (url) {
    const data = await shopifyAdminGet(url);
    if (data.products) allProducts = allProducts.concat(data.products);
    url = null;
  }
  return allProducts;
}

async function syncInventory() {
  const token = getAccessToken();
  if (!token) return { success: false, error: 'No Shopify access token — use /api/shopify/connect to authorize first' };
  if (!getStoreDomain()) return { success: false, error: 'No store domain configured' };

  try {
    const shopifyProducts = await fetchAllProducts();
    let synced = 0, skipped = 0, errors = 0;

    if (!_db) return { success: false, error: 'No database' };

    const localProducts = _db.prepare('SELECT id, name, price, stock_status FROM purety_products').all();

    for (const sp of shopifyProducts) {
      const variant = sp.variants && sp.variants[0];
      if (!variant) continue;

      const shopifyTitle = (sp.title || '').toLowerCase().trim();
      const match = localProducts.find(lp => {
        const localName = (lp.name || '').toLowerCase().trim();
        return localName === shopifyTitle ||
               localName.includes(shopifyTitle) ||
               shopifyTitle.includes(localName);
      });

      if (!match) { skipped++; continue; }

      try {
        let stockStatus = 'in_stock';
        if (variant.inventory_quantity !== undefined && variant.inventory_quantity !== null) {
          if (variant.inventory_quantity <= 0) stockStatus = 'out_of_stock';
          else if (variant.inventory_quantity <= 10) stockStatus = 'low_stock';
        }

        _db.prepare("UPDATE purety_products SET stock_status = ?, updated_at = datetime('now') WHERE id = ?")
          .run(stockStatus, match.id);

        if (variant.inventory_quantity !== undefined) {
          _db.prepare(`INSERT INTO purety_inventory (product_id, current_stock, last_restock) 
            VALUES (?, ?, datetime('now'))
            ON CONFLICT(product_id) DO UPDATE SET current_stock = ?, last_restock = datetime('now')`)
            .run(match.id, variant.inventory_quantity, variant.inventory_quantity);
        }

        synced++;
      } catch (e) {
        errors++;
        console.error(`[shopify] Error syncing ${sp.title}:`, e.message);
      }
    }

    const result = {
      success: true,
      shopify_products: shopifyProducts.length,
      synced,
      skipped,
      errors,
      timestamp: new Date().toISOString()
    };

    try {
      _db.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('shopify_last_sync', ?, datetime('now'))")
        .run(JSON.stringify(result));
    } catch(e) {}

    return result;
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function testConnection() {
  try {
    const data = await shopifyAdminGet('shop.json');
    return { connected: true, shop: data.shop ? data.shop.name : 'Connected' };
  } catch (e) {
    return { connected: false, error: e.message };
  }
}

function getStatus() {
  const domain = getStoreDomain();
  const token = getAccessToken();
  let lastSync = null;
  if (_db) {
    try {
      const row = _db.prepare("SELECT value FROM settings WHERE key = 'shopify_last_sync'").get();
      if (row) lastSync = JSON.parse(row.value);
    } catch(e) {}
  }
  return {
    domain: domain || 'not set',
    hasToken: !!token,
    lastSync
  };
}

module.exports = { setDb, syncInventory, testConnection, getOAuthUrl, exchangeCodeForToken, saveAccessToken, getAccessToken, getStoreDomain, getStatus };
