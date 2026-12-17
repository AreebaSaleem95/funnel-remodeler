# Oakline Kitchen & Bath — Automated Quote Funnel

A reusable, multi-tenant automated quote funnel for US kitchen and bathroom remodeling contractors, built with **Next.js (App Router)**, **React**, **TypeScript**, **Tailwind CSS**, **PostgreSQL**, **Prisma ORM**, and **Resend**.

Demonstrates the complete lead-capture, instant confirmation, owner alerting, booking suppression, and durable Day 1 / Day 3 / Day 7 automated follow-up workflow using the fictional demo contractor **Oakline Kitchen & Bath** — with zero GoHighLevel, n8n, or no-code dependencies.

---

## Architecture & Scheduler Reuse

Before building this Next.js application, the existing Eta Logics Python repository (`C:\Remodeler-FollowUp-System`) was audited:
- `app/services/scheduling_policy.py` (`SchedulingPolicy`)
- `app/services/followup_engine.py` (`FollowUpEngineService`)
- `app/services/dispatcher_service.py` (`FollowUpDispatcherService`)
- `app/models/followup.py` (`FollowUpSchedule`, `MessageLog`, `DispatchStatus`)

**Reuse Approach (Option C — TypeScript/Prisma Adaptation):**
The verified scheduling and reliability patterns were adapted cleanly into `lib/scheduler/policy.ts` and `lib/scheduler/follow-up-scheduler.ts` so this funnel deploys natively as a Vercel-compatible Next.js + Prisma + PostgreSQL app while preserving:
- Durable UTC follow-up schedules in PostgreSQL (`scheduled_follow_ups`) with unique `(tenant_id, lead_id, sequence_day)` and `idempotency_key`.
- Concurrency-safe batch claiming via `SELECT ... FOR UPDATE SKIP LOCKED` inside a Prisma transaction (`pending -> processing` before external email calls).
- Pre-send live re-verification of tenant active state, booking status, unsubscribe status, and `email_logs` idempotency.
- Optional tenant-local quiet hours (8 AM–8 PM) and Sunday exclusion (`SchedulingPolicy` parity).
- Bounded retry backoff for temporary Resend outages without ever losing a saved lead.

---

## Core Workflow

1. Homeowner opens `/` (or `/quote`) and submits a kitchen/bath quote request.
2. `POST /api/leads` validates input (Zod, US phone, 5-digit ZIP, honeypot, sliding-window rate limit, 10-minute duplicate guard).
3. Lead + durable `IntegrationDelivery` jobs (`owner_email` always, plus `google_sheets` and/or `webhook` when enabled) + Day 1 (+24h), Day 3 (+72h), and Day 7 (+168h) `ScheduledFollowUp` rows (when `emailConsent=true` AND tenant `followUpEmailsEnabled=true`) are saved atomically in PostgreSQL.
4. Immediately triggers **Customer Confirmation** (with configurable Cal.com booking URL) and processes durable lead routing (**Owner Notification**, **Google Sheets API v4 append**, and **Signed Outbound Webhook / Zapier**). Each destination runs independently with bounded retries, idempotency, and internal Eta Logics failure alerts (`INTERNAL_ALERT_EMAIL`) without ever losing the PostgreSQL lead backup.
5. Homeowner is redirected to `/thank-you` with their Reference ID and direct consultation booking button.
6. Cron (`GET` or `POST /api/cron/follow-ups` with `Authorization: Bearer <CRON_SECRET>`) dispatches due follow-ups AND retries any pending failed integration deliveries.
7. If the homeowner books via Cal.com (`POST /api/webhooks/booking`, HMAC-SHA256 verified) or an authorized admin marks the lead **Booked** (`POST /api/bookings`), all remaining pending follow-ups are immediately cancelled/suppressed.
8. If a homeowner clicks the one-click unsubscribe link (`GET /api/unsubscribe?token=...`), or a tenant switches **Automated Follow-Up Emails** OFF in `/admin/settings`, all pending marketing follow-ups are suppressed while preserving transactional confirmations, owner alerts, and PostgreSQL/Sheet/Webhook backups.

---

## Client Integrations & Lead Routing (`/admin/settings`)

The quote funnel is a **lead-capture and routing platform**, not a replacement CRM. Every client keeps their existing CRM or Google Sheet while PostgreSQL stores a complete backup of every lead:

1. **Google Sheets Export (Shared Eta Logics Service Account):**
   - Configured server-side via `GOOGLE_SERVICE_ACCOUNT_JSON` (raw or base64 JSON) or `GOOGLE_SERVICE_ACCOUNT_EMAIL` + `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`.
   - Each remodeling client shares their dedicated Google Sheet with the shared service account email as **Editor** and enters their Spreadsheet ID + Tab Name in `/admin/settings`.
   - Columns exported (`A:K`): `Lead ID`, `Created At`, `Customer Name`, `Email`, `Phone`, `Project Type`, `Project Description`, `ZIP Code`, `Budget`, `Booking Status`, `Lead Source`.
   - Formula injection is neutralized and Column A (`Lead ID`) is checked before appending so retries never create duplicate rows.
2. **Configurable Outbound Webhook (Zapier-ready):**
   - One HTTPS-only webhook URL per tenant with optional HMAC-SHA256 signing secret (`X-Oakline-Signature-256`) and stable `X-Oakline-Idempotency-Key`.
   - Strict anti-SSRF protection blocks HTTP, `localhost`, `.local`/`.internal`, private/loopback/link-local IPv4/IPv6 ranges, and DNS resolutions to private IPs.
   - 10-second timeout, HTTP status + response logging, bounded retry backoff, and a **Send Test Webhook** button in `/admin/settings`.
3. **Per-Tenant Follow-Up Email ON/OFF Switch:**
   - Default `ON`. Turning OFF immediately suppresses all pending marketing follow-ups for that tenant and stops new leads from scheduling Day 1/3/7 follow-ups. Turning ON again applies only to newly submitted eligible leads and never resurrects historical suppressed jobs.
4. **Always-On Client Email Alerts & Failure Monitoring:**
   - Every new lead always queues and sends an `owner_email` notification regardless of Google Sheets or Webhook status.
   - Any Google Sheets or Webhook failure logs the error, queues automatic retries, emails `INTERNAL_ALERT_EMAIL`, and exposes one-click manual retry in `/admin/settings`.

---

## Local Setup Instructions

### 1. Prerequisites
- Node.js 20+ (tested on Node 24)
- PostgreSQL 16 (local, Docker, Neon, Supabase, or Railway)

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your local PostgreSQL connection strings and random secrets:

```bash
cp .env.example .env
```

Required variables:

| Variable | Description |
| :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | Public base URL (e.g. `http://localhost:3000` or `https://your-domain.com`) |
| `DEFAULT_TENANT_SLUG` | Default tenant slug (`oakline-kitchen-bath`) |
| `DATABASE_URL` | Neon PostgreSQL **pooled** connection string (`?sslmode=require&pgbouncer=true`) for application runtime |
| `DIRECT_URL` | Neon PostgreSQL **direct** (unpooled) connection string (`?sslmode=require`) for Prisma migrations |
| `TEST_DATABASE_URL` | Separate PostgreSQL database URL for automated integration tests |
| `EMAIL_LIVE_SENDING` | Safety flag: keep `false` until domain is verified and live sending is approved |
| `RESEND_API_KEY` | Resend API key (only used when `EMAIL_LIVE_SENDING=true`) |
| `EMAIL_FROM` | Verified sender address (e.g. `Oakline Kitchen & Bath <quotes@verified-domain.com>`) |
| `OWNER_NOTIFICATION_EMAIL` | Contractor email that receives new lead alerts |
| `BOOKING_URL` | Configurable Cal.com consultation URL |
| `BOOKING_WEBHOOK_SECRET` | HMAC-SHA256 signing secret for `POST /api/webhooks/booking` |
| `CRON_SECRET` | 32+ char Bearer secret protecting `/api/cron/follow-ups` |
| `SESSION_SECRET` | 64+ char secret for signing HttpOnly admin session cookies |
| `SEED_ADMIN_EMAIL` | Initial admin email created by `prisma/seed.ts` |
| `SEED_ADMIN_PASSWORD` | Initial admin password hashed with PBKDF2-HMAC-SHA256 |
| `INTERNAL_ALERT_EMAIL` | Eta Logics internal ops inbox alerted if Google Sheets or Webhook delivery fails |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Shared Eta Logics Google Service Account JSON (raw JSON or base64-encoded; server-side only) |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Alternative to JSON: shared Google Service Account `client_email` |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | Alternative to JSON: shared Google Service Account PEM `private_key` |
| `OAKLINE_DEMO_SPREADSHEET_ID` | Optional dedicated Google Sheet ID for live demo verification |

### 3. Install Dependencies, Migrate, and Seed

```bash
npm install
npx prisma generate
npx prisma migrate deploy
npm run db:seed
```

### 4. Run Locally

```bash
npm run dev
```

- Landing page (Version 1): `http://localhost:3000`
- Editorial Scroll-Storytelling Showcase (Version 2): `http://localhost:3000/v2`
- Dedicated quote form: `http://localhost:3000/quote`
- Admin dashboard: `http://localhost:3000/admin` (sign in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`)
- Health check: `http://localhost:3000/api/health`

---

## Testing

```bash
# TypeScript & ESLint
npm run typecheck
npm run lint

# Unit + PostgreSQL integration tests (runs against TEST_DATABASE_URL)
npm test

# Production build
npm run build

# Playwright end-to-end browser test (with app server running)
npm run test:e2e
```

---

## Resend, Cal.com, Cron & Vercel Deployment

1. **Resend Setup:** Verify your sending domain in Resend (SPF/DKIM/DMARC), set `RESEND_API_KEY`, `EMAIL_FROM`, and set `EMAIL_LIVE_SENDING=true` only after explicit approval and test-recipient verification.
2. **Cal.com Setup:** Set `BOOKING_URL` to your Cal.com event link, configure a Cal.com webhook pointing to `https://<your-domain>/api/webhooks/booking` subscribed to `BOOKING_CREATED`, `BOOKING_RESCHEDULED`, and `BOOKING_CANCELLED`, and set `BOOKING_WEBHOOK_SECRET` to match the Cal.com signing secret.
3. **Vercel Cron (`vercel.json`) + `cron-job.org` (Free-Tier 15-Min Schedule):**
   - `vercel.json` is configured with a **daily** backup schedule (`0 9 * * *`) so it deploys cleanly on the **Vercel Free (Hobby) plan**.
   - For **every-15-minute** follow-up & integration retry execution on Vercel Free, create a free job on [cron-job.org](https://cron-job.org):
     - **URL:** `https://<your-domain>/api/cron/follow-ups`
     - **Method:** `GET` (or `POST`)
     - **Schedule:** Every 15 minutes (`*/15 * * * *`)
     - **Request Header:** `Authorization: Bearer <YOUR_CRON_SECRET>`
   - Set `CRON_SECRET` (≥ 16 chars) in Vercel Environment Variables; unauthenticated calls return `401 Unauthorized`.
4. **Database Migrations in Production:** Run `npx prisma migrate deploy` against your production PostgreSQL database before promoting the deployment (never run `migrate dev` or `seed` blindly against production data). New client tenants default strictly to `isDemo = false`.

---

## Troubleshooting

- **Emails show `simulated_sent` instead of delivering to inbox:** Expected safety behavior while `EMAIL_LIVE_SENDING=false` or `RESEND_API_KEY` is a placeholder. Inspect the full rendered HTML inside `/admin/leads/[id]`.
- **`401 Unauthorized` on `/api/cron/follow-ups`:** Verify `CRON_SECRET` is at least 16 characters and passed via `Authorization: Bearer <CRON_SECRET>`.
- **`401 Invalid webhook signature` on `/api/webhooks/booking`:** Ensure the webhook signs the exact raw JSON body with HMAC-SHA256 using `BOOKING_WEBHOOK_SECRET` in header `x-cal-signature-256` or `x-webhook-signature`.
- **Database connection failed:** Verify PostgreSQL is listening on the host/port in `DATABASE_URL` and migrations have been applied (`npx prisma migrate deploy`).
