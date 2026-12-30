/** Shared API / domain types (expand in later phases). */

export type AppLocale = 'so' | 'en';

export type ApiErrorBody = {
  code: string;
  message: string;
  details?: unknown;
  correlationId?: string;
};

export type DependencyCheckStatus = 'up' | 'down' | 'skipped';

export type HealthStatus = {
  status: 'ok' | 'degraded' | 'down';
  service: 'dukaamo-api';
  version: string;
  timestamp: string;
  checks?: {
    postgres?: DependencyCheckStatus;
    redis?: DependencyCheckStatus;
  };
};

export type PaginationMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type PaginatedResponse<T> = {
  items: T[];
  meta: PaginationMeta;
};

export type PublicFeatureFlag = {
  key: string;
  enabled: boolean;
  description: string | null;
};

export type PlatformInfoResponse = {
  service: 'dukaamo-api';
  apiVersion: 'v1';
  environment: string;
  locales: AppLocale[];
  defaultCurrency: 'USD';
  featureFlags: PublicFeatureFlag[];
  timestamp: string;
};

/** Who is using a shared client. Admin is never a mobile audience. */
export type AppAudience = 'customer' | 'seller' | 'admin';

/**
 * Deployable clients.
 * Customers and sellers share marketplace-web and marketplace-mobile.
 * Super Admin is admin-web only.
 */
export type ClientApplication = 'marketplace-web' | 'marketplace-mobile' | 'admin-web';

/** Phase 4 — Authentication and Identity contracts */
export type AuthPortal = 'marketplace' | 'admin';
export type UserAccountType = 'CUSTOMER' | 'SELLER' | 'ADMIN';
export type UserStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
export type VerificationChannel = 'EMAIL' | 'PHONE';
export type VerificationPurpose = 'EMAIL_VERIFY' | 'PHONE_VERIFY' | 'PASSWORD_RESET';

export type AuthUser = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  accountType: UserAccountType;
  status: UserStatus;
  locale: AppLocale;
  mfaEnabled: boolean;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: string;
};

export type AuthResponse = {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  sessionId: string;
  verificationRequired?: boolean;
  devOtpPreview?: string;
};

export type AdminLoginResponse =
  | {
      mfaRequired: true;
      mfaSetupRequired?: boolean;
      challengeToken: string;
      otpauthUri?: string;
      manualSecret?: string;
    }
  | ({
      mfaRequired: false;
    } & AuthResponse);

export type AuthSessionSummary = {
  id: string;
  portal: AuthPortal;
  deviceName: string | null;
  clientApp: ClientApplication | null;
  ipAddress: string | null;
  userAgent: string | null;
  lastUsedAt: string | null;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
};

export type MfaSetupResponse = {
  secret: string;
  otpauthUri: string;
  backupCodes: string[];
};

export type VerificationRequestResponse = {
  challengeId: string;
  channel: VerificationChannel;
  purpose: VerificationPurpose;
  expiresAt: string;
  devOtpPreview?: string;
};

export type RegisterPayload = {
  fullName: string;
  email?: string;
  phone?: string;
  password: string;
  accountType?: 'CUSTOMER' | 'SELLER';
  locale?: AppLocale;
  deviceName?: string;
  clientApp?: 'marketplace-web' | 'marketplace-mobile';
};

export type LoginPayload = {
  identifier: string;
  password: string;
  totpCode?: string;
  deviceName?: string;
  clientApp?: ClientApplication;
};

/** Phase 5 — RBAC, CASL & Permission Engine contracts */
export type RoleScope = 'PLATFORM' | 'BUSINESS' | 'MARKETPLACE';

export type PermissionSummary = {
  id: string;
  code: string;
  resource: string;
  action: string;
  description: string | null;
};

export type RoleSummary = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  scope: RoleScope;
  isSystem: boolean;
  permissions: string[];
};

export type UserRoleAssignment = {
  id: string;
  roleId: string;
  roleCode: string;
  roleName: string;
  scope: RoleScope;
  businessId: string | null;
  createdAt: string;
};

export type AccessControlSummary = {
  userId: string;
  accountType: UserAccountType;
  portal: AuthPortal;
  roles: string[];
  permissions: string[];
  businessScopes: Record<string, string[]>;
  canAccessSellerCenter: boolean;
  canAccessAdminPortal: boolean;
};

/** Phase 6 — User Profiles, Addresses & Localization contracts */
export type SomaliaRegionOption = {
  code: string;
  nameEn: string;
  nameSo: string;
  cities: string[];
};

export type LocalizationCatalogResponse = {
  locales: AppLocale[];
  defaultLocale: AppLocale;
  defaultCurrency: 'USD';
  countryCode: 'SO';
  regions: SomaliaRegionOption[];
};

export type UserPreferenceDto = {
  preferredLocale: AppLocale;
  preferredCurrency: 'USD';
  preferredRegion: string | null;
  preferredCity: string | null;
  emailOrderUpdates: boolean;
  smsOrderUpdates: boolean;
  marketingOptIn: boolean;
};

export type UserProfileResponse = {
  user: AuthUser;
  preferences: UserPreferenceDto;
};

export type UpdateProfilePayload = {
  fullName?: string;
  locale?: AppLocale;
  preferredRegion?: string | null;
  preferredCity?: string | null;
  emailOrderUpdates?: boolean;
  smsOrderUpdates?: boolean;
  marketingOptIn?: boolean;
};

export type AddressDto = {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  countryCode: string;
  region: string;
  city: string;
  district: string | null;
  streetAddress: string;
  landmark: string | null;
  postalCode: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreateAddressPayload = {
  label: string;
  recipientName: string;
  phone: string;
  region: string;
  city: string;
  district?: string;
  streetAddress: string;
  landmark?: string;
  postalCode?: string;
  isDefault?: boolean;
};

export type UpdateAddressPayload = Partial<CreateAddressPayload>;

/** Phase 7 — Seller Registration & Verification contracts */
export type BusinessType = 'RETAIL_SHOP' | 'WHOLESALER' | 'RESTAURANT' | 'MULTI_CHANNEL';
export type VerificationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'MORE_INFO_REQUIRED'
  | 'APPROVED'
  | 'REJECTED'
  | 'SUSPENDED';
export type BusinessDocumentType =
  | 'NATIONAL_ID'
  | 'BUSINESS_LICENSE'
  | 'TAX_CERTIFICATE'
  | 'BANK_OR_MOBILE_MONEY_PROOF'
  | 'FOOD_SAFETY_PERMIT';
export type DocumentReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type BusinessSummaryDto = {
  id: string;
  ownerUserId: string;
  legalName: string;
  displayName: string;
  slug: string;
  businessType: BusinessType;
  verificationStatus: VerificationStatus;
  region: string;
  city: string;
  isPubliclyActive: boolean;
  approvedAt: string | null;
};

export type BusinessDocumentDto = {
  id: string;
  documentType: BusinessDocumentType;
  storageProvider: string;
  privateAssetKey: string;
  mediaAssetId?: string | null;
  fileName: string;
  mimeType: string;
  byteSize: number;
  reviewStatus: DocumentReviewStatus;
  reviewNote: string | null;
  createdAt: string;
};

export type VerificationHistoryDto = {
  id: string;
  actorUserId: string | null;
  fromStatus: VerificationStatus | null;
  toStatus: VerificationStatus;
  note: string | null;
  createdAt: string;
};

export type SellerApplicationDto = {
  id: string;
  applicantUserId: string;
  businessId: string | null;
  businessName: string;
  legalName: string;
  businessType: BusinessType;
  contactPhone: string;
  contactEmail: string | null;
  region: string;
  city: string;
  district: string | null;
  addressLine: string;
  taxIdOrLicenseNo: string | null;
  description: string | null;
  payoutChannel: 'WAAFIPAY' | 'EVC_PLUS' | 'ZAAD' | 'BANK';
  payoutAccountMasked: string | null;
  status: VerificationStatus;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
  documents: BusinessDocumentDto[];
  history: VerificationHistoryDto[];
  business: BusinessSummaryDto | null;
};

export type CreateSellerApplicationPayload = {
  businessName: string;
  legalName: string;
  businessType: BusinessType;
  contactPhone: string;
  contactEmail?: string;
  region: string;
  city: string;
  district?: string;
  addressLine: string;
  taxIdOrLicenseNo?: string;
  description?: string;
  payoutChannel?: 'WAAFIPAY' | 'EVC_PLUS' | 'ZAAD' | 'BANK';
  payoutAccountMasked?: string;
};

export type UpdateSellerApplicationPayload = Partial<CreateSellerApplicationPayload>;

export type AttachBusinessDocumentPayload = {
  documentType: BusinessDocumentType;
  mediaAssetId?: string;
  privateAssetKey: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
};

export type SellerReviewDecision =
  | 'START_REVIEW'
  | 'REQUEST_MORE_INFO'
  | 'APPROVE'
  | 'REJECT'
  | 'SUSPEND'
  | 'REINSTATE';

export type ReviewSellerApplicationPayload = {
  decision: SellerReviewDecision;
  note?: string;
  rejectionReason?: string;
};

/** Phase 8 — Shop and Restaurant Business Management contracts */
export type BusinessOperatingDayHours = {
  open: string;
  close: string;
  closed: boolean;
};

export type BusinessOperatingHours = {
  mon?: BusinessOperatingDayHours;
  tue?: BusinessOperatingDayHours;
  wed?: BusinessOperatingDayHours;
  thu?: BusinessOperatingDayHours;
  fri?: BusinessOperatingDayHours;
  sat?: BusinessOperatingDayHours;
  sun?: BusinessOperatingDayHours;
};

export type ShopProfileDto = {
  id: string;
  businessId: string;
  displayName: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  logoAssetKey: string | null;
  bannerAssetKey: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  region: string;
  city: string;
  district: string | null;
  addressLine: string;
  operatingHours: BusinessOperatingHours;
  returnPolicy: string | null;
  shippingPolicy: string | null;
  supportsRetail: boolean;
  supportsWholesale: boolean;
  isPublished: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  businessType: BusinessType;
  verificationStatus: VerificationStatus;
  isPubliclyActive: boolean;
};

export type RestaurantProfileDto = {
  id: string;
  businessId: string;
  displayName: string;
  slug: string;
  cuisineType: string;
  description: string | null;
  logoAssetKey: string | null;
  bannerAssetKey: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  region: string;
  city: string;
  district: string | null;
  addressLine: string;
  operatingHours: BusinessOperatingHours;
  minOrderUsd: number;
  prepTimeMinutes: number;
  deliveryFeeNote: string | null;
  isAcceptingOrders: boolean;
  dineInAvailable: boolean;
  takeawayAvailable: boolean;
  deliveryAvailable: boolean;
  isPublished: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  businessType: BusinessType;
  verificationStatus: VerificationStatus;
  isPubliclyActive: boolean;
};

export type SellerBusinessDetailDto = BusinessSummaryDto & {
  contactPhone: string;
  contactEmail: string | null;
  shop: ShopProfileDto | null;
  restaurant: RestaurantProfileDto | null;
};

export type UpsertShopProfilePayload = {
  displayName: string;
  slug?: string;
  tagline?: string;
  description?: string;
  logoAssetKey?: string;
  bannerAssetKey?: string;
  region: string;
  city: string;
  district?: string;
  addressLine: string;
  operatingHours?: BusinessOperatingHours;
  returnPolicy?: string;
  shippingPolicy?: string;
  supportsRetail?: boolean;
  supportsWholesale?: boolean;
  isPublished?: boolean;
};

export type UpsertRestaurantProfilePayload = {
  displayName: string;
  slug?: string;
  cuisineType: string;
  description?: string;
  logoAssetKey?: string;
  bannerAssetKey?: string;
  region: string;
  city: string;
  district?: string;
  addressLine: string;
  operatingHours?: BusinessOperatingHours;
  minOrderUsd?: number;
  prepTimeMinutes?: number;
  deliveryFeeNote?: string;
  isAcceptingOrders?: boolean;
  dineInAvailable?: boolean;
  takeawayAvailable?: boolean;
  deliveryAvailable?: boolean;
  isPublished?: boolean;
};

export type AdminUpdateBusinessVisibilityPayload = {
  isPubliclyActive: boolean;
  reason?: string;
};

/** Phase 9 — Cloudinary Media Infrastructure contracts */
export type MediaPurpose =
  | 'SHOP_LOGO'
  | 'SHOP_BANNER'
  | 'RESTAURANT_LOGO'
  | 'RESTAURANT_BANNER'
  | 'PRODUCT_IMAGE'
  | 'KYC_DOCUMENT'
  | 'CHAT_ATTACHMENT'
  | 'AD_CREATIVE'
  | 'AVATAR';

export type MediaAccessMode = 'PUBLIC' | 'AUTHENTICATED';

export type MediaResourceType = 'image' | 'raw';

export type MediaAssetStatus = 'PENDING' | 'READY' | 'DELETED';

export type MediaAssetDto = {
  id: string;
  ownerUserId: string;
  businessId: string | null;
  purpose: MediaPurpose;
  accessMode: MediaAccessMode;
  resourceType: MediaResourceType;
  publicId: string;
  assetKey: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  format: string | null;
  cloudinaryVersion: string | null;
  secureUrl: string | null;
  status: MediaAssetStatus;
  createdAt: string;
  updatedAt: string;
};

export type MediaConfigStatusDto = {
  configured: boolean;
  maxPublicBytes: number;
  maxPrivateDocumentBytes: number;
};

export type CreateUploadSignaturePayload = {
  purpose: MediaPurpose;
  businessId?: string;
  applicationId?: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
};

export type UploadSignatureResponse = {
  assetId: string;
  assetKey: string;
  uploadUrl: string;
  cloudName: string;
  apiKey: string;
  signature: string;
  timestamp: number;
  folder: string;
  publicId: string;
  resourceType: MediaResourceType;
  deliveryType: 'upload' | 'authenticated';
  accessMode: MediaAccessMode;
  allowedFormats: string[];
  maxBytes: number;
};

export type ConfirmMediaUploadPayload = {
  cloudinaryVersion: string;
  cloudinarySignature: string;
  format: string;
  byteSize: number;
  width?: number;
  height?: number;
  secureUrl?: string;
};

export type MediaAccessUrlResponse = {
  assetId: string;
  accessMode: MediaAccessMode;
  url: string;
  expiresAt: string | null;
};

/** Phase 10 — Category, Brand and Product Management contracts */
export type ProductStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'REJECTED'
  | 'PAUSED'
  | 'OUT_OF_STOCK'
  | 'ARCHIVED';

export type ProductChannel = 'retail' | 'wholesale';

export type ProductSort =
  | 'newest'
  | 'oldest'
  | 'price_asc'
  | 'price_desc'
  | 'popular'
  | 'rating';

export type CategoryRefDto = {
  id: string;
  slug: string;
  nameEn: string;
  nameSo: string;
};

export type BrandRefDto = {
  id: string;
  slug: string;
  name: string;
};

export type CategoryDto = {
  id: string;
  parentId: string | null;
  slug: string;
  nameEn: string;
  nameSo: string;
  description: string | null;
  iconAssetKey: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CategoryDetailDto = CategoryDto & {
  parent: CategoryRefDto | null;
  children: CategoryDto[];
};

export type BrandDto = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logoAssetKey: string | null;
  isVerified: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProductImageDto = {
  id: string;
  assetKey: string;
  secureUrl: string | null;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
};

export type ProductVariantDto = {
  id: string;
  sku: string;
  name: string;
  retailPrice: number | null;
  wholesalePrice: number | null;
  stockQty: number;
  reservedQty: number;
  availableQty: number;
  attributes: Record<string, string>;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
};

export type ProductAttributeDto = {
  id: string;
  name: string;
  value: string;
  sortOrder: number;
};

export type ProductPricingTierDto = {
  minQty: number;
  maxQty: number | null;
  unitPrice: number;
};

export type ProductSellerSummaryDto = {
  id: string;
  displayName: string;
  slug: string;
  businessType: BusinessType;
  region: string;
  city: string;
  verificationStatus: VerificationStatus;
  isPubliclyActive: boolean;
};

export type ProductSummaryDto = {
  id: string;
  businessId: string;
  categoryId: string;
  brandId: string | null;
  name: string;
  slug: string;
  sku: string | null;
  shortDescription: string | null;
  status: ProductStatus;
  currency: string;
  retailPrice: number | null;
  wholesalePrice: number | null;
  wholesaleMinQty: number | null;
  supportsRetail: boolean;
  supportsWholesale: boolean;
  stockQty: number;
  reservedQty: number;
  availableQty: number;
  lowStockThreshold: number;
  isFeatured: boolean;
  sponsored: boolean;
  totalSold: number;
  ratingAvg: number;
  ratingCount: number;
  primaryImageAssetKey: string | null;
  primaryImageUrl: string | null;
  category: CategoryRefDto | null;
  brand: BrandRefDto | null;
  business: ProductSellerSummaryDto | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ProductDetailDto = ProductSummaryDto & {
  description: string | null;
  weightGrams: number | null;
  dimensions: Record<string, string | number> | null;
  tags: string[];
  pricingTiers: ProductPricingTierDto[];
  images: ProductImageDto[];
  variants: ProductVariantDto[];
  attributes: ProductAttributeDto[];
  business: ProductSellerSummaryDto | null;
};

export type SellerProductDetailDto = ProductDetailDto & {
  moderationNote: string | null;
  moderatedAt: string | null;
  submittedAt: string | null;
};

export type CatalogSearchSuggestionsDto = {
  query: string;
  products: Array<{ id: string; name: string; slug: string }>;
  categories: Array<{ id: string; nameEn: string; nameSo: string; slug: string }>;
  brands: Array<{ id: string; name: string; slug: string }>;
};

/**
 * Phase 12 — Search & Discovery filter facets.
 * Counts are always computed over the currently applied, publicly-eligible filter set
 * so buyers only see options that can actually return results.
 */
export type CatalogDiscoveryFacetsDto = {
  total: number;
  categories: Array<{ slug: string; nameEn: string; nameSo: string; count: number }>;
  brands: Array<{ slug: string; name: string; count: number }>;
  channels: { retail: number; wholesale: number };
  availability: { inStock: number; outOfStock: number };
  priceRange: { min: number | null; max: number | null };
};

export type ProductImagePayload = {
  assetKey: string;
  altText?: string;
  sortOrder?: number;
  isPrimary?: boolean;
};

export type ProductVariantPayload = {
  sku: string;
  name: string;
  retailPrice?: number;
  wholesalePrice?: number;
  stockQty?: number;
  attributes?: Record<string, string>;
  isDefault?: boolean;
  isActive?: boolean;
  sortOrder?: number;
};

export type ProductAttributePayload = {
  name: string;
  value: string;
  sortOrder?: number;
};

export type ProductPricingTierPayload = {
  minQty: number;
  maxQty?: number;
  unitPrice: number;
};

export type CreateProductPayload = {
  businessId: string;
  name: string;
  slug?: string;
  categoryId: string;
  brandId?: string;
  sku?: string;
  shortDescription?: string;
  description?: string;
  currency?: string;
  retailPrice?: number;
  wholesalePrice?: number;
  wholesaleMinQty?: number;
  pricingTiers?: ProductPricingTierPayload[];
  supportsRetail?: boolean;
  supportsWholesale?: boolean;
  stockQty?: number;
  lowStockThreshold?: number;
  weightGrams?: number;
  dimensions?: Record<string, string | number>;
  tags?: string[];
  isFeatured?: boolean;
  images?: ProductImagePayload[];
  variants?: ProductVariantPayload[];
  attributes?: ProductAttributePayload[];
};

export type UpdateProductPayload = Partial<Omit<CreateProductPayload, 'businessId'>>;

export type UpdateSellerProductStatusPayload = {
  status: 'PENDING_REVIEW' | 'PUBLISHED' | 'PAUSED' | 'ARCHIVED';
};

export type AdjustInventoryPayload = {
  stockQty?: number;
  lowStockThreshold?: number;
};

export type CreateCategoryPayload = {
  nameEn: string;
  nameSo: string;
  slug?: string;
  description?: string;
  iconAssetKey?: string;
  parentId?: string;
  sortOrder?: number;
  isActive?: boolean;
};

export type UpdateCategoryPayload = Partial<CreateCategoryPayload>;

export type CreateBrandPayload = {
  name: string;
  slug?: string;
  description?: string;
  logoAssetKey?: string;
  isVerified?: boolean;
  isActive?: boolean;
};

export type UpdateBrandPayload = Partial<CreateBrandPayload>;

export type ModerateProductPayload = {
  decision: 'APPROVE' | 'REJECT';
  note?: string;
};

export type AdminUpdateProductStatusPayload = {
  status: 'PUBLISHED' | 'PAUSED' | 'ARCHIVED';
  reason?: string;
};

/** Phase 11 — Wholesale and Retail Engine contracts */
export type RfqStatus = 'OPEN' | 'QUOTED' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'EXPIRED';

export type QuotationStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN' | 'EXPIRED';

export type ProductQuoteDto = {
  channel: ProductChannel;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  currency: string;
  listUnitPrice: number;
  bulkDiscountPercent: number;
  minOrderQty: number;
  availableQty: number;
  inStock: boolean;
  appliedTier: ProductPricingTierDto | null;
  tierTable: ProductPricingTierDto[];
};

export type ProductQuoteLineDto = ProductQuoteDto & {
  productId: string;
  productSlug: string;
  variantId: string | null;
  name: string;
};

export type ProductQuotePayload = {
  channel: ProductChannel;
  quantity: number;
  variantId?: string;
};

export type SupplierSummaryDto = {
  businessId: string;
  displayName: string;
  slug: string;
  region: string;
  city: string;
  businessType: string;
  isVerified: boolean;
  supportsRetail: boolean;
  supportsWholesale: boolean;
  productCount: number;
  wholesaleProductCount: number;
  ratingAvg: number;
  primaryImageAssetKey: string | null;
};

export type SupplierDetailDto = SupplierSummaryDto & {
  tagline: string | null;
  description: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  wholesaleMinQty: number | null;
};

export type RfqQuotationDto = {
  id: string;
  rfqId: string;
  supplierBusinessId: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  currency: string;
  message: string | null;
  status: QuotationStatus;
  validUntil: string | null;
  createdAt: string;
  updatedAt: string;
};

export type RfqRequestDto = {
  id: string;
  buyerUserId: string;
  supplierBusinessId: string;
  supplierName: string;
  productId: string;
  productName: string;
  productSlug: string;
  variantId: string | null;
  variantName: string | null;
  quantity: number;
  targetUnitPrice: number | null;
  currency: string;
  message: string | null;
  status: RfqStatus;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  quotations: RfqQuotationDto[];
};

export type CreateRfqPayload = {
  productId: string;
  variantId?: string;
  quantity: number;
  targetUnitPrice?: number;
  message?: string;
  expiresInDays?: number;
};

export type CreateQuotationPayload = {
  unitPrice: number;
  quantity: number;
  message?: string;
  validForDays?: number;
};

export type UpdateRfqStatusPayload = {
  status: 'CANCELLED' | 'DECLINED';
};

export type UpdateQuotationStatusPayload = {
  status: 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN';
};

/** Phase 13 — Wishlist and Cart (server price/stock validation) */
export type CartItemIssue =
  | 'PRODUCT_UNAVAILABLE'
  | 'CHANNEL_NOT_SUPPORTED'
  | 'MOQ_NOT_MET'
  | 'INSUFFICIENT_STOCK'
  | 'PRICE_NOT_AVAILABLE';

export type CartItemDto = {
  id: string;
  productId: string;
  variantId: string | null;
  productSlug: string;
  name: string;
  imageAssetKey: string | null;
  businessId: string;
  businessName: string;
  channel: ProductChannel;
  quantity: number;
  unitPrice: number;
  listUnitPrice: number;
  subtotal: number;
  currency: string;
  bulkDiscountPercent: number;
  minOrderQty: number;
  availableQty: number;
  inStock: boolean;
  issue: CartItemIssue | null;
};

export type CartSellerGroupDto = {
  businessId: string;
  businessName: string;
  items: CartItemDto[];
  subtotal: number;
  itemCount: number;
  hasIssues: boolean;
};

export type CartDto = {
  id: string | null;
  currency: string;
  distinctItemCount: number;
  totalItemCount: number;
  subtotal: number;
  hasIssues: boolean;
  groups: CartSellerGroupDto[];
  updatedAt: string | null;
};

export type WishlistItemDto = {
  id: string;
  productId: string;
  variantId: string | null;
  productSlug: string;
  name: string;
  imageAssetKey: string | null;
  businessId: string;
  businessName: string;
  retailPrice: number | null;
  wholesalePrice: number | null;
  currency: string;
  inStock: boolean;
  addedAt: string;
};

export type WishlistDto = {
  id: string | null;
  itemCount: number;
  items: WishlistItemDto[];
  updatedAt: string | null;
};

export type AddCartItemPayload = {
  productId: string;
  variantId?: string;
  channel?: ProductChannel;
  quantity?: number;
};

export type UpdateCartItemPayload = {
  quantity: number;
};

export type AddWishlistItemPayload = {
  productId: string;
  variantId?: string;
};

/** Phase 14 — Checkout & Order Management (lifecycle + seller fulfillment) */
export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAYMENT_PROCESSING'
  | 'PAID'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'READY_FOR_DELIVERY'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLATION_REQUESTED'
  | 'CANCELLED'
  | 'REFUND_PENDING'
  | 'REFUNDED'
  | 'DISPUTED';

export type OrderItemDto = {
  id: string;
  productId: string | null;
  variantId: string | null;
  productSlug: string;
  productName: string;
  variantName: string | null;
  imageAssetKey: string | null;
  businessId: string;
  channel: ProductChannel;
  quantity: number;
  unitPrice: number;
  listUnitPrice: number;
  bulkDiscountPercent: number;
  lineTotal: number;
  currency: string;
};

export type OrderEventDto = {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  actorId: string | null;
  actorRole: string;
  note: string | null;
  createdAt: string;
};

export type OrderDeliveryAddressDto = {
  label: string | null;
  recipientName: string;
  phone: string;
  countryCode: string;
  region: string;
  city: string;
  district: string | null;
  streetAddress: string;
  landmark: string | null;
  postalCode: string | null;
};

export type OrderSummaryDto = {
  id: string;
  orderNumber: string;
  buyerId: string;
  businessId: string;
  businessName: string;
  status: OrderStatus;
  allowedTransitions: OrderStatus[];
  currency: string;
  subtotal: number;
  discountTotal: number;
  totalAmount: number;
  itemCount: number;
  placedAt: string;
  createdAt: string;
  updatedAt: string;
};

export type OrderDto = OrderSummaryDto & {
  buyerName: string;
  note: string | null;
  deliveryAddress: OrderDeliveryAddressDto | null;
  items: OrderItemDto[];
  events: OrderEventDto[];
};

export type CheckoutPayload = {
  deliveryAddressId?: string;
  note?: string;
  couponCode?: string;
};

export type CheckoutResultDto = {
  orders: OrderDto[];
};

export type OrderTransitionPayload = {
  status: OrderStatus;
  note?: string;
};

export type OrderCancelPayload = {
  reason?: string;
};

export type OrderListQuery = {
  page?: number;
  limit?: number;
  sortOrder?: 'asc' | 'desc';
  status?: OrderStatus;
};

/** Phase 15 — Payment Gateway Integrations (WaafiPay + escrow + reconciliation) */
export type PaymentProvider = 'WAAFIPAY' | 'EVC_PLUS' | 'ZAAD' | 'SAHAL' | 'BANK_TRANSFER';

export type PaymentStatus =
  | 'INITIATED'
  | 'PENDING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED'
  | 'REFUNDED';

export type EscrowStatus = 'NOT_HELD' | 'HELD' | 'RELEASED' | 'REFUNDED';

export type PaymentAttemptDto = {
  id: string;
  provider: PaymentProvider;
  status: PaymentStatus;
  providerReference: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
};

export type PaymentWebhookEventDto = {
  id: string;
  provider: PaymentProvider;
  eventType: string;
  providerEventId: string | null;
  signatureValid: boolean;
  processed: boolean;
  processingResult: string | null;
  receivedAt: string;
  processedAt: string | null;
};

export type PaymentSummaryDto = {
  id: string;
  orderId: string;
  orderNumber: string;
  buyerId: string;
  businessId: string;
  provider: PaymentProvider;
  status: PaymentStatus;
  escrowStatus: EscrowStatus;
  amount: number;
  refundedAmount: number;
  currency: string;
  providerReference: string | null;
  providerTransactionId: string | null;
  failureReason: string | null;
  paidAt: string | null;
  escrowHeldAt: string | null;
  escrowReleasedAt: string | null;
  refundedAt: string | null;
  reconciledAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PaymentDto = PaymentSummaryDto & {
  payerReference: string | null;
  attempts: PaymentAttemptDto[];
  events: PaymentWebhookEventDto[];
};

export type InitiatePaymentPayload = {
  provider?: PaymentProvider;
  payerNumber?: string;
};

export type PaymentListQuery = {
  page?: number;
  limit?: number;
  sortOrder?: 'asc' | 'desc';
  status?: PaymentStatus;
  provider?: PaymentProvider;
  orderId?: string;
};

export type ReconcilePaymentPayload = {
  status: PaymentStatus;
  note?: string;
};

export type RefundPaymentPayload = {
  amount?: number;
  reason?: string;
};

export type ReleaseEscrowPayload = {
  note?: string;
};

export type WaafipayEnvMode = 'sandbox' | 'live';

export type PublicPaymentConfigDto = {
  waafipay: {
    enabled: boolean;
    mode: WaafipayEnvMode;
    configured: boolean;
    sandboxSimulationEnabled: boolean;
    supportedWallets: string[];
  };
};

export type AdminWaafipaySettingsDto = {
  mode: WaafipayEnvMode;
  baseUrl: string;
  merchantUid: string;
  apiUserId: string;
  hasApiKey: boolean;
  apiKeyMasked: string | null;
  hasWebhookSecret: boolean;
  webhookSecretMasked: string | null;
  sandboxSimulationEnabled: boolean;
  configured: boolean;
  source: 'database' | 'environment' | 'default';
  updatedAt: string | null;
  updatedBy: string | null;
  webhookPath: string;
};

export type UpdateWaafipaySettingsPayload = {
  mode: WaafipayEnvMode;
  baseUrl?: string;
  merchantUid?: string;
  apiUserId?: string;
  apiKey?: string;
  webhookSecret?: string;
  sandboxSimulationEnabled?: boolean;
};

export type SandboxConfirmPaymentPayload = {
  outcome: 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
};

export type WaafipayTestResultDto = {
  ok: boolean;
  mode: WaafipayEnvMode;
  baseUrl: string;
  configured: boolean;
  reachable: boolean;
  httpStatus: number | null;
  message: string;
};

/** Phase 16 — Escrow Accounting & Financial Ledger (double-entry + settlement eligibility) */
export type LedgerAccountType =
  | 'CLEARING'
  | 'ESCROW_LIABILITY'
  | 'SELLER_PAYABLE'
  | 'COMMISSIONS'
  | 'FEES'
  | 'REFUNDS'
  | 'WITHDRAWALS'
  | 'ADJUSTMENTS';

export type LedgerEntryDirection = 'DEBIT' | 'CREDIT';

export type LedgerReferenceType =
  | 'PAYMENT'
  | 'ESCROW_RELEASE'
  | 'REFUND'
  | 'WITHDRAWAL'
  | 'ADJUSTMENT';

export type EscrowRecordStatus = 'HELD' | 'ELIGIBLE' | 'SETTLED' | 'REFUNDED' | 'DISPUTED';

export type LedgerAccountDto = {
  id: string;
  code: string;
  name: string;
  type: LedgerAccountType;
  currency: string;
  businessId: string | null;
  balance: number;
  isActive: boolean;
  updatedAt: string;
};

export type LedgerEntryDto = {
  id: string;
  accountId: string;
  accountCode: string;
  accountType: LedgerAccountType;
  direction: LedgerEntryDirection;
  amount: number;
  currency: string;
};

export type LedgerTransactionSummaryDto = {
  id: string;
  referenceType: LedgerReferenceType;
  referenceId: string;
  idempotencyKey: string;
  description: string;
  currency: string;
  postedByUserId: string | null;
  postedAt: string;
  entryCount: number;
  totalAmount: number;
};

export type LedgerTransactionDto = LedgerTransactionSummaryDto & {
  entries: LedgerEntryDto[];
};

export type EscrowRecordDto = {
  id: string;
  paymentId: string;
  orderId: string;
  businessId: string;
  buyerId: string;
  status: EscrowRecordStatus;
  amount: number;
  refundedAmount: number;
  currency: string;
  heldAt: string;
  eligibleAt: string | null;
  settledAt: string | null;
  refundedAt: string | null;
  disputedAt: string | null;
  disputeReason: string | null;
};

export type EscrowEligibilityDto = {
  paymentId: string;
  orderId: string;
  status: EscrowRecordStatus;
  orderStatus: string;
  eligible: boolean;
  reasons: string[];
};

export type LedgerTransactionListQuery = {
  page?: number;
  limit?: number;
  sortOrder?: 'asc' | 'desc';
  referenceType?: LedgerReferenceType;
  referenceId?: string;
};

export type EscrowListQuery = {
  page?: number;
  limit?: number;
  sortOrder?: 'asc' | 'desc';
  status?: EscrowRecordStatus;
  businessId?: string;
};

export type FlagEscrowDisputePayload = {
  reason?: string;
};

// ──────────── Admin Governance (Users, Audit, Commissions, Promotions, Ads, Disputes, Withdrawals) ────────────

export type AdminUserSummaryDto = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  accountType: UserAccountType;
  status: UserStatus;
  locale: 'en' | 'so';
  mfaEnabled: boolean;
  emailVerified: boolean;
  phoneVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
};

export type AdminUpdateUserStatusPayload = {
  status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  reason?: string;
};

export type AuditLogDto = {
  id: string;
  actorId: string | null;
  actorRole: string | null;
  action: string;
  resource: string;
  resourceId: string | null;
  beforeState: unknown;
  afterState: unknown;
  ipAddress: string | null;
  correlationId: string | null;
  createdAt: string;
};

export type CommissionRuleDto = {
  id: string;
  label: string;
  scope: 'GLOBAL' | 'CATEGORY' | 'CHANNEL';
  targetValue: string;
  ratePercent: number;
  active: boolean;
};

export type CommissionSettingsDto = {
  defaultRatePercent: number;
  minPayoutAmount: number;
  currency: string;
  rules: CommissionRuleDto[];
  updatedAt: string | null;
  updatedBy: string | null;
};

export type UpdateCommissionSettingsPayload = {
  defaultRatePercent: number;
  minPayoutAmount?: number;
  rules?: CommissionRuleDto[];
};

export type PromotionDto = {
  id: string;
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  minOrderAmount: number;
  maxUses: number | null;
  usedCount: number;
  active: boolean;
  expiresAt: string | null;
  createdAt: string;
};

export type CreatePromotionPayload = {
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  minOrderAmount?: number;
  maxUses?: number | null;
  active?: boolean;
  expiresAt?: string | null;
};

export type UpdatePromotionPayload = Partial<CreatePromotionPayload>;

export type AdCampaignStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED';
export type AdPlacement = 'HOME_HERO' | 'HOME_BANNER' | 'SEARCH_TOP' | 'CATEGORY_SPOTLIGHT';

export type AdCampaignDto = {
  id: string;
  title: string;
  placement: AdPlacement;
  targetUrl: string;
  imageUrl: string | null;
  businessId: string | null;
  status: AdCampaignStatus;
  budgetUsd: number;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
};

export type CreateAdCampaignPayload = {
  title: string;
  placement: AdPlacement;
  targetUrl: string;
  imageUrl?: string | null;
  businessId?: string | null;
  status?: AdCampaignStatus;
  budgetUsd?: number;
  startsAt?: string | null;
  endsAt?: string | null;
};

export type UpdateAdCampaignPayload = Partial<CreateAdCampaignPayload>;

export type WithdrawalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type WithdrawalRequestDto = {
  id: string;
  businessId: string;
  businessName: string;
  requesterId: string;
  amount: number;
  currency: string;
  payoutChannel: 'WAAFIPAY' | 'EVC_PLUS' | 'ZAAD' | 'SAHAL' | 'BANK';
  payoutAccountMasked: string;
  status: WithdrawalStatus;
  note: string | null;
  decisionNote: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  createdAt: string;
};

export type WithdrawalDecisionPayload = {
  decision: 'APPROVE' | 'REJECT';
  note?: string;
};

export type ResolveDisputePayload = {
  resolution: 'RELEASE_HOLD' | 'REFUND_BUYER' | 'DISMISS';
  note: string;
};

export type AdminDisputeItemDto = {
  id: string;
  source: 'ESCROW' | 'ORDER';
  paymentId: string | null;
  orderId: string;
  businessId: string;
  buyerId: string;
  amount: number;
  currency: string;
  status: string;
  reason: string | null;
  disputedAt: string;
};

export type RequestSellerWithdrawalPayload = {
  businessId: string;
  amount: number;
  payoutChannel: 'WAAFIPAY' | 'EVC_PLUS' | 'ZAAD' | 'SAHAL' | 'BANK';
  payoutAccount: string;
  note?: string;
};

export type SellerWalletBusinessBalanceDto = {
  businessId: string;
  businessName: string;
  availableBalance: number;
  heldEscrowAmount: number;
  eligibleEscrowAmount: number;
  settledEscrowAmount: number;
  pendingWithdrawalAmount: number;
  currency: string;
};

export type SellerWalletDto = {
  currency: string;
  totalAvailable: number;
  totalHeldEscrow: number;
  totalEligibleEscrow: number;
  totalSettled: number;
  totalPendingWithdrawals: number;
  minPayoutAmount: number;
  businesses: SellerWalletBusinessBalanceDto[];
};

export type ValidatePromotionPayload = {
  code: string;
  orderAmount: number;
};

export type PromotionValidationDto = {
  valid: boolean;
  code: string;
  title?: string;
  discountType?: 'PERCENT' | 'FIXED';
  discountValue?: number;
  discountAmount: number;
  finalAmount: number;
  reason?: string;
};
