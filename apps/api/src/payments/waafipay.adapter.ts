import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider, type Prisma } from '@prisma/client';
import type {
  AdminWaafipaySettingsDto,
  PublicPaymentConfigDto,
  UpdateWaafipaySettingsPayload,
  WaafipayEnvMode,
  WaafipayTestResultDto,
} from '@dukaamo/types';
import { decryptSensitiveText, encryptSensitiveText } from '../auth/crypto.util';
import { PrismaService } from '../prisma/prisma.service';

export const WAAFIPAY_SETTING_KEY = 'payment_gateway.waafipay';
export const WAAFIPAY_SANDBOX_URL = 'https://sandbox.waafipay.com/asm';
export const WAAFIPAY_LIVE_URL = 'https://api.waafipay.net/asm';

type StoredWaafipaySetting = {
  mode?: WaafipayEnvMode;
  baseUrl?: string;
  merchantUid?: string;
  apiUserId?: string;
  apiKeyEncrypted?: string | null;
  webhookSecretEncrypted?: string | null;
  sandboxSimulationEnabled?: boolean;
};

export type ResolvedWaafipayConfig = {
  mode: WaafipayEnvMode;
  baseUrl: string;
  merchantUid: string;
  apiUserId: string;
  apiKey: string;
  webhookSecret: string;
  sandboxSimulationEnabled: boolean;
  configured: boolean;
  source: 'database' | 'environment' | 'default';
  updatedAt: string | null;
  updatedBy: string | null;
};

export type InitiateChargeInput = {
  orderNumber: string;
  amount: number;
  currency: string;
  /** Our stable reference, also used as the provider idempotency key. */
  reference: string;
  description: string;
  payerNumber?: string | null;
};

export type InitiateChargeResult = {
  /** Provider-accepted outcome only. Never SUCCEEDED without a verified event or real 2001 approval. */
  status: 'PENDING' | 'FAILED';
  providerReference: string | null;
  providerTransactionId: string | null;
  message: string;
  raw: Record<string, unknown>;
  /** True only when the real WaafiPay gateway returned responseCode 2001 + APPROVED. */
  approvedImmediately?: boolean;
};

export type VerifiedWebhook = {
  signatureValid: boolean;
  eventType: string;
  providerEventId: string | null;
  providerReference: string | null;
  providerTransactionId: string | null;
  amount: number | null;
  currency: string | null;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | null;
  raw: Record<string, unknown>;
};

export interface PaymentProviderAdapter {
  readonly code: PaymentProvider;
  isConfigured(): boolean;
  initiateCharge(input: InitiateChargeInput): Promise<InitiateChargeResult>;
  verifyWebhook(
    signature: string | undefined,
    body: Record<string, unknown>,
  ): VerifiedWebhook;
}

/** Canonical payload the provider must sign (fields joined with "|"). */
export function waafipaySignaturePayload(fields: {
  eventType: string;
  providerEventId: string | null;
  providerReference: string | null;
  amount: string | number | null;
  currency: string | null;
  status: string | null;
}): string {
  return [
    fields.eventType,
    fields.providerEventId ?? '',
    fields.providerReference ?? '',
    fields.amount === null || fields.amount === undefined ? '' : String(fields.amount),
    fields.currency ?? '',
    fields.status ?? '',
  ].join('|');
}

export function signWaafipayPayload(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

function maskSecret(value: string): string | null {
  if (!value) return null;
  if (value.length <= 4) return '••••';
  return `••••${value.slice(-4)}`;
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}

function toStatus(value: unknown): VerifiedWebhook['status'] {
  const normalized = String(value ?? '').toUpperCase();
  if (
    normalized === 'SUCCEEDED' ||
    normalized === 'SUCCESS' ||
    normalized === 'PAID' ||
    normalized === 'APPROVED'
  ) {
    return 'SUCCEEDED';
  }
  if (normalized === 'FAILED' || normalized === 'FAILURE' || normalized === 'DECLINED') {
    return 'FAILED';
  }
  if (normalized === 'CANCELLED' || normalized === 'CANCELED') return 'CANCELLED';
  if (normalized === 'PENDING' || normalized === 'PROCESSING') return 'PENDING';
  return null;
}

function normalizePhoneForWaafi(input: string | null | undefined): string {
  if (!input) return '';
  return input.replace(/[^\d]/g, '');
}

/**
 * WaafiPay (WaafiPay / EVC Plus / ZAAD / Sahal) adapter.
 *
 * Credentials are managed by the platform admin in `PlatformSetting`
 * (`payment_gateway.waafipay`) with AES-256-GCM encryption for API key and
 * webhook secret, falling back to `WAAFIPAY_*` environment variables.
 */
@Injectable()
export class WaafipayAdapter implements PaymentProviderAdapter {
  readonly code = PaymentProvider.WAAFIPAY;
  private readonly logger = new Logger(WaafipayAdapter.name);
  private cachedConfig: { expiresAt: number; value: ResolvedWaafipayConfig } | null = null;
  private readonly configCacheTtlMs = 30_000;

  constructor(
    private readonly config: ConfigService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  private encryptionSecret(): string {
    return (
      this.config.get<string>('MFA_ENCRYPTION_KEY') ||
      this.config.get<string>('JWT_ACCESS_SECRET') ||
      'dukaamo-dev-waafipay-key'
    );
  }

  private safeDecrypt(ciphertext: string | null | undefined): string {
    if (!ciphertext) return '';
    try {
      return decryptSensitiveText(ciphertext, this.encryptionSecret());
    } catch {
      this.logger.warn('Failed to decrypt stored WaafiPay secret; falling back to empty');
      return '';
    }
  }

  private envMode(): WaafipayEnvMode {
    const val = this.config.get<string>('WAAFIPAY_ENV', 'sandbox').toLowerCase();
    return val === 'live' || val === 'production' ? 'live' : 'sandbox';
  }

  private envBaseUrl(mode: WaafipayEnvMode): string {
    return (
      this.config.get<string>('WAAFIPAY_BASE_URL') ||
      (mode === 'live' ? WAAFIPAY_LIVE_URL : WAAFIPAY_SANDBOX_URL)
    );
  }

  private envWebhookSecret(): string {
    return this.config.get<string>('WAAFIPAY_WEBHOOK_SECRET', '');
  }

  private defaultSandboxSimulation(mode: WaafipayEnvMode): boolean {
    if (mode === 'live') return false;
    const explicit = this.config.get<string>('WAAFIPAY_SANDBOX_SIMULATION');
    if (explicit !== undefined) {
      return explicit.toLowerCase() === 'true';
    }
    return this.config.get<string>('NODE_ENV', 'development') !== 'production';
  }

  invalidateConfigCache(): void {
    this.cachedConfig = null;
  }

  async resolveConfig(forceRefresh = false): Promise<ResolvedWaafipayConfig> {
    if (!forceRefresh && this.cachedConfig && this.cachedConfig.expiresAt > Date.now()) {
      return this.cachedConfig.value;
    }

    const envMode = this.envMode();
    const envMerchantUid = this.config.get<string>('WAAFIPAY_MERCHANT_UID', '');
    const envApiUserId = this.config.get<string>('WAAFIPAY_API_USER_ID', '');
    const envApiKey = this.config.get<string>('WAAFIPAY_API_KEY', '');
    const envWebhookSecret = this.envWebhookSecret();
    const hasAnyEnv = Boolean(envMerchantUid || envApiUserId || envApiKey || envWebhookSecret);

    let dbRow: {
      value: unknown;
      updatedAt: Date;
      updatedBy: string | null;
    } | null = null;

    if (this.prisma?.platformSetting?.findUnique) {
      try {
        dbRow = await this.prisma.platformSetting.findUnique({
          where: { key: WAAFIPAY_SETTING_KEY },
          select: { value: true, updatedAt: true, updatedBy: true },
        });
      } catch (err) {
        this.logger.warn(`Unable to load WaafiPay DB settings: ${(err as Error).message}`);
      }
    }

    let resolved: ResolvedWaafipayConfig;
    if (dbRow && dbRow.value && typeof dbRow.value === 'object') {
      const saved = dbRow.value as StoredWaafipaySetting;
      const mode: WaafipayEnvMode = saved.mode === 'live' ? 'live' : 'sandbox';
      const merchantUid = (saved.merchantUid ?? '').trim() || envMerchantUid;
      const apiUserId = (saved.apiUserId ?? '').trim() || envApiUserId;
      const apiKey = this.safeDecrypt(saved.apiKeyEncrypted) || envApiKey;
      const webhookSecret = this.safeDecrypt(saved.webhookSecretEncrypted) || envWebhookSecret;
      const baseUrl = (saved.baseUrl ?? '').trim() || this.envBaseUrl(mode);
      const sandboxSimulationEnabled =
        mode === 'sandbox'
          ? typeof saved.sandboxSimulationEnabled === 'boolean'
            ? saved.sandboxSimulationEnabled
            : this.defaultSandboxSimulation(mode)
          : false;

      resolved = {
        mode,
        baseUrl,
        merchantUid,
        apiUserId,
        apiKey,
        webhookSecret,
        sandboxSimulationEnabled,
        configured: Boolean(merchantUid && apiUserId && apiKey),
        source: 'database',
        updatedAt: dbRow.updatedAt.toISOString(),
        updatedBy: dbRow.updatedBy,
      };
    } else {
      resolved = {
        mode: envMode,
        baseUrl: this.envBaseUrl(envMode),
        merchantUid: envMerchantUid,
        apiUserId: envApiUserId,
        apiKey: envApiKey,
        webhookSecret: envWebhookSecret,
        sandboxSimulationEnabled: this.defaultSandboxSimulation(envMode),
        configured: Boolean(envMerchantUid && envApiUserId && envApiKey),
        source: hasAnyEnv ? 'environment' : 'default',
        updatedAt: null,
        updatedBy: null,
      };
    }

    this.cachedConfig = { expiresAt: Date.now() + this.configCacheTtlMs, value: resolved };
    return resolved;
  }

  async getPublicConfig(): Promise<PublicPaymentConfigDto> {
    const cfg = await this.resolveConfig();
    return {
      waafipay: {
        enabled: true,
        mode: cfg.mode,
        configured: cfg.configured,
        sandboxSimulationEnabled: cfg.mode === 'sandbox' && cfg.sandboxSimulationEnabled,
        supportedWallets: ['EVC Plus', 'ZAAD', 'Sahal', 'WaafiPay'],
      },
    };
  }

  async getAdminSettings(): Promise<AdminWaafipaySettingsDto> {
    const cfg = await this.resolveConfig(true);
    return {
      mode: cfg.mode,
      baseUrl: cfg.baseUrl,
      merchantUid: cfg.merchantUid,
      apiUserId: cfg.apiUserId,
      hasApiKey: Boolean(cfg.apiKey),
      apiKeyMasked: maskSecret(cfg.apiKey),
      hasWebhookSecret: Boolean(cfg.webhookSecret),
      webhookSecretMasked: maskSecret(cfg.webhookSecret),
      sandboxSimulationEnabled: cfg.sandboxSimulationEnabled,
      configured: cfg.configured,
      source: cfg.source,
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
      webhookPath: '/api/v1/payments/webhooks/waafipay',
    };
  }

  async saveAdminSettings(
    payload: UpdateWaafipaySettingsPayload,
    actorId: string,
  ): Promise<AdminWaafipaySettingsDto> {
    if (!this.prisma?.platformSetting?.upsert) {
      throw new Error('Database settings storage is unavailable');
    }

    const existingRow = await this.prisma.platformSetting.findUnique({
      where: { key: WAAFIPAY_SETTING_KEY },
      select: { value: true },
    });
    const existing = (
      existingRow?.value && typeof existingRow.value === 'object' ? existingRow.value : {}
    ) as StoredWaafipaySetting;

    const mode: WaafipayEnvMode = payload.mode === 'live' ? 'live' : 'sandbox';
    const baseUrl =
      payload.baseUrl?.trim() || (mode === 'live' ? WAAFIPAY_LIVE_URL : WAAFIPAY_SANDBOX_URL);
    const merchantUid =
      payload.merchantUid !== undefined ? payload.merchantUid.trim() : (existing.merchantUid ?? '');
    const apiUserId =
      payload.apiUserId !== undefined ? payload.apiUserId.trim() : (existing.apiUserId ?? '');
    const apiKeyEncrypted =
      payload.apiKey && payload.apiKey.trim().length > 0
        ? encryptSensitiveText(payload.apiKey.trim(), this.encryptionSecret())
        : (existing.apiKeyEncrypted ?? null);
    const webhookSecretEncrypted =
      payload.webhookSecret && payload.webhookSecret.trim().length > 0
        ? encryptSensitiveText(payload.webhookSecret.trim(), this.encryptionSecret())
        : (existing.webhookSecretEncrypted ?? null);
    const sandboxSimulationEnabled =
      mode === 'sandbox'
        ? payload.sandboxSimulationEnabled !== undefined
          ? Boolean(payload.sandboxSimulationEnabled)
          : (existing.sandboxSimulationEnabled ?? this.defaultSandboxSimulation(mode))
        : false;

    const nextValue: StoredWaafipaySetting = {
      mode,
      baseUrl,
      merchantUid,
      apiUserId,
      apiKeyEncrypted,
      webhookSecretEncrypted,
      sandboxSimulationEnabled,
    };

    await this.prisma.platformSetting.upsert({
      where: { key: WAAFIPAY_SETTING_KEY },
      create: {
        key: WAAFIPAY_SETTING_KEY,
        value: nextValue as unknown as Prisma.InputJsonValue,
        isPublic: false,
        description: 'WaafiPay mobile money gateway configuration (encrypted secrets)',
        updatedBy: actorId,
      },
      update: {
        value: nextValue as unknown as Prisma.InputJsonValue,
        isPublic: false,
        updatedBy: actorId,
      },
    });

    this.invalidateConfigCache();
    return this.getAdminSettings();
  }

  async testConnection(): Promise<WaafipayTestResultDto> {
    const cfg = await this.resolveConfig(true);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetch(cfg.baseUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            schemaVersion: '1.0',
            requestId: `diag-${Date.now()}`,
            timestamp: new Date().toISOString(),
            channelName: 'WEB',
            serviceName: 'API_CHECK',
          }),
          signal: controller.signal,
        });
        const raw = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        const waafiMsg =
          typeof raw.responseMsg === 'string' && raw.responseMsg.trim().length > 0
            ? ` (WaafiPay: ${raw.responseMsg})`
            : '';
        return {
          ok: res.status < 500,
          mode: cfg.mode,
          baseUrl: cfg.baseUrl,
          configured: cfg.configured,
          reachable: true,
          httpStatus: res.status,
          message: cfg.configured
            ? `WaafiPay endpoint reachable (HTTP ${res.status})${waafiMsg}. Credentials are saved.`
            : `WaafiPay endpoint reachable (HTTP ${res.status})${waafiMsg}, but Merchant UID / API User ID / API Key are not saved yet.`,
        };
      } finally {
        clearTimeout(timer);
      }
    } catch (error) {
      return {
        ok: false,
        mode: cfg.mode,
        baseUrl: cfg.baseUrl,
        configured: cfg.configured,
        reachable: false,
        httpStatus: null,
        message: `Unable to reach WaafiPay endpoint: ${(error as Error).message}`,
      };
    }
  }

  isConfigured(): boolean {
    return Boolean(
      this.config.get<string>('WAAFIPAY_MERCHANT_UID', '') &&
        this.config.get<string>('WAAFIPAY_API_USER_ID', '') &&
        this.config.get<string>('WAAFIPAY_API_KEY', ''),
    );
  }

  async initiateCharge(input: InitiateChargeInput): Promise<InitiateChargeResult> {
    const cfg = await this.resolveConfig();

    if (!cfg.configured) {
      const isSandboxSim = cfg.mode === 'sandbox' && cfg.sandboxSimulationEnabled;
      const sandboxRef = isSandboxSim
        ? `WAAFI-SBX-${input.reference.slice(0, 8).toUpperCase()}`
        : input.reference;
      return {
        status: 'PENDING',
        providerReference: sandboxRef,
        providerTransactionId: null,
        message: isSandboxSim ? 'SANDBOX_AWAITING_CONFIRMATION' : 'PROVIDER_NOT_CONFIGURED',
        raw: {
          env: cfg.mode,
          configured: false,
          simulated: isSandboxSim,
          source: cfg.source,
        },
      };
    }

    const accountNo = normalizePhoneForWaafi(input.payerNumber);
    const payload = {
      schemaVersion: '1.0',
      requestId: input.reference,
      timestamp: new Date().toISOString(),
      channelName: 'WEB',
      serviceName: 'API_PURCHASE',
      serviceParams: {
        merchantUid: cfg.merchantUid,
        apiUserId: cfg.apiUserId,
        apiKey: cfg.apiKey,
        paymentMethod: 'MWALLET_ACCOUNT',
        payerInfo: { accountNo },
        transactionInfo: {
          referenceId: input.reference,
          invoiceId: input.orderNumber,
          amount: input.amount,
          currency: input.currency,
          description: input.description,
        },
      },
    };

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15_000);
      let response: Response;
      try {
        response = await fetch(cfg.baseUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }

      const raw = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      const params = (raw.params && typeof raw.params === 'object' ? raw.params : {}) as Record<
        string,
        unknown
      >;
      const responseCode = String(raw.responseCode ?? '');
      const state = String(params.state ?? '').toUpperCase();
      const txId =
        (params.transactionId as string | undefined) ??
        (raw.transactionId as string | undefined) ??
        null;
      const providerRef =
        (params.referenceId as string | undefined) ?? input.reference;

      if (response.ok && responseCode === '2001' && state === 'APPROVED') {
        return {
          status: 'PENDING',
          approvedImmediately: true,
          providerReference: providerRef,
          providerTransactionId: txId,
          message: 'APPROVED',
          raw: { ...raw, env: cfg.mode, source: cfg.source },
        };
      }

      if (response.ok && (!responseCode || responseCode === '2001' || state === 'PENDING')) {
        return {
          status: 'PENDING',
          providerReference: providerRef,
          providerTransactionId: txId,
          message: 'AWAITING_PROVIDER_CONFIRMATION',
          raw: { ...raw, env: cfg.mode, source: cfg.source },
        };
      }

      return {
        status: 'FAILED',
        providerReference: providerRef,
        providerTransactionId: txId,
        message:
          (raw.responseMsg as string | undefined) ||
          (responseCode ? `WAAFIPAY_${responseCode}` : 'PROVIDER_REQUEST_REJECTED'),
        raw: { ...raw, env: cfg.mode, source: cfg.source },
      };
    } catch (error) {
      this.logger.warn(`WaafiPay charge request failed: ${(error as Error).message}`);
      return {
        status: 'FAILED',
        providerReference: input.reference,
        providerTransactionId: null,
        message: 'PROVIDER_UNREACHABLE',
        raw: { env: cfg.mode, source: cfg.source },
      };
    }
  }

  private verifyWebhookWithSecret(
    secret: string,
    signature: string | undefined,
    body: Record<string, unknown>,
  ): VerifiedWebhook {
    const eventType = String(body.eventType ?? body.type ?? 'UNKNOWN');
    const providerEventId = body.providerEventId ? String(body.providerEventId) : null;
    const providerReference = body.providerReference
      ? String(body.providerReference)
      : body.referenceId
        ? String(body.referenceId)
        : null;
    const providerTransactionId = body.providerTransactionId
      ? String(body.providerTransactionId)
      : body.transactionId
        ? String(body.transactionId)
        : null;
    const amount = toNumber(body.amount);
    const currency = body.currency ? String(body.currency) : null;
    const status = toStatus(body.status ?? body.eventType);

    let signatureValid = false;
    if (secret && signature) {
      const expected = signWaafipayPayload(
        secret,
        waafipaySignaturePayload({
          eventType,
          providerEventId,
          providerReference,
          amount: amount === null ? null : amount,
          currency,
          status,
        }),
      );
      const expectedBuf = Buffer.from(expected, 'utf8');
      const providedBuf = Buffer.from(signature, 'utf8');
      signatureValid =
        expectedBuf.length === providedBuf.length && timingSafeEqual(expectedBuf, providedBuf);
    }

    return {
      signatureValid,
      eventType,
      providerEventId,
      providerReference,
      providerTransactionId,
      amount,
      currency,
      status,
      raw: body,
    };
  }

  verifyWebhook(
    signature: string | undefined,
    body: Record<string, unknown>,
  ): VerifiedWebhook {
    return this.verifyWebhookWithSecret(this.envWebhookSecret(), signature, body);
  }

  async verifyWebhookAsync(
    signature: string | undefined,
    body: Record<string, unknown>,
  ): Promise<VerifiedWebhook> {
    const cfg = await this.resolveConfig();
    return this.verifyWebhookWithSecret(cfg.webhookSecret, signature, body);
  }
}
