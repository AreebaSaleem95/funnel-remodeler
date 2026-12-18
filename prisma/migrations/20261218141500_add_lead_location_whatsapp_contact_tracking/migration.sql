-- Additive, non-destructive migration for Step 2 (City/State), Step 4 (WhatsApp Opt-In),
-- and Step 7 (Mark as Contacted + 10-minute Uncontacted Owner Reminder).
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "city" TEXT;
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "state" TEXT;
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "whatsapp_opt_in" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "contacted_at" TIMESTAMP(3);
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "owner_reminder_sent_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "leads_tenant_id_contacted_at_created_at_idx"
  ON "leads"("tenant_id", "contacted_at", "created_at");
