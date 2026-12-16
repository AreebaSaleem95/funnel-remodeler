-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "follow_up_emails_enabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "google_sheet_name" TEXT NOT NULL DEFAULT 'Leads',
ADD COLUMN     "google_sheets_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "google_spreadsheet_id" TEXT,
ADD COLUMN     "webhook_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "webhook_secret" TEXT,
ADD COLUMN     "webhook_url" TEXT;

-- CreateTable
CREATE TABLE "integration_deliveries" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "lead_id" TEXT NOT NULL,
    "destination_type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "last_attempt_at" TIMESTAMP(3),
    "next_retry_at" TIMESTAMP(3),
    "http_status" INTEGER,
    "response_snippet" TEXT,
    "error_message" TEXT,
    "external_reference" TEXT,
    "succeeded_at" TIMESTAMP(3),
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "integration_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "integration_deliveries_idempotency_key_key" ON "integration_deliveries"("idempotency_key");

-- CreateIndex
CREATE INDEX "integration_deliveries_status_next_retry_at_idx" ON "integration_deliveries"("status", "next_retry_at");

-- CreateIndex
CREATE INDEX "integration_deliveries_tenant_id_created_at_idx" ON "integration_deliveries"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "integration_deliveries_tenant_id_lead_id_idx" ON "integration_deliveries"("tenant_id", "lead_id");

-- CreateIndex
CREATE UNIQUE INDEX "integration_deliveries_tenant_id_lead_id_destination_type_key" ON "integration_deliveries"("tenant_id", "lead_id", "destination_type");

-- AddForeignKey
ALTER TABLE "integration_deliveries" ADD CONSTRAINT "integration_deliveries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_deliveries" ADD CONSTRAINT "integration_deliveries_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
