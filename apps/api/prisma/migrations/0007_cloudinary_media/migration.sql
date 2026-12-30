-- CreateEnum
CREATE TYPE "MediaPurpose" AS ENUM ('SHOP_LOGO', 'SHOP_BANNER', 'RESTAURANT_LOGO', 'RESTAURANT_BANNER', 'PRODUCT_IMAGE', 'KYC_DOCUMENT', 'CHAT_ATTACHMENT', 'AD_CREATIVE', 'AVATAR');

-- CreateEnum
CREATE TYPE "MediaAccessMode" AS ENUM ('PUBLIC', 'AUTHENTICATED');

-- CreateEnum
CREATE TYPE "MediaResourceType" AS ENUM ('IMAGE', 'RAW');

-- CreateEnum
CREATE TYPE "MediaAssetStatus" AS ENUM ('PENDING', 'READY', 'DELETED');

-- AlterTable
ALTER TABLE "business_documents" ADD COLUMN     "media_asset_id" UUID;

-- CreateTable
CREATE TABLE "media_assets" (
    "id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "business_id" UUID,
    "application_id" UUID,
    "purpose" "MediaPurpose" NOT NULL,
    "access_mode" "MediaAccessMode" NOT NULL DEFAULT 'PUBLIC',
    "resource_type" "MediaResourceType" NOT NULL DEFAULT 'IMAGE',
    "provider" VARCHAR(32) NOT NULL DEFAULT 'cloudinary',
    "public_id" VARCHAR(255) NOT NULL,
    "asset_key" VARCHAR(255) NOT NULL,
    "file_name" VARCHAR(180) NOT NULL,
    "mime_type" VARCHAR(80) NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "format" VARCHAR(24),
    "cloudinary_version" VARCHAR(40),
    "secure_url" VARCHAR(500),
    "status" "MediaAssetStatus" NOT NULL DEFAULT 'PENDING',
    "confirmed_at" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_public_id_key" ON "media_assets"("public_id");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_asset_key_key" ON "media_assets"("asset_key");

-- CreateIndex
CREATE INDEX "media_assets_owner_user_id_status_idx" ON "media_assets"("owner_user_id", "status");

-- CreateIndex
CREATE INDEX "media_assets_business_id_idx" ON "media_assets"("business_id");

-- CreateIndex
CREATE INDEX "media_assets_application_id_idx" ON "media_assets"("application_id");

-- CreateIndex
CREATE INDEX "media_assets_purpose_access_mode_status_idx" ON "media_assets"("purpose", "access_mode", "status");

-- CreateIndex
CREATE INDEX "business_documents_media_asset_id_idx" ON "business_documents"("media_asset_id");

-- AddForeignKey
ALTER TABLE "business_documents" ADD CONSTRAINT "business_documents_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "seller_applications"("id") ON DELETE SET NULL ON UPDATE CASCADE;
