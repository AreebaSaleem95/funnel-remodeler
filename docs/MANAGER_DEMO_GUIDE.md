# Oakline Kitchen & Bath — Manager Demo Presentation Guide

**Project:** Kitchen & Bath Remodeling Automated Quote Funnel (Eta Logics)  
**Demo Company:** Oakline Kitchen & Bath *(100% fictional demo tenant — no real homeowners or live external emails)*  
**Mode:** Self-Contained Demo Mode (Simulated Resend Emails, Demo Google Sheets API, Demo Zapier Webhook Inspector, Demo Cal.com Consultation Picker)

---

## 1. Demo URLs (Local Production Preview)

| Page | URL | Purpose |
| :--- | :--- | :--- |
| **Public Remodeling Landing Page** | `http://127.0.0.1:3100/` | Premium contractor storefront + Quote Request Form with 1-click **"Demo: Fill Sample Homeowner"** helper |
| **Standalone Quote Form** | `http://127.0.0.1:3100/quote` | Direct ad-campaign landing page (`/quote?utm_source=google&utm_campaign=austin-kitchen`) |
| **Admin Overview Dashboard** | `http://127.0.0.1:3100/admin` | Live KPI metrics, lead pipeline, search & filters |
| **Integrations & Lead Routing** | `http://127.0.0.1:3100/admin/settings` | Google Sheets setup, Zapier Webhook config, Follow-Up Emails ON/OFF switch, Delivery Monitoring + Retry |
| **Manager Demo Studio** | `http://127.0.0.1:3100/admin/demo` | Live Demo Google Sheet grid (`A:K`), Demo Zapier HMAC-verified JSON payload inspector, Outage simulator, & **Reset Demo Data** |
| **Health Check API** | `http://127.0.0.1:3100/api/health` | Live PostgreSQL connectivity & email safety mode status |

> **Admin Sign-In Credentials:** Configured via `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in your local `.env` (never hardcoded in Git). To reset the admin password anytime, run `npm run admin:set-password`.

---

## 2. 3-Minute Manager Presentation Script

### Minute 1 — Homeowner Lead Capture & Instant Multi-Destination Routing
1. Open **`/`** and scroll through the Oakline Kitchen & Bath storefront to show it looks like a real US contractor's site (not a generic CRM template).
2. Click **"Demo: Fill Sample Homeowner"** on the quote form (or type custom details) and click **"Get Your Free Quote"**.
3. On **`/thank-you`**, point out:
   - Unique Reference ID saved in PostgreSQL immediately
   - Instant confirmation email logged (no GoHighLevel or n8n)
   - Click **"Inspect Lead in Admin Demo"** (or sign into `/admin`).

### Minute 2 — Live Demo Google Sheet, Zapier Webhook & Follow-Up Engine
4. Open **`/admin/demo` (Demo Studio)**:
   - Show the **Demo Google Sheet (`Leads` tab, columns `A`–`K`)** — the brand-new homeowner row is already appended with Lead ID column-A deduplication and formula-injection sanitization (plus CSV export).
   - Expand the top event in **Demo Zapier Catch Hook Inspector** — show the structured JSON payload (`customer`, `project`, `attribution`), stable `X-Oakline-Idempotency-Key`, and verified `X-Oakline-Signature-256` HMAC-SHA256 badge.
5. Open the lead in **`/admin/leads/[id]`**:
   - Preview the full HTML of both **Customer Confirmation** and **Owner Notification** emails.
   - Click **"Demo: Trigger Day 1"** to demonstrate the automated Day 1 / Day 3 / Day 7 follow-up sequence immediately.
   - Click **"Mark as Booked"** (or book a slot via **`/demo-booking?leadId=...`** from the Thank You page) → show **Day 3 and Day 7 immediately cancel automatically**.

### Minute 3 — Client Controls, Failure Resilience & One-Click Reset
6. Open **`/admin/settings` (Integrations)**:
   - Highlight the 4 routing cards: **PostgreSQL Backup (Always Active)**, **Client Email Alerts (Always Active)**, **Google Sheets Export**, and **Zapier / CRM Webhook**.
   - Click **"Test Google Sheet Connection"** and **"Test Webhook"** to show live health checks.
   - Locate **Trevor Caldwell's** pre-seeded failed Zapier webhook (`HTTP 503`) in **Integration Delivery Monitoring** — explain that the lead stayed safe in PostgreSQL, synced to Google Sheets, alerted the client by email, and emailed Eta Logics ops; then click **"Retry"** and watch it recover to `success` (`HTTP 200`).
   - Switch **Follow-Up Emails OFF → Save** to demonstrate instant suppression of pending marketing follow-ups while keeping confirmations & owner alerts active, then switch back **ON**.
7. Before your next presentation, click **"Reset Demo Data"** in **`/admin/demo`** to restore the spotless 6-lead demo environment in 1 click.

---

## 3. What Uses Demo APIs Now vs. Switching to Production

| Component | In This Demo | Switching to Live Client Production |
| :--- | :--- | :--- |
| **PostgreSQL Backup & Multi-Tenancy** | **100% Real** (PostgreSQL 16 + Prisma + `FOR UPDATE SKIP LOCKED`) | Point `DATABASE_URL` to managed PostgreSQL 16 (Neon/Supabase/RDS) |
| **Google Sheets Export** | **Demo Google Sheets API** (`demo_sheet_oakline_kitchen_bath` mirrored in PostgreSQL with exact 11-column schema & Lead ID dedupe) | Set `GOOGLE_SERVICE_ACCOUNT_JSON` on server, share client's real Google Sheet as Editor, paste real Spreadsheet ID in `/admin/settings` |
| **Zapier / CRM Webhook** | **Demo Zapier Catch Hook** (`demo://zapier/...` with real HMAC-SHA256 signing & optional HTTP 503 outage simulator) | Paste client's real `https://hooks.zapier.com/hooks/catch/...` URL in `/admin/settings` (full anti-SSRF protection active) |
| **Email Delivery (Resend)** | **Safe Simulation Mode** (`EMAIL_LIVE_SENDING=false`, full HTML preview logged in DB) | Verify domain in Resend, set `RESEND_API_KEY`, `EMAIL_FROM`, and set `EMAIL_LIVE_SENDING=true` after approval |
| **Consultation Booking (Cal.com)** | **Demo Consultation Picker** (`/demo-booking`) calling real booking cancellation logic | Set client's live `BOOKING_URL` and configure Cal.com webhook to `/api/webhooks/booking` with `BOOKING_WEBHOOK_SECRET` |
