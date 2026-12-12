-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "AuthProvider" AS ENUM ('LOCAL', 'GOOGLE', 'HYBRID');

-- CreateEnum
CREATE TYPE "PlanTier" AS ENUM ('FREE', 'PRO', 'BUSINESS');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'TRIALING', 'PAST_DUE', 'CANCELED');

-- CreateEnum
CREATE TYPE "QrMode" AS ENUM ('DYNAMIC', 'STATIC');

-- CreateEnum
CREATE TYPE "QrType" AS ENUM ('URL', 'TEXT', 'PHONE', 'EMAIL', 'WHATSAPP', 'WIFI', 'LOCATION', 'VCARD', 'SOCIAL', 'PDF');

-- CreateEnum
CREATE TYPE "QrStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255),
    "google_id" VARCHAR(255),
    "auth_provider" "AuthProvider" NOT NULL DEFAULT 'LOCAL',
    "full_name" VARCHAR(120) NOT NULL,
    "avatar_url" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "plan_tier" "PlanTier" NOT NULL DEFAULT 'FREE',
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "max_dynamic_qrs" INTEGER NOT NULL DEFAULT 25,
    "max_monthly_scans" INTEGER NOT NULL DEFAULT 10000,
    "current_period_start" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "current_period_end" TIMESTAMPTZ(6) NOT NULL,
    "external_customer_id" VARCHAR(255),
    "external_subscription_id" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qr_codes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "short_code" VARCHAR(16) NOT NULL,
    "qr_mode" "QrMode" NOT NULL,
    "qr_type" "QrType" NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "encoded_payload" TEXT NOT NULL,
    "static_structured_data" JSONB,
    "current_destination_id" UUID,
    "status" "QrStatus" NOT NULL DEFAULT 'ACTIVE',
    "design_config" JSONB NOT NULL,
    "logo_url" TEXT,
    "logo_storage_key" TEXT,
    "total_scans" BIGINT NOT NULL DEFAULT 0,
    "last_scanned_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "qr_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qr_destinations" (
    "id" UUID NOT NULL,
    "qr_code_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "destination_url" TEXT NOT NULL,
    "payload_data" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "change_note" VARCHAR(255),
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qr_destinations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qr_scan_logs" (
    "id" BIGSERIAL NOT NULL,
    "qr_code_id" UUID NOT NULL,
    "destination_id" UUID,
    "destination_url_snapshot" TEXT NOT NULL,
    "scanned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "visitor_hash" CHAR(64) NOT NULL,
    "device_type" VARCHAR(32) NOT NULL DEFAULT 'unknown',
    "os_name" VARCHAR(64),
    "browser_name" VARCHAR(64),
    "country_code" CHAR(2),
    "country_name" VARCHAR(100),
    "city" VARCHAR(120),
    "referer_domain" VARCHAR(255),
    "is_bot" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "qr_scan_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "user_agent" VARCHAR(255),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_google_id_key" ON "users"("google_id");

-- CreateIndex
CREATE INDEX "idx_subscriptions_user_status" ON "subscriptions"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "qr_codes_short_code_key" ON "qr_codes"("short_code");

-- CreateIndex
CREATE UNIQUE INDEX "qr_codes_current_destination_id_key" ON "qr_codes"("current_destination_id");

-- CreateIndex
CREATE INDEX "idx_qr_codes_user_created" ON "qr_codes"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_qr_codes_user_status_type" ON "qr_codes"("user_id", "status", "qr_type");

-- CreateIndex
CREATE INDEX "idx_qr_destinations_qr_version_desc" ON "qr_destinations"("qr_code_id", "version" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_qr_destinations_qr_version" ON "qr_destinations"("qr_code_id", "version");

-- Partial unique index: guarantees at most one active destination per dynamic QR code
CREATE UNIQUE INDEX "uq_active_destination_per_qr" ON "qr_destinations"("qr_code_id") WHERE "is_active" = true;

-- CreateIndex
CREATE INDEX "idx_scan_logs_qr_scanned_at" ON "qr_scan_logs"("qr_code_id", "scanned_at" DESC);

-- CreateIndex
CREATE INDEX "idx_scan_logs_qr_visitor" ON "qr_scan_logs"("qr_code_id", "visitor_hash");

-- CreateIndex
CREATE INDEX "idx_scan_logs_qr_country" ON "qr_scan_logs"("qr_code_id", "country_name");

-- CreateIndex
CREATE INDEX "idx_scan_logs_qr_device" ON "qr_scan_logs"("qr_code_id", "device_type");

-- CreateIndex
CREATE INDEX "idx_scan_logs_qr_browser" ON "qr_scan_logs"("qr_code_id", "browser_name");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "idx_refresh_tokens_user" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "idx_refresh_tokens_expires" ON "refresh_tokens"("expires_at");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_current_destination_id_fkey" FOREIGN KEY ("current_destination_id") REFERENCES "qr_destinations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qr_destinations" ADD CONSTRAINT "qr_destinations_qr_code_id_fkey" FOREIGN KEY ("qr_code_id") REFERENCES "qr_codes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qr_destinations" ADD CONSTRAINT "qr_destinations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qr_scan_logs" ADD CONSTRAINT "qr_scan_logs_qr_code_id_fkey" FOREIGN KEY ("qr_code_id") REFERENCES "qr_codes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qr_scan_logs" ADD CONSTRAINT "qr_scan_logs_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "qr_destinations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
