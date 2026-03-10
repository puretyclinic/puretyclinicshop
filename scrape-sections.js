const https = require('https');
const db = require('./db');

function fetchPage(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

function extractSections(html) {
  const sections = [];
  const parts = html.split('<summary class="accordion__title"');
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    const triggerEnd = part.indexOf('</summary>');
    if (triggerEnd === -1) continue;
    const triggerBlock = part.substring(0, triggerEnd);
    const svgIdx = triggerBlock.indexOf('<svg');
    const titleRaw = svgIdx > -1 ? triggerBlock.substring(0, svgIdx) : triggerBlock;
    const title = titleRaw.replace(/data-collapsible-trigger>/,'').replace(/<[^>]+>/g,'').trim();
    if (!title) continue;

    const contentMarker = 'data-collapsible-content>';
    const cIdx = part.indexOf(contentMarker);
    if (cIdx === -1) continue;
    const afterContent = part.substring(cIdx + contentMarker.length);
    
    let depth = 1;
    let pos = 0;
    while (depth > 0 && pos < afterContent.length) {
      const nextOpen = afterContent.indexOf('<div', pos);
      const nextClose = afterContent.indexOf('</div>', pos);
      if (nextClose === -1) break;
      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth++;
        pos = nextOpen + 4;
      } else {
        depth--;
        if (depth === 0) {
          const content = afterContent.substring(0, nextClose).trim();
          sections.push({ title, content });
        }
        pos = nextClose + 6;
      }
    }
  }
  return sections;
}

const sectionOrder = {
  'Description': 0, 'Ingredients': 1, 'Supplement Facts': 1,
  'Benefits': 2, 'How to take': 3, 'How to use': 3, 'Directions': 3,
  'Shipping and returns': 4
};

async function main() {
  const productsRes = await fetchPage('https://puretyclinicshop.com/products.json?limit=250');
  const products = JSON.parse(productsRes).products;
  console.log(`Found ${products.length} Shopify products to scrape`);

  const localProducts = db.prepare('SELECT id, name FROM purety_products').all();
  function normalize(s) { return (s||'').toLowerCase().replace(/[®™©\-–—''""]/g,'').replace(/\s+/g,' ').trim(); }

  const deleteSections = db.prepare('DELETE FROM purety_product_sections WHERE product_id = ?');
  const insert = db.prepare(`
    INSERT OR REPLACE INTO purety_product_sections (product_id, section_title, section_content, sort_order)
    VALUES (?, ?, ?, ?)
  `);

  let scraped = 0, sectionsTotal = 0;
  
  for (const sp of products) {
    const normShop = normalize(sp.title);
    const local = localProducts.find(lp => {
      const nl = normalize(lp.name);
      return nl === normShop || nl.includes(normShop) || normShop.includes(nl);
    });
    if (!local) continue;

    try {
      const url = `https://puretyclinicshop.com/products/${sp.handle}`;
      const html = await fetchPage(url);
      const sections = extractSections(html);
      
      if (sections.length > 0) {
        deleteSections.run(local.id);
        for (const sec of sections) {
          const order = sectionOrder[sec.title] !== undefined ? sectionOrder[sec.title] : 10;
          insert.run(local.id, sec.title, sec.content, order);
          sectionsTotal++;
        }
        scraped++;
        process.stdout.write(`\r  Scraped ${scraped} products, ${sectionsTotal} sections...`);
      }
      
      // Rate limit
      await new Promise(r => setTimeout(r, 200));
    } catch (e) {
      console.error(`\nError scraping ${sp.handle}: ${e.message}`);
    }
  }
  
  console.log(`\nDone! Scraped ${scraped} products, ${sectionsTotal} total sections`);
  
  // Show summary
  const counts = db.prepare(`
    SELECT section_title, COUNT(*) as cnt 
    FROM purety_product_sections 
    GROUP BY section_title 
    ORDER BY MIN(sort_order)
  `).all();
  console.log('\nSection counts:');
  counts.forEach(c => console.log(`  ${c.section_title}: ${c.cnt} products`));
}

main().catch(console.error);
