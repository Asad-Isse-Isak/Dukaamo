-- CreateTable
CREATE TABLE "shop_profiles" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(140) NOT NULL,
    "tagline" VARCHAR(200),
    "description" VARCHAR(2000),
    "logo_asset_key" VARCHAR(255),
    "banner_asset_key" VARCHAR(255),
    "region" VARCHAR(80) NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "district" VARCHAR(80),
    "address_line" VARCHAR(255) NOT NULL,
    "operating_hours" JSONB NOT NULL DEFAULT '{}',
    "return_policy" VARCHAR(1000),
    "shipping_policy" VARCHAR(1000),
    "supports_retail" BOOLEAN NOT NULL DEFAULT true,
    "supports_wholesale" BOOLEAN NOT NULL DEFAULT false,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "shop_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restaurant_profiles" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(140) NOT NULL,
    "cuisine_type" VARCHAR(100) NOT NULL,
    "description" VARCHAR(2000),
    "logo_asset_key" VARCHAR(255),
    "banner_asset_key" VARCHAR(255),
    "region" VARCHAR(80) NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "district" VARCHAR(80),
    "address_line" VARCHAR(255) NOT NULL,
    "operating_hours" JSONB NOT NULL DEFAULT '{}',
    "min_order_usd" INTEGER NOT NULL DEFAULT 0,
    "prep_time_minutes" INTEGER NOT NULL DEFAULT 30,
    "delivery_fee_note" VARCHAR(300),
    "is_accepting_orders" BOOLEAN NOT NULL DEFAULT true,
    "dine_in_available" BOOLEAN NOT NULL DEFAULT true,
    "takeaway_available" BOOLEAN NOT NULL DEFAULT true,
    "delivery_available" BOOLEAN NOT NULL DEFAULT true,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "restaurant_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shop_profiles_business_id_key" ON "shop_profiles"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "shop_profiles_slug_key" ON "shop_profiles"("slug");

-- CreateIndex
CREATE INDEX "shop_profiles_is_published_city_idx" ON "shop_profiles"("is_published", "city");

-- CreateIndex
CREATE INDEX "shop_profiles_is_published_region_idx" ON "shop_profiles"("is_published", "region");

-- CreateIndex
CREATE UNIQUE INDEX "restaurant_profiles_business_id_key" ON "restaurant_profiles"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "restaurant_profiles_slug_key" ON "restaurant_profiles"("slug");

-- CreateIndex
CREATE INDEX "restaurant_profiles_is_published_city_idx" ON "restaurant_profiles"("is_published", "city");

-- CreateIndex
CREATE INDEX "restaurant_profiles_is_published_cuisine_type_idx" ON "restaurant_profiles"("is_published", "cuisine_type");

-- AddForeignKey
ALTER TABLE "shop_profiles" ADD CONSTRAINT "shop_profiles_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "restaurant_profiles" ADD CONSTRAINT "restaurant_profiles_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
