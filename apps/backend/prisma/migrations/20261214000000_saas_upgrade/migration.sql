-- AlterEnum
ALTER TYPE "QrType" ADD VALUE IF NOT EXISTS 'MULTILINK';

-- CreateEnum
CREATE TYPE "PaymentPurpose" AS ENUM ('SUBSCRIPTION', 'QR_UNLOCK', 'DYNAMIC_CREDIT');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('CREATED', 'PAID', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "UnlockMethod" AS ENUM ('RAZORPAY_PER_QR', 'ADMIN_GRANT');

-- AlterTable users
ALTER TABLE "users"
ADD COLUMN "extra_dynamic_credits" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "preferred_theme" VARCHAR(16) NOT NULL DEFAULT 'system';

-- CreateTable subscription_plans
CREATE TABLE "subscription_plans" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(64) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "price_inr_paise" INTEGER NOT NULL,
    "duration_days" INTEGER NOT NULL,
    "max_dynamic_qrs" INTEGER,
    "analytics_enabled" BOOLEAN NOT NULL DEFAULT true,
    "features_json" JSONB NOT NULL DEFAULT '{}',
    "badge_text" VARCHAR(40),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable billing_settings
CREATE TABLE "billing_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "free_dynamic_qr_limit" INTEGER NOT NULL DEFAULT 10,
    "per_qr_unlock_price_paise" INTEGER NOT NULL DEFAULT 900,
    "currency" CHAR(3) NOT NULL DEFAULT 'INR',
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_settings_pkey" PRIMARY KEY ("id")
);

-- AlterTable subscriptions
ALTER TABLE "subscriptions"
ADD COLUMN "plan_id" UUID,
ADD COLUMN "analytics_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "granted_by_admin_id" UUID,
ALTER COLUMN "max_dynamic_qrs" DROP NOT NULL,
ALTER COLUMN "max_dynamic_qrs" SET DEFAULT 10,
ALTER COLUMN "max_monthly_scans" SET DEFAULT 100000;

-- AlterTable qr_codes
ALTER TABLE "qr_codes"
ADD COLUMN "custom_slug" VARCHAR(64),
ADD COLUMN "is_unlocked_paid" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "unlocked_at" TIMESTAMPTZ(6),
ADD COLUMN "password_hash" VARCHAR(255),
ADD COLUMN "active_from" TIMESTAMPTZ(6),
ADD COLUMN "expires_at" TIMESTAMPTZ(6),
ADD COLUMN "max_scans" BIGINT,
ADD COLUMN "routing_rules" JSONB;

-- CreateTable payment_transactions
CREATE TABLE "payment_transactions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "purpose" "PaymentPurpose" NOT NULL,
    "plan_id" UUID,
    "qr_code_id" UUID,
    "amount_paise" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'INR',
    "razorpay_order_id" VARCHAR(128) NOT NULL,
    "razorpay_payment_id" VARCHAR(128),
    "razorpay_signature" VARCHAR(255),
    "status" "PaymentStatus" NOT NULL DEFAULT 'CREATED',
    "failure_reason" TEXT,
    "metadata" JSONB,
    "paid_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable qr_unlocks
CREATE TABLE "qr_unlocks" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "qr_code_id" UUID NOT NULL,
    "transaction_id" UUID,
    "unlocked_via" "UnlockMethod" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qr_unlocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable brand_presets
CREATE TABLE "brand_presets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "design_config" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "brand_presets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subscription_plans_slug_key" ON "subscription_plans"("slug");
CREATE INDEX "idx_subscription_plans_active" ON "subscription_plans"("is_active", "is_archived", "sort_order");
CREATE UNIQUE INDEX "qr_codes_custom_slug_key" ON "qr_codes"("custom_slug");
CREATE UNIQUE INDEX "payment_transactions_razorpay_order_id_key" ON "payment_transactions"("razorpay_order_id");
CREATE UNIQUE INDEX "payment_transactions_razorpay_payment_id_key" ON "payment_transactions"("razorpay_payment_id");
CREATE INDEX "idx_payment_transactions_user" ON "payment_transactions"("user_id", "created_at" DESC);
CREATE INDEX "idx_payment_transactions_status" ON "payment_transactions"("status", "created_at" DESC);
CREATE UNIQUE INDEX "qr_unlocks_qr_code_id_key" ON "qr_unlocks"("qr_code_id");
CREATE UNIQUE INDEX "qr_unlocks_transaction_id_key" ON "qr_unlocks"("transaction_id");
CREATE INDEX "idx_qr_unlocks_user" ON "qr_unlocks"("user_id");
CREATE INDEX "idx_brand_presets_user" ON "brand_presets"("user_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_qr_code_id_fkey" FOREIGN KEY ("qr_code_id") REFERENCES "qr_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "qr_unlocks" ADD CONSTRAINT "qr_unlocks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "qr_unlocks" ADD CONSTRAINT "qr_unlocks_qr_code_id_fkey" FOREIGN KEY ("qr_code_id") REFERENCES "qr_codes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "qr_unlocks" ADD CONSTRAINT "qr_unlocks_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "payment_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "brand_presets" ADD CONSTRAINT "brand_presets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
