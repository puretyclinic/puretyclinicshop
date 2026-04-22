#!/usr/bin/env node
const http = require('http');

const HOST = process.env.SEO_AUDIT_HOST || 'localhost';
const PORT = process.env.SEO_AUDIT_PORT || '5000';
const BASE = `http://${HOST}:${PORT}`;

function fetchUrl(p) {
  return new Promise((resolve, reject) => {
    http.get(BASE + p, res => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
    }).on('error', reject);
  });
}

const REQUIRED_TAGS = [
  { name: 'title', re: /<title>[^<]+<\/title>/i },
  { name: 'meta description', re: /<meta\s+name="description"\s+content="[^"]+"/i },
  { name: 'canonical', re: /<link\s+rel="canonical"\s+href="https?:\/\/[^"]+"/i },
  { name: 'og:title', re: /<meta\s+property="og:title"/i },
  { name: 'og:description', re: /<meta\s+property="og:description"/i },
  { name: 'og:url', re: /<meta\s+property="og:url"/i },
  { name: 'og:image', re: /<meta\s+property="og:image"/i },
  { name: 'twitter:card', re: /<meta\s+name="twitter:card"/i },
];

async function audit(p, opts = {}) {
  const r = await fetchUrl(p);
  const findings = [];
  if (r.status !== (opts.expect || 200)) findings.push(`status=${r.status} (expected ${opts.expect||200})`);
  for (const t of REQUIRED_TAGS) {
    if (opts.skip && opts.skip.includes(t.name)) continue;
    if (!t.re.test(r.body)) findings.push(`missing ${t.name}`);
  }
  if (opts.requireJsonLd) {
    for (const type of opts.requireJsonLd) {
      const re = new RegExp(`"@type"\\s*:\\s*"${type}"`);
      if (!re.test(r.body)) findings.push(`missing JSON-LD @type=${type}`);
    }
  }
  if (opts.requireHero) {
    const heroMatch = r.body.match(/<img[^>]*class="[^"]*hero-image[^"]*"[^>]*>|<img[^>]*id="mainImage"[^>]*>/i);
    if (!heroMatch) findings.push('missing hero/main image');
    else {
      const tag = heroMatch[0];
      if (!/\swidth=/i.test(tag)) findings.push('hero img missing width');
      if (!/\sheight=/i.test(tag)) findings.push('hero img missing height');
      if (!/fetchpriority="high"/i.test(tag)) findings.push('hero img missing fetchpriority=high');
    }
  }
  if (opts.requireBreadcrumbNav) {
    if (!/aria-label="Breadcrumb"/i.test(r.body)) findings.push('missing visible breadcrumb nav');
  }
  if (opts.checkImgAttrs) {
    // Parse all <img> tags in static HTML (skip JS-string-built imgs inside <script>)
    const noScripts = r.body.replace(/<script[\s\S]*?<\/script>/gi, '');
    const imgs = noScripts.match(/<img\b[^>]*>/gi) || [];
    let missingDim = 0, emptyAlt = 0, missingLazy = 0;
    for (const tag of imgs) {
      const isHero = /class="[^"]*hero-image[^"]*"|id="mainImage"|fetchpriority="high"|class="[^"]*header-icon[^"]*"/i.test(tag);
      const hasW = /\swidth=/i.test(tag);
      const hasH = /\sheight=/i.test(tag);
      if (!hasW || !hasH) missingDim++;
      const altMatch = tag.match(/\salt="([^"]*)"/i);
      if (!altMatch || altMatch[1].trim() === '') emptyAlt++;
      if (!isHero && !/loading="lazy"/i.test(tag) && !/fetchpriority=/i.test(tag)) missingLazy++;
    }
    if (missingDim > 0) findings.push(`${missingDim} <img> missing width/height`);
    if (emptyAlt > 0) findings.push(`${emptyAlt} <img> with empty alt`);
    if (missingLazy > 0) findings.push(`${missingLazy} non-hero <img> missing loading=lazy`);
  }
  return { path: p, status: r.status, findings };
}

(async () => {
  console.log(`SEO audit against ${BASE}\n`);
  const checks = [];
  checks.push(await audit('/', { requireJsonLd: ['Organization'], requireHero: true, checkImgAttrs: true }));
  checks.push(await audit('/about.html', { checkImgAttrs: true, skip: ['canonical'] }));
  checks.push(await audit('/start-here.html'));
  checks.push(await audit('/practitioners.html'));
  checks.push(await audit('/bundles.html'));
  checks.push(await audit('/shipping.html'));
  checks.push(await audit('/terms.html'));
  checks.push(await audit('/about.html'));
  checks.push(await audit('/contact.html'));
  checks.push(await audit('/faq.html'));
  checks.push(await audit('/privacy.html'));
  checks.push(await audit('/fmt/'));
  checks.push(await audit('/404.html', { expect: 200 }));
  checks.push(await audit('/blog', { requireJsonLd: ['CollectionPage','BreadcrumbList'] }));
  checks.push(await audit('/collections/skin-and-beauty', { requireJsonLd: ['CollectionPage','ItemList','BreadcrumbList'], requireBreadcrumbNav: true }));
  checks.push(await audit('/collections/testing-and-diagnostics', { requireJsonLd: ['CollectionPage','BreadcrumbList'], requireBreadcrumbNav: true }));

  // Audit a few real products via DB
  try {
    const db = require('../db');
    const prods = db.prepare("SELECT slug FROM purety_products WHERE slug IS NOT NULL AND slug != '' LIMIT 5").all();
    for (const p of prods) {
      checks.push(await audit('/products/' + p.slug, { requireJsonLd: ['Product','BreadcrumbList','FAQPage'], requireHero: true }));
    }
    const blogs = db.prepare("SELECT slug FROM purety_blog_posts WHERE status='published' LIMIT 2").all();
    for (const b of blogs) {
      checks.push(await audit('/blog/' + b.slug, { requireJsonLd: ['Article','BreadcrumbList'] }));
    }
  } catch(e) { console.warn('DB sample skipped:', e.message); }

  // Sitemap & robots
  const sm = await fetchUrl('/sitemap.xml');
  const smFindings = [];
  if (sm.status !== 200) smFindings.push(`status=${sm.status}`);
  if (!/xmlns:image/i.test(sm.body)) smFindings.push('missing image namespace');
  if (!/<image:image>/i.test(sm.body)) smFindings.push('no <image:image> entries');
  checks.push({ path:'/sitemap.xml', status: sm.status, findings: smFindings });

  const rb = await fetchUrl('/robots.txt');
  const rbFindings = [];
  if (!/Disallow:\s*\/admin/i.test(rb.body)) rbFindings.push('admin not disallowed');
  if (!/Disallow:\s*\/api/i.test(rb.body)) rbFindings.push('api not disallowed');
  if (!/Sitemap:/i.test(rb.body)) rbFindings.push('missing Sitemap directive');
  checks.push({ path:'/robots.txt', status: rb.status, findings: rbFindings });

  let pass = 0, fail = 0;
  for (const c of checks) {
    if (c.findings.length === 0) { pass++; console.log(`OK   ${c.path}`); }
    else { fail++; console.log(`FAIL ${c.path}  ->  ${c.findings.join('; ')}`); }
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail > 0 ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
