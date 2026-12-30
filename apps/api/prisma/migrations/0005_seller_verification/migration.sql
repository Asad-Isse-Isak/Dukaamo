-- CreateEnum
CREATE TYPE "BusinessType" AS ENUM ('RETAIL_SHOP', 'WHOLESALER', 'RESTAURANT', 'MULTI_CHANNEL');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED', 'APPROVED', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "BusinessDocumentType" AS ENUM ('NATIONAL_ID', 'BUSINESS_LICENSE', 'TAX_CERTIFICATE', 'BANK_OR_MOBILE_MONEY_PROOF', 'FOOD_SAFETY_PERMIT');

-- CreateEnum
CREATE TYPE "DocumentReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "businesses" (
    "id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "legal_name" VARCHAR(160) NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(140) NOT NULL,
    "business_type" "BusinessType" NOT NULL,
    "verification_status" "VerificationStatus" NOT NULL DEFAULT 'APPROVED',
    "contact_phone" VARCHAR(32) NOT NULL,
    "contact_email" VARCHAR(254),
    "region" VARCHAR(80) NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "is_publicly_active" BOOLEAN NOT NULL DEFAULT false,
    "approved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "businesses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seller_applications" (
    "id" UUID NOT NULL,
    "applicant_user_id" UUID NOT NULL,
    "business_id" UUID,
    "business_name" VARCHAR(120) NOT NULL,
    "legal_name" VARCHAR(160) NOT NULL,
    "business_type" "BusinessType" NOT NULL,
    "contact_phone" VARCHAR(32) NOT NULL,
    "contact_email" VARCHAR(254),
    "region" VARCHAR(80) NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "district" VARCHAR(80),
    "address_line" VARCHAR(255) NOT NULL,
    "tax_id_or_license_no" VARCHAR(80),
    "description" VARCHAR(1000),
    "payout_channel" VARCHAR(24) NOT NULL DEFAULT 'WAAFIPAY',
    "payout_account_masked" VARCHAR(64),
    "status" "VerificationStatus" NOT NULL DEFAULT 'DRAFT',
    "submitted_at" TIMESTAMPTZ(6),
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "review_notes" VARCHAR(1000),
    "rejection_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "seller_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_documents" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "uploaded_by_user_id" UUID NOT NULL,
    "document_type" "BusinessDocumentType" NOT NULL,
    "storage_provider" VARCHAR(40) NOT NULL DEFAULT 'private_kyc_ref',
    "private_asset_key" VARCHAR(255) NOT NULL,
    "file_name" VARCHAR(180) NOT NULL,
    "mime_type" VARCHAR(80) NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "review_status" "DocumentReviewStatus" NOT NULL DEFAULT 'PENDING',
    "review_note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "business_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_histories" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "from_status" "VerificationStatus",
    "to_status" "VerificationStatus" NOT NULL,
    "note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_histories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "businesses_slug_key" ON "businesses"("slug");

-- CreateIndex
CREATE INDEX "businesses_owner_user_id_idx" ON "businesses"("owner_user_id");

-- CreateIndex
CREATE INDEX "businesses_verification_status_is_publicly_active_idx" ON "businesses"("verification_status", "is_publicly_active");

-- CreateIndex
CREATE UNIQUE INDEX "seller_applications_business_id_key" ON "seller_applications"("business_id");

-- CreateIndex
CREATE INDEX "seller_applications_applicant_user_id_idx" ON "seller_applications"("applicant_user_id");

-- CreateIndex
CREATE INDEX "seller_applications_status_idx" ON "seller_applications"("status");

-- CreateIndex
CREATE INDEX "business_documents_application_id_idx" ON "business_documents"("application_id");

-- CreateIndex
CREATE INDEX "verification_histories_application_id_idx" ON "verification_histories"("application_id");

-- AddForeignKey
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_applications" ADD CONSTRAINT "seller_applications_applicant_user_id_fkey" FOREIGN KEY ("applicant_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_applications" ADD CONSTRAINT "seller_applications_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_applications" ADD CONSTRAINT "seller_applications_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_documents" ADD CONSTRAINT "business_documents_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "seller_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_documents" ADD CONSTRAINT "business_documents_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_histories" ADD CONSTRAINT "verification_histories_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "seller_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
