-- AlterTable: Track scheduled in-home visit timestamp on bookings
ALTER TABLE "bookings" ADD COLUMN "visit_scheduled_at" TIMESTAMP(3);

-- CreateTable: Durable 24-hour and 2-hour visit reminder queue (email now; SMS after carrier approval)
CREATE TABLE "visit_reminders" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "lead_id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "reminder_type" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'email',
    "scheduled_at" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "last_attempt_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "error_message" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "visit_reminders_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "visit_reminders_idempotency_key_key" ON "visit_reminders"("idempotency_key");
CREATE UNIQUE INDEX "visit_reminders_booking_id_reminder_type_key" ON "visit_reminders"("booking_id", "reminder_type");
CREATE INDEX "visit_reminders_status_scheduled_at_idx" ON "visit_reminders"("status", "scheduled_at");
CREATE INDEX "visit_reminders_tenant_id_lead_id_idx" ON "visit_reminders"("tenant_id", "lead_id");

ALTER TABLE "visit_reminders" ADD CONSTRAINT "visit_reminders_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "visit_reminders" ADD CONSTRAINT "visit_reminders_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "visit_reminders" ADD CONSTRAINT "visit_reminders_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
