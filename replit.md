# Purety Clinic Server

## Overview
A standalone Node.js/Express server for Purety Clinic — includes an e-commerce shop, product management, newsletter subscribers, FMT booking (disabled Mar 2026), contact forms, and an admin/analytics dashboard.

## Architecture

- **Runtime**: Node.js 20
- **Framework**: Express.js
- **Database**: SQLite via better-sqlite3 (stored at `data/purety.db`)
- **Email**: SendGrid (via `@sendgrid/mail`)
- **Frontend**: Static HTML files in `public/`
- **Port**: 5000

## Key Files

- `server.js` — Main Express server, all routes and API endpoints
- `db.js` — SQLite database initialization and schema
- `email-sender.js` — SendGrid email wrapper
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

## API Endpoints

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

## Workflow
- **Start application**: `node server.js` on port 5000 (webview)

## Deployment
- Target: VM (always-running, uses local SQLite file)
- Run: `node server.js`
