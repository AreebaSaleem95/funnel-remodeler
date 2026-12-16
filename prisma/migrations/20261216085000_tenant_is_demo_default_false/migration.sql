-- AlterTable: Ensure newly created client tenants default to production (is_demo = false)
-- Only explicitly designated demo accounts (e.g., oakline-kitchen-bath) should have is_demo = true.
ALTER TABLE "tenants" ALTER COLUMN "is_demo" SET DEFAULT false;
