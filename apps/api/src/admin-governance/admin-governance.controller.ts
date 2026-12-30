import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AdCampaignDto,
  AdminDisputeItemDto,
  AdminUserSummaryDto,
  AuditLogDto,
  CommissionSettingsDto,
  PaginatedResponse,
  PromotionDto,
  PromotionValidationDto,
  SellerWalletDto,
  WithdrawalRequestDto,
} from '@dukaamo/types';
import { AuthGuard, PortalScope } from '../auth/auth.guard';
import { PoliciesGuard, RequirePermissions, type RequestWithRbac } from '../rbac/policies.guard';
import {
  AdminGovernanceService,
  type GovernanceAuditMeta,
} from './admin-governance.service';
import {
  AdminAuditLogsQueryDto,
  AdminUpdateUserStatusDto,
  AdminUsersQueryDto,
  CreateAdCampaignDto,
  CreatePromotionDto,
  RequestWithdrawalDto,
  ResolveDisputeDto,
  UpdateAdCampaignDto,
  UpdateCommissionSettingsDto,
  UpdatePromotionDto,
  ValidatePromotionDto,
  WithdrawalDecisionDto,
} from './dto/admin-governance.dto';

function auditMeta(req: RequestWithRbac): GovernanceAuditMeta {
  const forwarded = req.header('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : req.ip;
  return {
    actorId: req.authUser!.id,
    actorRole: req.authUser!.accountType,
    ipAddress: ip,
    userAgent: req.header('user-agent')?.slice(0, 500),
    correlationId: req.correlationId,
  };
}

@ApiTags('admin-governance')
@ApiBearerAuth()
@PortalScope('admin')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('admin')
export class AdminGovernanceController {
  constructor(private readonly service: AdminGovernanceService) {}

  // ── Users ──
  @Get('users')
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'List platform user accounts (Admin only)' })
  listUsers(@Query() query: AdminUsersQueryDto): Promise<PaginatedResponse<AdminUserSummaryDto>> {
    return this.service.listUsers(query);
  }

  @Patch('users/:userId/status')
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'Activate, suspend, or deactivate a user account (Admin only)' })
  updateUserStatus(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Body() dto: AdminUpdateUserStatusDto,
    @Req() req: RequestWithRbac,
  ): Promise<AdminUserSummaryDto> {
    return this.service.updateUserStatus(userId, dto, auditMeta(req));
  }

  // ── Audit Logs ──
  @Get('audit-logs')
  @RequirePermissions('audit_logs.read')
  @ApiOperation({ summary: 'Inspect platform audit trail (Admin only)' })
  listAuditLogs(@Query() query: AdminAuditLogsQueryDto): Promise<PaginatedResponse<AuditLogDto>> {
    return this.service.listAuditLogs(query);
  }

  // ── Commissions ──
  @Get('commissions')
  @RequirePermissions('commissions.manage')
  @ApiOperation({ summary: 'Get platform commission settings (Admin only)' })
  getCommissions(): Promise<CommissionSettingsDto> {
    return this.service.getCommissions();
  }

  @Put('commissions')
  @RequirePermissions('commissions.manage')
  @ApiOperation({ summary: 'Update platform commission rates and payout threshold' })
  updateCommissions(
    @Body() dto: UpdateCommissionSettingsDto,
    @Req() req: RequestWithRbac,
  ): Promise<CommissionSettingsDto> {
    return this.service.updateCommissions(dto, auditMeta(req));
  }

  // ── Promotions ──
  @Get('promotions')
  @RequirePermissions('promotions.manage')
  @ApiOperation({ summary: 'List coupons and promotions (Admin only)' })
  listPromotions(): Promise<PromotionDto[]> {
    return this.service.listPromotions();
  }

  @Post('promotions')
  @RequirePermissions('promotions.manage')
  @ApiOperation({ summary: 'Create a coupon or promotion (Admin only)' })
  createPromotion(
    @Body() dto: CreatePromotionDto,
    @Req() req: RequestWithRbac,
  ): Promise<PromotionDto> {
    return this.service.createPromotion(dto, auditMeta(req));
  }

  @Patch('promotions/:id')
  @RequirePermissions('promotions.manage')
  @ApiOperation({ summary: 'Update a coupon or promotion (Admin only)' })
  updatePromotion(
    @Param('id') id: string,
    @Body() dto: UpdatePromotionDto,
    @Req() req: RequestWithRbac,
  ): Promise<PromotionDto> {
    return this.service.updatePromotion(id, dto, auditMeta(req));
  }

  @Delete('promotions/:id')
  @RequirePermissions('promotions.manage')
  @ApiOperation({ summary: 'Delete a coupon or promotion (Admin only)' })
  deletePromotion(@Param('id') id: string, @Req() req: RequestWithRbac): Promise<{ deleted: true }> {
    return this.service.deletePromotion(id, auditMeta(req));
  }

  // ── Ads ──
  @Get('ads')
  @RequirePermissions('ads.manage')
  @ApiOperation({ summary: 'List ad campaigns and placements (Admin only)' })
  listAds(): Promise<AdCampaignDto[]> {
    return this.service.listAds();
  }

  @Post('ads')
  @RequirePermissions('ads.manage')
  @ApiOperation({ summary: 'Create an ad campaign (Admin only)' })
  createAd(@Body() dto: CreateAdCampaignDto, @Req() req: RequestWithRbac): Promise<AdCampaignDto> {
    return this.service.createAd(dto, auditMeta(req));
  }

  @Patch('ads/:id')
  @RequirePermissions('ads.manage')
  @ApiOperation({ summary: 'Update an ad campaign (Admin only)' })
  updateAd(
    @Param('id') id: string,
    @Body() dto: UpdateAdCampaignDto,
    @Req() req: RequestWithRbac,
  ): Promise<AdCampaignDto> {
    return this.service.updateAd(id, dto, auditMeta(req));
  }

  @Delete('ads/:id')
  @RequirePermissions('ads.manage')
  @ApiOperation({ summary: 'Delete an ad campaign (Admin only)' })
  deleteAd(@Param('id') id: string, @Req() req: RequestWithRbac): Promise<{ deleted: true }> {
    return this.service.deleteAd(id, auditMeta(req));
  }

  // ── Disputes ──
  @Get('disputes')
  @RequirePermissions('disputes.resolve')
  @ApiOperation({ summary: 'List disputed escrow records and orders (Admin only)' })
  listDisputes(): Promise<AdminDisputeItemDto[]> {
    return this.service.listDisputes();
  }

  @Post('disputes/:paymentId/resolve')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('disputes.resolve')
  @ApiOperation({ summary: 'Resolve a disputed escrow record (Admin only)' })
  resolveDispute(
    @Param('paymentId', new ParseUUIDPipe()) paymentId: string,
    @Body() dto: ResolveDisputeDto,
    @Req() req: RequestWithRbac,
  ): Promise<{ resolved: true; paymentId: string; resolution: string }> {
    return this.service.resolveDispute(paymentId, dto, auditMeta(req));
  }

  // ── Withdrawals ──
  @Get('withdrawals')
  @RequirePermissions('withdrawals.approve')
  @ApiOperation({ summary: 'List seller withdrawal requests (Admin only)' })
  listWithdrawals(): Promise<WithdrawalRequestDto[]> {
    return this.service.listWithdrawals();
  }

  @Post('withdrawals/:id/decision')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('withdrawals.approve')
  @ApiOperation({ summary: 'Approve or reject a seller withdrawal request (Admin only)' })
  decideWithdrawal(
    @Param('id') id: string,
    @Body() dto: WithdrawalDecisionDto,
    @Req() req: RequestWithRbac,
  ): Promise<WithdrawalRequestDto> {
    return this.service.decideWithdrawal(id, dto, auditMeta(req));
  }
}

@ApiTags('seller-withdrawals')
@ApiBearerAuth()
@PortalScope('marketplace')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('seller')
export class SellerWithdrawalsController {
  constructor(private readonly service: AdminGovernanceService) {}

  @Get('wallet')
  @RequirePermissions('wallet.read')
  @ApiOperation({ summary: 'Get seller wallet balances & escrow summary' })
  getWallet(@Req() req: RequestWithRbac): Promise<SellerWalletDto> {
    const scopedBusinessIds = Object.keys(req.accessControl?.businessScopes ?? {});
    return this.service.getSellerWallet(scopedBusinessIds);
  }

  @Get('withdrawals')
  @RequirePermissions('wallet.read')
  @ApiOperation({ summary: 'List seller withdrawal requests for owned businesses' })
  list(@Req() req: RequestWithRbac): Promise<WithdrawalRequestDto[]> {
    const scopedBusinessIds = Object.keys(req.accessControl?.businessScopes ?? {});
    return this.service.listSellerWithdrawals(scopedBusinessIds);
  }

  @Post('withdrawals')
  @RequirePermissions('withdrawals.request')
  @ApiOperation({ summary: 'Request a seller payout withdrawal' })
  request(
    @Body() dto: RequestWithdrawalDto,
    @Req() req: RequestWithRbac,
  ): Promise<WithdrawalRequestDto> {
    const scopedBusinessIds = Object.keys(req.accessControl?.businessScopes ?? {});
    return this.service.requestWithdrawal(req.authUser!.id, scopedBusinessIds, dto);
  }
}

@ApiTags('platform')
@Controller('platform')
export class PublicMarketingController {
  constructor(private readonly service: AdminGovernanceService) {}

  @Get('promotions/active')
  @ApiOperation({ summary: 'List currently active public coupon promotions' })
  listActivePromotions(): Promise<PromotionDto[]> {
    return this.service.listActivePromotions();
  }

  @Post('promotions/validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate a coupon code against an order amount server-side' })
  validatePromotion(@Body() dto: ValidatePromotionDto): Promise<PromotionValidationDto> {
    return this.service.validatePromotion(dto.code, dto.orderAmount);
  }

  @Get('ads/active')
  @ApiOperation({ summary: 'List active sponsored ad campaigns' })
  listActiveAds(@Query('placement') placement?: string): Promise<AdCampaignDto[]> {
    return this.service.listActiveAds(placement);
  }
}
