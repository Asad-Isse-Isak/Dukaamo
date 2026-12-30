import { API_PREFIX } from '@dukaamo/shared';
export { resolveMobileApiOrigin } from './mobile-origin';
import type {
  AccessControlSummary,
  AddressDto,
  AdminLoginResponse,
  AdminUpdateBusinessVisibilityPayload,
  ApiErrorBody,
  AttachBusinessDocumentPayload,
  AuthResponse,
  AuthSessionSummary,
  AuthUser,
  BusinessDocumentDto,
  ConfirmMediaUploadPayload,
  CreateAddressPayload,
  CreateSellerApplicationPayload,
  CreateUploadSignaturePayload,
  HealthStatus,
  LocalizationCatalogResponse,
  LoginPayload,
  MediaAccessUrlResponse,
  MediaAssetDto,
  MediaConfigStatusDto,
  MediaPurpose,
  MediaAssetStatus,
  MfaSetupResponse,
  PaginatedResponse,
  PermissionSummary,
  PlatformInfoResponse,
  PublicFeatureFlag,
  RegisterPayload,
  RestaurantProfileDto,
  ReviewSellerApplicationPayload,
  RoleScope,
  RoleSummary,
  SellerApplicationDto,
  SellerBusinessDetailDto,
  ShopProfileDto,
  UpdateAddressPayload,
  UpdateProfilePayload,
  UpdateSellerApplicationPayload,
  UploadSignatureResponse,
  UpsertRestaurantProfilePayload,
  UpsertShopProfilePayload,
  UserProfileResponse,
  UserRoleAssignment,
  VerificationChannel,
  VerificationPurpose,
  VerificationRequestResponse,
  VerificationStatus,
  AdjustInventoryPayload,
  AdminUpdateProductStatusPayload,
  BrandDto,
  CatalogDiscoveryFacetsDto,
  CatalogSearchSuggestionsDto,
  CategoryDetailDto,
  CategoryDto,
  CreateBrandPayload,
  CreateCategoryPayload,
  CreateProductPayload,
  ModerateProductPayload,
  ProductDetailDto,
  ProductStatus,
  ProductSummaryDto,
  SellerProductDetailDto,
  UpdateBrandPayload,
  UpdateCategoryPayload,
  UpdateProductPayload,
  UpdateSellerProductStatusPayload,
  ProductQuoteDto,
  ProductQuotePayload,
  SupplierSummaryDto,
  SupplierDetailDto,
  RfqRequestDto,
  RfqQuotationDto,
  CreateRfqPayload,
  CreateQuotationPayload,
  UpdateRfqStatusPayload,
  UpdateQuotationStatusPayload,
  AddCartItemPayload,
  UpdateCartItemPayload,
  AddWishlistItemPayload,
  CartDto,
  WishlistDto,
  CheckoutPayload,
  CheckoutResultDto,
  OrderCancelPayload,
  OrderDto,
  OrderListQuery,
  OrderSummaryDto,
  OrderTransitionPayload,
  InitiatePaymentPayload,
  PaymentDto,
  PaymentListQuery,
  PaymentSummaryDto,
  PublicPaymentConfigDto,
  AdminWaafipaySettingsDto,
  UpdateWaafipaySettingsPayload,
  SandboxConfirmPaymentPayload,
  WaafipayTestResultDto,
  ReconcilePaymentPayload,
  RefundPaymentPayload,
  ReleaseEscrowPayload,
  EscrowEligibilityDto,
  EscrowListQuery,
  EscrowRecordDto,
  FlagEscrowDisputePayload,
  LedgerAccountDto,
  LedgerTransactionDto,
  LedgerTransactionListQuery,
  LedgerTransactionSummaryDto,
  AdminUserSummaryDto,
  AdminUpdateUserStatusPayload,
  AuditLogDto,
  CommissionSettingsDto,
  UpdateCommissionSettingsPayload,
  PromotionDto,
  CreatePromotionPayload,
  UpdatePromotionPayload,
  AdCampaignDto,
  CreateAdCampaignPayload,
  UpdateAdCampaignPayload,
  WithdrawalRequestDto,
  WithdrawalDecisionPayload,
  RequestSellerWithdrawalPayload,
  SellerWalletDto,
  ValidatePromotionPayload,
  PromotionValidationDto,
  AdminDisputeItemDto,
  ResolveDisputePayload,
} from '@dukaamo/types';

export type DukaamoApiClientOptions = {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  useCookies?: boolean;
  getAccessToken?: () => string | null | Promise<string | null>;
  getCsrfToken?: () => string | null | Promise<string | null>;
  onUnauthorized?: (path: string) => boolean | Promise<boolean>;
};

export class DukaamoApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  readonly correlationId?: string;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message);
    this.name = 'DukaamoApiError';
    this.status = status;
    this.code = body.code;
    this.details = body.details;
    this.correlationId = body.correlationId;
  }
}

export class DukaamoApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly useCookies: boolean;
  private readonly getAccessToken?: () => string | null | Promise<string | null>;
  private readonly getCsrfToken?: () => string | null | Promise<string | null>;
  private readonly onUnauthorized?: (path: string) => boolean | Promise<boolean>;

  constructor(options: DukaamoApiClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.useCookies = options.useCookies ?? false;
    this.getAccessToken = options.getAccessToken;
    this.getCsrfToken = options.getCsrfToken;
    this.onUnauthorized = options.onUnauthorized;
  }

  private async request<T>(path: string, init?: RequestInit, allowAuthRetry = true): Promise<T> {
    const url = `${this.baseUrl}${API_PREFIX}${path}`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    };

    if (this.getAccessToken) {
      const token = await this.getAccessToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    const method = (init?.method ?? 'GET').toUpperCase();
    if (this.useCookies && !['GET', 'HEAD', 'OPTIONS'].includes(method) && this.getCsrfToken) {
      const csrf = await this.getCsrfToken();
      if (csrf) {
        headers['X-CSRF-Token'] = csrf;
      }
    }

    const response = await this.fetchImpl(url, {
      ...init,
      ...(this.useCookies ? { credentials: 'include' } : {}),
      headers: {
        ...headers,
        ...(init?.headers as Record<string, string> | undefined),
      },
    });

    if (
      response.status === 401 &&
      allowAuthRetry &&
      this.onUnauthorized &&
      (await this.onUnauthorized(path))
    ) {
      return this.request<T>(path, init, false);
    }

    if (!response.ok) {
      let body: ApiErrorBody = {
        code: `HTTP_${response.status}`,
        message: `Request failed with status ${response.status}`,
      };
      try {
        const parsed = (await response.json()) as Partial<ApiErrorBody>;
        if (parsed && typeof parsed.code === 'string' && typeof parsed.message === 'string') {
          body = {
            code: parsed.code,
            message: parsed.message,
            details: parsed.details,
            correlationId: parsed.correlationId,
          };
        }
      } catch {
        // Non-JSON error body fallback already populated
      }
      throw new DukaamoApiError(response.status, body);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  }

  async getHealth(): Promise<HealthStatus> {
    return this.request<HealthStatus>('/health', { method: 'GET' });
  }

  async getReadiness(): Promise<HealthStatus> {
    return this.request<HealthStatus>('/health/ready', { method: 'GET' });
  }

  async getPlatformInfo(): Promise<PlatformInfoResponse> {
    return this.request<PlatformInfoResponse>('/platform/info', { method: 'GET' });
  }

  async listFeatureFlags(params?: {
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<PublicFeatureFlag>> {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<PublicFeatureFlag>>(
      `/platform/flags${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async register(payload: RegisterPayload): Promise<AuthResponse> {
    return this.request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async login(payload: LoginPayload): Promise<AuthResponse> {
    return this.request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async adminLogin(payload: LoginPayload): Promise<AdminLoginResponse> {
    return this.request<AdminLoginResponse>('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async verifyAdminMfa(payload: {
    challengeToken: string;
    code: string;
    deviceName?: string;
  }): Promise<AuthResponse> {
    return this.request<AuthResponse>('/auth/admin/mfa/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async refresh(refreshToken?: string): Promise<AuthResponse> {
    return this.request<AuthResponse>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    });
  }

  async logout(refreshToken?: string): Promise<{ success: true }> {
    return this.request<{ success: true }>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    });
  }

  async me(): Promise<{ user: AuthUser; sessionId: string }> {
    return this.request<{ user: AuthUser; sessionId: string }>('/auth/me', {
      method: 'GET',
    });
  }

  async listSessions(): Promise<AuthSessionSummary[]> {
    return this.request<AuthSessionSummary[]>('/auth/sessions', {
      method: 'GET',
    });
  }

  async revokeSession(sessionId: string): Promise<{ revoked: true }> {
    return this.request<{ revoked: true }>(`/auth/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
  }

  async revokeOtherSessions(): Promise<{ revokedCount: number }> {
    return this.request<{ revokedCount: number }>('/auth/sessions', {
      method: 'DELETE',
    });
  }

  async requestVerification(payload: {
    channel: VerificationChannel;
    target: string;
    purpose?: Exclude<VerificationPurpose, 'PASSWORD_RESET'>;
  }): Promise<VerificationRequestResponse> {
    return this.request<VerificationRequestResponse>('/auth/verification/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async verifyCode(payload: {
    channel: VerificationChannel;
    target: string;
    code: string;
    purpose?: Exclude<VerificationPurpose, 'PASSWORD_RESET'>;
  }): Promise<{ verified: true; user?: AuthUser }> {
    return this.request<{ verified: true; user?: AuthUser }>('/auth/verification/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async forgotPassword(payload: {
    identifier: string;
  }): Promise<{ accepted: true; expiresAt?: string; devOtpPreview?: string }> {
    return this.request<{ accepted: true; expiresAt?: string; devOtpPreview?: string }>(
      '/auth/password/forgot',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  }

  async resetPassword(payload: {
    identifier: string;
    code: string;
    newPassword: string;
  }): Promise<{ reset: true }> {
    return this.request<{ reset: true }>('/auth/password/reset', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async setupMfa(): Promise<MfaSetupResponse> {
    return this.request<MfaSetupResponse>('/auth/mfa/setup', {
      method: 'POST',
    });
  }

  async enableMfa(code: string): Promise<{ mfaEnabled: true }> {
    return this.request<{ mfaEnabled: true }>('/auth/mfa/enable', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  }

  async disableMfa(code: string): Promise<{ mfaEnabled: false }> {
    return this.request<{ mfaEnabled: false }>('/auth/mfa/disable', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  }

  async getMyAccess(): Promise<AccessControlSummary> {
    return this.request<AccessControlSummary>('/rbac/me', {
      method: 'GET',
    });
  }

  async listRoles(): Promise<RoleSummary[]> {
    return this.request<RoleSummary[]>('/rbac/roles', {
      method: 'GET',
    });
  }

  async listPermissions(): Promise<PermissionSummary[]> {
    return this.request<PermissionSummary[]>('/rbac/permissions', {
      method: 'GET',
    });
  }

  async createRole(payload: {
    code: string;
    name: string;
    description?: string;
    scope: RoleScope;
    permissionCodes: string[];
  }): Promise<RoleSummary> {
    return this.request<RoleSummary>('/rbac/roles', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateRolePermissions(roleId: string, permissionCodes: string[]): Promise<RoleSummary> {
    return this.request<RoleSummary>(`/rbac/roles/${encodeURIComponent(roleId)}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permissionCodes }),
    });
  }

  async assignUserRole(
    userId: string,
    payload: { roleCode: string; businessId?: string },
  ): Promise<UserRoleAssignment> {
    return this.request<UserRoleAssignment>(`/rbac/users/${encodeURIComponent(userId)}/roles`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async revokeUserRole(
    userId: string,
    roleId: string,
    businessId?: string,
  ): Promise<{ revoked: true }> {
    const query = businessId ? `?businessId=${encodeURIComponent(businessId)}` : '';
    return this.request<{ revoked: true }>(
      `/rbac/users/${encodeURIComponent(userId)}/roles/${encodeURIComponent(roleId)}${query}`,
      { method: 'DELETE' },
    );
  }

  async getUserAccess(userId: string): Promise<AccessControlSummary> {
    return this.request<AccessControlSummary>(`/rbac/users/${encodeURIComponent(userId)}/access`, {
      method: 'GET',
    });
  }

  async getLocalizationCatalog(): Promise<LocalizationCatalogResponse> {
    return this.request<LocalizationCatalogResponse>('/profile/localization', {
      method: 'GET',
    });
  }

  async getProfile(): Promise<UserProfileResponse> {
    return this.request<UserProfileResponse>('/profile', {
      method: 'GET',
    });
  }

  async updateProfile(payload: UpdateProfilePayload): Promise<UserProfileResponse> {
    return this.request<UserProfileResponse>('/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async listAddresses(): Promise<AddressDto[]> {
    return this.request<AddressDto[]>('/profile/addresses', {
      method: 'GET',
    });
  }

  async createAddress(payload: CreateAddressPayload): Promise<AddressDto> {
    return this.request<AddressDto>('/profile/addresses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateAddress(addressId: string, payload: UpdateAddressPayload): Promise<AddressDto> {
    return this.request<AddressDto>(`/profile/addresses/${encodeURIComponent(addressId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async setDefaultAddress(addressId: string): Promise<AddressDto> {
    return this.request<AddressDto>(`/profile/addresses/${encodeURIComponent(addressId)}/default`, {
      method: 'POST',
    });
  }

  async deleteAddress(addressId: string): Promise<{ deleted: true }> {
    return this.request<{ deleted: true }>(`/profile/addresses/${encodeURIComponent(addressId)}`, {
      method: 'DELETE',
    });
  }

  async listMySellerApplications(): Promise<SellerApplicationDto[]> {
    return this.request<SellerApplicationDto[]>('/sellers/applications', {
      method: 'GET',
    });
  }

  async createSellerApplication(
    payload: CreateSellerApplicationPayload,
  ): Promise<SellerApplicationDto> {
    return this.request<SellerApplicationDto>('/sellers/applications', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateSellerApplication(
    applicationId: string,
    payload: UpdateSellerApplicationPayload,
  ): Promise<SellerApplicationDto> {
    return this.request<SellerApplicationDto>(
      `/sellers/applications/${encodeURIComponent(applicationId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  }

  async attachSellerDocument(
    applicationId: string,
    payload: AttachBusinessDocumentPayload,
  ): Promise<BusinessDocumentDto> {
    return this.request<BusinessDocumentDto>(
      `/sellers/applications/${encodeURIComponent(applicationId)}/documents`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  }

  async deleteSellerDocument(
    applicationId: string,
    documentId: string,
  ): Promise<{ deleted: true }> {
    return this.request<{ deleted: true }>(
      `/sellers/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(documentId)}`,
      { method: 'DELETE' },
    );
  }

  async submitSellerApplication(applicationId: string): Promise<SellerApplicationDto> {
    return this.request<SellerApplicationDto>(
      `/sellers/applications/${encodeURIComponent(applicationId)}/submit`,
      { method: 'POST' },
    );
  }

  async adminListSellerApplications(params?: {
    status?: VerificationStatus;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<SellerApplicationDto>> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<SellerApplicationDto>>(
      `/admin/seller-applications${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async adminGetSellerApplication(applicationId: string): Promise<SellerApplicationDto> {
    return this.request<SellerApplicationDto>(
      `/admin/seller-applications/${encodeURIComponent(applicationId)}`,
      { method: 'GET' },
    );
  }

  async adminReviewSellerApplication(
    applicationId: string,
    payload: ReviewSellerApplicationPayload,
  ): Promise<SellerApplicationDto> {
    return this.request<SellerApplicationDto>(
      `/admin/seller-applications/${encodeURIComponent(applicationId)}/review`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  }

  async listPublicShops(params?: {
    city?: string;
    region?: string;
    search?: string;
    wholesaleOnly?: boolean;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<ShopProfileDto>> {
    const query = new URLSearchParams();
    if (params?.city) query.set('city', params.city);
    if (params?.region) query.set('region', params.region);
    if (params?.search) query.set('search', params.search);
    if (params?.wholesaleOnly) query.set('wholesaleOnly', 'true');
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<ShopProfileDto>>(
      `/businesses/shops${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async getPublicShop(slug: string): Promise<ShopProfileDto> {
    return this.request<ShopProfileDto>(`/businesses/shops/${encodeURIComponent(slug)}`, {
      method: 'GET',
    });
  }

  async listPublicRestaurants(params?: {
    city?: string;
    region?: string;
    cuisine?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<RestaurantProfileDto>> {
    const query = new URLSearchParams();
    if (params?.city) query.set('city', params.city);
    if (params?.region) query.set('region', params.region);
    if (params?.cuisine) query.set('cuisine', params.cuisine);
    if (params?.search) query.set('search', params.search);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<RestaurantProfileDto>>(
      `/businesses/restaurants${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async getPublicRestaurant(slug: string): Promise<RestaurantProfileDto> {
    return this.request<RestaurantProfileDto>(
      `/businesses/restaurants/${encodeURIComponent(slug)}`,
      { method: 'GET' },
    );
  }

  async listMyBusinesses(): Promise<SellerBusinessDetailDto[]> {
    return this.request<SellerBusinessDetailDto[]>('/seller/businesses', {
      method: 'GET',
    });
  }

  async getMyBusiness(businessId: string): Promise<SellerBusinessDetailDto> {
    return this.request<SellerBusinessDetailDto>(
      `/seller/businesses/${encodeURIComponent(businessId)}`,
      { method: 'GET' },
    );
  }

  async upsertMyShopProfile(
    businessId: string,
    payload: UpsertShopProfilePayload,
  ): Promise<ShopProfileDto> {
    return this.request<ShopProfileDto>(
      `/seller/businesses/${encodeURIComponent(businessId)}/shop`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
  }

  async upsertMyRestaurantProfile(
    businessId: string,
    payload: UpsertRestaurantProfilePayload,
  ): Promise<RestaurantProfileDto> {
    return this.request<RestaurantProfileDto>(
      `/seller/businesses/${encodeURIComponent(businessId)}/restaurant`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
  }

  async adminListBusinesses(params?: {
    verificationStatus?: VerificationStatus;
    isPubliclyActive?: boolean;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<SellerBusinessDetailDto>> {
    const query = new URLSearchParams();
    if (params?.verificationStatus) query.set('verificationStatus', params.verificationStatus);
    if (params?.isPubliclyActive !== undefined) {
      query.set('isPubliclyActive', String(params.isPubliclyActive));
    }
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<SellerBusinessDetailDto>>(
      `/admin/businesses${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async adminUpdateBusinessVisibility(
    businessId: string,
    payload: AdminUpdateBusinessVisibilityPayload,
  ): Promise<SellerBusinessDetailDto> {
    return this.request<SellerBusinessDetailDto>(
      `/admin/businesses/${encodeURIComponent(businessId)}/visibility`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  }

  async getMediaConfigStatus(): Promise<MediaConfigStatusDto> {
    return this.request<MediaConfigStatusDto>('/media/config-status', {
      method: 'GET',
    });
  }

  async createMediaUploadSignature(
    payload: CreateUploadSignaturePayload,
  ): Promise<UploadSignatureResponse> {
    return this.request<UploadSignatureResponse>('/media/upload-signature', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async confirmMediaUpload(
    assetId: string,
    payload: ConfirmMediaUploadPayload,
  ): Promise<MediaAssetDto> {
    return this.request<MediaAssetDto>(`/media/${encodeURIComponent(assetId)}/confirm`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listMyMediaAssets(params?: {
    purpose?: MediaPurpose;
    status?: MediaAssetStatus;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<MediaAssetDto>> {
    const query = new URLSearchParams();
    if (params?.purpose) query.set('purpose', params.purpose);
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<MediaAssetDto>>(`/media${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  }

  async getMediaAccessUrl(assetId: string): Promise<MediaAccessUrlResponse> {
    return this.request<MediaAccessUrlResponse>(
      `/media/${encodeURIComponent(assetId)}/access-url`,
      { method: 'GET' },
    );
  }

  async deleteMediaAsset(assetId: string): Promise<{ deleted: true; queuedCleanup: boolean }> {
    return this.request<{ deleted: true; queuedCleanup: boolean }>(
      `/media/${encodeURIComponent(assetId)}`,
      { method: 'DELETE' },
    );
  }

  /** Phase 10 — Category, Brand and Product Management */
  async listCatalogCategories(params?: {
    search?: string;
    parentId?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<CategoryDto>> {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.parentId) query.set('parentId', params.parentId);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<CategoryDto>>(
      `/catalog/categories${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async getCatalogCategory(slug: string): Promise<CategoryDetailDto> {
    return this.request<CategoryDetailDto>(
      `/catalog/categories/${encodeURIComponent(slug)}`,
      { method: 'GET' },
    );
  }

  async listCatalogBrands(params?: {
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<BrandDto>> {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<BrandDto>>(`/catalog/brands${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  }

  async listCatalogProducts(params?: {
    category?: string;
    brand?: string;
    search?: string;
    channel?: 'retail' | 'wholesale';
    minPrice?: number;
    maxPrice?: number;
    featured?: boolean;
    minRating?: number;
    inStock?: boolean;
    sponsored?: boolean;
    sortBy?: string;
    page?: number;
    limit?: number;
    sortOrder?: 'asc' | 'desc';
  }): Promise<PaginatedResponse<ProductSummaryDto>> {
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    if (params?.brand) query.set('brand', params.brand);
    if (params?.search) query.set('search', params.search);
    if (params?.channel) query.set('channel', params.channel);
    if (params?.minPrice !== undefined) query.set('minPrice', String(params.minPrice));
    if (params?.maxPrice !== undefined) query.set('maxPrice', String(params.maxPrice));
    if (params?.featured !== undefined) query.set('featured', String(params.featured));
    if (params?.minRating !== undefined) query.set('minRating', String(params.minRating));
    if (params?.inStock !== undefined) query.set('inStock', String(params.inStock));
    if (params?.sponsored !== undefined) query.set('sponsored', String(params.sponsored));
    if (params?.sortBy) query.set('sortBy', params.sortBy);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    const qs = query.toString();
    return this.request<PaginatedResponse<ProductSummaryDto>>(
      `/catalog/products${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  /** Phase 12 — Discovery facets for the buyer filter sidebar. */
  async getDiscoveryFacets(params?: {
    category?: string;
    brand?: string;
    search?: string;
    channel?: 'retail' | 'wholesale';
    minPrice?: number;
    maxPrice?: number;
    featured?: boolean;
    minRating?: number;
    inStock?: boolean;
  }): Promise<CatalogDiscoveryFacetsDto> {
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    if (params?.brand) query.set('brand', params.brand);
    if (params?.search) query.set('search', params.search);
    if (params?.channel) query.set('channel', params.channel);
    if (params?.minPrice !== undefined) query.set('minPrice', String(params.minPrice));
    if (params?.maxPrice !== undefined) query.set('maxPrice', String(params.maxPrice));
    if (params?.featured !== undefined) query.set('featured', String(params.featured));
    if (params?.minRating !== undefined) query.set('minRating', String(params.minRating));
    if (params?.inStock !== undefined) query.set('inStock', String(params.inStock));
    const qs = query.toString();
    return this.request<CatalogDiscoveryFacetsDto>(
      `/catalog/search/facets${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async getCatalogProduct(slug: string): Promise<ProductDetailDto> {
    return this.request<ProductDetailDto>(`/catalog/products/${encodeURIComponent(slug)}`, {
      method: 'GET',
    });
  }

  async getCatalogSearchSuggestions(q: string, limit?: number): Promise<CatalogSearchSuggestionsDto> {
    const query = new URLSearchParams();
    query.set('q', q);
    if (limit !== undefined) query.set('limit', String(limit));
    return this.request<CatalogSearchSuggestionsDto>(
      `/catalog/search/suggestions?${query.toString()}`,
      { method: 'GET' },
    );
  }

  async listSellerProducts(params?: {
    status?: ProductStatus;
    search?: string;
    categoryId?: string;
    page?: number;
    limit?: number;
    sortOrder?: 'asc' | 'desc';
  }): Promise<PaginatedResponse<ProductSummaryDto>> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.search) query.set('search', params.search);
    if (params?.categoryId) query.set('categoryId', params.categoryId);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    const qs = query.toString();
    return this.request<PaginatedResponse<ProductSummaryDto>>(
      `/seller/products${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async getSellerProduct(productId: string): Promise<SellerProductDetailDto> {
    return this.request<SellerProductDetailDto>(
      `/seller/products/${encodeURIComponent(productId)}`,
      { method: 'GET' },
    );
  }

  async createSellerProduct(payload: CreateProductPayload): Promise<SellerProductDetailDto> {
    return this.request<SellerProductDetailDto>('/seller/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateSellerProduct(
    productId: string,
    payload: UpdateProductPayload,
  ): Promise<SellerProductDetailDto> {
    return this.request<SellerProductDetailDto>(
      `/seller/products/${encodeURIComponent(productId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  }

  async deleteSellerProduct(productId: string): Promise<{ deleted: true }> {
    return this.request<{ deleted: true }>(`/seller/products/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
    });
  }

  async updateSellerProductStatus(
    productId: string,
    payload: UpdateSellerProductStatusPayload,
  ): Promise<SellerProductDetailDto> {
    return this.request<SellerProductDetailDto>(
      `/seller/products/${encodeURIComponent(productId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  }

  async adjustSellerInventory(
    productId: string,
    payload: AdjustInventoryPayload,
  ): Promise<SellerProductDetailDto> {
    return this.request<SellerProductDetailDto>(
      `/seller/products/${encodeURIComponent(productId)}/inventory`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  }

  async adminListCatalogProducts(params?: {
    status?: ProductStatus;
    search?: string;
    businessId?: string;
    categoryId?: string;
    page?: number;
    limit?: number;
    sortOrder?: 'asc' | 'desc';
  }): Promise<PaginatedResponse<ProductSummaryDto>> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.search) query.set('search', params.search);
    if (params?.businessId) query.set('businessId', params.businessId);
    if (params?.categoryId) query.set('categoryId', params.categoryId);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    const qs = query.toString();
    return this.request<PaginatedResponse<ProductSummaryDto>>(
      `/admin/catalog/products${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async adminGetCatalogProduct(productId: string): Promise<SellerProductDetailDto> {
    return this.request<SellerProductDetailDto>(
      `/admin/catalog/products/${encodeURIComponent(productId)}`,
      { method: 'GET' },
    );
  }

  async adminModerateProduct(
    productId: string,
    payload: ModerateProductPayload,
  ): Promise<SellerProductDetailDto> {
    return this.request<SellerProductDetailDto>(
      `/admin/catalog/products/${encodeURIComponent(productId)}/moderate`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  }

  async adminUpdateProductStatus(
    productId: string,
    payload: AdminUpdateProductStatusPayload,
  ): Promise<SellerProductDetailDto> {
    return this.request<SellerProductDetailDto>(
      `/admin/catalog/products/${encodeURIComponent(productId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  }

  async adminListCategories(params?: {
    search?: string;
    isActive?: boolean;
    parentId?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<CategoryDto>> {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.isActive !== undefined) query.set('isActive', String(params.isActive));
    if (params?.parentId) query.set('parentId', params.parentId);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<CategoryDto>>(
      `/admin/catalog/categories${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async adminCreateCategory(payload: CreateCategoryPayload): Promise<CategoryDto> {
    return this.request<CategoryDto>('/admin/catalog/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async adminUpdateCategory(
    categoryId: string,
    payload: UpdateCategoryPayload,
  ): Promise<CategoryDto> {
    return this.request<CategoryDto>(
      `/admin/catalog/categories/${encodeURIComponent(categoryId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  }

  async adminDeleteCategory(categoryId: string): Promise<{ deleted: true }> {
    return this.request<{ deleted: true }>(
      `/admin/catalog/categories/${encodeURIComponent(categoryId)}`,
      { method: 'DELETE' },
    );
  }

  async adminListBrands(params?: {
    search?: string;
    isActive?: boolean;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<BrandDto>> {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.isActive !== undefined) query.set('isActive', String(params.isActive));
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<BrandDto>>(
      `/admin/catalog/brands${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async adminCreateBrand(payload: CreateBrandPayload): Promise<BrandDto> {
    return this.request<BrandDto>('/admin/catalog/brands', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async adminUpdateBrand(brandId: string, payload: UpdateBrandPayload): Promise<BrandDto> {
    return this.request<BrandDto>(`/admin/catalog/brands/${encodeURIComponent(brandId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async adminDeleteBrand(brandId: string): Promise<{ deleted: true }> {
    return this.request<{ deleted: true }>(`/admin/catalog/brands/${encodeURIComponent(brandId)}`, {
      method: 'DELETE',
    });
  }

  // ───────────────────────── Phase 11 — Wholesale & Retail Engine ─────────────────────────

  async quoteProduct(productId: string, payload: ProductQuotePayload): Promise<ProductQuoteDto> {
    return this.request<ProductQuoteDto>(
      `/wholesale/products/${encodeURIComponent(productId)}/quote`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  }

  async listWholesaleSuppliers(params?: {
    channel?: 'retail' | 'wholesale';
    search?: string;
    region?: string;
    city?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<SupplierSummaryDto>> {
    const query = new URLSearchParams();
    if (params?.channel) query.set('channel', params.channel);
    if (params?.search) query.set('search', params.search);
    if (params?.region) query.set('region', params.region);
    if (params?.city) query.set('city', params.city);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<SupplierSummaryDto>>(
      `/wholesale/suppliers${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async getWholesaleSupplier(slug: string): Promise<SupplierDetailDto> {
    return this.request<SupplierDetailDto>(`/wholesale/suppliers/${encodeURIComponent(slug)}`, {
      method: 'GET',
    });
  }

  async listSupplierProducts(
    slug: string,
    params?: { channel?: 'retail' | 'wholesale'; page?: number; limit?: number },
  ): Promise<PaginatedResponse<ProductSummaryDto>> {
    const query = new URLSearchParams();
    if (params?.channel) query.set('channel', params.channel);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<ProductSummaryDto>>(
      `/wholesale/suppliers/${encodeURIComponent(slug)}/products${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async createRfq(payload: CreateRfqPayload): Promise<RfqRequestDto> {
    return this.request<RfqRequestDto>('/buyer/rfqs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listBuyerRfqs(params?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<RfqRequestDto>> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<RfqRequestDto>>(`/buyer/rfqs${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  }

  async getBuyerRfq(rfqId: string): Promise<RfqRequestDto> {
    return this.request<RfqRequestDto>(`/buyer/rfqs/${encodeURIComponent(rfqId)}`, {
      method: 'GET',
    });
  }

  async updateBuyerRfqStatus(
    rfqId: string,
    payload: UpdateRfqStatusPayload,
  ): Promise<RfqRequestDto> {
    return this.request<RfqRequestDto>(`/buyer/rfqs/${encodeURIComponent(rfqId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async decideQuotation(
    quotationId: string,
    payload: UpdateQuotationStatusPayload,
  ): Promise<RfqQuotationDto> {
    return this.request<RfqQuotationDto>(
      `/buyer/quotations/${encodeURIComponent(quotationId)}/status`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    );
  }

  async listSupplierRfqs(params?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<RfqRequestDto>> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return this.request<PaginatedResponse<RfqRequestDto>>(`/seller/rfqs${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  }

  async getSupplierRfq(rfqId: string): Promise<RfqRequestDto> {
    return this.request<RfqRequestDto>(`/seller/rfqs/${encodeURIComponent(rfqId)}`, {
      method: 'GET',
    });
  }

  async createQuotation(rfqId: string, payload: CreateQuotationPayload): Promise<RfqQuotationDto> {
    return this.request<RfqQuotationDto>(`/seller/rfqs/${encodeURIComponent(rfqId)}/quotations`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async withdrawQuotation(quotationId: string): Promise<RfqQuotationDto> {
    return this.request<RfqQuotationDto>(
      `/seller/quotations/${encodeURIComponent(quotationId)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status: 'WITHDRAWN' }) },
    );
  }

  // ───────────────────────── Phase 13 — Wishlist & Cart ─────────────────────────

  async getCart(): Promise<CartDto> {
    return this.request<CartDto>('/cart', { method: 'GET' });
  }

  async addCartItem(payload: AddCartItemPayload): Promise<CartDto> {
    return this.request<CartDto>('/cart/items', { method: 'POST', body: JSON.stringify(payload) });
  }

  async updateCartItem(itemId: string, payload: UpdateCartItemPayload): Promise<CartDto> {
    return this.request<CartDto>(`/cart/items/${encodeURIComponent(itemId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async removeCartItem(itemId: string): Promise<CartDto> {
    return this.request<CartDto>(`/cart/items/${encodeURIComponent(itemId)}`, { method: 'DELETE' });
  }

  async clearCart(): Promise<CartDto> {
    return this.request<CartDto>('/cart', { method: 'DELETE' });
  }

  async getWishlist(): Promise<WishlistDto> {
    return this.request<WishlistDto>('/wishlist', { method: 'GET' });
  }

  async addWishlistItem(payload: AddWishlistItemPayload): Promise<WishlistDto> {
    return this.request<WishlistDto>('/wishlist/items', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async removeWishlistItem(itemId: string): Promise<WishlistDto> {
    return this.request<WishlistDto>(`/wishlist/items/${encodeURIComponent(itemId)}`, {
      method: 'DELETE',
    });
  }

  // ──────────────────── Phase 14 — Checkout & Order Management ────────────────────

  async checkoutCart(payload: CheckoutPayload): Promise<CheckoutResultDto> {
    return this.request<CheckoutResultDto>('/orders/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listMyOrders(
    params?: OrderListQuery,
  ): Promise<PaginatedResponse<OrderSummaryDto>> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    const qs = query.toString();
    return this.request<PaginatedResponse<OrderSummaryDto>>(`/orders${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  }

  async getMyOrder(orderId: string): Promise<OrderDto> {
    return this.request<OrderDto>(`/orders/${encodeURIComponent(orderId)}`, { method: 'GET' });
  }

  async cancelMyOrder(orderId: string, payload?: OrderCancelPayload): Promise<OrderDto> {
    return this.request<OrderDto>(`/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    });
  }

  async confirmOrderDelivery(orderId: string): Promise<OrderDto> {
    return this.request<OrderDto>(`/orders/${encodeURIComponent(orderId)}/confirm-delivery`, {
      method: 'POST',
    });
  }

  async listSellerOrders(
    params?: OrderListQuery,
  ): Promise<PaginatedResponse<OrderSummaryDto>> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    const qs = query.toString();
    return this.request<PaginatedResponse<OrderSummaryDto>>(
      `/seller/orders${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async getSellerOrder(orderId: string): Promise<OrderDto> {
    return this.request<OrderDto>(`/seller/orders/${encodeURIComponent(orderId)}`, {
      method: 'GET',
    });
  }

  async transitionSellerOrder(
    orderId: string,
    payload: OrderTransitionPayload,
  ): Promise<OrderDto> {
    return this.request<OrderDto>(`/seller/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async listAdminOrders(
    params?: OrderListQuery,
  ): Promise<PaginatedResponse<OrderSummaryDto>> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    const qs = query.toString();
    return this.request<PaginatedResponse<OrderSummaryDto>>(
      `/admin/orders${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async getAdminOrder(orderId: string): Promise<OrderDto> {
    return this.request<OrderDto>(`/admin/orders/${encodeURIComponent(orderId)}`, {
      method: 'GET',
    });
  }

  async transitionAdminOrder(
    orderId: string,
    payload: OrderTransitionPayload,
  ): Promise<OrderDto> {
    return this.request<OrderDto>(`/admin/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  // ──────────────────── Phase 15 — Payment Gateway Integrations ────────────────────

  async initiateOrderPayment(
    orderId: string,
    payload?: InitiatePaymentPayload,
  ): Promise<PaymentDto> {
    return this.request<PaymentDto>(
      `/payments/orders/${encodeURIComponent(orderId)}/initiate`,
      { method: 'POST', body: JSON.stringify(payload ?? {}) },
    );
  }

  async getOrderPayment(orderId: string): Promise<PaymentDto> {
    return this.request<PaymentDto>(`/payments/orders/${encodeURIComponent(orderId)}`, {
      method: 'GET',
    });
  }

  async getPublicPaymentConfig(): Promise<PublicPaymentConfigDto> {
    return this.request<PublicPaymentConfigDto>('/payments/config/public', {
      method: 'GET',
    });
  }

  async sandboxConfirmOrderPayment(
    orderId: string,
    payload: SandboxConfirmPaymentPayload,
  ): Promise<PaymentDto> {
    return this.request<PaymentDto>(
      `/payments/orders/${encodeURIComponent(orderId)}/sandbox/confirm`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  }

  async getAdminWaafipaySettings(): Promise<AdminWaafipaySettingsDto> {
    return this.request<AdminWaafipaySettingsDto>('/admin/payments/settings/waafipay', {
      method: 'GET',
    });
  }

  async updateAdminWaafipaySettings(
    payload: UpdateWaafipaySettingsPayload,
  ): Promise<AdminWaafipaySettingsDto> {
    return this.request<AdminWaafipaySettingsDto>('/admin/payments/settings/waafipay', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async testAdminWaafipaySettings(): Promise<WaafipayTestResultDto> {
    return this.request<WaafipayTestResultDto>('/admin/payments/settings/waafipay/test', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  async listAdminPayments(
    params?: PaymentListQuery,
  ): Promise<PaginatedResponse<PaymentSummaryDto>> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.provider) query.set('provider', params.provider);
    if (params?.orderId) query.set('orderId', params.orderId);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    const qs = query.toString();
    return this.request<PaginatedResponse<PaymentSummaryDto>>(
      `/admin/payments${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async getAdminPayment(paymentId: string): Promise<PaymentDto> {
    return this.request<PaymentDto>(`/admin/payments/${encodeURIComponent(paymentId)}`, {
      method: 'GET',
    });
  }

  async reconcilePayment(
    paymentId: string,
    payload: ReconcilePaymentPayload,
  ): Promise<PaymentDto> {
    return this.request<PaymentDto>(
      `/admin/payments/${encodeURIComponent(paymentId)}/reconcile`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  }

  async refundPayment(paymentId: string, payload?: RefundPaymentPayload): Promise<PaymentDto> {
    return this.request<PaymentDto>(
      `/admin/payments/${encodeURIComponent(paymentId)}/refund`,
      { method: 'POST', body: JSON.stringify(payload ?? {}) },
    );
  }

  async releasePaymentEscrow(
    paymentId: string,
    payload?: ReleaseEscrowPayload,
  ): Promise<PaymentDto> {
    return this.request<PaymentDto>(
      `/admin/payments/${encodeURIComponent(paymentId)}/release-escrow`,
      { method: 'POST', body: JSON.stringify(payload ?? {}) },
    );
  }

  // ──────────────── Phase 16 — Escrow Accounting & Financial Ledger ────────────────

  async listLedgerAccounts(): Promise<LedgerAccountDto[]> {
    return this.request<LedgerAccountDto[]>('/admin/ledger/accounts', { method: 'GET' });
  }

  async listLedgerTransactions(
    params?: LedgerTransactionListQuery,
  ): Promise<PaginatedResponse<LedgerTransactionSummaryDto>> {
    const query = new URLSearchParams();
    if (params?.referenceType) query.set('referenceType', params.referenceType);
    if (params?.referenceId) query.set('referenceId', params.referenceId);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    const qs = query.toString();
    return this.request<PaginatedResponse<LedgerTransactionSummaryDto>>(
      `/admin/ledger/transactions${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async getLedgerTransaction(transactionId: string): Promise<LedgerTransactionDto> {
    return this.request<LedgerTransactionDto>(
      `/admin/ledger/transactions/${encodeURIComponent(transactionId)}`,
      { method: 'GET' },
    );
  }

  async listEscrowRecords(
    params?: EscrowListQuery,
  ): Promise<PaginatedResponse<EscrowRecordDto>> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.businessId) query.set('businessId', params.businessId);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    const qs = query.toString();
    return this.request<PaginatedResponse<EscrowRecordDto>>(
      `/admin/ledger/escrow${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async getEscrowEligibility(paymentId: string): Promise<EscrowEligibilityDto> {
    return this.request<EscrowEligibilityDto>(
      `/admin/ledger/escrow/${encodeURIComponent(paymentId)}/eligibility`,
      { method: 'GET' },
    );
  }

  async flagEscrowDispute(
    paymentId: string,
    payload?: FlagEscrowDisputePayload,
  ): Promise<EscrowRecordDto> {
    return this.request<EscrowRecordDto>(
      `/admin/ledger/escrow/${encodeURIComponent(paymentId)}/dispute`,
      { method: 'POST', body: JSON.stringify(payload ?? {}) },
    );
  }

  // ──────────── Admin Governance Modules ────────────

  async listAdminUsers(params?: {
    page?: number;
    limit?: number;
    search?: string;
    accountType?: string;
    status?: string;
  }): Promise<PaginatedResponse<AdminUserSummaryDto>> {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.search) query.set('search', params.search);
    if (params?.accountType) query.set('accountType', params.accountType);
    if (params?.status) query.set('status', params.status);
    const qs = query.toString();
    return this.request<PaginatedResponse<AdminUserSummaryDto>>(
      `/admin/users${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async updateAdminUserStatus(
    userId: string,
    payload: AdminUpdateUserStatusPayload,
  ): Promise<AdminUserSummaryDto> {
    return this.request<AdminUserSummaryDto>(`/admin/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async listAdminAuditLogs(params?: {
    page?: number;
    limit?: number;
    action?: string;
    resource?: string;
    actorId?: string;
  }): Promise<PaginatedResponse<AuditLogDto>> {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.action) query.set('action', params.action);
    if (params?.resource) query.set('resource', params.resource);
    if (params?.actorId) query.set('actorId', params.actorId);
    const qs = query.toString();
    return this.request<PaginatedResponse<AuditLogDto>>(
      `/admin/audit-logs${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  async getAdminCommissions(): Promise<CommissionSettingsDto> {
    return this.request<CommissionSettingsDto>('/admin/commissions', { method: 'GET' });
  }

  async updateAdminCommissions(
    payload: UpdateCommissionSettingsPayload,
  ): Promise<CommissionSettingsDto> {
    return this.request<CommissionSettingsDto>('/admin/commissions', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async listAdminPromotions(): Promise<PromotionDto[]> {
    return this.request<PromotionDto[]>('/admin/promotions', { method: 'GET' });
  }

  async createAdminPromotion(payload: CreatePromotionPayload): Promise<PromotionDto> {
    return this.request<PromotionDto>('/admin/promotions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateAdminPromotion(id: string, payload: UpdatePromotionPayload): Promise<PromotionDto> {
    return this.request<PromotionDto>(`/admin/promotions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async deleteAdminPromotion(id: string): Promise<{ deleted: true }> {
    return this.request<{ deleted: true }>(`/admin/promotions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async listAdminAds(): Promise<AdCampaignDto[]> {
    return this.request<AdCampaignDto[]>('/admin/ads', { method: 'GET' });
  }

  async createAdminAd(payload: CreateAdCampaignPayload): Promise<AdCampaignDto> {
    return this.request<AdCampaignDto>('/admin/ads', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateAdminAd(id: string, payload: UpdateAdCampaignPayload): Promise<AdCampaignDto> {
    return this.request<AdCampaignDto>(`/admin/ads/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async deleteAdminAd(id: string): Promise<{ deleted: true }> {
    return this.request<{ deleted: true }>(`/admin/ads/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async listAdminDisputes(): Promise<AdminDisputeItemDto[]> {
    return this.request<AdminDisputeItemDto[]>('/admin/disputes', { method: 'GET' });
  }

  async resolveAdminDispute(
    paymentId: string,
    payload: ResolveDisputePayload,
  ): Promise<{ resolved: true; paymentId: string; resolution: string }> {
    return this.request<{ resolved: true; paymentId: string; resolution: string }>(
      `/admin/disputes/${encodeURIComponent(paymentId)}/resolve`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  }

  async listAdminWithdrawals(): Promise<WithdrawalRequestDto[]> {
    return this.request<WithdrawalRequestDto[]>('/admin/withdrawals', { method: 'GET' });
  }

  async decideAdminWithdrawal(
    id: string,
    payload: WithdrawalDecisionPayload,
  ): Promise<WithdrawalRequestDto> {
    return this.request<WithdrawalRequestDto>(
      `/admin/withdrawals/${encodeURIComponent(id)}/decision`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  }

  // ──────────── Seller Wallet & Withdrawals + Public Promos/Ads ────────────

  async getSellerWallet(): Promise<SellerWalletDto> {
    return this.request<SellerWalletDto>('/seller/wallet', { method: 'GET' });
  }

  async listSellerWithdrawals(): Promise<WithdrawalRequestDto[]> {
    return this.request<WithdrawalRequestDto[]>('/seller/withdrawals', { method: 'GET' });
  }

  async requestSellerWithdrawal(
    payload: RequestSellerWithdrawalPayload,
  ): Promise<WithdrawalRequestDto> {
    return this.request<WithdrawalRequestDto>('/seller/withdrawals', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listActivePromotions(): Promise<PromotionDto[]> {
    return this.request<PromotionDto[]>('/platform/promotions/active', { method: 'GET' });
  }

  async validatePromotion(payload: ValidatePromotionPayload): Promise<PromotionValidationDto> {
    return this.request<PromotionValidationDto>('/platform/promotions/validate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async listActiveAds(placement?: string): Promise<AdCampaignDto[]> {
    const qs = placement ? `?placement=${encodeURIComponent(placement)}` : '';
    return this.request<AdCampaignDto[]>(`/platform/ads/active${qs}`, { method: 'GET' });
  }
}

export function createApiClient(
  baseUrl: string,
  options?: Omit<DukaamoApiClientOptions, 'baseUrl'>,
): DukaamoApiClient {
  return new DukaamoApiClient({ baseUrl, ...options });
}

export function readBrowserCookie(name: string): string | null {
  const doc = (globalThis as { document?: { cookie?: string } }).document;
  if (!doc || typeof doc.cookie !== 'string') {
    return null;
  }
  const cookies = doc.cookie.split(';');
  for (const cookie of cookies) {
    const [rawKey, ...rest] = cookie.trim().split('=');
    if (rawKey === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}
