# Purety Clinic Server

## Overview
A standalone Node.js/Express server for Purety Clinic — includes an e-commerce shop, product management, newsletter subscribers, FMT booking (disabled Mar 2026), contact forms, admin/analytics dashboard, and Google Ads API integration.

## Architecture

- **Runtime**: Node.js 20
- **Framework**: Express.js
- **Database**: SQLite via better-sqlite3 (stored at `data/purety.db`)
- **Email**: SendGrid (via `@sendgrid/mail`)
- **Ads**: Google Ads API (via `google-ads-api`)
- **Frontend**: Static HTML files in `public/`
- **Port**: 5000

## Key Files

- `server.js` — Main Express server, all routes and API endpoints
- `db.js` — SQLite database initialization and schema (includes purety_ad_drafts table)
- `email-sender.js` — SendGrid email wrapper
- `google-ads.js` — Google Ads API client (test connection, list campaigns/ads, performance)
- `ai.js` — AI integration helper
- `public/` — Static HTML frontend pages
- `emails/` — HTML email templates
- `data/purety.db` — SQLite database (auto-created on first run)

## Environment Variables

- `PORT` — Server port (default: 5000)
- `ADMIN_PW` — Admin password for protected routes (default: BIRCH)
- `SENDGRID_API_KEY` — SendGrid API key for emails
- `FROM_EMAIL` — From address for emails
- `NOTIFY_EMAIL` — Notification recipient email
- `CASHBOT_WEBHOOK` — Webhook URL for iMessage alerts via cash.bot
- `DB_PATH` — Custom SQLite database path
- `SHOPIFY_STORE_DOMAIN` — Shopify store domain (puretyclinicshop.myshopify.com)
- `SHOPIFY_ACCESS_TOKEN` — Shopify Admin API access token
- `GOOGLE_ADS_CLIENT_ID` — Google Ads OAuth client ID
- `GOOGLE_ADS_CLIENT_SECRET` — Google Ads OAuth client secret
- `GOOGLE_ADS_DEVELOPER_TOKEN` — Google Ads developer token
- `GOOGLE_ADS_REFRESH_TOKEN` — Google Ads OAuth refresh token
- `GOOGLE_ADS_CUSTOMER_ID` — Google Ads customer ID (no dashes)

## Shopify Integration

### Inventory Sync
- **Module**: `shopify-sync.js` — syncs stock status and prices from Shopify storefront
- **Method**: Public storefront API (`puretyclinicshop.com/products.json`) — no authentication needed
- **Matched**: 110 of 118 Shopify products matched to local DB products by fuzzy name matching
- **Sync trigger**: `GET /api/shopify/sync?pw=BIRCH` — manual sync
- **Test**: `GET /api/shopify/test?pw=BIRCH` — connection test
- **Status**: `GET /api/shopify/status?pw=BIRCH` — last sync info
- **Data synced**: stock_status (in_stock/out_of_stock) and price updates from Shopify variant data

### Shopify Checkout
- **Flow**: Cart → CHECKOUT button → redirect to `puretyclinicshop.com/cart/{variant_id}:{qty},...`
- **Variant map**: `settings.shopify_variant_map` stores local product ID → Shopify variant ID mapping (110 products)
- **API**: `GET /api/shopify/variants` — returns variant map for cart.html
- **Promo codes**: If a promo code is active, it's passed as `?discount=CODE` in the Shopify URL (Shopify must have matching discount configured)
- **Unmapped products**: US BioTek test kits (IDs 120-127) are not on Shopify; users get an alert to contact for ordering
- **No modal**: Checkout button redirects directly to Shopify — no name/email modal needed (Shopify collects customer info)

## Chat Widget

An AI-powered chat assistant is embedded on all customer-facing pages (`public/chat-widget.js`). It:
- Recommends products based on customer questions
- Shows product cards with images, prices, and links
- Provides follow-up suggestion buttons
- Works with AI (Gemini/OpenAI/Anthropic) when an API key is configured, or falls back to smart keyword-matching
- Stores chat sessions in `purety_chat_sessions` table
- To enable AI: set `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY` in env/settings

## API Endpoints

- `POST /api/chat` — Chat widget endpoint (accepts message, returns reply + product cards + suggestions)
- `GET /api/health` — Health check
- `GET/POST /api/products` — Product listing and creation
- `GET/PUT/DELETE /api/products/:id` — Product management
- `GET/POST /api/reviews` — Product reviews
- `GET /api/analytics` — Page view analytics (admin)
- `GET /api/inventory` — Inventory status
- `GET /api/customers` — Customer list (admin)
- `GET/POST /api/updates` — Progress updates dashboard
- `POST /api/contact` — Contact form submission
- `POST /api/fmt-request` — FMT consultation (DISABLED Mar 2026)
- `GET /api/subscribers` — Newsletter subscribers (admin)
- `POST /api/subscribe` — Newsletter signup
- `POST /api/orders` — Create checkout order (internal tracking)
- `GET /api/shopify/variants` — Shopify variant ID map for checkout redirect
- `GET/POST /api/ads` — Ad draft management (admin)
- `GET/PUT/DELETE /api/ads/:id` — Individual ad draft CRUD (admin)
- `GET /api/ads/export/google` — Export ads in Google Ads API v18 format (admin)
- `GET /api/google-ads/test` — Test Google Ads API connection (admin)
- `GET /api/google-ads/campaigns` — List live Google Ads campaigns (admin)
- `GET /api/google-ads/ads` — List live ads (admin)
- `GET /api/google-ads/performance` — Account performance metrics (admin)

## Ad Campaigns (Drafts)

6 Responsive Search Ad drafts seeded for Birch's priority products:
1. **Purety - Children Health / Children Home Care Kit** — $25/day, flagship $320 kit
2. **Purety - Children Health / Individual Children Remedies** — $20/day, $40 herbal tinctures
3. **Purety - Diagnostic Testing / Food Sensitivity Test** — $30/day, $275 IgG4 panel
4. **Purety - Diagnostic Testing / Complete Wellness Panel** — $20/day, $2,031 bundle
5. **Purety - Brand / Purety Clinic Shop Brand** — $15/day, brand awareness
6. **Purety - Supplements / Kids Vitamins** — $15/day, entry-level $20-30 products

Total suggested daily budget: $125/day

## Product Sections (Accordions)

Product detail pages display expandable accordion sections scraped from Shopify product pages:
- **DB table**: `purety_product_sections` — stores section_title, section_content (HTML), sort_order per product_id
- **Sections**: Description, Ingredients, Benefits, How to take, Shipping and returns (varies per product)
- **Coverage**: 112 products have scraped sections (502 total); US BioTek test kits (120-127) and Dutch tests use their own description format
- **API**: `GET /api/products/:id` includes `sections` array in response
- **Rendering**: product.html shows Description content inline, other sections as expandable accordions; fallback Shipping & Returns accordion for products without Shopify sections
- **Scraper**: `scrape-sections.js` — re-run to refresh sections from Shopify

## Test Kit Products (IDs 120-126)

7 US BioTek diagnostic test kits with structured data:
- **DB column `analytes`**: JSON object mapping category names to arrays of marker names
- **Product-specific images**: Each kit has unique product images from US BioTek (not generic DBS Kit)
- **Product page rendering**: `renderAnalytesSection()` in product.html displays categorized analyte lists with switchable category buttons below the main description tabs
- Kits: GI Standard (120), 96 IgG4 Food Sensitivity (121), EndoInsight PLUS (122), MycoToxin (123), NutriStat Basic (124), 62 Organic Acids (125), All-Tox/MOE-Tox (126)
- **Complete Wellness Testing Bundle (127)**: All-Tox + 96 IgG4 + GI Standard + EndoInsight PLUS + NutriStat Basic at 5% off ($2,024.45 vs $2,131.00)
- "Bundle & Save" volume discount is hidden for all Testing & Diagnostics products

## Workflow
- **Start application**: `node server.js` on port 5000 (webview)

## Deployment
- Target: VM (always-running, uses local SQLite file)
- Run: `node server.js`
