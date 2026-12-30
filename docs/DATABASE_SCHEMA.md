# DUKAAMO — Database Schema

**Engine:** PostgreSQL (Supabase PostgreSQL or standard PostgreSQL 16+)  
**ORM:** Prisma (`apps/api/prisma/schema.prisma`)  
**Connection pooling:** `DATABASE_URL` (pooled runtime URI, e.g., Supabase PgBouncer port `6543`) + `DIRECT_URL` (direct session URI for Prisma migrations, port `5432`).

---

## Migration History

| Migration | Phase | Description |
|---|---|---|
| `0001_init_foundation` | Phase 3 | Core platform settings, feature flags, immutable audit logs, and background job tracking |
| `0002_auth_identity` | Phase 4 | Users, sessions (token family & rotation), verification challenges, and security events |
| `0003_rbac_permissions` | Phase 5 | Roles, permissions, role_permissions, and business/platform-scoped user_roles |
| `0004_profiles_addresses_localization` | Phase 6 | User preferences (`preferred_locale`, region, city, alert opt-ins) and Somalia delivery addresses |
| `0005_seller_verification` | Phase 7 | Seller applications, businesses (`is_publicly_active`), private KYC business documents, and verification histories |
| `0006_shops_restaurants` | Phase 8 | Shop and restaurant storefront profiles (`shop_profiles`, `restaurant_profiles`) linked 1:1 to verified `businesses` |
| `0007_cloudinary_media` | Phase 9 | Cloudinary `media_assets` (owner/purpose/access-mode) plus `business_documents.media_asset_id` linkage |
| `0008_catalog` | Phase 10 | `categories` (self-nesting), `brands`, `products`, `product_images`, `product_variants`, `product_attributes`, and `product_stock_reservations` |
| `0009_wholesale_engine` | Phase 11 | `rfq_requests` (bulk requests for quotation) and `rfq_quotations` (supplier responses) with `RfqStatus`/`QuotationStatus` enums |
| `0010_search_discovery` | Phase 12 | `CREATE EXTENSION pg_trgm` + GIN trigram indexes for case-insensitive discovery search (`products.name`/`short_description`, `categories.name_en`/`name_so`, `brands.name`) and a `products(status, rating_avg)` index |
| `0011_cart_wishlist` | Phase 13 | `carts`, `cart_items`, `wishlists`, `wishlist_items` with the `CartItemChannel` enum (`RETAIL`/`WHOLESALE`) |
| `0012_orders` | Phase 14 | `orders`, `order_items` (immutable line snapshots), `order_events` (status timeline) with the `OrderStatus` enum (14 lifecycle states) |
| `0013_payments` | Phase 15 | `payments` (one per order, escrow status), `payment_attempts` (provider charge attempts), `payment_webhook_events` (idempotent raw callbacks) with the `PaymentProvider` / `PaymentStatus` / `EscrowStatus` enums |

---

## Tables

### Phase 3 (`0001_init_foundation`)
- `platform_settings` (`key` PK, `value` JSONB, `is_public`, `description`, `updated_by`, timestamps)
- `feature_flags` (`key` PK, `enabled`, `description`, `rules` JSONB, timestamps)
- `audit_logs` (`id` UUID PK, `actor_id`, `actor_role`, `action`, `resource`, `resource_id`, `before_state`, `after_state`, `ip_address`, `user_agent`, `correlation_id`, `created_at`)
- `background_job_records` (`id` UUID PK, `queue_name`, `job_name`, `job_id`, `status`, `attempts`, `payload`, `result`, `error_message`, `correlation_id`, timestamps)

### Phase 4 (`0002_auth_identity`)
- `users`: `id` (UUID PK), `full_name`, `email` (unique nullable), `phone` (unique nullable), `password_hash` (Argon2id), `account_type` (`CUSTOMER | SELLER | ADMIN`), `status` (`PENDING_VERIFICATION | ACTIVE | SUSPENDED | DEACTIVATED`), `locale`, `email_verified_at`, `phone_verified_at`, `mfa_enabled`, `mfa_secret_encrypted` (AES-256-GCM), `mfa_backup_codes_hash`, `failed_login_attempts`, `locked_until`, `last_login_at`, timestamps.
- `sessions`: `id` (UUID PK), `user_id` (FK `users.id`), `portal` (`MARKETPLACE | ADMIN`), `family_id` (UUID), `refresh_token_hash` (HMAC-SHA256 unique), `previous_token_hash`, `device_name`, `client_app`, `ip_address`, `user_agent`, `last_used_at`, `expires_at`, `revoked_at`, `revoke_reason`, timestamps.
- `verification_challenges`: `id` (UUID PK), `user_id`, `channel` (`EMAIL | PHONE`), `purpose` (`EMAIL_VERIFY | PHONE_VERIFY | PASSWORD_RESET`), `target`, `code_hash`, `attempts`, `max_attempts`, `expires_at`, `consumed_at`, `created_at`.
- `security_events`: `id` (UUID PK), `user_id`, `event_type`, `severity`, `portal`, `ip_address`, `user_agent`, `correlation_id`, `metadata`, `created_at`.

### Phase 5 (`0003_rbac_permissions`)
- `roles`: `id` (UUID PK), `code` (unique), `name`, `description`, `scope` (`PLATFORM | BUSINESS | MARKETPLACE`), `is_system`, timestamps.
- `permissions`: `id` (UUID PK), `code` (unique, `resource.action`), `resource`, `action`, `description`, `created_at`.
- `role_permissions`: composite PK `(role_id, permission_id)` referencing `roles` and `permissions`.
- `user_roles`: `id` (UUID PK), `user_id` (FK `users.id`), `role_id` (FK `roles.id`), `business_id` (nullable UUID for seller/business-scoped staff roles), `assigned_by`, `created_at`, plus partial unique indexes preventing duplicate global or business-scoped assignments.

### Phase 6 (`0004_profiles_addresses_localization`)
- `user_preferences`: `user_id` (UUID PK / FK `users.id`), `preferred_locale` (`en | so`), `preferred_currency` (`USD`), `preferred_region`, `preferred_city`, `email_order_updates`, `sms_order_updates`, `marketing_opt_in`, timestamps.
- `addresses`: `id` (UUID PK), `user_id` (FK `users.id`), `label`, `recipient_name`, `phone` (normalized `+252...`), `country_code` (`SO`), `region`, `city`, `district`, `street_address`, `landmark`, `postal_code`, `is_default`, timestamps; indexed on `user_id` and `(user_id, is_default)`.

### Phase 7 (`0005_seller_verification`)
- **Enums:** `BusinessType` (`RETAIL_SHOP | WHOLESALER | RESTAURANT | MULTI_CHANNEL`), `VerificationStatus` (`DRAFT | SUBMITTED | UNDER_REVIEW | MORE_INFO_REQUIRED | APPROVED | REJECTED | SUSPENDED`), `BusinessDocumentType` (`NATIONAL_ID | BUSINESS_LICENSE | TAX_CERTIFICATE | BANK_OR_MOBILE_MONEY_PROOF | FOOD_SAFETY_PERMIT`), `DocumentReviewStatus` (`PENDING | APPROVED | REJECTED`).
- `businesses`: `id` (UUID PK), `owner_user_id` (FK `users.id`), `legal_name`, `display_name`, `slug` (unique), `business_type`, `verification_status` (default `APPROVED`), `contact_phone`, `contact_email`, `region`, `city`, `is_publicly_active` (default `false`), `approved_at`, timestamps; indexed on `owner_user_id` and `(verification_status, is_publicly_active)`.
- `seller_applications`: `id` (UUID PK), `applicant_user_id` (FK `users.id`), `business_id` (unique nullable FK `businesses.id`), `business_name`, `legal_name`, `business_type`, `contact_phone`, `contact_email`, `region`, `city`, `district`, `address_line`, `tax_id_or_license_no`, `description`, `payout_channel` (default `'WAAFIPAY'`), `payout_account_masked`, `status` (default `DRAFT`), `submitted_at`, `reviewed_by_user_id` (FK `users.id`), `reviewed_at`, `review_notes`, `rejection_reason`, timestamps; indexed on `applicant_user_id` and `status`.
- `business_documents`: `id` (UUID PK), `application_id` (FK `seller_applications.id`), `uploaded_by_user_id` (FK `users.id`), `document_type`, `storage_provider` (default `'private_kyc_ref'`), `private_asset_key` (non-public asset key pattern), `file_name`, `mime_type`, `byte_size`, `review_status` (default `PENDING`), `review_note`, timestamps; indexed on `application_id`.
- `verification_histories`: `id` (UUID PK), `application_id` (FK `seller_applications.id`), `actor_user_id`, `from_status`, `to_status`, `note`, `created_at`; indexed on `application_id`.

### Phase 8 (`0006_shops_restaurants`)
- `shop_profiles`: `id` (UUID PK), `business_id` (unique FK `businesses.id`, `ON DELETE CASCADE`), `display_name`, `slug` (unique), `tagline`, `description`, `logo_asset_key`, `banner_asset_key`, `region`, `city`, `district`, `address_line`, `operating_hours` JSONB (`{}` default), `return_policy`, `shipping_policy`, `supports_retail` (default `true`), `supports_wholesale` (default `false`), `is_published` (default `false`), `published_at`, timestamps; indexed on `(is_published, city)` and `(is_published, region)`.
- `restaurant_profiles`: `id` (UUID PK), `business_id` (unique FK `businesses.id`, `ON DELETE CASCADE`), `display_name`, `slug` (unique), `cuisine_type`, `description`, `logo_asset_key`, `banner_asset_key`, `region`, `city`, `district`, `address_line`, `operating_hours` JSONB (`{}` default), `min_order_usd` (default `0`), `prep_time_minutes` (default `30`), `delivery_fee_note`, `is_accepting_orders` (default `true`), `dine_in_available` (default `true`), `takeaway_available` (default `true`), `delivery_available` (default `true`), `is_published` (default `false`), `published_at`, timestamps; indexed on `(is_published, city)` and `(is_published, cuisine_type)`.

### Phase 9 (`0007_cloudinary_media`)
- **Enums:** `MediaPurpose` (`SHOP_LOGO | SHOP_BANNER | RESTAURANT_LOGO | RESTAURANT_BANNER | PRODUCT_IMAGE | KYC_DOCUMENT | CHAT_ATTACHMENT | AD_CREATIVE | AVATAR`), `MediaAccessMode` (`PUBLIC | AUTHENTICATED`), `MediaResourceType` (`IMAGE | RAW`), `MediaAssetStatus` (`PENDING | READY | DELETED`).
- `media_assets`: `id` (UUID PK), `owner_user_id` (FK `users.id`), `business_id` (nullable FK `businesses.id`), `application_id` (nullable FK `seller_applications.id`), `purpose`, `access_mode` (default `PUBLIC`), `resource_type` (default `IMAGE`), `provider` (default `cloudinary`), `public_id` (unique), `asset_key` (unique), `file_name`, `mime_type`, `byte_size`, `width`, `height`, `format`, `cloudinary_version`, `secure_url`, `status` (default `PENDING`), `confirmed_at`, `deleted_at`, timestamps; indexed on `(owner_user_id, status)`, `business_id`, `application_id`, and `(purpose, access_mode, status)`.
- `business_documents.media_asset_id` — nullable FK to `media_assets.id` (`ON DELETE SET NULL`) linking private KYC documents to confirmed uploads.

### Phase 10 (`0008_catalog`)
- **Enums:** `ProductStatus` (`DRAFT | PENDING_REVIEW | APPROVED | PUBLISHED | REJECTED | PAUSED | OUT_OF_STOCK | ARCHIVED`), `StockReservationStatus` (`RESERVED | RELEASED | COMMITTED | EXPIRED`).
- `categories`: `id` (UUID PK), `parent_id` (nullable self-FK, `ON DELETE SET NULL`), `slug` (unique), `name_en`, `name_so`, `description`, `icon_asset_key`, `sort_order` (default `0`), `is_active` (default `true`), timestamps; indexed on `parent_id` and `(is_active, sort_order)`.
- `brands`: `id` (UUID PK), `slug` (unique), `name`, `description`, `logo_asset_key`, `is_verified` (default `false`), `is_active` (default `true`), timestamps; indexed on `is_active`.
- `products`: `id` (UUID PK), `business_id` (FK `businesses.id`, `ON DELETE CASCADE`), `category_id` (FK `categories.id`, `ON DELETE RESTRICT`), `brand_id` (nullable FK `brands.id`, `ON DELETE SET NULL`), `name`, `slug` (unique), `sku`, `short_description`, `description`, `status` (default `DRAFT`), `currency` (default `USD`), `retail_price`, `wholesale_price`, `wholesale_min_qty`, `pricing_tiers` JSONB, `supports_retail` (default `true`), `supports_wholesale` (default `false`), `stock_qty` (default `0`), `reserved_qty` (default `0`), `low_stock_threshold` (default `5`), `weight_grams`, `dimensions` JSONB, `tags` JSONB, `is_featured` (default `false`), `total_sold` (default `0`), `rating_avg` (default `0`), `rating_count` (default `0`), `moderation_note`, `moderated_by_user_id` (FK `users.id`), `moderated_at`, `submitted_at`, `published_at`, timestamps; indexed on `(business_id, status)`, `(category_id, status)`, `brand_id`, `(status, published_at)`, `(status, is_featured)`.
- `product_images`: `id` (UUID PK), `product_id` (FK `products.id`, `ON DELETE CASCADE`), `asset_key`, `alt_text`, `sort_order` (default `0`), `is_primary` (default `false`), `created_at`; indexed on `product_id`.
- `product_variants`: `id` (UUID PK), `product_id` (FK `products.id`, `ON DELETE CASCADE`), `sku`, `name`, `retail_price`, `wholesale_price`, `stock_qty` (default `0`), `reserved_qty` (default `0`), `attributes` JSONB, `is_default` (default `false`), `is_active` (default `true`), `sort_order` (default `0`), timestamps; unique on `(product_id, sku)` and indexed on `product_id`.
- `product_attributes`: `id` (UUID PK), `product_id` (FK `products.id`, `ON DELETE CASCADE`), `name`, `value`, `sort_order` (default `0`), `created_at`; indexed on `product_id`.
- `product_stock_reservations`: `id` (UUID PK), `product_id` (FK `products.id`, `ON DELETE CASCADE`), `variant_id` (nullable FK `product_variants.id`, `ON DELETE SET NULL`), `quantity`, `reference_type`, `reference_id`, `status` (default `RESERVED`), `expires_at`, `released_at`, `created_at`; indexed on `product_id`, `(reference_type, reference_id)`, and `status`.

### Phase 11 (`0009_wholesale_engine`)
- **Enums:** `RfqStatus` (`OPEN | QUOTED | ACCEPTED | DECLINED | CANCELLED | EXPIRED`), `QuotationStatus` (`PENDING | ACCEPTED | DECLINED | WITHDRAWN | EXPIRED`).
- `rfq_requests`: `id` (UUID PK), `buyer_user_id` (FK `users.id`, `ON DELETE CASCADE`), `supplier_business_id` (FK `businesses.id`, `ON DELETE CASCADE`), `product_id` (FK `products.id`, `ON DELETE CASCADE`), `variant_id` (nullable FK `product_variants.id`, `ON DELETE SET NULL`), `quantity`, `target_unit_price`, `currency` (default `USD`), `message`, `status` (default `OPEN`), `expires_at`, timestamps; indexed on `(buyer_user_id, status)`, `(supplier_business_id, status)`, and `product_id`.
- `rfq_quotations`: `id` (UUID PK), `rfq_id` (FK `rfq_requests.id`, `ON DELETE CASCADE`), `buyer_user_id` (FK `users.id`, `ON DELETE CASCADE`), `supplier_business_id` (FK `businesses.id`, `ON DELETE CASCADE`), `unit_price`, `quantity`, `total_price`, `currency` (default `USD`), `message`, `status` (default `PENDING`), `valid_until`, timestamps; indexed on `rfq_id`, `(buyer_user_id, status)`, and `(supplier_business_id, status)`.

### Phase 12 (`0010_search_discovery`)
- No new tables — adds the `pg_trgm` extension and GIN trigram indexes (`products_name_trgm_idx`, `products_short_description_trgm_idx`, `categories_name_en_trgm_idx`, `categories_name_so_trgm_idx`, `brands_name_trgm_idx`) plus `products_status_rating_avg_idx` for the discovery rating filter.

### Phase 13 (`0011_cart_wishlist`)
- **Enums:** `CartItemChannel` (`RETAIL | WHOLESALE`).
- `carts`: `id` (UUID PK), `user_id` (unique FK `users.id`, `ON DELETE CASCADE`), `currency` (default `USD`), timestamps. One cart per user.
- `cart_items`: `id` (UUID PK), `cart_id` (FK `carts.id`, `ON DELETE CASCADE`), `product_id` (FK `products.id`, `ON DELETE CASCADE`), `variant_id` (nullable FK `product_variants.id`, `ON DELETE SET NULL`), `channel` (default `RETAIL`), `quantity` (default `1`), timestamps; unique on `(cart_id, product_id, variant_id, channel)` and indexed on `cart_id` / `product_id`.
- `wishlists`: `id` (UUID PK), `user_id` (unique FK `users.id`, `ON DELETE CASCADE`), timestamps. One wishlist per user.
- `wishlist_items`: `id` (UUID PK), `wishlist_id` (FK `wishlists.id`, `ON DELETE CASCADE`), `product_id` (FK `products.id`, `ON DELETE CASCADE`), `variant_id` (nullable FK `product_variants.id`, `ON DELETE SET NULL`), `created_at`; unique on `(wishlist_id, product_id, variant_id)` and indexed on `wishlist_id` / `product_id`.

### Phase 14 (`0012_orders`)
- `orders`: `id` (UUID PK), `order_number` (unique `VARCHAR(32)`), `buyer_id` (FK `users.id`, `ON DELETE CASCADE`), `business_id` (FK `businesses.id`, `ON DELETE RESTRICT`), `status` (`OrderStatus`, default `PENDING_PAYMENT`), `currency` (default `USD`), `subtotal`/`discount_total`/`total_amount` (`DECIMAL(12,2)`), `item_count`, `delivery_address_id` (nullable), `delivery_address_snapshot` (JSONB), `note`, `placed_at`, timestamps; indexed on `(buyer_id, status)`, `(business_id, status)` and `(status, created_at)`.
- `order_items`: `id` (UUID PK), `order_id` (FK `orders.id`, `ON DELETE CASCADE`), `product_id`/`variant_id` (nullable), `product_slug`/`product_name`/`variant_name`/`image_asset_key` (immutable snapshots), `business_id`, `channel` (`CartItemChannel`), `quantity`, `unit_price`/`list_unit_price`/`bulk_discount_percent`/`line_total` (`DECIMAL`), `currency`, `created_at`; indexed on `order_id` / `product_id`. Prices are server-computed at checkout and never client-supplied.
- `order_events`: `id` (UUID PK), `order_id` (FK `orders.id`, `ON DELETE CASCADE`), `from_status` (nullable), `to_status`, `actor_id` (nullable), `actor_role`, `note`, `created_at`; indexed on `order_id`. One row per lifecycle transition (buyer/seller/admin/system actor), forming the order timeline.

Multi-seller carts fan out into one `orders` row per `business_id` within a single transaction; the buyer's cart is emptied on success.

### Phase 15 (`0013_payments`)
- **Enums:** `PaymentProvider` (`WAAFIPAY | EVC_PLUS | ZAAD | SAHAL | BANK_TRANSFER`), `PaymentStatus` (`INITIATED | PENDING | SUCCEEDED | FAILED | CANCELLED | REFUNDED`), `EscrowStatus` (`NOT_HELD | HELD | RELEASED | REFUNDED`).
- `payments`: `id` (UUID PK), `order_id` (unique FK `orders.id`), `buyer_id` (FK `users.id`), `business_id` (FK `businesses.id`), `provider` (default `WAAFIPAY`), `status` (default `INITIATED`), `escrow_status` (default `NOT_HELD`), `amount`/`refunded_amount` (`DECIMAL(12,2)`), `currency` (default `USD`), `idempotency_key` (unique), `provider_reference`, `provider_transaction_id`, `payer_reference`, `failure_reason`, `paid_at`/`failed_at`/`cancelled_at`/`escrow_held_at`/`escrow_released_at`/`refunded_at`, `initiated_by_user_id`, `reconciled_by_user_id`, `reconciled_at`, timestamps; indexed on `(status, created_at)`, `buyer_id`, `business_id`.
- `payment_attempts`: `id` (UUID PK), `payment_id` (FK `payments.id`, `ON DELETE CASCADE`), `provider`, `status`, `idempotency_key` (unique), `provider_reference`, `error_code`, `error_message`, `request_metadata`/`response_metadata` JSONB, `created_at`; indexed on `payment_id`.
- `payment_webhook_events`: `id` (UUID PK), `provider`, `event_type`, `provider_event_id`, `idempotency_key` (unique), `signature_valid` (default `false`), `processed` (default `false`), `processing_result`, `payment_id` (nullable FK `payments.id`), `payload` JSONB, `received_at`, `processed_at`; indexed on `provider_event_id`. The unique `idempotency_key` makes duplicate/replayed webhook deliveries idempotent no-ops.
