-- CreateEnum
CREATE TYPE "RfqStatus" AS ENUM ('OPEN', 'QUOTED', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "QuotationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'WITHDRAWN', 'EXPIRED');

-- CreateTable
CREATE TABLE "rfq_requests" (
    "id" UUID NOT NULL,
    "buyer_user_id" UUID NOT NULL,
    "supplier_business_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "variant_id" UUID,
    "quantity" INTEGER NOT NULL,
    "target_unit_price" DECIMAL(12,2),
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "message" VARCHAR(1000),
    "status" "RfqStatus" NOT NULL DEFAULT 'OPEN',
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rfq_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfq_quotations" (
    "id" UUID NOT NULL,
    "rfq_id" UUID NOT NULL,
    "buyer_user_id" UUID NOT NULL,
    "supplier_business_id" UUID NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "total_price" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "message" VARCHAR(1000),
    "status" "QuotationStatus" NOT NULL DEFAULT 'PENDING',
    "valid_until" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rfq_quotations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "rfq_requests_buyer_user_id_status_idx" ON "rfq_requests"("buyer_user_id", "status");

-- CreateIndex
CREATE INDEX "rfq_requests_supplier_business_id_status_idx" ON "rfq_requests"("supplier_business_id", "status");

-- CreateIndex
CREATE INDEX "rfq_requests_product_id_idx" ON "rfq_requests"("product_id");

-- CreateIndex
CREATE INDEX "rfq_quotations_rfq_id_idx" ON "rfq_quotations"("rfq_id");

-- CreateIndex
CREATE INDEX "rfq_quotations_buyer_user_id_status_idx" ON "rfq_quotations"("buyer_user_id", "status");

-- CreateIndex
CREATE INDEX "rfq_quotations_supplier_business_id_status_idx" ON "rfq_quotations"("supplier_business_id", "status");

-- AddForeignKey
ALTER TABLE "rfq_requests" ADD CONSTRAINT "rfq_requests_buyer_user_id_fkey" FOREIGN KEY ("buyer_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_requests" ADD CONSTRAINT "rfq_requests_supplier_business_id_fkey" FOREIGN KEY ("supplier_business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_requests" ADD CONSTRAINT "rfq_requests_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_requests" ADD CONSTRAINT "rfq_requests_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_quotations" ADD CONSTRAINT "rfq_quotations_rfq_id_fkey" FOREIGN KEY ("rfq_id") REFERENCES "rfq_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_quotations" ADD CONSTRAINT "rfq_quotations_buyer_user_id_fkey" FOREIGN KEY ("buyer_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_quotations" ADD CONSTRAINT "rfq_quotations_supplier_business_id_fkey" FOREIGN KEY ("supplier_business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
