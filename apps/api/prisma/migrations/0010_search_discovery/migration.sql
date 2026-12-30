-- Phase 12 — Search & Discovery
-- Index-backed, case-insensitive discovery search using PostgreSQL trigram matching.
-- Public search stays inside the Prisma query builder (contains / mode: insensitive);
-- these GIN trigram indexes make `ILIKE '%term%'` fast without raw SQL.

-- Enable the trigram extension used by the GIN operators below.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Product discovery search (name + short description).
CREATE INDEX "products_name_trgm_idx" ON "products" USING GIN ("name" gin_trgm_ops);
CREATE INDEX "products_short_description_trgm_idx" ON "products" USING GIN ("short_description" gin_trgm_ops);

-- Category discovery search (bilingual labels).
CREATE INDEX "categories_name_en_trgm_idx" ON "categories" USING GIN ("name_en" gin_trgm_ops);
CREATE INDEX "categories_name_so_trgm_idx" ON "categories" USING GIN ("name_so" gin_trgm_ops);

-- Brand discovery search.
CREATE INDEX "brands_name_trgm_idx" ON "brands" USING GIN ("name" gin_trgm_ops);

-- Rating filter used by the discovery facets/filter sidebar.
CREATE INDEX "products_status_rating_avg_idx" ON "products" ("status", "rating_avg");
