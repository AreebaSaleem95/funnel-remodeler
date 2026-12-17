# Production Deployment & Operations Checklist — Oakline Quote Funnel

This runbook governs safe production rollout for the **Kitchen & Bath Remodeling Automated Quote Funnel** (`C:\Eta logics web\oakline-quote-funnel`).

> **Safety Mandate:** Never enable `EMAIL_LIVE_SENDING=true` or run migrations against a production database without explicit written authorization and verified credentials.

---

## 1. Production Environment-Variable Checklist

Configure all variables in Vercel **Project Settings → Environment Variables** (Production scope). Never commit `.env` or secrets to Git.

| Variable | Required | Production Requirement |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_APP_URL` | Yes | Exact public HTTPS URL (e.g. `https://quotes.clientdomain.com`), no trailing slash |
| `DEFAULT_TENANT_SLUG` | Yes | Active tenant slug (e.g. `oakline-kitchen-bath` for demo, or contractor slug) |
| `DATABASE_URL` | Yes | **Neon Pooled** PostgreSQL 16 TLS URL (`-pooler...neon.tech/neondb?sslmode=require&pgbouncer=true`) for serverless runtime |
| `DIRECT_URL` | Yes | **Neon Direct** (unpooled) PostgreSQL 16 TLS URL (`...neon.tech/neondb?sslmode=require`) used by `prisma migrate deploy` |
| `SESSION_SECRET` | Yes | `openssl rand -hex 48` (≥ 32 chars; non-placeholder; enforced fail-closed in production) |
| `CRON_SECRET` | Yes | `openssl rand -hex 32` (≥ 16 chars; Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`) |
| `BOOKING_WEBHOOK_SECRET` | Yes | `openssl rand -hex 32` (exact secret configured in Cal.com webhook settings) |
| `BOOKING_URL` | Yes | Live Cal.com consultation booking URL |
| `EMAIL_LIVE_SENDING` | Yes | Keep `false` during initial smoke deploy; flip to `true` ONLY after Resend domain verification + approval |
| `RESEND_API_KEY` | When live | Live Resend API key (`re_...`) scoped to sending access |
| `EMAIL_FROM` | When live | Verified non-`example.com` sender domain (e.g. `Contractor Name <quotes@clientdomain.com>`) |
| `OWNER_NOTIFICATION_EMAIL` | Yes | Contractor inbox for instant new-lead alerts |
| `SEED_ADMIN_EMAIL` | Seed only | Admin email for initial tenant bootstrap (remove/rotate after provisioning) |
| `SEED_ADMIN_PASSWORD` | Seed only | Strong unique password (≥ 16 chars; PBKDF2-hashed in `admin_users`) |
| `INTERNAL_ALERT_EMAIL` | Recommended | Eta Logics ops email notified automatically when Google Sheets or Webhook deliveries fail |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | For Sheets | Shared Eta Logics Google Service Account JSON (raw or base64; never exposed to client bundle) |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Alt Sheets | Service account email (if not supplying `GOOGLE_SERVICE_ACCOUNT_JSON`) |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | Alt Sheets | Service account PEM private key (if not supplying `GOOGLE_SERVICE_ACCOUNT_JSON`) |
| `OAKLINE_DEMO_SPREADSHEET_ID` | Demo only | Optional dedicated demo Google Sheet ID shared with the Eta Logics service account |

---

## 2. PostgreSQL Provisioning Instructions

1. Provision a managed **PostgreSQL 16** database (Neon, Supabase, AWS RDS, or Railway) with TLS enforced (`sslmode=require`) and automated daily point-in-time backups enabled.
2. Create a dedicated least-privilege application role (not superuser) owning only the quote-funnel database.
3. For Vercel serverless deployments, configure a connection pooler (e.g., Neon PgBouncer URL with `?sslmode=require&pgbouncer=true&connection_limit=1` for runtime `DATABASE_URL`, and direct non-pooled connection URL when running `prisma migrate deploy`).
4. Never share credentials or databases with the separate Python `Remodeler-FollowUp-System`.

---

## 3. Neon PostgreSQL Migration & Verification Instructions

Run migrations **before** switching production traffic or enabling Cron (`prisma/schema.prisma` automatically uses `DIRECT_URL` for migrations and `DATABASE_URL` for pooled runtime queries):

```bash
# 1. Apply committed Prisma migrations non-destructively (uses DIRECT_URL)
npx prisma migrate deploy

# 2. Verify migration status
npx prisma migrate status

# 3. Run non-destructive Neon connectivity, schema & rolled-back CRUD probe
npm run db:verify-neon
```

- Never run `prisma migrate dev`, `prisma db push --force-reset`, or `prisma migrate reset` against production.
- Only run `npm run db:seed` on a fresh demo/staging database, never blindly over live customer tenants.

---

## 4. Vercel Deployment Instructions

1. Connect the repository directory (`oakline-quote-funnel`) to a Vercel project using the **Next.js** framework preset (Node.js 20+ / 22+).
2. Confirm Build Command: `npm run build` (`prisma generate && next build`).
3. Add all Production Environment Variables from Section 1 with `EMAIL_LIVE_SENDING=false` initially.
4. Confirm `vercel.json` & 15-minute external scheduler (`cron-job.org`):
   - `vercel.json` runs a **daily** safety cron (`0 9 * * *`) → `GET /api/cron/follow-ups` (`maxDuration: 60`, `dynamic: "force-dynamic"`), compatible with the **Vercel Free (Hobby) plan**.
   - For **every-15-minute** execution on Vercel Free, configure a free [cron-job.org](https://cron-job.org) job:
     - **URL:** `https://<your-domain>/api/cron/follow-ups`
     - **Method:** `GET` or `POST`
     - **Schedule:** Every 15 minutes (`*/15 * * * *`)
     - **Custom Header:** `Authorization: Bearer <CRON_SECRET>`
   - Verify `cron-job.org` receives HTTP `200` with `{ "success": true, "stats": ..., "deliveryStats": ... }`.
5. Deploy to Preview first, verify smoke tests, then promote to Production.

---

## 5. Resend Domain Verification Instructions

1. In Resend Dashboard → **Domains**, add the contractor's sending domain (e.g. `mail.clientdomain.com` or `clientdomain.com`).
2. Add the DNS records provided by Resend (SPF TXT, DKIM TXT/CNAME, DMARC TXT) and wait until status is **Verified**.
3. Create a scoped sending-only API key (`RESEND_API_KEY`).
4. Update `EMAIL_FROM` (and `tenants.sender_email` in PostgreSQL) to match the verified domain.
5. With explicit approval, set `EMAIL_LIVE_SENDING=true` and test **only** with an internal verified test email address before opening to homeowners.

---

## 6. Cal.com Webhook Setup Instructions

1. In Cal.com → **Settings → Developer → Webhooks**, create a new webhook:
   - **Subscriber URL:** `https://<your-domain>/api/webhooks/booking`
   - **Event Triggers:** `BOOKING_CREATED`, `BOOKING_RESCHEDULED`, `BOOKING_CANCELLED`
   - **Secret:** Set identical to `BOOKING_WEBHOOK_SECRET`
2. Ensure the booking link passes `leadId` (already appended automatically by `emails/templates.ts` as `?name=...&email=...&leadId=...`).
3. Send a test booking from Cal.com using a test email address and verify HTTP `200`, `bookingStatus: "booked"`, and automatic cancellation of pending `scheduled_follow_ups`.

---

## 7. Production Smoke-Test Checklist

Execute immediately after deployment (while `EMAIL_LIVE_SENDING=false` first, then with an internal test address once live sending is authorized):

- [ ] `GET /api/health` returns `200` with `status: "healthy"`, `database: "connected"`, and expected `emailMode`.
- [ ] Security headers present (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`).
- [ ] `/` and `/quote` render cleanly over HTTPS on desktop and mobile with all 4 images loaded.
- [ ] Submit a test quote with an internal test email → redirects to `/thank-you?leadId=...`.
- [ ] `GET /api/leads` unauthenticated returns `401 Unauthorized`.
- [ ] Sign in at `/admin` → confirm `oakline_admin_session` cookie has `HttpOnly`, `Secure`, `SameSite=Strict`.
- [ ] Inspect the test lead in `/admin/leads/[id]`: Customer Confirmation & Owner Notification logged; Day 1/3/7 scheduled in UTC.
- [ ] Verify `GET /api/cron/follow-ups` without Bearer token returns `401`, and with `Authorization: Bearer $CRON_SECRET` returns `200` with `stats`.
- [ ] Verify `POST /api/webhooks/booking` with invalid signature returns `401`.
- [ ] Verify one-click `/api/unsubscribe?token=...` suppresses pending follow-ups.
- [ ] Confirm `/api/demo/simulate-follow-up` returns `403` on any tenant with `isDemo: false`.

---

## 8. Rollback Procedure

1. **Immediate Email Safety Shutoff (Zero Downtime):** Set `EMAIL_LIVE_SENDING=false` in Vercel Production Environment Variables and redeploy/trigger instant rollback — all outgoing emails immediately revert to safe simulation mode without losing incoming leads.
2. **Application Code Rollback:** In Vercel → **Deployments**, locate the previous verified production deployment and click **Promote to Production** (instant atomic rollback).
3. **Database Rollback (Only if a schema change caused failure):**
   - Never drop tables or delete live lead data.
   - Take an immediate logical backup (`pg_dump --format=custom`) before any manual recovery.
   - Prefer forward-fix migrations over destructive rollbacks; if restoring a full point-in-time snapshot is required, pause incoming traffic / Cron first, restore into a clean database, verify row counts, and update `DATABASE_URL`.
