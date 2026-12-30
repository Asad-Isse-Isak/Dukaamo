import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AdminWaafipaySettingsDto,
  PaginatedResponse,
  PaymentDto,
  PaymentSummaryDto,
  PublicPaymentConfigDto,
  WaafipayTestResultDto,
} from '@dukaamo/types';
import { AuthGuard, PortalScope } from '../auth/auth.guard';
import { PoliciesGuard, RequirePermissions, type RequestWithRbac } from '../rbac/policies.guard';
import {
  InitiatePaymentDto,
  PaymentListQueryDto,
  ReconcilePaymentDto,
  RefundPaymentDto,
  ReleaseEscrowDto,
  SandboxConfirmPaymentDto,
  SUPPORTED_PROVIDERS,
  UpdateWaafipaySettingsDto,
  type PaymentProviderValue,
} from './dto/payments.dto';
import { PaymentsService, type PaymentAuditMeta } from './payments.service';

function extractAudit(req: RequestWithRbac): PaymentAuditMeta {
  const forwarded = req.header('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : req.ip;
  return {
    ipAddress: ip,
    userAgent: req.header('user-agent')?.slice(0, 500),
    correlationId: req.correlationId,
  };
}

@ApiTags('payments')
@Controller('payments/config')
export class PublicPaymentConfigController {
  constructor(private readonly service: PaymentsService) {}

  @Get('public')
  @ApiOperation({ summary: 'Public non-secret payment gateway mode & sandbox flag' })
  getPublicConfig(): Promise<PublicPaymentConfigDto> {
    return this.service.getPublicPaymentConfig();
  }
}

@ApiTags('payments')
@ApiBearerAuth()
@PortalScope('marketplace')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('payments')
export class BuyerPaymentsController {
  constructor(private readonly service: PaymentsService) {}

  @Post('orders/:orderId/initiate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('orders.create')
  @ApiOperation({
    summary: 'Initiate (or resume) the WaafiPay charge for an owned order',
  })
  initiate(
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
    @Body() dto: InitiatePaymentDto,
    @Req() req: RequestWithRbac,
  ): Promise<PaymentDto> {
    return this.service.initiatePayment(
      req.authUser!.id,
      req.ability!,
      orderId,
      dto,
      extractAudit(req),
    );
  }

  @Post('orders/:orderId/sandbox/confirm')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('orders.create')
  @ApiOperation({
    summary: 'Simulate Approve/Decline/Cancel for a pending payment when WaafiPay is in Sandbox mode',
  })
  confirmSandbox(
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
    @Body() dto: SandboxConfirmPaymentDto,
    @Req() req: RequestWithRbac,
  ): Promise<PaymentDto> {
    return this.service.confirmSandboxPayment(
      req.authUser!.id,
      req.ability!,
      orderId,
      dto.outcome,
      extractAudit(req),
    );
  }

  @Get('orders/:orderId')
  @RequirePermissions('orders.read')
  @ApiOperation({ summary: 'Fetch the payment record attached to an owned order' })
  getForOrder(
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
    @Req() req: RequestWithRbac,
  ): Promise<PaymentDto> {
    return this.service.getOrderPayment(orderId, req.ability!);
  }
}

@ApiTags('admin-payments')
@ApiBearerAuth()
@PortalScope('admin')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('admin/payments')
export class AdminPaymentsController {
  constructor(private readonly service: PaymentsService) {}

  @Get()
  @RequirePermissions('payments.read')
  @ApiOperation({ summary: 'List all platform payments (Admin Portal only)' })
  list(@Query() query: PaymentListQueryDto): Promise<PaginatedResponse<PaymentSummaryDto>> {
    return this.service.listAdminPayments(query);
  }

  @Get('settings/waafipay')
  @RequirePermissions('payments.manage')
  @ApiOperation({ summary: 'Read masked WaafiPay gateway settings (Admin Portal only)' })
  getWaafipaySettings(): Promise<AdminWaafipaySettingsDto> {
    return this.service.getAdminWaafipaySettings();
  }

  @Put('settings/waafipay')
  @RequirePermissions('payments.manage')
  @ApiOperation({ summary: 'Save WaafiPay sandbox/live credentials securely (Admin Portal only)' })
  updateWaafipaySettings(
    @Body() dto: UpdateWaafipaySettingsDto,
    @Req() req: RequestWithRbac,
  ): Promise<AdminWaafipaySettingsDto> {
    return this.service.updateAdminWaafipaySettings(
      req.authUser!.id,
      req.authUser!.accountType,
      dto,
      extractAudit(req),
    );
  }

  @Post('settings/waafipay/test')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('payments.manage')
  @ApiOperation({ summary: 'Test connectivity to the configured WaafiPay endpoint' })
  testWaafipaySettings(): Promise<WaafipayTestResultDto> {
    return this.service.testAdminWaafipaySettings();
  }

  @Get(':paymentId')
  @RequirePermissions('payments.read')
  @ApiOperation({ summary: 'Inspect a payment with attempts and webhook history' })
  get(
    @Param('paymentId', new ParseUUIDPipe()) paymentId: string,
  ): Promise<PaymentDto> {
    return this.service.getAdminPayment(paymentId);
  }

  @Post(':paymentId/reconcile')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('payments.reconcile')
  @ApiOperation({ summary: 'Reconcile a payment against the provider settlement (Admin only)' })
  reconcile(
    @Param('paymentId', new ParseUUIDPipe()) paymentId: string,
    @Body() dto: ReconcilePaymentDto,
    @Req() req: RequestWithRbac,
  ): Promise<PaymentDto> {
    return this.service.reconcilePayment(
      req.authUser!.id,
      req.authUser!.accountType,
      paymentId,
      dto,
      extractAudit(req),
    );
  }

  @Post(':paymentId/refund')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('payments.manage')
  @ApiOperation({ summary: 'Refund a settled payment in full or in part (Admin only)' })
  refund(
    @Param('paymentId', new ParseUUIDPipe()) paymentId: string,
    @Body() dto: RefundPaymentDto,
    @Req() req: RequestWithRbac,
  ): Promise<PaymentDto> {
    return this.service.refundPayment(
      req.authUser!.id,
      req.authUser!.accountType,
      paymentId,
      dto,
      extractAudit(req),
    );
  }

  @Post(':paymentId/release-escrow')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('payments.manage')
  @ApiOperation({ summary: 'Release held escrow funds for a settled payment (Admin only)' })
  releaseEscrow(
    @Param('paymentId', new ParseUUIDPipe()) paymentId: string,
    @Body() dto: ReleaseEscrowDto,
    @Req() req: RequestWithRbac,
  ): Promise<PaymentDto> {
    return this.service.releaseEscrow(
      req.authUser!.id,
      req.authUser!.accountType,
      paymentId,
      dto.note,
      extractAudit(req),
    );
  }
}

@ApiTags('payment-webhooks')
@Controller('payments/webhooks')
export class PaymentWebhooksController {
  constructor(private readonly service: PaymentsService) {}

  @Post(':provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Signature-verified, idempotent provider callback (no session auth)',
  })
  handle(
    @Param('provider') provider: string,
    @Body() body: Record<string, unknown>,
    @Req() req: RequestWithRbac,
  ): Promise<{ received: boolean; processed: boolean; result: string }> {
    const normalized = provider.toUpperCase() as PaymentProviderValue;
    const signature =
      req.header('x-waafipay-signature') ?? req.header('x-webhook-signature') ?? undefined;
    return this.service.handleWebhook(normalized, signature, body ?? {}, extractAudit(req));
  }
}

export const SUPPORTED_WEBHOOK_PROVIDERS = SUPPORTED_PROVIDERS;
