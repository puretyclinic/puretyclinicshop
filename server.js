// ─── Purety Clinic Standalone Server ─────────────────────────
// Shop, FMT booking, products, newsletter, updates dashboard
// Runs independently from cash.bot — own DB, own process

const express = require('express');
const cors = require('cors');
const compression = require('compression');
const path = require('path');
const fs = require('fs');
const fetch = require('node-fetch');

const db = require('./db');
const emailSender = require('./email-sender');
const googleAds = require('./google-ads');
const ai = require('./ai');
const shopifySync = require('./shopify-sync');
const slugs = require('./slugs');
ai.setDb(db);
shopifySync.setDb(db);

// Populate slugs for any products missing them
try { slugs.populateProductSlugs(); } catch (e) { console.error('[slugs] populate error:', e.message); }

// Ensure starter blog posts exist (idempotent — only seeds if table is empty)
try {
  const { c } = db.prepare("SELECT COUNT(*) as c FROM purety_blog_posts").get();
  if (!c) {
    console.log('[blog] seeding starter articles…');
    require('./scripts/seed-blog');
    require('./scripts/expand-blog');
  }
} catch (e) { console.error('[blog] seed error:', e.message); }

const app = express();
const PORT = process.env.PORT || 5000;
const ADMIN_PW = process.env.ADMIN_PW || 'BIRCH';

// Webhook relay URL for iMessage alerts (cash.bot handles iMessage since it runs on macOS)
const CASHBOT_WEBHOOK = process.env.CASHBOT_WEBHOOK || 'http://localhost:4141/api/purety/fmt-alert';

// ─── Middleware ──────────────────────────────────────────────
app.use(cors());
app.use(compression());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ─── Prerender.io (SEO for crawlers) ─────────────────────────
if (process.env.PRERENDER_TOKEN) {
  const prerender = require('prerender-node').set('prerenderToken', process.env.PRERENDER_TOKEN);
  prerender.crawlerUserAgents.push('googlebot', 'bingbot', 'yandex', 'twitterbot', 'facebookexternalhit', 'linkedinbot', 'embedly', 'quora link preview', 'showyoubot', 'outbrain', 'pinterest', 'slackbot', 'vkshare', 'w3c_validator', 'whatsapp');
  app.use(prerender);
  console.log('[prerender] enabled');
} else {
  console.log('[prerender] disabled (PRERENDER_TOKEN not set)');
}

// ─── MC2 Control: Pause/Resume ──────────────────────────────
let _serverPaused = false;

app.post('/api/control/pause', (req, res) => {
  _serverPaused = true;
  console.log('[CONTROL] Server PAUSED by MC2');
  res.json({ paused: true });
});

app.post('/api/control/resume', (req, res) => {
  _serverPaused = false;
  console.log('[CONTROL] Server RESUMED by MC2');
  res.json({ paused: false });
});

app.get('/api/control/status', (req, res) => {
  res.json({ paused: _serverPaused, server: 'purety', uptime: Math.floor(process.uptime()) });
});

// Pause middleware — block mutating requests when paused
app.use((req, res, next) => {
  if (_serverPaused && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.path.startsWith('/api/control/')) {
    return res.status(503).json({ error: 'SERVER_PAUSED', message: 'Purety server is paused by MC2' });
  }
  next();
});

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Request logging
app.use((req, res, next) => {
  if (req.path !== '/api/health') {
    console.log(`[${new Date().toISOString().slice(11, 19)}] ${req.method} ${req.path}`);
  }
  next();
});

// ─── Shared SSR helpers ─────────────────────────────────────
function buildProductHtml(product, canonicalUrl) {
  let html = fs.readFileSync(path.join(__dirname, 'public', 'product.html'), 'utf8');
  const escAttr = s => String(s||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const escTxt = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const name = escAttr(product.name || '');
  const autoTitle = `${product.name} — Purety Clinic Shop`;
  const metaTitle = escAttr(product.meta_title || autoTitle);
  const autoDesc = (product.description || '').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().substring(0, 160);
  const desc = escAttr(product.meta_description || autoDesc);
  const img = (product.image_urls || '').split(',')[0] || '';
  const price = parseFloat(product.price) || 0;
  const cat = product.category || 'Shop';
  const catMap = slugs.getCategorySlugMap().toSlug || {};
  const catSlug = catMap[cat] || '';
  const catUrl = catSlug ? `https://puretyclinicshop.com/collections/${catSlug}` : 'https://puretyclinicshop.com/collections.html';
  html = html.replace('<title>Product — Purety Clinic Shop</title>', `<title>${metaTitle}</title>`);
  const metaTags = `\n<link rel="canonical" href="${canonicalUrl}">\n<meta name="description" content="${desc}">\n<meta property="og:title" content="${metaTitle}">\n<meta property="og:description" content="${desc}">\n<meta property="og:type" content="product">\n<meta property="og:url" content="${canonicalUrl}">\n<meta property="og:site_name" content="Purety Clinic Shop">\n` + (img ? `<meta property="og:image" content="${escAttr(img)}">\n<meta property="og:image:alt" content="${name}">\n` : '') + `<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="${metaTitle}">\n<meta name="twitter:description" content="${desc}">\n` + (img ? `<meta name="twitter:image" content="${escAttr(img)}">\n` : '') + `<meta name="theme-color" content="#ab8c52">\n<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Domine:wght@400;700&family=Inter:wght@400;500;600&family=Karla:wght@400;500&display=swap">\n`;
  // Rolling 1-year priceValidUntil
  const validUntil = new Date(Date.now() + 365*24*60*60*1000).toISOString().slice(0,10);
  const sku = product.slug || ('purety-' + product.id);
  const isTestKit = (product.category || '') === 'Testing & Diagnostics';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name || '',
    description: ((product.description || '').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()).substring(0, 500),
    url: canonicalUrl,
    sku: sku,
    mpn: sku,
    category: product.category || undefined,
    brand: { '@type': 'Brand', name: (product.name || '').includes("Doctor's Data") ? "Doctor's Data" : (product.name || '').includes("US BioTek") ? "US BioTek Laboratories" : 'Purety Clinic' },
    offers: {
      '@type': 'Offer',
      price: price.toFixed(2),
      priceCurrency: 'USD',
      priceValidUntil: validUntil,
      url: canonicalUrl,
      itemCondition: 'https://schema.org/NewCondition',
      availability: product.stock_status === 'out_of_stock' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      seller: { '@type': 'Organization', name: 'Purety Clinic' },
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: 'US',
        returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: 30,
        returnMethod: 'https://schema.org/ReturnByMail',
        returnFees: 'https://schema.org/FreeReturn'
      },
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: { '@type': 'MonetaryAmount', value: price >= 120 ? '0' : '7.95', currency: 'USD' },
        shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'US' },
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 2, unitCode: 'DAY' },
          transitTime: { '@type': 'QuantitativeValue', minValue: 2, maxValue: 5, unitCode: 'DAY' }
        }
      }
    }
  };
  if (img) jsonLd.image = img;
  try {
    const rev = db.prepare("SELECT COUNT(*) as cnt, AVG(rating) as avg FROM purety_reviews WHERE product_id = ? AND rating > 0 AND status = 'approved'").get(product.id);
    if (rev && rev.cnt > 0) {
      jsonLd.aggregateRating = { '@type': 'AggregateRating', ratingValue: parseFloat(rev.avg).toFixed(1), reviewCount: rev.cnt, bestRating: '5', worstRating: '1' };
    }
  } catch(e) {}
  // BreadcrumbList: Home > Category > Product
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type':'ListItem', position:1, name:'Home', item:'https://puretyclinicshop.com/' },
      { '@type':'ListItem', position:2, name: cat, item: catUrl },
      { '@type':'ListItem', position:3, name: product.name || '' }
    ]
  };
  // Product FAQ schema (generic FAQs about doctor-formulated supplements/test kits)
  const faqEntities = isTestKit ? [
    { q: 'How do I use this test kit?', a: 'Each kit includes step-by-step instructions. You collect your sample at home, then mail it to the lab using the prepaid shipping label. Results are typically available within 2–3 weeks.' },
    { q: 'Do I need a doctor to order this?', a: 'No. Purety Clinic kits are ordered directly. Once your results are back, we recommend reviewing them with a qualified healthcare provider who can help interpret findings.' },
    { q: 'Is my sample kept private?', a: 'Yes. All samples are processed by CLIA-certified labs and results are sent to you directly through a secure portal.' }
  ] : [
    { q: 'Is this safe to take every day?', a: 'Our products are doctor-formulated with clinically-informed dosing for daily use as directed. Always consult your healthcare provider before starting a new supplement, especially if pregnant, nursing, or taking medication.' },
    { q: 'How fast does shipping take?', a: 'Most orders ship within 1–2 business days from the U.S. and arrive within 2–5 business days. Free shipping on orders $120+.' },
    { q: 'What is your return policy?', a: '30-day satisfaction guarantee on unopened items. Contact us for a refund or exchange.' }
  ];
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqEntities.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))
  };
  const ldScript = `\n<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>\n<script type="application/ld+json">${JSON.stringify(breadcrumbLd)}</script>\n<script type="application/ld+json">${JSON.stringify(faqLd)}</script>\n`;
  const bootScript = '\n<script>window.__PRODUCT_ID__=' + JSON.stringify(product.id) + ';window.__PRODUCT_SLUG__=' + JSON.stringify(product.slug||'') + ';window.__PRODUCT_CATEGORY__=' + JSON.stringify(product.category||'') + ';window.__PRODUCT_FAQ__=' + JSON.stringify(faqEntities) + ';window.__CATEGORY_SLUG_MAP__=' + JSON.stringify(catMap) + ';</script>\n';
  // GSC verification meta (env-driven)
  const gsc = process.env.GOOGLE_SITE_VERIFICATION ? `<meta name="google-site-verification" content="${escAttr(process.env.GOOGLE_SITE_VERIFICATION)}">\n` : '';
  html = html.replace('</title>', `</title>${gsc}${metaTags}${ldScript}${bootScript}`);
  if (img) {
    html = html.replace('<img id="mainImage" src="" alt=""', `<img id="mainImage" src="${escAttr(img)}" alt="${escAttr(name)}"`);
  }

  // ─── SSR: review summary + top reviews (for SEO + above-the-fold visible content) ──
  let ssrReviews = '';
  try {
    const approved = db.prepare("SELECT id, name, rating, title, comment, created_at FROM purety_reviews WHERE product_id = ? AND status = 'approved' ORDER BY created_at DESC LIMIT 10").all(product.id);
    if (approved.length > 0) {
      const avg = approved.reduce((s, r) => s + r.rating, 0) / approved.length;
      const fullStars = Math.round(avg);
      const starHtml = '★'.repeat(fullStars) + '☆'.repeat(5 - fullStars);
      const summaryHtml = `<div class="review-summary" data-ssr="1"><span style="font-size:22px;color:#ab8c52;letter-spacing:2px">${starHtml}</span><span style="margin-left:12px;font-family:'Karla',sans-serif;font-size:14px;color:#444"><strong>${avg.toFixed(1)}</strong> out of 5 &middot; based on ${approved.length} verified review${approved.length===1?'':'s'}</span></div>`;
      const listHtml = '<ul class="reviews-list" data-ssr="1" style="list-style:none;padding:0;margin:18px 0">' + approved.slice(0, 5).map(r => {
        const s = '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating);
        const dt = new Date(r.created_at).toLocaleDateString('en-US', { year:'numeric', month:'short', day:'numeric' });
        const t = r.title ? `<strong style="display:block;margin-bottom:4px">${escTxt(r.title)}</strong>` : '';
        const c = r.comment ? `<p style="margin:6px 0 0;color:#333;line-height:1.55">${escTxt(r.comment)}</p>` : '';
        return `<li itemprop="review" itemscope itemtype="https://schema.org/Review" style="border-bottom:1px solid #eee;padding:14px 0"><div style="font-family:'Karla',sans-serif;font-size:13px;color:#666"><span itemprop="author" itemtype="https://schema.org/Person" itemscope><span itemprop="name">${escTxt(r.name)}</span></span> &middot; <time datetime="${escAttr(r.created_at)}" itemprop="datePublished">${dt}</time></div><div itemprop="reviewRating" itemscope itemtype="https://schema.org/Rating" style="color:#ab8c52;font-size:16px;letter-spacing:2px;margin:4px 0"><meta itemprop="ratingValue" content="${r.rating}"><meta itemprop="bestRating" content="5">${s}</div>${t}${c}</li>`;
      }).join('') + '</ul>';
      ssrReviews = summaryHtml + listHtml;
      // Also embed Review entities in Product JSON-LD
      jsonLd.review = approved.slice(0, 10).map(r => ({
        '@type': 'Review',
        author: { '@type': 'Person', name: r.name },
        datePublished: r.created_at,
        reviewBody: r.comment || '',
        name: r.title || undefined,
        reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 }
      }));
    }
  } catch(e) { /* leave empty */ }
  // Inject review HTML into the page (replace placeholder containers)
  if (ssrReviews) {
    html = html.replace('<div id="reviewSummary" class="review-summary"></div>\n  <div id="reviewsList" class="reviews-list"></div>',
      `<div id="reviewSummary" class="review-summary" data-ssr="1"></div>\n  <div id="reviewsList" class="reviews-list" data-ssr="1">${ssrReviews}</div>`);
  }

  // ─── SSR: related products (same category, exclude self) ──
  let ssrRelated = '';
  try {
    const related = db.prepare("SELECT id, slug, name, image_urls, price FROM purety_products WHERE category = ? AND id != ? AND price > 0 ORDER BY RANDOM() LIMIT 4").all(product.category || '', product.id);
    if (related.length > 0) {
      ssrRelated = related.map(r => {
        const rImg = (r.image_urls || '').split(',')[0] || '';
        const url = '/products/' + (r.slug || '');
        return `<a class="related-card" href="${escAttr(url)}" style="text-decoration:none;color:inherit;display:block;border:1px solid #eee;border-radius:6px;overflow:hidden;background:#fff">${rImg ? `<div style="aspect-ratio:1;overflow:hidden;background:#faf8f4"><img src="${escAttr(rImg)}" alt="${escAttr(r.name)}" width="300" height="300" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover"></div>` : ''}<div style="padding:10px"><div style="font-family:'Karla',sans-serif;font-size:14px;line-height:1.3;margin-bottom:4px;color:#1a1a1a">${escTxt(r.name)}</div><div style="font-family:'Inter',sans-serif;font-size:14px;font-weight:600;color:#ab8c52">$${Number(r.price).toFixed(2)}</div></div></a>`;
      }).join('');
      html = html.replace('<div id="relatedSection" class="related-section" style="display:none">',
        '<div id="relatedSection" class="related-section" data-ssr="1" style="display:block">');
      html = html.replace('<div id="relatedGrid" class="related-grid"></div>',
        `<div id="relatedGrid" class="related-grid" data-ssr="1" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:16px">${ssrRelated}</div>`);
    }
  } catch(e) { /* skip */ }

  // ─── SSR: related blog posts (token-match against title) ──
  try {
    const stop = new Set(['the','a','an','and','of','to','for','with','by','our','your','from','in','on','is','it','this','that','at','as','be']);
    const tokens = (product.name || '').toLowerCase().split(/[^a-z0-9]+/).filter(t => t && t.length > 2 && !stop.has(t));
    const allPosts = db.prepare("SELECT slug, title, excerpt, hero_image FROM purety_blog_posts WHERE status='published' ORDER BY published_at DESC LIMIT 30").all();
    const scored = allPosts.map(p => {
      const hay = ((p.title||'') + ' ' + (p.excerpt||'')).toLowerCase();
      let score = 0;
      tokens.forEach(t => { if (hay.indexOf(t) !== -1) score++; });
      return { p, score };
    }).filter(x => x.score > 0).sort((a,b) => b.score - a.score).slice(0, 3);
    if (scored.length > 0) {
      const journalCards = scored.map(({p}) => `<a href="/blog/${escAttr(p.slug)}" style="text-decoration:none;color:inherit;display:block;border:1px solid #eee;border-radius:6px;overflow:hidden;background:#fff">${p.hero_image ? `<div style="aspect-ratio:16/9;overflow:hidden;background:#faf8f4"><img src="${escAttr(p.hero_image)}" alt="${escAttr(p.title)}" width="400" height="225" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover"></div>` : ''}<div style="padding:14px"><div style="font-family:'Playfair Display',serif;font-size:17px;line-height:1.3;color:#1a1a1a;margin-bottom:6px">${escTxt(p.title)}</div>${p.excerpt ? `<div style="font-family:'Karla',sans-serif;font-size:13px;color:#666;line-height:1.5">${escTxt(p.excerpt.substring(0,120))}…</div>` : ''}<div style="margin-top:10px;font-family:'Karla',sans-serif;font-size:12px;letter-spacing:1px;color:#ab8c52;text-transform:uppercase">Read article →</div></div></a>`).join('');
      const journalSection = `\n<section class="journal-related" aria-label="Related articles" style="max-width:1200px;margin:48px auto;padding:0 20px"><h3 style="font-family:'Playfair Display',serif;font-size:24px;color:#1a1a1a;margin:0 0 18px">From the Journal</h3><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:18px">${journalCards}</div></section>\n`;
      html = html.replace('<button id="backToTop"', journalSection + '<button id="backToTop"');
    }
  } catch(e) { /* skip */ }

  // Re-serialize JSON-LD if reviews were added (regenerate the Product script)
  if (jsonLd.review) {
    const updatedLd = `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>\n<script type="application/ld+json">${JSON.stringify(breadcrumbLd)}</script>\n<script type="application/ld+json">${JSON.stringify(faqLd)}</script>\n`;
    html = html.replace(ldScript, '\n' + updatedLd);
  }
  return html;
}

function logPageview(req) {
  try { db.prepare('INSERT INTO purety_pageviews (page, referrer, ua, ip) VALUES (?, ?, ?, ?)').run(req.originalUrl.split('#')[0], req.get('referer') || null, (req.get('user-agent') || '').substring(0, 200), req.ip); } catch(e) {}
}

// ─── Clean URL: /products/:slug ─────────────────────────────
app.get('/products/:slug', (req, res) => {
  logPageview(req);
  try {
    const product = slugs.productBySlug(req.params.slug);
    if (!product) return res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
    const canonical = `https://puretyclinicshop.com/products/${product.slug}`;
    res.send(buildProductHtml(product, canonical));
  } catch (e) {
    res.status(500).sendFile(path.join(__dirname, 'public', '404.html'));
  }
});

// ─── Clean URL: /collections/:slug ──────────────────────────
app.get('/collections/:slug', (req, res) => {
  logPageview(req);
  try {
    const { fromSlug } = slugs.getCategorySlugMap();
    const cat = fromSlug[req.params.slug];
    if (!cat) return res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
    const escAttr = s => String(s||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const products = db.prepare('SELECT id, name, slug, image_urls, price FROM purety_products WHERE category = ? ORDER BY name').all(cat);
    const count = products.length;
    let html = fs.readFileSync(path.join(__dirname, 'public', 'collections.html'), 'utf8');
    const safeCat = escAttr(cat);
    const canonical = `https://puretyclinicshop.com/collections/${req.params.slug}`;
    const ogImg = (products.find(p => p.image_urls && p.image_urls.split(',')[0]) || {}).image_urls || '';
    const ogImgUrl = ogImg ? ogImg.split(',')[0] : 'https://puretyclinicshop.myshopify.com/cdn/shop/files/logocolour.png?v=1665414764&width=1200';
    html = html.replace('<title>Collections — Purety Clinic Shop</title>', `<title>${safeCat} — Purety Clinic Shop</title>`);
    // Strip ALL legacy canonical / OG / Twitter / description meta tags so we
    // can inject category-specific ones without producing duplicates.
    html = html.replace(/<link\s+rel="canonical"[^>]*>/gi, '');
    html = html.replace(/<meta\s+name="description"[^>]*>/gi, '');
    html = html.replace(/<meta\s+property="og:[^"]+"[^>]*>/gi, '');
    html = html.replace(/<meta\s+name="twitter:[^"]+"[^>]*>/gi, '');
    const desc = `Shop ${safeCat} products from Purety Clinic. ${count} doctor-curated items, doctor-formulated supplements and clinical-grade picks from Dr. Dena and Jonathan Birch. Ships fast from the U.S.`;
    const metaTags = `\n<link rel="canonical" href="${canonical}">\n<meta name="description" content="${desc}">\n<meta property="og:title" content="${safeCat} — Purety Clinic">\n<meta property="og:description" content="${desc}">\n<meta property="og:type" content="website">\n<meta property="og:url" content="${canonical}">\n<meta property="og:image" content="${escAttr(ogImgUrl)}">\n<meta property="og:site_name" content="Purety Clinic Shop">\n<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="${safeCat} — Purety Clinic">\n<meta name="twitter:description" content="${desc}">\n<meta name="twitter:image" content="${escAttr(ogImgUrl)}">\n`;
    // CollectionPage + ItemList + BreadcrumbList JSON-LD
    const itemListLd = {
      '@context':'https://schema.org','@type':'CollectionPage',
      name: cat + ' — Purety Clinic',
      url: canonical,
      description: desc,
      mainEntity: {
        '@type':'ItemList',
        numberOfItems: count,
        itemListElement: products.slice(0, 50).map((p,i) => ({
          '@type':'ListItem', position: i+1,
          url: p.slug
            ? ('https://puretyclinicshop.com/products/' + p.slug)
            : ('https://puretyclinicshop.com/product.html?id=' + p.id),
          name: p.name,
          image: (p.image_urls || '').split(',')[0] || undefined
        }))
      }
    };
    const breadcrumbLd = {
      '@context':'https://schema.org','@type':'BreadcrumbList',
      itemListElement: [
        { '@type':'ListItem', position:1, name:'Home', item:'https://puretyclinicshop.com/' },
        { '@type':'ListItem', position:2, name: cat, item: canonical }
      ]
    };
    const ld = `\n<script type="application/ld+json">${JSON.stringify(itemListLd)}</script>\n<script type="application/ld+json">${JSON.stringify(breadcrumbLd)}</script>\n`;
    const bootCol = `\n<script>window.__COLLECTION_CATEGORY__=${JSON.stringify(cat)};window.__COLLECTION_SLUG__=${JSON.stringify(req.params.slug)};</script>\n`;
    const fontPreload = `\n<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Domine:wght@400;700&family=Inter:wght@400;500;600&family=Karla:wght@400;500&display=swap">\n`;
    const gsc = process.env.GOOGLE_SITE_VERIFICATION ? `<meta name="google-site-verification" content="${escAttr(process.env.GOOGLE_SITE_VERIFICATION)}">\n` : '';
    html = html.replace('</title>', `</title>${gsc}${fontPreload}${metaTags}${ld}${bootCol}`);
    // Visible breadcrumb (matches BreadcrumbList JSON-LD)
    const crumbHtml = `\n<nav aria-label="Breadcrumb" class="breadcrumb-nav" style="max-width:1200px;margin:16px auto 0;padding:0 20px;font-family:'Karla',sans-serif;font-size:13px;letter-spacing:.5px;color:#6b6b6b">\n  <ol style="list-style:none;display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0">\n    <li><a href="/" style="color:#6b6b6b;text-decoration:none">Home</a></li>\n    <li aria-hidden="true">&rsaquo;</li>\n    <li aria-current="page" style="color:#222">${safeCat}</li>\n  </ol>\n</nav>\n`;
    // Category hub: visible H1 + intro paragraph (auto-generated from category)
    const introCopy = (() => {
      const c = (cat || '').toLowerCase();
      if (c.includes('test') || c.includes('diagnostic')) {
        return `Doctor-curated, at-home diagnostic test kits processed by CLIA-certified labs. From comprehensive stool analysis and hormone panels to food sensitivity and organic acid profiles, every kit is the same one Dr. Dena and Jonathan Birch use in their Santa Barbara clinic. Order in minutes, collect at home, and get clinically validated results you can review with any qualified provider.`;
      } else if (c.includes('skin') || c.includes('beauty')) {
        return `Clinical-grade skincare formulated and used by the doctors at Purety Clinic. Each product is selected for proven actives, clean ingredient lists, and the kind of visible results we expect to see on our own patients — not marketing claims. Shop curated routines for hydration, anti-aging, and clear skin.`;
      } else if (c.includes('child')) {
        return `Gentle, doctor-formulated remedies designed by parents who are also clinicians. Every product in our children's collection is what Dr. Dena and Jonathan Birch keep in their own family medicine cabinet — clean ingredients, age-appropriate dosing, and honest answers about what works.`;
      } else if (c.includes('supplement') || c.includes('vitamin')) {
        return `Doctor-formulated supplements built around real clinical needs we see in patients every day. We use therapeutic dosing, third-party-tested ingredients, and bioavailable forms — never proprietary blends or filler. Browse foundational nutrients, targeted protocols, and practitioner-grade picks from our Santa Barbara practice.`;
      } else if (c.includes('gut')) {
        return `Targeted support for digestion, microbiome balance, and gut healing — selected by Dr. Dena and Jonathan Birch from years of treating chronic GI complaints in their Santa Barbara clinic. From clinically dosed probiotics to comprehensive stool diagnostics, build a gut-health protocol that actually moves the needle.`;
      }
      return `Hand-picked ${safeCat.toLowerCase()} from Purety Clinic — the same products Dr. Dena and Jonathan Birch trust in their Santa Barbara practice. Doctor-curated, third-party tested where applicable, and chosen for results, not marketing.`;
    })();
    const hubHtml = `\n<section class="category-hub" style="max-width:1200px;margin:24px auto 8px;padding:0 20px"><h1 style="font-family:'Playfair Display',serif;font-size:clamp(28px,4vw,38px);font-weight:600;color:#1a1a1a;margin:0 0 12px">${safeCat}</h1><p style="font-family:'Domine',serif;font-size:16px;line-height:1.7;color:#444;max-width:780px;margin:0">${introCopy}</p><p style="font-family:'Karla',sans-serif;font-size:13px;color:#888;margin:10px 0 0;letter-spacing:.5px">${count} ${count === 1 ? 'product' : 'products'} &middot; ships fast from the U.S.</p></section>\n`;
    if (html.indexOf('<main') !== -1) {
      html = html.replace('<main', crumbHtml + hubHtml + '<main');
    } else {
      html = html.replace('</header>', '</header>' + crumbHtml + hubHtml);
    }
    res.send(html);
  } catch (e) {
    res.sendFile(path.join(__dirname, 'public', 'collections.html'));
  }
});

// ─── Legacy product.html — 301 redirect to clean URL ────────
app.get('/product.html', (req, res) => {
  const id = req.query.id;
  if (id) {
    try {
      const p = db.prepare('SELECT slug FROM purety_products WHERE id = ?').get(id);
      if (p && p.slug) return res.redirect(301, '/products/' + p.slug);
    } catch(e) {}
  }
  logPageview(req);
  res.sendFile(path.join(__dirname, 'public', 'product.html'));
});

// ─── Legacy collections.html — 301 redirect to clean URL when ?cat= present
// ─── SSR collections meta tags for SEO ──────────────────────
app.get('/collections.html', (req, res) => {
  const cat = req.query.cat;
  if (cat) {
    try {
      const { toSlug } = slugs.getCategorySlugMap();
      const cSlug = toSlug[cat];
      if (cSlug) return res.redirect(301, '/collections/' + cSlug);
    } catch(e) {}
  }
  logPageview(req);
  if (!cat) return res.sendFile(path.join(__dirname, 'public', 'collections.html'));
  try {
    const count = db.prepare('SELECT COUNT(*) as c FROM purety_products WHERE category = ?').get(cat);
    if (!count || count.c === 0) return res.sendFile(path.join(__dirname, 'public', 'collections.html'));
    let html = fs.readFileSync(path.join(__dirname, 'public', 'collections.html'), 'utf8');
    const safeCat = cat.replace(/"/g, '&quot;').replace(/</g, '&lt;');
    html = html.replace('<title>Collections — Purety Clinic Shop</title>', `<title>${safeCat} — Purety Clinic Shop</title>`);
    html = html.replace('<link rel="canonical" href="https://puretyclinicshop.com/collections.html">', '');
    html = html.replace(/<meta name="description" content="Browse diagnostic[^"]*">/,'');
    html = html.replace(/<meta property="og:url" content="https:\/\/purety\.cash\.bot\/collections\.html">/,'');
    html = html.replace(/<meta property="og:title" content="Collections[^"]*">/,'');
    html = html.replace(/<meta property="og:description" content="Browse health[^"]*">/,'');
    const metaTags = `\n<link rel="canonical" href="https://puretyclinicshop.com/collections.html?cat=${encodeURIComponent(cat)}">\n<meta name="description" content="Shop ${safeCat} products from Purety Clinic. ${count.c} doctor-curated items available.">\n<meta property="og:title" content="${safeCat} — Purety Clinic">\n<meta property="og:description" content="Shop ${safeCat} products from Purety Clinic. Curated by Dr. Dena and Dr. Jonathan Birch.">\n<meta property="og:url" content="https://puretyclinicshop.com/collections.html?cat=${encodeURIComponent(cat)}">\n`;
    html = html.replace('</title>', `</title>${metaTags}`);
    res.send(html);
  } catch (e) {
    res.sendFile(path.join(__dirname, 'public', 'collections.html'));
  }
});

// ─── Page view tracking (before static files) ───────────────
app.use((req, res, next) => {
  if (req.method === 'GET' && (req.path === '/' || req.path.endsWith('.html')) && !req.path.includes('/api/')) {
    try {
      db.prepare('INSERT INTO purety_pageviews (page, referrer, ua, ip) VALUES (?, ?, ?, ?)').run(
        req.originalUrl.split('#')[0], req.get('referer') || null, (req.get('user-agent') || '').substring(0, 200), req.ip
      );
    } catch (e) { /* non-blocking */ }
  }
  next();
});

// ─── Redirects (404 pages people are looking for) ───────────
app.get('/returns.html', (req, res) => res.redirect(301, '/shipping.html'));
app.get('/reviews.html', (req, res) => res.redirect(301, '/'));
app.get('/checkout.html', (req, res) => res.redirect(301, '/cart.html'));

// ─── Shopify CDN Proxy ──────────────────────────────────────
app.get('/cdn/*', (req, res) => {
  const targetUrl = `https://puretyclinicshop.myshopify.com${req.originalUrl}`;
  res.redirect(301, targetUrl);
});

// ─── Static Files ────────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public'), { maxAge: 0, etag: false }));

// ─── Health Check ────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  try {
    const productCount = db.prepare('SELECT COUNT(*) as count FROM purety_products').get().count;
    const subscriberCount = db.prepare('SELECT COUNT(*) as count FROM purety_subscribers').get().count;
    res.json({
      status: 'healthy',
      server: 'purety-standalone',
      products: productCount,
      subscribers: subscriberCount,
      uptime: Math.floor(process.uptime())
    });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  }
});

// ─── Products API ────────────────────────────────────────────
app.get('/api/products', (req, res) => {
  try {
    res.setHeader('Cache-Control', 'public, max-age=300');
    const products = db.prepare('SELECT * FROM purety_products ORDER BY created_at DESC').all();
    res.json(products);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/products', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  const { name, description, price, category, image_urls, stock_status, proprietary, source_url, meta_title, meta_description } = req.body;
  if (!name) return res.status(400).json({ error: 'name is required' });
  try {
    const result = db.prepare(
      'INSERT INTO purety_products (name, description, price, category, image_urls, stock_status, proprietary, source_url, meta_title, meta_description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(name, description || null, price || null, category || null, image_urls || null, stock_status || 'in_stock', proprietary ? 1 : 0, source_url || null, meta_title || null, meta_description || null);
    try { slugs.populateProductSlugs(); } catch(e) {}
    const product = db.prepare('SELECT * FROM purety_products WHERE id = ?').get(result.lastInsertRowid);
    res.json(product);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/products/:id', (req, res) => {
  try {
    try { slugs.populateProductSlugs(); } catch(e) {}
    const product = db.prepare('SELECT * FROM purety_products WHERE id = ?').get(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    const sections = db.prepare('SELECT section_title, section_content FROM purety_product_sections WHERE product_id = ? ORDER BY sort_order').all(req.params.id);
    product.sections = sections.map(s => ({
      section_title: s.section_title,
      section_content: (s.section_content || '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+\s*=/gi, ' data-removed=').replace(/javascript\s*:/gi, '')
    }));
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(product);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/products/:id', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  const { name, description, price, category, image_urls, stock_status, proprietary, source_url, meta_title, meta_description } = req.body;
  try {
    db.prepare(
      'UPDATE purety_products SET name=?, description=?, price=?, category=?, image_urls=?, stock_status=?, proprietary=?, source_url=?, meta_title=?, meta_description=?, updated_at=datetime("now") WHERE id=?'
    ).run(name, description || null, price || null, category || null, image_urls || null, stock_status || 'in_stock', proprietary ? 1 : 0, source_url || null, meta_title || null, meta_description || null, req.params.id);
    try { slugs.populateProductSlugs(); } catch(e) {}
    const product = db.prepare('SELECT * FROM purety_products WHERE id = ?').get(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json(product);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/products/:id', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const result = db.prepare('DELETE FROM purety_products WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Product not found' });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Reviews API ────────────────────────────────────────────
// Admin: list ALL reviews (any status) for moderation
app.get('/api/reviews', (req, res) => {
  try {
    const isAdmin = req.query.pw === ADMIN_PW;
    const where = isAdmin ? '' : "WHERE r.status = 'approved'";
    const reviews = db.prepare(`SELECT r.*, p.name as product_name FROM purety_reviews r LEFT JOIN purety_products p ON r.product_id = p.id ${where} ORDER BY r.created_at DESC LIMIT 200`).all();
    res.json(reviews.map(r => ({ ...r, reviewer_name: r.name, body: r.comment })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/reviews/summary/all', (req, res) => {
  try {
    const rows = db.prepare("SELECT product_id, AVG(rating) as avg, COUNT(*) as count FROM purety_reviews WHERE status = 'approved' GROUP BY product_id").all();
    const map = {};
    rows.forEach(r => { map[r.product_id] = { avg: Math.round(r.avg * 10) / 10, count: r.count }; });
    res.json(map);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/reviews/:productId', (req, res) => {
  try {
    const reviews = db.prepare("SELECT * FROM purety_reviews WHERE product_id = ? AND status = 'approved' ORDER BY created_at DESC").all(req.params.productId);
    const avg = db.prepare("SELECT AVG(rating) as avg, COUNT(*) as count FROM purety_reviews WHERE product_id = ? AND status = 'approved'").get(req.params.productId);
    res.json({ reviews, avg: avg.avg ? Math.round(avg.avg * 10) / 10 : null, count: avg.count });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/reviews', (req, res) => {
  try {
    const { product_id, name, rating, title, comment } = req.body;
    if (!product_id || !name || !rating || rating < 1 || rating > 5) return res.status(400).json({ error: 'Missing fields' });
    const safeName = name.substring(0, 100);
    const safeTitle = (title || '').substring(0, 120);
    const safeComment = (comment || '').substring(0, 1000);
    const info = db.prepare("INSERT INTO purety_reviews (product_id, name, rating, title, comment, status) VALUES (?, ?, ?, ?, ?, 'pending')")
      .run(product_id, safeName, rating, safeTitle, safeComment);
    res.json({ ok: true, pending: true });

    // Fire-and-forget admin notification email
    setImmediate(() => {
      try {
        const notify = db.prepare("SELECT value FROM settings WHERE key='review_notification_email'").get()?.value
          || process.env.REVIEW_NOTIFICATION_EMAIL || process.env.ADMIN_EMAIL;
        if (!notify) return;
        const prod = db.prepare('SELECT name, slug FROM purety_products WHERE id = ?').get(product_id);
        const prodName = prod?.name || ('#' + product_id);
        const prodUrl = prod?.slug ? `https://puretyclinicshop.com/products/${prod.slug}` : '';
        const stars = '★'.repeat(rating) + '☆'.repeat(5 - rating);
        const esc = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
        const adminUrl = (process.env.PUBLIC_URL || 'https://puretyclinicshop.com') + '/admin.html';
        const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1a1a1a">
          <h2 style="font-family:Georgia,serif;color:#1a1a1a;margin:0 0 4px">New review awaiting approval</h2>
          <p style="color:#666;margin:0 0 20px;font-size:14px">A customer just submitted a review on Purety Clinic Shop.</p>
          <div style="border:1px solid #e8e4de;border-radius:8px;padding:18px;background:#faf8f4">
            <div style="font-size:13px;color:#888;margin-bottom:6px">Product</div>
            <div style="font-size:16px;font-weight:600;margin-bottom:14px">${esc(prodName)}${prodUrl ? ` &middot; <a href="${prodUrl}" style="color:#ab8c52;font-size:13px;font-weight:400">view</a>` : ''}</div>
            <div style="font-size:13px;color:#888;margin-bottom:4px">Reviewer</div>
            <div style="margin-bottom:14px">${esc(safeName)}</div>
            <div style="font-size:13px;color:#888;margin-bottom:4px">Rating</div>
            <div style="color:#ab8c52;font-size:20px;letter-spacing:3px;margin-bottom:14px">${stars} <span style="color:#666;font-size:13px;letter-spacing:0">(${rating}/5)</span></div>
            ${safeTitle ? `<div style="font-size:13px;color:#888;margin-bottom:4px">Title</div><div style="margin-bottom:14px;font-weight:600">${esc(safeTitle)}</div>` : ''}
            ${safeComment ? `<div style="font-size:13px;color:#888;margin-bottom:4px">Comment</div><div style="line-height:1.55;color:#333">${esc(safeComment)}</div>` : '<div style="color:#999;font-style:italic">No comment provided</div>'}
          </div>
          <p style="margin:24px 0 0"><a href="${adminUrl}" style="display:inline-block;background:#1a1a1a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:4px;font-size:14px">Review in Admin →</a></p>
          <p style="font-size:12px;color:#999;margin:18px 0 0">This review is hidden from your product page until you approve it.</p>
        </div>`;
        const text = `New review on ${prodName}\n\nFrom: ${safeName}\nRating: ${rating}/5\n${safeTitle ? 'Title: ' + safeTitle + '\n' : ''}${safeComment ? '\n' + safeComment + '\n' : ''}\nApprove or reject in the admin: ${adminUrl}`;
        emailSender.sendEmail({ to: notify, subject: `[Purety] New ${rating}★ review on ${prodName}`, text, html, skipFooter: true })
          .catch(err => console.error('[reviews] notification email failed:', err.message));
      } catch (e) { console.error('[reviews] notification error:', e.message); }
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Admin: moderate a review (approve / reject / delete)
app.post('/api/admin/reviews/:id', (req, res) => {
  if (req.body.pw !== ADMIN_PW && req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const action = (req.body.action || '').toLowerCase();
    if (action === 'approve') db.prepare("UPDATE purety_reviews SET status = 'approved' WHERE id = ?").run(req.params.id);
    else if (action === 'reject') db.prepare("UPDATE purety_reviews SET status = 'rejected' WHERE id = ?").run(req.params.id);
    else if (action === 'delete') db.prepare("DELETE FROM purety_reviews WHERE id = ?").run(req.params.id);
    else return res.status(400).json({ error: 'Unknown action' });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Product View Count (social proof) ───────────────────────
app.get('/api/product-views/:productId', (req, res) => {
  try {
    const page = '/product.html?id=' + req.params.productId;
    const views = db.prepare("SELECT count(*) as c FROM purety_pageviews WHERE page = ? AND created_at >= datetime('now','-1 day')").get(page).c;
    res.json({ views });
  } catch (e) { res.json({ views: 0 }); }
});

// ─── Analytics API ───────────────────────────────────────────
app.get('/api/analytics', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const today = db.prepare("SELECT count(*) as c FROM purety_pageviews WHERE date(created_at) = date('now')").get().c;
    const week = db.prepare("SELECT count(*) as c FROM purety_pageviews WHERE created_at >= datetime('now','-7 days')").get().c;
    const topPages = db.prepare("SELECT page, count(*) as views FROM purety_pageviews WHERE created_at >= datetime('now','-7 days') GROUP BY page ORDER BY views DESC LIMIT 10").all();
    const daily = db.prepare("SELECT date(created_at) as day, count(*) as views FROM purety_pageviews WHERE created_at >= datetime('now','-30 days') GROUP BY day ORDER BY day").all();
    res.json({ today, week, topPages, daily });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Inventory API ───────────────────────────────────────────
app.get('/api/inventory', (req, res) => {
  try {
    const inventory = db.prepare(`
      SELECT i.*, p.name as product_name, p.price, p.stock_status,
        CASE WHEN i.current_stock <= i.reorder_threshold THEN 1 ELSE 0 END as low_stock_alert
      FROM purety_inventory i
      JOIN purety_products p ON p.id = i.product_id
      ORDER BY low_stock_alert DESC, i.current_stock ASC
    `).all();
    res.json(inventory);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Customers API ───────────────────────────────────────────
app.get('/api/customers', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const customers = db.prepare('SELECT * FROM purety_customers ORDER BY created_at DESC').all();
    res.json(customers);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Updates API (progress dashboard for Birch) ─────────────
app.get('/api/updates', (req, res) => {
  try {
    const updates = db.prepare('SELECT * FROM purety_updates ORDER BY created_at DESC').all();
    res.json(updates);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/updates', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  const { title, description, image_url, staging_link } = req.body;
  if (!title) return res.status(400).json({ error: 'Title is required' });
  try {
    const result = db.prepare('INSERT INTO purety_updates (title, description, image_url, staging_link) VALUES (?, ?, ?, ?)').run(title, description || null, image_url || null, staging_link || null);
    const update = db.prepare('SELECT * FROM purety_updates WHERE id = ?').get(result.lastInsertRowid);
    res.json(update);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/updates/:id/feedback', (req, res) => {
  const { status, birch_feedback, feedback } = req.body;
  const fb = birch_feedback || feedback || null;
  if (!status || !['approved', 'changes_requested'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  try {
    db.prepare('UPDATE purety_updates SET status = ?, birch_feedback = ? WHERE id = ?').run(status, fb, req.params.id);
    const update = db.prepare('SELECT * FROM purety_updates WHERE id = ?').get(req.params.id);
    if (!update) return res.status(404).json({ error: 'Update not found' });
    res.json(update);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Contact Form ────────────────────────────────────────────
app.post('/api/contact', (req, res) => {
  const { name, email, subject, message } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });
  if (!message) return res.status(400).json({ error: 'Message is required' });
  try {
    db.prepare('INSERT INTO purety_contacts (name, email, subject, message) VALUES (?, ?, ?, ?)').run(name || null, email, subject || null, message);

    const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#fafaf8;border-radius:12px;overflow:hidden;">
  <div style="background:#3a6b4c;padding:20px 24px;color:#fff;text-align:center;">
    <h2 style="margin:0;font-size:18px;font-weight:600;">New Purety Contact Form Submission</h2>
  </div>
  <div style="padding:24px;">
    <table style="width:100%;border-collapse:collapse;font-size:14px;">
      <tr style="border-bottom:1px solid #e8e5e0;"><td style="padding:10px 8px;color:#888;width:90px;">Name</td><td style="padding:10px 8px;font-weight:500;">${(name || 'Not provided').replace(/</g, '&lt;')}</td></tr>
      <tr style="border-bottom:1px solid #e8e5e0;"><td style="padding:10px 8px;color:#888;">Email</td><td style="padding:10px 8px;"><a href="mailto:${email.replace(/"/g, '&quot;')}" style="color:#3a6b4c;">${email.replace(/</g, '&lt;')}</a></td></tr>
      <tr style="border-bottom:1px solid #e8e5e0;"><td style="padding:10px 8px;color:#888;">Subject</td><td style="padding:10px 8px;">${(subject || 'None').replace(/</g, '&lt;')}</td></tr>
      <tr><td style="padding:10px 8px;color:#888;vertical-align:top;">Message</td><td style="padding:10px 8px;white-space:pre-wrap;">${message.replace(/</g, '&lt;')}</td></tr>
    </table>
  </div>
</div>`;

    emailSender.sendEmail({
      to: process.env.NOTIFY_EMAIL || 'puretyclinicshop@gmail.com',
      subject: `Purety Contact: ${(name || email).replace(/[^\x20-\x7E]/g, '')} - ${subject || 'General'}`,
      html,
      skipFooter: true
    }).catch(e => console.log('[contact] email notification failed:', e.message));

    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── FMT Consultation Requests — DISABLED Mar 6 2026 per Chase directive ───
app.post('/api/fmt-request', (req, res) => {
  return res.status(410).json({ error: 'FMT consultations are no longer available' });
  try {
    db.prepare('INSERT INTO purety_fmt_requests (name, email, phone, condition, message) VALUES (?, ?, ?, ?, ?)').run(name.trim(), email.trim(), phone || null, condition || null, message || null);

    // Email notification
    const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#fafaf8;border-radius:12px;overflow:hidden;">
  <div style="background:#3a6b4c;padding:20px 24px;color:#fff;text-align:center;">
    <h2 style="margin:0;font-size:18px;font-weight:600;">New FMT Consultation Request</h2>
  </div>
  <div style="padding:24px;">
    <table style="width:100%;border-collapse:collapse;font-size:14px;">
      <tr style="border-bottom:1px solid #e8e5e0;"><td style="padding:10px 8px;color:#888;width:90px;">Name</td><td style="padding:10px 8px;font-weight:500;">${name.trim().replace(/</g, '&lt;')}</td></tr>
      <tr style="border-bottom:1px solid #e8e5e0;"><td style="padding:10px 8px;color:#888;">Email</td><td style="padding:10px 8px;"><a href="mailto:${email.trim().replace(/"/g, '&quot;')}" style="color:#3a6b4c;">${email.trim().replace(/</g, '&lt;')}</a></td></tr>
      <tr style="border-bottom:1px solid #e8e5e0;"><td style="padding:10px 8px;color:#888;">Phone</td><td style="padding:10px 8px;">${(phone || 'Not provided').replace(/</g, '&lt;')}</td></tr>
      <tr style="border-bottom:1px solid #e8e5e0;"><td style="padding:10px 8px;color:#888;">Condition</td><td style="padding:10px 8px;">${(condition || 'Not provided').replace(/</g, '&lt;')}</td></tr>
      <tr><td style="padding:10px 8px;color:#888;vertical-align:top;">Message</td><td style="padding:10px 8px;white-space:pre-wrap;">${(message || 'None').replace(/</g, '&lt;')}</td></tr>
    </table>
  </div>
</div>`;

    emailSender.sendEmail({
      to: process.env.NOTIFY_EMAIL || 'puretyclinicshop@gmail.com',
      subject: `FMT Consultation Request: ${name.trim().replace(/[^\x20-\x7E]/g, '')}`,
      html,
      skipFooter: true
    }).catch(e => console.log('[fmt-request] email notification failed:', e.message));

    // Webhook relay to cash.bot for iMessage alerts (osascript only works on macOS)
    if (CASHBOT_WEBHOOK) {
      fetch(CASHBOT_WEBHOOK, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), phone: phone || null, condition: condition || null })
      }).catch(e => console.log('[fmt-request] webhook relay failed:', e.message));
    }

    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── FMT Requests List (admin) ───────────────────────────────
app.get('/api/fmt-requests', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const requests = db.prepare('SELECT * FROM purety_fmt_requests ORDER BY created_at DESC').all();
    res.json(requests);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Newsletter Subscribe ────────────────────────────────────
app.post('/api/subscribe', (req, res) => {
  const { email, name, source } = req.body;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Valid email is required' });
  }
  try {
    const cleanEmail = email.trim().toLowerCase();
    const result = db.prepare('INSERT OR IGNORE INTO purety_subscribers (email, name, source) VALUES (?, ?, ?)').run(cleanEmail, name || null, source || 'footer');

    // Send welcome email #1 if new subscriber
    if (result.changes > 0) {
      (async () => {
        try {
          const w1Path = path.join(__dirname, 'emails', 'welcome-sequence', 'welcome-1.html');
          if (!fs.existsSync(w1Path)) { console.log('[email] welcome-1.html missing, skipping'); return; }
          const welcomeHtml = fs.readFileSync(w1Path, 'utf8');
          await emailSender.sendEmail({
            to: cleanEmail,
            subject: 'Welcome to Purety Clinic Shop — 10% Off Your First Order',
            html: welcomeHtml,
            from: 'Purety Clinic Shop <puretyclinicshop@gmail.com>',
            skipFooter: true
          });
          db.prepare('UPDATE purety_subscribers SET welcome_email_stage = 1 WHERE email = ?').run(cleanEmail);
          console.log(`[email] Welcome #1 sent to ${cleanEmail}`);
        } catch (err) {
          console.error(`[email] Failed to send welcome #1 to ${cleanEmail}:`, err.message);
        }
      })();
    }

    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Subscribers List (admin) ────────────────────────────────
app.get('/api/subscribers', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const subs = db.prepare('SELECT * FROM purety_subscribers ORDER BY created_at DESC').all();
    res.json(subs);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Contacts API (admin) ────────────────────────────────────
app.get('/api/contacts', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const contacts = db.prepare('SELECT * FROM purety_contacts ORDER BY created_at DESC').all();
    res.json(contacts);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Orders API (admin) ─────────────────────────────────────
app.get('/api/orders', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const orders = db.prepare(`
      SELECT o.*, c.name as customer_name, c.email as customer_email, p.name as product_name
      FROM purety_orders o
      LEFT JOIN purety_customers c ON c.id = o.customer_id
      LEFT JOIN purety_products p ON p.id = o.product_id
      ORDER BY o.created_at DESC
    `).all();
    res.json(orders);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Create Order (checkout capture) ─────────────────────────
app.post('/api/orders', (req, res) => {
  try {
    const { name, email, items, total, promo } = req.body;
    if (!name || !email || !items || total === undefined || total === null) return res.status(400).json({ error: 'Missing fields' });
    // Upsert customer
    let customer = db.prepare('SELECT id FROM purety_customers WHERE email = ?').get(email);
    if (!customer) {
      const r = db.prepare('INSERT INTO purety_customers (name, email, source) VALUES (?, ?, ?)').run(name, email, 'checkout');
      customer = { id: r.lastInsertRowid };
    }
    // Create order for each item
    const orderIds = [];
    const itemList = JSON.parse(items);
    for (const item of itemList) {
      const r = db.prepare('INSERT INTO purety_orders (customer_id, product_id, quantity, total, status, notes) VALUES (?, ?, ?, ?, ?, ?)')
        .run(customer.id, item.id, item.qty, item.price * item.qty, 'pending', promo ? `promo:${promo}` : null);
      orderIds.push(r.lastInsertRowid);
    }
    const paypalBusiness = process.env.PAYPAL_BUSINESS || 'rebootbase@icloud.com';
    res.json({ ok: true, orderIds, customerId: customer.id, paypal_business: paypalBusiness });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── PayPal IPN (Instant Payment Notification) ──────────────
app.post('/api/paypal-ipn', async (req, res) => {
  // Immediately respond to PayPal
  res.sendStatus(200);

  try {
    const body = req.body;
    const paymentStatus = body.payment_status;
    const txnId = body.txn_id;
    const payerEmail = body.payer_email;
    const payerName = ((body.first_name || '') + ' ' + (body.last_name || '')).trim();
    const amount = parseFloat(body.mc_gross) || 0;
    const itemName = body.item_name || '';

    console.log(`[IPN] ${paymentStatus} — $${amount} from ${payerEmail} (${txnId})`);

    // Only record completed payments
    if (paymentStatus !== 'Completed') return;
    if (!txnId || !payerEmail) return;

    // Verify with PayPal
    const verifyBody = 'cmd=_notify-validate&' + require('querystring').stringify(body);
    const verifyRes = await fetch('https://www.paypal.com/cgi-bin/webscr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: verifyBody
    });
    const verifyText = await verifyRes.text();
    if (verifyText.trim() !== 'VERIFIED') {
      console.log('[IPN] Verification failed:', verifyText);
      return;
    }

    // Dedupe — skip if txn already recorded
    const existing = db.prepare('SELECT id FROM purety_orders WHERE notes LIKE ?').get(`%${txnId}%`);
    if (existing) { console.log('[IPN] Duplicate txn, skipping:', txnId); return; }

    // Find or create customer
    let customer = db.prepare('SELECT * FROM purety_customers WHERE email = ?').get(payerEmail.toLowerCase());
    if (!customer) {
      db.prepare('INSERT INTO purety_customers (name, email, source) VALUES (?, ?, ?)').run(payerName || null, payerEmail.toLowerCase(), 'paypal');
      customer = db.prepare('SELECT * FROM purety_customers WHERE email = ?').get(payerEmail.toLowerCase());
    }

    // Record the order
    db.prepare(
      'INSERT INTO purety_orders (customer_id, total, status, notes) VALUES (?, ?, ?, ?)'
    ).run(customer.id, amount, 'paid', `PayPal txn: ${txnId} | Items: ${itemName}`);

    // Update customer total_spent
    db.prepare('UPDATE purety_customers SET total_spent = total_spent + ?, first_purchase = COALESCE(first_purchase, datetime("now")) WHERE id = ?').run(amount, customer.id);

    console.log(`[IPN] Order recorded — $${amount} from ${payerName} (${payerEmail})`);

    // Notify via email
    emailSender.sendEmail({
      to: process.env.NOTIFY_EMAIL || 'puretyclinicshop@gmail.com',
      subject: `New Order! $${amount.toFixed(2)} from ${payerName || payerEmail}`,
      html: `<div style="font-family:Arial,sans-serif;padding:20px;"><h2 style="color:#2d5016;">New Purety Order</h2><p><strong>Customer:</strong> ${(payerName || 'Unknown').replace(/</g,'&lt;')} (${payerEmail.replace(/</g,'&lt;')})</p><p><strong>Amount:</strong> $${amount.toFixed(2)}</p><p><strong>Items:</strong> ${itemName.replace(/</g,'&lt;')}</p><p><strong>PayPal TXN:</strong> ${txnId}</p></div>`,
      skipFooter: true
    }).catch(e => console.log('[IPN] Email notification failed:', e.message));

    // Webhook relay to cashbot for order alerts
    if (CASHBOT_WEBHOOK) {
      fetch(CASHBOT_WEBHOOK.replace('fmt-alert', 'order-alert'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'order', amount, name: payerName, email: payerEmail, items: itemName, txnId })
      }).catch(e => console.log('[IPN] Order webhook relay failed:', e.message));
    }

  } catch (e) {
    console.error('[IPN] Error processing:', e.message);
  }
});

// ─── Stats (admin dashboard) ─────────────────────────────────
app.get('/api/stats', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const products = db.prepare('SELECT COUNT(*) as count FROM purety_products').get().count;
    const subscribers = db.prepare('SELECT COUNT(*) as count FROM purety_subscribers').get().count;
    const fmtRequests = db.prepare('SELECT COUNT(*) as count FROM purety_fmt_requests').get().count;
    const contacts = db.prepare('SELECT COUNT(*) as count FROM purety_contacts').get().count;
    const orders = db.prepare('SELECT COUNT(*) as count FROM purety_orders').get().count;
    const reviews = db.prepare('SELECT COUNT(*) as count FROM purety_reviews').get().count;
    const pageviews = db.prepare('SELECT COUNT(*) as count FROM purety_pageviews').get().count;
    res.json({ products, subscribers, fmtRequests, contacts, orders, reviews, pageviews });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Settings API (admin-only) ───────────────────────────────
app.get('/api/admin/settings/:key', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(req.params.key);
    res.json({ value: row?.value || '' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/admin/settings/:key', (req, res) => {
  if (req.body.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const value = (req.body.value || '').toString().substring(0, 500);
    db.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=datetime('now')")
      .run(req.params.key, value);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Ad Drafts API (Google Ads RSA format) ───────────────────
app.get('/api/ads', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const ads = db.prepare('SELECT * FROM purety_ad_drafts ORDER BY created_at DESC').all();
    res.json(ads.map(a => ({
      ...a,
      headlines: JSON.parse(a.headlines || '[]'),
      descriptions: JSON.parse(a.descriptions || '[]'),
      sitelinks: a.sitelinks ? JSON.parse(a.sitelinks) : null,
      callouts: a.callouts ? JSON.parse(a.callouts) : null,
      keywords: a.keywords ? JSON.parse(a.keywords) : null,
    })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/ads/:id', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const ad = db.prepare('SELECT * FROM purety_ad_drafts WHERE id = ?').get(req.params.id);
    if (!ad) return res.status(404).json({ error: 'Ad not found' });
    ad.headlines = JSON.parse(ad.headlines || '[]');
    ad.descriptions = JSON.parse(ad.descriptions || '[]');
    if (ad.sitelinks) ad.sitelinks = JSON.parse(ad.sitelinks);
    if (ad.callouts) ad.callouts = JSON.parse(ad.callouts);
    if (ad.keywords) ad.keywords = JSON.parse(ad.keywords);
    res.json(ad);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/ads', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const { campaign_name, ad_group, headlines, descriptions, final_url, path1, path2, sitelinks, callouts, keywords, match_type, bid_strategy, daily_budget, target_locations, notes } = req.body;
    if (!campaign_name || !ad_group || !headlines || !descriptions || !final_url) return res.status(400).json({ error: 'Missing required fields' });
    const result = db.prepare('INSERT INTO purety_ad_drafts (campaign_name, ad_group, headlines, descriptions, final_url, path1, path2, sitelinks, callouts, keywords, match_type, bid_strategy, daily_budget, target_locations, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(
      campaign_name, ad_group, JSON.stringify(headlines), JSON.stringify(descriptions), final_url, path1 || null, path2 || null,
      sitelinks ? JSON.stringify(sitelinks) : null, callouts ? JSON.stringify(callouts) : null, keywords ? JSON.stringify(keywords) : null,
      match_type || 'PHRASE', bid_strategy || 'MAXIMIZE_CONVERSIONS', daily_budget || null, target_locations || null, notes || null
    );
    res.json({ ok: true, id: result.lastInsertRowid });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/ads/:id', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const { campaign_name, ad_group, headlines, descriptions, final_url, path1, path2, sitelinks, callouts, keywords, match_type, bid_strategy, daily_budget, target_locations, status, notes } = req.body;
    db.prepare('UPDATE purety_ad_drafts SET campaign_name=?, ad_group=?, headlines=?, descriptions=?, final_url=?, path1=?, path2=?, sitelinks=?, callouts=?, keywords=?, match_type=?, bid_strategy=?, daily_budget=?, target_locations=?, status=?, notes=?, updated_at=datetime("now") WHERE id=?').run(
      campaign_name, ad_group, JSON.stringify(headlines), JSON.stringify(descriptions), final_url, path1 || null, path2 || null,
      sitelinks ? JSON.stringify(sitelinks) : null, callouts ? JSON.stringify(callouts) : null, keywords ? JSON.stringify(keywords) : null,
      match_type || 'PHRASE', bid_strategy || 'MAXIMIZE_CONVERSIONS', daily_budget || null, target_locations || null, status || 'DRAFT', notes || null, req.params.id
    );
    const ad = db.prepare('SELECT * FROM purety_ad_drafts WHERE id = ?').get(req.params.id);
    if (!ad) return res.status(404).json({ error: 'Ad not found' });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/ads/:id', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const result = db.prepare('DELETE FROM purety_ad_drafts WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Ad not found' });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/ads/export/google', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const ads = db.prepare('SELECT * FROM purety_ad_drafts WHERE status IN (?, ?) ORDER BY campaign_name, ad_group').all('APPROVED', 'DRAFT');
    const exported = ads.map(a => ({
      campaign: { name: a.campaign_name, budget: a.daily_budget, bidStrategy: a.bid_strategy, targetLocations: a.target_locations },
      adGroup: { name: a.ad_group, keywords: JSON.parse(a.keywords || '[]').map(k => ({ text: k, matchType: a.match_type })) },
      ad: {
        type: a.ad_type,
        headlines: JSON.parse(a.headlines || '[]'),
        descriptions: JSON.parse(a.descriptions || '[]'),
        finalUrl: a.final_url,
        path1: a.path1, path2: a.path2
      },
      extensions: {
        sitelinks: a.sitelinks ? JSON.parse(a.sitelinks) : [],
        callouts: a.callouts ? JSON.parse(a.callouts) : []
      }
    }));
    res.json({ format: 'google_ads_api_v18', ads: exported, exportedAt: new Date().toISOString() });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Google Ads API (live account) ───────────────────────────
app.get('/api/google-ads/test', async (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const result = await googleAds.testConnection();
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/google-ads/campaigns', async (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const campaigns = await googleAds.listCampaigns();
    res.json(campaigns);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/google-ads/ads', async (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const ads = await googleAds.listAds(req.query.campaign_id);
    res.json(ads);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/google-ads/performance', async (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const days = parseInt(req.query.days) || 30;
    const perf = await googleAds.getAccountPerformance(days);
    res.json(perf || { error: 'No performance data' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/ads/export/csv', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const drafts = db.prepare('SELECT * FROM purety_ad_drafts').all();
    if (drafts.length === 0) return res.status(404).json({ error: 'No drafts' });

    let campaignCsv = 'Campaign,Campaign Daily Budget,Campaign Type,Bid Strategy Type,Campaign Status,Networks\n';
    let adGroupCsv = 'Campaign,Ad Group,Ad Group Type,Max CPC,Ad Group Status\n';
    let adCsv = 'Campaign,Ad Group,Headline 1,Headline 2,Headline 3,Headline 4,Headline 5,Headline 6,Headline 7,Headline 8,Headline 9,Headline 10,Headline 11,Headline 12,Headline 13,Headline 14,Headline 15,Description 1,Description 2,Description 3,Description 4,Final URL,Path 1,Path 2,Ad Status\n';
    let kwCsv = 'Campaign,Ad Group,Keyword,Match Type,Max CPC,Keyword Status\n';

    const seenCampaigns = new Set();
    drafts.forEach(d => {
      const headlines = JSON.parse(d.headlines);
      const descriptions = JSON.parse(d.descriptions);
      const keywords = JSON.parse(d.keywords);

      if (!seenCampaigns.has(d.campaign_name)) {
        seenCampaigns.add(d.campaign_name);
        campaignCsv += `"${d.campaign_name}",${d.daily_budget},Search,Manual CPC,Paused,"Google Search;Search Partners"\n`;
      }

      adGroupCsv += `"${d.campaign_name}","${d.ad_group}",Standard,,Enabled\n`;

      const h = headlines.slice(0, 15).map(t => `"${t.substring(0, 30).replace(/"/g, '""')}"`);
      while (h.length < 15) h.push('');
      const desc = descriptions.slice(0, 4).map(t => `"${t.substring(0, 90).replace(/"/g, '""')}"`);
      while (desc.length < 4) desc.push('');
      adCsv += `"${d.campaign_name}","${d.ad_group}",${h.join(',')},${desc.join(',')},${d.final_url},${d.path1 || ''},${d.path2 || ''},Enabled\n`;

      keywords.forEach(kw => {
        const mt = (d.match_type || 'PHRASE').toLowerCase();
        const formatted = mt === 'exact' ? `[${kw}]` : mt === 'broad' ? kw : `"${kw}"`;
        kwCsv += `"${d.campaign_name}","${d.ad_group}",${formatted},${mt.charAt(0).toUpperCase() + mt.slice(1)},,Active\n`;
      });
    });

    const output = `=== CAMPAIGNS ===\n${campaignCsv}\n=== AD GROUPS ===\n${adGroupCsv}\n=== ADS (Responsive Search Ads) ===\n${adCsv}\n=== KEYWORDS ===\n${kwCsv}`;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="purety-google-ads-import.csv"');
    res.send(output);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ─── Dynamic Sitemap ─────────────────────────────────────────
app.get('/sitemap.xml', (req, res) => {
  const products = db.prepare('SELECT id, name, slug, image_urls, updated_at FROM purety_products').all();
  const today = new Date().toISOString().split('T')[0];
  const escXml = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n';
  xml += `  <url><loc>https://puretyclinicshop.com/</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>\n`;
  xml += `  <url><loc>https://puretyclinicshop.com/bundles.html</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>\n`;
  xml += `  <url><loc>https://puretyclinicshop.com/practitioners.html</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>0.9</priority></url>\n`;
  xml += `  <url><loc>https://puretyclinicshop.com/about.html</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>\n`;
  xml += `  <url><loc>https://puretyclinicshop.com/contact.html</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>\n`;
  xml += `  <url><loc>https://puretyclinicshop.com/shipping.html</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>0.5</priority></url>\n`;
  xml += `  <url><loc>https://puretyclinicshop.com/faq.html</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>\n`;
  xml += `  <url><loc>https://puretyclinicshop.com/blog</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>\n`;
  // Category collection pages — clean URLs
  try {
    const { toSlug } = slugs.getCategorySlugMap();
    Object.values(toSlug).forEach(cSlug => {
      xml += `  <url><loc>https://puretyclinicshop.com/collections/${cSlug}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>\n`;
    });
  } catch(e) {}
  // Product pages — clean URLs (with image entries and per-product lastmod)
  const testKitIds = new Set(db.prepare("SELECT id FROM purety_products WHERE category='Testing & Diagnostics'").all().map(r => r.id));
  products.forEach(p => {
    if (!p.slug) return;
    const prio = testKitIds.has(p.id) ? '0.9' : '0.7';
    const lastmod = (p.updated_at || today).substring(0, 10);
    const firstImg = (p.image_urls || '').split(',')[0].trim();
    let imgBlock = '';
    if (firstImg && /^https?:/i.test(firstImg)) {
      imgBlock = `\n    <image:image><image:loc>${escXml(firstImg)}</image:loc><image:title>${escXml(p.name)}</image:title></image:image>`;
    }
    xml += `  <url><loc>https://puretyclinicshop.com/products/${p.slug}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>${prio}</priority>${imgBlock}</url>\n`;
  });
  // Blog posts
  try {
    const posts = db.prepare("SELECT slug, updated_at FROM purety_blog_posts WHERE status='published'").all();
    posts.forEach(p => {
      const mod = (p.updated_at || today).substring(0,10);
      xml += `  <url><loc>https://puretyclinicshop.com/blog/${p.slug}</loc><lastmod>${mod}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>\n`;
    });
  } catch(e) {}
  xml += '</urlset>';
  res.set('Content-Type', 'application/xml');
  res.send(xml);
});

// ─── Blog: list + detail routes ──────────────────────────────
function renderBlogList() {
  const posts = db.prepare("SELECT slug, title, excerpt, hero_image, author, published_at FROM purety_blog_posts WHERE status='published' ORDER BY published_at DESC").all();
  const itemListLd = { '@context':'https://schema.org', '@type':'CollectionPage', name:'Purety Clinic Journal', url:'https://puretyclinicshop.com/blog', mainEntity: { '@type':'ItemList', numberOfItems: posts.length, itemListElement: posts.map((p,i)=>({ '@type':'ListItem', position:i+1, url:'https://puretyclinicshop.com/blog/'+p.slug, name:p.title })) } };
  const esc = str => String(str||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const itemsHtml = posts.map(p => {
    const date = new Date(p.published_at).toLocaleDateString('en-US', { year:'numeric', month:'long', day:'numeric' });
    const img = p.hero_image ? `<img src="${esc(p.hero_image)}" alt="${esc(p.title)}" loading="lazy">` : '';
    return `<article class="blog-card"><a href="/blog/${p.slug}">${img}<div class="blog-card-body"><h3>${esc(p.title)}</h3><p class="blog-meta">${date} · ${esc(p.author||'Purety Clinic')}</p><p class="blog-excerpt">${esc(p.excerpt||'')}</p><span class="read-more">Read article &rarr;</span></div></a></article>`;
  }).join('\n');
  const tplPath = path.join(__dirname, 'public', 'blog-template.html');
  let html = fs.readFileSync(tplPath, 'utf8');
  html = html.replace(/<!--TITLE-->/g, 'Health & Wellness Journal — Purety Clinic');
  html = html.replace(/<!--DESCRIPTION-->/g, 'Health and wellness articles from Dr. Dena and Jonathan Birch covering supplements, diagnostic testing, children\'s health, and whole-body wellness.');
  html = html.replace('<!--CANONICAL-->', 'https://puretyclinicshop.com/blog');
  html = html.replace('<!--OG_URL-->', 'https://puretyclinicshop.com/blog');
  html = html.replace(/<!--OG_IMAGE-->/g, posts[0] && posts[0].hero_image ? posts[0].hero_image : 'https://puretyclinicshop.myshopify.com/cdn/shop/files/logocolour.png');
  const blogBreadcrumb = { '@context':'https://schema.org','@type':'BreadcrumbList', itemListElement:[
    { '@type':'ListItem', position:1, name:'Home', item:'https://puretyclinicshop.com/' },
    { '@type':'ListItem', position:2, name:'Journal', item:'https://puretyclinicshop.com/blog' }
  ]};
  html = html.replace('<!--JSONLD-->', '<script type="application/ld+json">' + JSON.stringify(itemListLd) + '</script>\n<script type="application/ld+json">' + JSON.stringify(blogBreadcrumb) + '</script>\n<script type="application/ld+json">' + JSON.stringify({
    '@context':'https://schema.org','@type':'Blog','name':'Purety Clinic Journal','url':'https://puretyclinicshop.com/blog',
    'blogPost': posts.map(p => ({ '@type':'BlogPosting', headline: p.title, url: 'https://puretyclinicshop.com/blog/' + p.slug, datePublished: p.published_at, author: { '@type':'Person', name: p.author || 'Dr. Dena & Jonathan Birch' } }))
  }) + '</script>');
  html = html.replace('<!--CONTENT-->', `<header class="blog-header"><h1>Health & Wellness Journal</h1><p>Evidence-informed articles on supplements, diagnostic testing, and whole-body wellness from Dr. Dena and Jonathan Birch.</p></header><div class="blog-grid">${itemsHtml || '<p style="text-align:center;color:#666">No articles yet. Check back soon.</p>'}</div>`);
  return html;
}

function renderBlogPost(post) {
  const date = new Date(post.published_at).toLocaleDateString('en-US', { year:'numeric', month:'long', day:'numeric' });
  const dateISO = new Date(post.published_at).toISOString();
  const tplPath = path.join(__dirname, 'public', 'blog-template.html');
  let html = fs.readFileSync(tplPath, 'utf8');
  const safeTitle = (post.title||'').replace(/"/g,'&quot;').replace(/</g,'&lt;');
  const escAttr = s => String(s||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const autoExcerpt = (post.excerpt||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().substring(0,160);
  const safeExcerpt = escAttr(post.meta_description || autoExcerpt);
  const canonical = `https://puretyclinicshop.com/blog/${post.slug}`;
  const metaTitle = escAttr(post.meta_title || `${post.title} — Purety Clinic`);
  html = html.replace(/<!--TITLE-->/g, metaTitle);
  html = html.replace(/<!--DESCRIPTION-->/g, safeExcerpt);
  html = html.replace('<!--CANONICAL-->', canonical);
  html = html.replace('<!--OG_URL-->', canonical);
  html = html.replace(/<!--OG_IMAGE-->/g, post.hero_image || 'https://puretyclinicshop.myshopify.com/cdn/shop/files/logocolour.png');
  const ld = { '@context':'https://schema.org','@type':'Article', headline: post.title, description: post.excerpt || '', image: post.hero_image || undefined, author: { '@type':'Person', name: post.author || 'Dr. Dena & Jonathan Birch' }, publisher: { '@type':'Organization', name: 'Purety Clinic', logo: { '@type':'ImageObject', url: 'https://puretyclinicshop.myshopify.com/cdn/shop/files/logocolour.png' } }, datePublished: dateISO, dateModified: post.updated_at ? new Date(post.updated_at).toISOString() : dateISO, mainEntityOfPage: { '@type':'WebPage', '@id': canonical } };
  const breadcrumbLd = { '@context':'https://schema.org','@type':'BreadcrumbList', itemListElement:[
    { '@type':'ListItem', position:1, name:'Home', item:'https://puretyclinicshop.com/' },
    { '@type':'ListItem', position:2, name:'Journal', item:'https://puretyclinicshop.com/blog' },
    { '@type':'ListItem', position:3, name: post.title, item: canonical }
  ]};
  html = html.replace('<!--JSONLD-->', '<script type="application/ld+json">' + JSON.stringify(ld) + '</script>\n<script type="application/ld+json">' + JSON.stringify(breadcrumbLd) + '</script>');
  const heroHtml = post.hero_image ? `<img class="post-hero" src="${post.hero_image}" alt="${safeTitle}">` : '';
  // Related articles
  const others = db.prepare("SELECT slug, title, hero_image FROM purety_blog_posts WHERE status='published' AND slug != ? ORDER BY published_at DESC LIMIT 3").all(post.slug);
  const esc = str => String(str||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const related = others.length ? `<aside class="blog-related"><h3>More from the Journal</h3><div class="blog-grid">${others.map(o => `<article class="blog-card"><a href="/blog/${o.slug}">${o.hero_image ? '<img src="'+esc(o.hero_image)+'" alt="'+esc(o.title)+'" loading="lazy">' : ''}<div class="blog-card-body"><h3>${esc(o.title)}</h3><span class="read-more">Read &rarr;</span></div></a></article>`).join('')}</div></aside>` : '';
  // Related products: token-match against title+excerpt+body
  let relatedProductsHtml = '';
  try {
    const stop = new Set(['the','a','an','and','of','to','for','with','by','our','your','from','in','on','is','it','this','that','at','as','be','what','who','how','why','when']);
    const hay = ((post.title||'') + ' ' + (post.excerpt||'') + ' ' + (post.body||'').replace(/<[^>]+>/g,' ')).toLowerCase();
    const tokens = Array.from(new Set(hay.split(/[^a-z0-9]+/).filter(t => t && t.length > 3 && !stop.has(t)))).slice(0, 40);
    const allProds = db.prepare("SELECT id, slug, name, image_urls, price, category FROM purety_products WHERE price > 0 AND slug IS NOT NULL AND slug != ''").all();
    const scored = allProds.map(p => {
      const t = ((p.name||'') + ' ' + (p.category||'')).toLowerCase();
      let score = 0;
      tokens.forEach(tk => { if (t.indexOf(tk) !== -1) score++; });
      return { p, score };
    }).filter(x => x.score > 0).sort((a,b) => b.score - a.score).slice(0, 4);
    if (scored.length > 0) {
      relatedProductsHtml = `<aside class="blog-products" aria-label="Related products" style="margin:48px 0 0;padding:32px 0;border-top:1px solid var(--border)"><h3 style="font-family:'Playfair Display',serif;font-size:24px;color:var(--text);margin:0 0 18px">Featured in this article</h3><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:18px">${scored.map(({p}) => { const im = (p.image_urls||'').split(',')[0]||''; return `<a href="/products/${esc(p.slug)}" style="text-decoration:none;color:inherit;display:block;border:1px solid var(--border);border-radius:6px;overflow:hidden;background:#fff">${im ? `<div style="aspect-ratio:1;overflow:hidden;background:var(--cream)"><img src="${esc(im)}" alt="${esc(p.name)}" width="300" height="300" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover"></div>` : ''}<div style="padding:12px"><div style="font-family:'Karla',sans-serif;font-size:14px;line-height:1.3;color:var(--text);margin-bottom:6px">${esc(p.name)}</div><div style="font-family:'Inter',sans-serif;font-size:14px;font-weight:600;color:var(--gold)">$${Number(p.price).toFixed(2)}</div></div></a>`; }).join('')}</div></aside>`;
    }
  } catch(e) { /* skip */ }
  const breadcrumbHtml = `<nav aria-label="Breadcrumb" style="font-size:13px;font-family:'Karla',sans-serif;color:var(--muted);margin-bottom:20px"><a href="/" style="color:var(--gold)">Home</a> <span style="color:var(--light-text);margin:0 6px">/</span> <a href="/blog" style="color:var(--gold)">Journal</a> <span style="color:var(--light-text);margin:0 6px">/</span> <span>${safeTitle}</span></nav>`;
  const ctaBlock = relatedProductsHtml || `<div class="post-cta"><a href="/collections.html" class="btn">Shop Our Products</a></div>`;
  const content = `${breadcrumbHtml}<article class="blog-post">${heroHtml}<header class="post-header"><p class="post-meta">${date} · ${post.author||'Purety Clinic'}</p><h1>${safeTitle}</h1>${post.excerpt ? '<p class="post-lede">'+post.excerpt+'</p>' : ''}</header><div class="post-body">${post.body || ''}</div>${ctaBlock}</article>${related}`;
  // GSC verification meta (env-driven) — inject before </head>, since CANONICAL placeholder was already replaced above
  const gsc = process.env.GOOGLE_SITE_VERIFICATION ? `<meta name="google-site-verification" content="${escAttr(process.env.GOOGLE_SITE_VERIFICATION)}">\n` : '';
  if (gsc) html = html.replace('</head>', gsc + '</head>');
  html = html.replace('<!--CONTENT-->', content);
  return html;
}

app.get('/api/blog-posts', (req, res) => {
  try {
    const limit = Math.max(1, Math.min(20, parseInt(req.query.limit) || 10));
    const category = (req.query.category || '').toString().toLowerCase().trim();
    let posts = [];
    if (category) {
      // Category-aware related posts: match tokens against title/excerpt/body
      const tokens = category.split(/[\s&,\-]+/).filter(t => t.length > 2);
      if (tokens.length) {
        const like = tokens.map(() => "(LOWER(title) LIKE ? OR LOWER(excerpt) LIKE ? OR LOWER(body) LIKE ?)").join(' OR ');
        const params = [];
        tokens.forEach(t => { const p = '%'+t+'%'; params.push(p,p,p); });
        posts = db.prepare(`SELECT slug, title, excerpt, hero_image, author, published_at FROM purety_blog_posts WHERE status='published' AND (${like}) ORDER BY published_at DESC LIMIT ?`).all(...params, limit);
      }
    }
    if (posts.length < limit) {
      const have = new Set(posts.map(p => p.slug));
      const fill = db.prepare("SELECT slug, title, excerpt, hero_image, author, published_at FROM purety_blog_posts WHERE status='published' ORDER BY published_at DESC LIMIT ?").all(limit);
      for (const p of fill) { if (!have.has(p.slug) && posts.length < limit) posts.push(p); }
    }
    res.json({ posts });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// ─── Blog Admin CRUD ────────────────────────────────────────
app.get('/api/admin/blog-posts', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const posts = db.prepare("SELECT * FROM purety_blog_posts ORDER BY published_at DESC").all();
    res.json({ posts });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/admin/blog-posts', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  const { slug, title, excerpt, body, hero_image, author, status, published_at, meta_title, meta_description } = req.body || {};
  if (!slug || !title || !body) return res.status(400).json({ error: 'slug, title, body required' });
  try {
    db.prepare(`INSERT INTO purety_blog_posts (slug, title, excerpt, body, hero_image, author, status, published_at, meta_title, meta_description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      slug, title, excerpt || '', body, hero_image || '', author || 'Purety Clinic',
      status || 'published', published_at || new Date().toISOString(),
      meta_title || null, meta_description || null
    );
    const post = db.prepare("SELECT * FROM purety_blog_posts WHERE slug = ?").get(slug);
    res.json(post);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/admin/blog-posts/:slug', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  const { title, excerpt, body, hero_image, author, status, published_at, meta_title, meta_description } = req.body || {};
  try {
    const r = db.prepare(`UPDATE purety_blog_posts SET title=?, excerpt=?, body=?, hero_image=?, author=?, status=?, published_at=?, meta_title=?, meta_description=?, updated_at=datetime('now') WHERE slug=?`)
      .run(title, excerpt || '', body, hero_image || '', author || 'Purety Clinic', status || 'published', published_at || new Date().toISOString(), meta_title || null, meta_description || null, req.params.slug);
    if (!r.changes) return res.status(404).json({ error: 'Not found' });
    const post = db.prepare("SELECT * FROM purety_blog_posts WHERE slug = ?").get(req.params.slug);
    res.json(post);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/admin/blog-posts/:slug', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const r = db.prepare("DELETE FROM purety_blog_posts WHERE slug = ?").run(req.params.slug);
    if (!r.changes) return res.status(404).json({ error: 'Not found' });
    res.json({ ok: true });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

app.get('/blog', (req, res) => {
  logPageview(req);
  try { res.send(renderBlogList()); } catch(e) { console.error('[blog list]', e.message); res.status(500).send('Blog unavailable'); }
});
app.get('/blog/', (req, res) => res.redirect(301, '/blog'));
app.get('/blog/:slug', (req, res) => {
  logPageview(req);
  try {
    const post = db.prepare("SELECT * FROM purety_blog_posts WHERE slug = ? AND status='published'").get(req.params.slug);
    if (!post) return res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
    res.send(renderBlogPost(post));
  } catch(e) { console.error('[blog post]', e.message); res.status(500).sendFile(path.join(__dirname, 'public', '404.html')); }
});

// ─── Chat Widget API ─────────────────────────────────────────
app.post('/api/chat', async (req, res) => {
  try {
    const { message, sessionId, page, history } = req.body;
    if (!message || typeof message !== 'string') return res.status(400).json({ error: 'Message required' });
    const cleanMsg = message.trim().substring(0, 500);
    if (!cleanMsg) return res.status(400).json({ error: 'Empty message' });

    const products = db.prepare('SELECT id, name, description, price, category, image_urls, stock_status FROM purety_products WHERE stock_status != ? ORDER BY name').all('out_of_stock');
    const categories = [...new Set(products.map(p => p.category).filter(Boolean))];

    const productContext = products.map(p => {
      const desc = (p.description || '').substring(0, 80);
      return `- ${p.name} ($${parseFloat(p.price||0).toFixed(2)}, ${p.category}) [ID:${p.id}] ${desc}`;
    }).join('\n');

    const systemPrompt = `You are the Purety Clinic Shop assistant. You help customers find the right health products from Dr. Dena & Jonathan Birch's curated line of doctor-formulated supplements, children's remedies, and diagnostic testing kits based in Santa Barbara, CA.

ABOUT PURETY CLINIC:
- Founded by Dr. Dena and Dr. Jonathan Birch (holistic physicians)
- Specializes in children's health, gut health, immune support, and diagnostic testing
- Products are doctor-formulated with clinically-informed dosing
- Safe, clean formulations for both kids and adults
- Ships from the U.S., free shipping on orders $120+

PRODUCT CATEGORIES: ${categories.join(', ')}

AVAILABLE PRODUCTS:
${productContext}

KEY PRODUCTS TO HIGHLIGHT:
- Children's Home Health Care Kit ($320) - comprehensive kit with Dr. Dena's proprietary herbal formulas
- Individual children's remedies (~$40 each) - fever, cough, congestion, ear, tummy formulas
- Food Sensitivity Test ($275) - 209 foods IgG4 panel
- Complete Wellness Panel ($2,031) - comprehensive diagnostic testing
- Kids vitamins and supplements ($20-30) - daily wellness essentials

RULES:
1. Be warm, knowledgeable, and concise (2-3 sentences max per response)
2. Recommend specific products when relevant - include the product name and price
3. When recommending products, include the product ID in this format so the system can show cards: [PRODUCT:id]
4. Never diagnose or prescribe - suggest products and encourage consulting their healthcare provider
5. If asked about something outside your scope, direct them to the contact page
6. For checkout/order issues, direct to contact page or email
7. Always mention that products are doctor-formulated when relevant
8. Suggest follow-up questions to keep the conversation helpful

Respond in JSON format: {"reply": "your message", "productIds": [array of product IDs to show as cards], "suggestions": ["follow-up question 1", "follow-up question 2"]}`;

    const conversationContext = (history || []).slice(-6).map(m => `${m.role}: ${m.content}`).join('\n');
    const userPrompt = conversationContext ? `${conversationContext}\nuser: ${cleanMsg}` : cleanMsg;

    const aiAvailable = await ai.isAIAvailableAsync();

    let reply, productIds = [], suggestions = [];

    if (aiAvailable) {
      const raw = await ai.aiCall(systemPrompt, userPrompt, { maxTokens: 400, temperature: 0.6 });
      if (raw) {
        try {
          let cleaned = raw.trim();
          if (cleaned.startsWith('```')) cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
          const parsed = JSON.parse(cleaned);
          reply = parsed.reply || raw;
          productIds = parsed.productIds || [];
          suggestions = parsed.suggestions || [];
        } catch {
          reply = raw.replace(/\[PRODUCT:\d+\]/g, '').trim();
          const idMatches = raw.match(/\[PRODUCT:(\d+)\]/g);
          if (idMatches) productIds = idMatches.map(m => parseInt(m.match(/\d+/)[0]));
        }
      }
    }

    if (!reply) {
      const result = getSmartFallback(cleanMsg, products, categories);
      reply = result.reply;
      productIds = result.productIds;
      suggestions = result.suggestions;
    }

    const matchedProducts = productIds.length > 0
      ? products.filter(p => productIds.includes(p.id)).slice(0, 3)
      : [];

    if (sessionId) {
      try {
        db.prepare(`INSERT INTO purety_chat_sessions (id, messages, page) VALUES (?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET messages = ?, page = ?, updated_at = datetime('now')`)
          .run(sessionId, JSON.stringify([...(history||[]).slice(-20), { role: 'user', content: cleanMsg }, { role: 'assistant', content: reply }]),
               page || '/', JSON.stringify([...(history||[]).slice(-20), { role: 'user', content: cleanMsg }, { role: 'assistant', content: reply }]), page || '/');
      } catch(e) {}
    }

    res.json({ reply, products: matchedProducts, suggestions: suggestions.slice(0, 3) });
  } catch (err) {
    console.error('[chat] Error:', err.message);
    res.status(500).json({ reply: "I'm having a moment — please try again or browse our products directly!", suggestions: ["Show me your best sellers", "Tell me about testing kits"] });
  }
});

function getSmartFallback(msg, products, categories) {
  const lower = msg.toLowerCase();
  let reply = '';
  let productIds = [];
  let suggestions = [];

  if (/kid|child|children|baby|infant|pediatric/i.test(lower)) {
    const kids = products.filter(p => /children|kids|kid/i.test(p.category) || /children|kids|child/i.test(p.name));
    reply = "We have an amazing line of children's health products, all formulated by Dr. Dena Birch! Our Children's Home Health Care Kit is the most comprehensive option, and we also have individual remedies for specific needs like fever, cough, and tummy troubles.";
    productIds = kids.slice(0, 3).map(p => p.id);
    suggestions = ["Tell me about the Children's Health Kit", "What individual remedies do you have?", "Are these safe for toddlers?"];
  } else if (/test|testing|diagnostic|panel|sensitivity|food.*test/i.test(lower)) {
    const tests = products.filter(p => /testing|diagnostic/i.test(p.category));
    reply = "Our diagnostic testing kits let you get lab-quality insights from home. The Food Sensitivity Test checks 209 foods, and our Complete Wellness Panel gives you a comprehensive health picture. All tests are processed by certified labs.";
    productIds = tests.slice(0, 3).map(p => p.id);
    suggestions = ["How does the food sensitivity test work?", "What's included in the wellness panel?", "How long do results take?"];
  } else if (/vitamin|supplement|daily/i.test(lower)) {
    const vitamins = products.filter(p => /vitamin|supplement/i.test(p.category) || /vitamin/i.test(p.name));
    reply = "Our vitamins and supplements are doctor-formulated with clinically-informed dosing. We have options for both kids and adults, all made with clean, safe ingredients.";
    productIds = vitamins.slice(0, 3).map(p => p.id);
    suggestions = ["What vitamins do you recommend for kids?", "Do you have immune support options?", "What's your best seller?"];
  } else if (/gut|digest|probiotic|stomach|tummy/i.test(lower)) {
    const gut = products.filter(p => /gut/i.test(p.category) || /gut|digest|probiotic/i.test(p.name));
    reply = "Gut health is foundational to overall wellness! We carry doctor-selected probiotics, digestive support, and gut health formulas. Dr. Birch emphasizes gut health as a cornerstone of his practice.";
    productIds = gut.slice(0, 3).map(p => p.id);
    suggestions = ["What probiotic do you recommend?", "Help with digestive issues", "Tell me about gut health for kids"];
  } else if (/immune|cold|flu|sick/i.test(lower)) {
    const immune = products.filter(p => /immune/i.test(p.category) || /immune/i.test(p.name));
    reply = "Immune support is one of our specialties! We have both daily maintenance formulas and acute support options, all doctor-formulated for maximum effectiveness.";
    productIds = immune.slice(0, 3).map(p => p.id);
    suggestions = ["Best immune support for kids?", "Daily immune maintenance", "What do you recommend for cold season?"];
  } else if (/shipping|ship|deliver/i.test(lower)) {
    reply = "We ship from the U.S. with free shipping on orders over $120! Standard shipping typically arrives in 3-5 business days. You can check our shipping page for full details.";
    suggestions = ["What's your return policy?", "Help me find a product", "Tell me about your testing kits"];
  } else if (/price|cost|expensive|cheap|afford|budget/i.test(lower)) {
    reply = "Our products range from everyday essentials starting around $20 for kids' vitamins, to comprehensive testing panels. The Children's Home Health Care Kit at $320 is our most popular bundle and offers the best value for families.";
    suggestions = ["What's your most affordable option?", "Tell me about the children's kit", "Do you offer bundles?"];
  } else if (/hello|hi|hey|help|start/i.test(lower)) {
    reply = "Welcome to Purety Clinic Shop! I can help you find the right supplements, learn about our diagnostic tests, or answer questions about Dr. Birch's formulations. What are you looking for today?";
    suggestions = ["What's best for kids' health?", "Tell me about your testing kits", "Help me find the right supplement"];
  } else {
    const searchTerms = lower.split(/\s+/).filter(w => w.length > 3);
    const matches = products.filter(p => searchTerms.some(t => (p.name || '').toLowerCase().includes(t) || (p.description || '').toLowerCase().includes(t) || (p.category || '').toLowerCase().includes(t)));
    if (matches.length > 0) {
      reply = `I found some products that might be what you're looking for! Here are my top recommendations:`;
      productIds = matches.slice(0, 3).map(p => p.id);
      suggestions = ["Tell me more about this product", "What else do you recommend?", "Help me with something else"];
    } else {
      reply = "I'd love to help you find the right product! We specialize in children's health, diagnostic testing, gut health, immune support, and doctor-formulated supplements. What health goal are you working toward?";
      suggestions = ["What's best for kids' health?", "Tell me about your testing kits", "Browse all categories"];
    }
  }

  return { reply, productIds, suggestions };
}

// ─── Shopify Inventory Sync (public storefront API) ──────────
app.get('/api/shopify/test', async (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  const result = await shopifySync.testConnection();
  res.json(result);
});

app.get('/api/shopify/sync', async (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  console.log('[shopify] Manual sync triggered');
  const result = await shopifySync.syncInventory();
  console.log('[shopify] Sync result:', JSON.stringify(result));
  res.json(result);
});

app.get('/api/shopify/status', (req, res) => {
  if (req.query.pw !== ADMIN_PW) return res.status(401).json({ error: 'Unauthorized' });
  res.json(shopifySync.getStatus());
});

app.get('/api/shopify/variants', (req, res) => {
  try {
    const row = db.prepare("SELECT value FROM settings WHERE key = 'shopify_variant_map'").get();
    res.json(row ? JSON.parse(row.value) : {});
  } catch(e) { res.json({}); }
});

// ─── SPA fallback for sub-routes ─────────────────────────────
// FMT routes DISABLED Mar 6 2026 per Chase directive
app.get('/fmt', (req, res) => res.redirect('/'));
app.get('/fmt/', (req, res) => res.redirect('/'));
app.get('/updates', (req, res) => res.sendFile(path.join(__dirname, 'public', 'updates', 'index.html')));
app.get('/updates/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'updates', 'index.html')));

// ─── Custom 404 ──────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});

// ─── Start ───────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n  ┌─────────────────────────────────────────────┐`);
  console.log(`  │  PURETY CLINIC SERVER                        │`);
  console.log(`  │  Running on port ${PORT}                        │`);
  console.log(`  │  Health: http://localhost:${PORT}/api/health     │`);
  console.log(`  │  Shop:   http://localhost:${PORT}/               │`);
  console.log(`  │  Tests:  http://localhost:${PORT}/?category=Testing  │`);
  console.log(`  └─────────────────────────────────────────────┘\n`);
});
