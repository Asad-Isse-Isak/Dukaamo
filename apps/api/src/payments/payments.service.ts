import { subject } from '@casl/ability';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import type {
  AdminWaafipaySettingsDto,
  EscrowStatus as EscrowStatusType,
  PaginatedResponse,
  PaymentAttemptDto,
  PaymentDto,
  PaymentProvider as PaymentProviderType,
  PaymentStatus as PaymentStatusType,
  PaymentSummaryDto,
  PaymentWebhookEventDto,
  PublicPaymentConfigDto,
  UpdateWaafipaySettingsPayload,
  WaafipayTestResultDto,
} from '@dukaamo/types';
import {
  EscrowStatus,
  type Order,
  type Payment,
  type PaymentAttempt,
  type PaymentWebhookEvent,
  PaymentProvider,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { buildPaginationMeta } from '../common/pagination.dto';
import { LedgerService } from '../ledger/ledger.service';
import { OrdersService } from '../orders/orders.service';
import { PlatformService } from '../platform/platform.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AppAbility } from '../rbac/casl-ability.factory';
import { SUPPORTED_PROVIDERS } from './dto/payments.dto';
import type {
  InitiatePaymentDto,
  PaymentListQueryDto,
  ReconcilePaymentDto,
  RefundPaymentDto,
} from './dto/payments.dto';
import { WaafipayAdapter } from './waafipay.adapter';

export type PaymentAuditMeta = {
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
};

type PaymentWithRelations = Payment & {
  order?: Pick<Order, 'orderNumber' | 'status'> | null;
  attempts?: PaymentAttempt[];
  events?: PaymentWebhookEvent[];
};

/** Payment statuses considered settled (funds captured). */
const SETTLED_STATUSES: readonly PaymentStatusType[] = ['SUCCEEDED'];

/**
 * Statuses that disqualify an order from being paid. Once an order is in one
 * of these states the payment cannot be (re)initiated.
 */
const NON_PAYABLE_ORDER_STATUSES: readonly string[] = ['CANCELLED', 'REFUNDED'];

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly waafipay: WaafipayAdapter,
    private readonly ordersService: OrdersService,
    private readonly platformService: PlatformService,
    private readonly ledger: LedgerService,
  ) {}

  // ───────────────────────────── Shared helpers ─────────────────────────────

  private round2(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private escrowEnabled(): boolean {
    return this.config.get<string>('PAYMENT_ESCROW_ENABLED', 'true') !== 'false';
  }

  private paymentInclude(): Prisma.PaymentInclude {
    return {
      order: { select: { orderNumber: true, status: true } },
      attempts: { orderBy: { createdAt: 'desc' } },
      events: { orderBy: { receivedAt: 'desc' } },
    };
  }

  private async loadPaymentWithRelations(paymentId: string): Promise<PaymentWithRelations> {
    const payment = (await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: this.paymentInclude(),
    })) as PaymentWithRelations | null;
    if (!payment) {
      throw new NotFoundException({ code: 'PAYMENT_NOT_FOUND', message: 'Payment was not found' });
    }
    return payment;
  }

  private toAttemptDto(attempt: PaymentAttempt): PaymentAttemptDto {
    return {
      id: attempt.id,
      provider: attempt.provider as PaymentProviderType,
      status: attempt.status as PaymentStatusType,
      providerReference: attempt.providerReference,
      errorCode: attempt.errorCode,
      errorMessage: attempt.errorMessage,
      createdAt: attempt.createdAt.toISOString(),
    };
  }

  private toEventDto(event: PaymentWebhookEvent): PaymentWebhookEventDto {
    return {
      id: event.id,
      provider: event.provider as PaymentProviderType,
      eventType: event.eventType,
      providerEventId: event.providerEventId,
      signatureValid: event.signatureValid,
      processed: event.processed,
      processingResult: event.processingResult,
      receivedAt: event.receivedAt.toISOString(),
      processedAt: event.processedAt ? event.processedAt.toISOString() : null,
    };
  }

  private toSummaryDto(payment: PaymentWithRelations): PaymentSummaryDto {
    return {
      id: payment.id,
      orderId: payment.orderId,
      orderNumber: payment.order?.orderNumber ?? '',
      buyerId: payment.buyerId,
      businessId: payment.businessId,
      provider: payment.provider as PaymentProviderType,
      status: payment.status as PaymentStatusType,
      escrowStatus: payment.escrowStatus as EscrowStatusType,
      amount: Number(payment.amount),
      refundedAmount: Number(payment.refundedAmount),
      currency: payment.currency,
      providerReference: payment.providerReference,
      providerTransactionId: payment.providerTransactionId,
      failureReason: payment.failureReason,
      paidAt: payment.paidAt ? payment.paidAt.toISOString() : null,
      escrowHeldAt: payment.escrowHeldAt ? payment.escrowHeldAt.toISOString() : null,
      escrowReleasedAt: payment.escrowReleasedAt ? payment.escrowReleasedAt.toISOString() : null,
      refundedAt: payment.refundedAt ? payment.refundedAt.toISOString() : null,
      reconciledAt: payment.reconciledAt ? payment.reconciledAt.toISOString() : null,
      createdAt: payment.createdAt.toISOString(),
      updatedAt: payment.updatedAt.toISOString(),
    };
  }

  private toPaymentDto(payment: PaymentWithRelations): PaymentDto {
    return {
      ...this.toSummaryDto(payment),
      payerReference: payment.payerReference,
      attempts: (payment.attempts ?? []).map((attempt) => this.toAttemptDto(attempt)),
      events: (payment.events ?? []).map((event) => this.toEventDto(event)),
    };
  }

  private adapterFor(provider: PaymentProviderType): WaafipayAdapter {
    if (provider !== 'WAAFIPAY') {
      throw new BadRequestException({
        code: 'PROVIDER_NOT_SUPPORTED',
        message: `Provider ${provider} is not wired to a payment adapter`,
      });
    }
    return this.waafipay;
  }

  // ───────────────────────────── Buyer: initiate & read ─────────────────────────────

  /**
   * Create (or refresh) the single Payment attached to an order and hand it to
   * the provider adapter. The amount is always recomputed from the persisted
   * order total — a client can never influence what is charged. A provider
   * "accepted" outcome leaves the payment `PENDING`; success is only ever
   * applied from a signature-verified webhook or an admin reconciliation.
   */
  async initiatePayment(
    buyerId: string,
    ability: AppAbility,
    orderId: string,
    dto: InitiatePaymentDto,
    audit: PaymentAuditMeta,
  ): Promise<PaymentDto> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order was not found' });
    }
    if (order.buyerId !== buyerId || !ability.can('create', subject('Payment', { buyerId }))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to pay for this order',
      });
    }

    const provider = (dto.provider ?? 'WAAFIPAY') as PaymentProviderType;
    if (!SUPPORTED_PROVIDERS.includes(provider)) {
      throw new BadRequestException({
        code: 'PROVIDER_NOT_SUPPORTED',
        message: `Provider ${provider} is not available for payments`,
      });
    }
    const adapter = this.adapterFor(provider);

    if (NON_PAYABLE_ORDER_STATUSES.includes(order.status)) {
      throw new BadRequestException({
        code: 'ORDER_NOT_PAYABLE',
        message: `An order in ${order.status} status cannot be paid`,
      });
    }

    const existing = await this.prisma.payment.findUnique({ where: { orderId } });
    if (
      existing &&
      (SETTLED_STATUSES.includes(existing.status as PaymentStatusType) ||
        existing.status === PaymentStatus.PENDING)
    ) {
      // Idempotent: already settled or already awaiting provider confirmation.
      return this.toPaymentDto(await this.loadPaymentWithRelations(existing.id));
    }

    const amount = this.round2(Number(order.totalAmount));
    if (amount <= 0) {
      throw new BadRequestException({
        code: 'INVALID_PAYMENT_AMOUNT',
        message: 'Order total is not payable',
      });
    }

    const payment = await this.prisma.payment.upsert({
      where: { orderId },
      create: {
        orderId,
        buyerId,
        businessId: order.businessId,
        provider,
        status: PaymentStatus.PENDING,
        amount,
        currency: order.currency,
        idempotencyKey: `pay:${orderId}`,
        payerReference: dto.payerNumber?.trim() || null,
        initiatedByUserId: buyerId,
      },
      update: {
        provider,
        status: PaymentStatus.PENDING,
        amount,
        payerReference: dto.payerNumber?.trim() || null,
        failureReason: null,
        failedAt: null,
        cancelledAt: null,
      },
    });

    const attempt = await this.prisma.paymentAttempt.create({
      data: {
        paymentId: payment.id,
        provider,
        status: PaymentStatus.PENDING,
        idempotencyKey: `att:${payment.id}:${Date.now()}`,
        requestMetadata: {
          orderNumber: order.orderNumber,
          amount,
          currency: order.currency,
        } as Prisma.InputJsonValue,
      },
    });

    const charge = await adapter.initiateCharge({
      orderNumber: order.orderNumber,
      amount,
      currency: order.currency,
      reference: payment.id,
      description: `Order ${order.orderNumber}`,
      payerNumber: dto.payerNumber?.trim() || null,
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.paymentAttempt.update({
        where: { id: attempt.id },
        data: {
          status:
            charge.status === 'FAILED' ? PaymentStatus.FAILED : PaymentStatus.PENDING,
          providerReference: charge.providerReference,
          errorMessage: charge.status === 'FAILED' ? charge.message : null,
          responseMetadata: charge.raw as Prisma.InputJsonValue,
        },
      });
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          providerReference: charge.providerReference ?? payment.providerReference,
          providerTransactionId: charge.providerTransactionId ?? payment.providerTransactionId,
          status: charge.status === 'FAILED' ? PaymentStatus.FAILED : PaymentStatus.PENDING,
          failureReason: charge.status === 'FAILED' ? charge.message : null,
          failedAt: charge.status === 'FAILED' ? new Date() : null,
        },
      });
    });

    // Kick the order into PAYMENT_PROCESSING (best-effort; the payment record is authoritative).
    if (order.status === 'PENDING_PAYMENT' && charge.status !== 'FAILED') {
      await this.ordersService
        .applyPaymentTransition({
          orderId,
          to: 'PAYMENT_PROCESSING',
          note: 'Payment initiated',
          actorId: buyerId,
          actorRole: 'CUSTOMER',
        })
        .catch(() => undefined);
    }

    // If the real WaafiPay gateway returned an immediate 2001 APPROVED response, settle atomically.
    if (charge.approvedImmediately) {
      await this.settlePaymentSuccess(payment, {
        providerTransactionId: charge.providerTransactionId,
        providerReference: charge.providerReference,
        source: 'WAAFIPAY_SYNC_APPROVAL',
        note: 'Payment approved by WaafiPay',
        audit,
      });
    }

    await this.platformService
      .recordAuditLog({
        actorId: buyerId,
        actorRole: 'CUSTOMER',
        action: 'PAYMENT_INITIATED',
        resource: 'payments',
        resourceId: payment.id,
        afterState: {
          orderNumber: order.orderNumber,
          provider,
          status: charge.status === 'FAILED' ? 'FAILED' : 'PENDING',
          amount,
        },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);

    return this.toPaymentDto(await this.loadPaymentWithRelations(payment.id));
  }

  async getOrderPayment(orderId: string, ability: AppAbility): Promise<PaymentDto> {
    const payment = (await this.prisma.payment.findUnique({
      where: { orderId },
      include: this.paymentInclude(),
    })) as PaymentWithRelations | null;
    if (!payment) {
      throw new NotFoundException({
        code: 'PAYMENT_NOT_FOUND',
        message: 'No payment exists for this order',
      });
    }
    if (!ability.can('read', subject('Payment', payment))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to view this payment',
      });
    }
    return this.toPaymentDto(payment);
  }

  // ───────────────────────────── Shared settlement helper ─────────────────────────────

  private async settlePaymentSuccess(
    payment: Payment,
    opts: {
      providerTransactionId?: string | null;
      providerReference?: string | null;
      source: string;
      note: string;
      audit: PaymentAuditMeta;
    },
  ): Promise<string> {
    if (payment.status === PaymentStatus.SUCCEEDED) {
      return 'ALREADY_SETTLED';
    }
    await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.SUCCEEDED,
        paidAt: payment.paidAt ?? new Date(),
        providerTransactionId: opts.providerTransactionId ?? payment.providerTransactionId,
        providerReference: opts.providerReference ?? payment.providerReference,
        failureReason: null,
        failedAt: null,
        ...(this.escrowEnabled()
          ? {
              escrowStatus: EscrowStatus.HELD,
              escrowHeldAt: payment.escrowHeldAt ?? new Date(),
            }
          : {}),
      },
    });
    if (this.escrowEnabled()) {
      await this.ledger.recordEscrowHold({
        paymentId: payment.id,
        orderId: payment.orderId,
        businessId: payment.businessId,
        buyerId: payment.buyerId,
        amount: Number(payment.amount),
        currency: payment.currency,
        note: opts.note,
      });
    }
    let transitionResult = 'ORDER_PAID';
    try {
      await this.ordersService.applyPaymentTransition({
        orderId: payment.orderId,
        to: 'PAID',
        note: opts.note,
        actorId: null,
        actorRole: 'SYSTEM',
      });
    } catch {
      transitionResult = 'PAYMENT_SETTLED_ORDER_SYNC_FAILED';
    }
    await this.platformService
      .recordAuditLog({
        action: 'PAYMENT_SUCCEEDED',
        resource: 'payments',
        resourceId: payment.id,
        afterState: {
          provider: payment.provider,
          amount: Number(payment.amount),
          source: opts.source,
        },
        ipAddress: opts.audit.ipAddress,
        userAgent: opts.audit.userAgent,
        correlationId: opts.audit.correlationId,
      })
      .catch(() => undefined);
    return transitionResult;
  }

  // ──────────────────── Public & Admin gateway configuration ────────────────────

  getPublicPaymentConfig(): Promise<PublicPaymentConfigDto> {
    return this.waafipay.getPublicConfig();
  }

  getAdminWaafipaySettings(): Promise<AdminWaafipaySettingsDto> {
    return this.waafipay.getAdminSettings();
  }

  async updateAdminWaafipaySettings(
    actorId: string,
    actorRole: string,
    payload: UpdateWaafipaySettingsPayload,
    audit: PaymentAuditMeta,
  ): Promise<AdminWaafipaySettingsDto> {
    const saved = await this.waafipay.saveAdminSettings(payload, actorId);
    await this.platformService
      .recordAuditLog({
        actorId,
        actorRole,
        action: 'PAYMENT_SETTINGS_UPDATED',
        resource: 'platform_settings',
        resourceId: 'payment_gateway.waafipay',
        afterState: {
          mode: saved.mode,
          baseUrl: saved.baseUrl,
          merchantUid: saved.merchantUid,
          apiUserId: saved.apiUserId,
          hasApiKey: saved.hasApiKey,
          hasWebhookSecret: saved.hasWebhookSecret,
          sandboxSimulationEnabled: saved.sandboxSimulationEnabled,
        },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);
    return saved;
  }

  testAdminWaafipaySettings(): Promise<WaafipayTestResultDto> {
    return this.waafipay.testConnection();
  }

  // ─────────────────────── Sandbox buyer confirmation ────────────────────────

  async confirmSandboxPayment(
    buyerId: string,
    ability: AppAbility,
    orderId: string,
    outcome: 'SUCCEEDED' | 'FAILED' | 'CANCELLED',
    audit: PaymentAuditMeta,
  ): Promise<PaymentDto> {
    const cfg = await this.waafipay.resolveConfig();
    if (cfg.mode !== 'sandbox' || !cfg.sandboxSimulationEnabled) {
      throw new ForbiddenException({
        code: 'SANDBOX_DISABLED',
        message: 'WaafiPay sandbox confirmation is disabled in the current gateway configuration',
      });
    }

    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order was not found' });
    }
    if (order.buyerId !== buyerId || !ability.can('create', subject('Payment', { buyerId }))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to update this payment',
      });
    }

    const payment = await this.prisma.payment.findUnique({ where: { orderId } });
    if (!payment) {
      throw new NotFoundException({
        code: 'PAYMENT_NOT_FOUND',
        message: 'Initiate the payment before confirming in sandbox mode',
      });
    }
    if (payment.status === PaymentStatus.SUCCEEDED) {
      return this.toPaymentDto(await this.loadPaymentWithRelations(payment.id));
    }
    if (payment.status !== PaymentStatus.PENDING && payment.status !== PaymentStatus.INITIATED) {
      throw new BadRequestException({
        code: 'PAYMENT_NOT_PENDING',
        message: `Cannot simulate sandbox outcome when payment is ${payment.status}`,
      });
    }

    if (outcome === 'SUCCEEDED') {
      const sbxTxId = `SBX-TX-${Date.now().toString(36).toUpperCase()}`;
      await this.settlePaymentSuccess(payment, {
        providerTransactionId: sbxTxId,
        providerReference: payment.providerReference ?? `WAAFI-SBX-${payment.id.slice(0, 8).toUpperCase()}`,
        source: 'SANDBOX_SIMULATION',
        note: 'Payment approved via WaafiPay Sandbox simulation (escrow hold created)',
        audit,
      });
    } else if (outcome === 'FAILED') {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.FAILED,
          failedAt: new Date(),
          failureReason: 'Simulated decline in WaafiPay Sandbox',
        },
      });
    } else {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.CANCELLED,
          cancelledAt: new Date(),
          failureReason: 'Cancelled in WaafiPay Sandbox',
        },
      });
    }

    await this.prisma.paymentAttempt.create({
      data: {
        paymentId: payment.id,
        provider: payment.provider,
        status: outcome as PaymentStatus,
        idempotencyKey: `sbx:${payment.id}:${Date.now()}`,
        providerReference: payment.providerReference,
        errorMessage:
          outcome === 'FAILED'
            ? 'Simulated decline in WaafiPay Sandbox'
            : outcome === 'CANCELLED'
              ? 'Cancelled in WaafiPay Sandbox'
              : null,
        responseMetadata: { env: 'sandbox', simulated: true, outcome } as Prisma.InputJsonValue,
      },
    });

    return this.toPaymentDto(await this.loadPaymentWithRelations(payment.id));
  }

  // ───────────────────────────── Webhook ingestion ─────────────────────────────

  /**
   * Ingest a provider webhook. The event is first persisted with a unique
   * idempotency key (a provider event id, or a content hash): replayed or
   * duplicate deliveries become no-ops. Only a signature-verified event whose
   * amount matches the persisted payment can settle the payment and drive the
   * order to `PAID`.
   */
  async handleWebhook(
    provider: PaymentProviderType,
    signature: string | undefined,
    body: Record<string, unknown>,
    audit: PaymentAuditMeta,
  ): Promise<{ received: boolean; processed: boolean; result: string }> {
    const adapter = this.adapterFor(provider);
    const verified = await adapter.verifyWebhookAsync(signature, body);

    const idempotencyKey =
      verified.providerEventId && verified.providerEventId.length > 0
        ? `wh:${provider}:${verified.providerEventId}`
        : `wh:${provider}:${createHash('sha256')
            .update(JSON.stringify(body))
            .digest('hex')}`;

    let event: PaymentWebhookEvent;
    try {
      event = await this.prisma.paymentWebhookEvent.create({
        data: {
          provider,
          eventType: verified.eventType,
          providerEventId: verified.providerEventId,
          idempotencyKey,
          signatureValid: verified.signatureValid,
          payload: body as Prisma.InputJsonValue,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.paymentWebhookEvent.findUnique({
          where: { idempotencyKey },
        });
        return {
          received: true,
          processed: existing?.processed ?? false,
          result: 'DUPLICATE_IGNORED',
        };
      }
      throw error;
    }

    if (!verified.signatureValid) {
      await this.prisma.paymentWebhookEvent.update({
        where: { id: event.id },
        data: { processed: false, processingResult: 'SIGNATURE_INVALID', processedAt: new Date() },
      });
      await this.platformService
        .recordAuditLog({
          action: 'PAYMENT_WEBHOOK_REJECTED',
          resource: 'payments',
          resourceId: event.id,
          afterState: { provider, eventType: verified.eventType, reason: 'SIGNATURE_INVALID' },
          ipAddress: audit.ipAddress,
          userAgent: audit.userAgent,
          correlationId: audit.correlationId,
        })
        .catch(() => undefined);
      return { received: true, processed: false, result: 'SIGNATURE_INVALID' };
    }

    const reference = verified.providerReference;
    const payment = reference
      ? await this.prisma.payment.findFirst({
          where: { provider, OR: [{ id: reference }, { providerReference: reference }] },
        })
      : verified.providerTransactionId
        ? await this.prisma.payment.findFirst({
            where: { provider, providerTransactionId: verified.providerTransactionId },
          })
        : null;

    const finalize = async (processed: boolean, result: string, paymentId?: string | null) => {
      await this.prisma.paymentWebhookEvent.update({
        where: { id: event.id },
        data: {
          processed,
          processingResult: result,
          paymentId: paymentId ?? null,
          processedAt: new Date(),
        },
      });
      return { received: true, processed, result };
    };

    if (!payment) {
      return finalize(false, 'PAYMENT_NOT_FOUND');
    }

    if (
      verified.amount !== null &&
      this.round2(verified.amount) !== this.round2(Number(payment.amount))
    ) {
      // Financial tamper control: never apply a settlement for a mismatched amount.
      await this.platformService
        .recordAuditLog({
          action: 'PAYMENT_WEBHOOK_AMOUNT_MISMATCH',
          resource: 'payments',
          resourceId: payment.id,
          afterState: {
            provider,
            expectedAmount: Number(payment.amount),
            receivedAmount: verified.amount,
          },
          ipAddress: audit.ipAddress,
          userAgent: audit.userAgent,
          correlationId: audit.correlationId,
        })
        .catch(() => undefined);
      return finalize(false, 'AMOUNT_MISMATCH', payment.id);
    }

    if (payment.status === PaymentStatus.SUCCEEDED && verified.status !== 'SUCCEEDED') {
      // Never downgrade a settled payment from a late/erroneous provider event.
      return finalize(true, 'ALREADY_SETTLED', payment.id);
    }

    switch (verified.status) {
      case 'SUCCEEDED': {
        const transitionResult = await this.settlePaymentSuccess(payment, {
          providerTransactionId: verified.providerTransactionId,
          providerReference: verified.providerReference,
          source: 'WEBHOOK',
          note: 'Payment confirmed by provider webhook',
          audit,
        });
        return finalize(true, transitionResult, payment.id);
      }
      case 'FAILED': {
        if (payment.status === PaymentStatus.SUCCEEDED) {
          return finalize(true, 'ALREADY_SETTLED', payment.id);
        }
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.FAILED,
            failedAt: new Date(),
            failureReason: `Provider reported ${verified.eventType}`,
          },
        });
        return finalize(true, 'PAYMENT_FAILED', payment.id);
      }
      case 'CANCELLED': {
        if (payment.status === PaymentStatus.SUCCEEDED) {
          return finalize(true, 'ALREADY_SETTLED', payment.id);
        }
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: { status: PaymentStatus.CANCELLED, cancelledAt: new Date() },
        });
        return finalize(true, 'PAYMENT_CANCELLED', payment.id);
      }
      case 'PENDING': {
        if (payment.status === PaymentStatus.INITIATED) {
          await this.prisma.payment.update({
            where: { id: payment.id },
            data: { status: PaymentStatus.PENDING },
          });
        }
        return finalize(true, 'PAYMENT_PENDING', payment.id);
      }
      default:
        return finalize(false, 'UNSUPPORTED_STATUS', payment.id);
    }
  }

  // ───────────────────────────── Admin: list & read ─────────────────────────────

  async listAdminPayments(
    query: PaymentListQueryDto,
  ): Promise<PaginatedResponse<PaymentSummaryDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.PaymentWhereInput = {
      ...(query.status ? { status: query.status as PaymentStatus } : {}),
      ...(query.provider ? { provider: query.provider as PaymentProvider } : {}),
      ...(query.orderId ? { orderId: query.orderId } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        include: { order: { select: { orderNumber: true, status: true } } },
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.payment.count({ where }),
    ]);
    return {
      items: (items as PaymentWithRelations[]).map((payment) => this.toSummaryDto(payment)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getAdminPayment(paymentId: string): Promise<PaymentDto> {
    return this.toPaymentDto(await this.loadPaymentWithRelations(paymentId));
  }

  // ───────────────────────────── Admin: reconciliation ─────────────────────────────

  /**
   * Authorized manual reconciliation. This is the only path (besides a verified
   * webhook) that may move a payment into a settled state. Every action is
   * audited with before/after state.
   */
  async reconcilePayment(
    actorId: string,
    actorRole: string,
    paymentId: string,
    dto: ReconcilePaymentDto,
    audit: PaymentAuditMeta,
  ): Promise<PaymentDto> {
    const payment = await this.loadPaymentWithRelations(paymentId);
    const before = { status: payment.status, escrowStatus: payment.escrowStatus };
    const target = dto.status as PaymentStatusType;

    const alreadySettled = payment.status === PaymentStatus.SUCCEEDED;
    if (alreadySettled && target !== 'REFUNDED') {
      throw new BadRequestException({
        code: 'PAYMENT_ALREADY_SETTLED',
        message: 'A settled payment cannot be re-reconciled; use refund instead',
      });
    }

    const data: Prisma.PaymentUpdateInput = {
      status: target as PaymentStatus,
      reconciledByUserId: actorId,
      reconciledAt: new Date(),
    };
    if (target === 'SUCCEEDED') {
      data.paidAt = payment.paidAt ?? new Date();
      if (this.escrowEnabled()) {
        data.escrowStatus = EscrowStatus.HELD;
        data.escrowHeldAt = payment.escrowHeldAt ?? new Date();
      }
    }
    if (target === 'FAILED') data.failedAt = new Date();
    if (target === 'CANCELLED') data.cancelledAt = new Date();

    await this.prisma.payment.update({ where: { id: paymentId }, data });

    if (target === 'SUCCEEDED' && this.escrowEnabled()) {
      await this.ledger.recordEscrowHold({
        paymentId,
        orderId: payment.orderId,
        businessId: payment.businessId,
        buyerId: payment.buyerId,
        amount: Number(payment.amount),
        currency: payment.currency,
        note: 'Escrow hold on reconciled payment',
        postedByUserId: actorId,
      });
    }

    if (target === 'SUCCEEDED') {
      await this.ordersService
        .applyPaymentTransition({
          orderId: payment.orderId,
          to: 'PAID',
          note: dto.note?.trim() || `Payment reconciled to SUCCEEDED by ${actorRole}`,
          actorId,
          actorRole,
        })
        .catch(() => undefined);
    }

    await this.platformService
      .recordAuditLog({
        actorId,
        actorRole,
        action: 'PAYMENT_RECONCILED',
        resource: 'payments',
        resourceId: paymentId,
        beforeState: before,
        afterState: { status: target, note: dto.note ?? null },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);

    return this.toPaymentDto(await this.loadPaymentWithRelations(paymentId));
  }

  async refundPayment(
    actorId: string,
    actorRole: string,
    paymentId: string,
    dto: RefundPaymentDto,
    audit: PaymentAuditMeta,
  ): Promise<PaymentDto> {
    const payment = await this.loadPaymentWithRelations(paymentId);
    if (payment.status !== PaymentStatus.SUCCEEDED) {
      throw new BadRequestException({
        code: 'PAYMENT_NOT_REFUNDABLE',
        message: 'Only settled payments can be refunded',
      });
    }

    const amount = this.round2(Number(payment.amount));
    const alreadyRefunded = this.round2(Number(payment.refundedAmount));
    const remaining = this.round2(amount - alreadyRefunded);
    const refundAmount = dto.amount === undefined ? remaining : this.round2(dto.amount);

    if (refundAmount <= 0 || refundAmount > remaining) {
      throw new BadRequestException({
        code: 'INVALID_REFUND_AMOUNT',
        message: `Refund amount must be between 0 and ${remaining}`,
      });
    }

    const totalRefunded = this.round2(alreadyRefunded + refundAmount);
    const fullyRefunded = totalRefunded >= amount;

    await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        refundedAmount: totalRefunded,
        status: fullyRefunded ? PaymentStatus.REFUNDED : PaymentStatus.SUCCEEDED,
        escrowStatus: fullyRefunded ? EscrowStatus.REFUNDED : payment.escrowStatus,
        refundedAt: fullyRefunded ? new Date() : payment.refundedAt,
        reconciledByUserId: actorId,
        reconciledAt: new Date(),
      },
    });

    await this.ledger.recordEscrowRefund({
      paymentId,
      orderId: payment.orderId,
      businessId: payment.businessId,
      buyerId: payment.buyerId,
      amount,
      currency: payment.currency,
      refundAmount,
      totalRefunded,
      fullyRefunded,
      note: dto.reason?.trim() || null,
      postedByUserId: actorId,
    });

    if (fullyRefunded) {
      // Best-effort order sync: REFUND_PENDING -> REFUNDED when the lifecycle allows it.
      await this.ordersService
        .applyPaymentTransition({
          orderId: payment.orderId,
          to: 'REFUND_PENDING',
          note: dto.reason?.trim() || `Refund issued by ${actorRole}`,
          actorId,
          actorRole,
        })
        .then(() =>
          this.ordersService
            .applyPaymentTransition({
              orderId: payment.orderId,
              to: 'REFUNDED',
              note: 'Refund completed',
              actorId,
              actorRole,
            })
            .catch(() => undefined),
        )
        .catch(() => undefined);
    }

    await this.platformService
      .recordAuditLog({
        actorId,
        actorRole,
        action: 'PAYMENT_REFUNDED',
        resource: 'payments',
        resourceId: paymentId,
        beforeState: { status: payment.status, refundedAmount: alreadyRefunded },
        afterState: { refundAmount, totalRefunded, fullyRefunded, reason: dto.reason ?? null },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);

    return this.toPaymentDto(await this.loadPaymentWithRelations(paymentId));
  }

  async releaseEscrow(
    actorId: string,
    actorRole: string,
    paymentId: string,
    note: string | undefined,
    audit: PaymentAuditMeta,
  ): Promise<PaymentDto> {
    const payment = await this.loadPaymentWithRelations(paymentId);
    if (payment.escrowStatus !== EscrowStatus.HELD) {
      throw new BadRequestException({
        code: 'ESCROW_NOT_HELD',
        message: 'There are no held escrow funds to release for this payment',
      });
    }

    // Invariant: a disputed escrow can never be released to the seller.
    await this.ledger.assertEscrowReleasable(paymentId);

    await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        escrowStatus: EscrowStatus.RELEASED,
        escrowReleasedAt: new Date(),
        reconciledByUserId: actorId,
        reconciledAt: new Date(),
      },
    });

    await this.ledger.recordEscrowRelease({
      paymentId,
      orderId: payment.orderId,
      businessId: payment.businessId,
      buyerId: payment.buyerId,
      amount: Number(payment.amount),
      currency: payment.currency,
      note: note ?? null,
      postedByUserId: actorId,
    });

    await this.platformService
      .recordAuditLog({
        actorId,
        actorRole,
        action: 'PAYMENT_ESCROW_RELEASED',
        resource: 'payments',
        resourceId: paymentId,
        beforeState: { escrowStatus: payment.escrowStatus },
        afterState: { escrowStatus: 'RELEASED', note: note ?? null },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);

    return this.toPaymentDto(await this.loadPaymentWithRelations(paymentId));
  }
}
