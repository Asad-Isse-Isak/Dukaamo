import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EscrowRecordStatus, OrderStatus, type Prisma, UserStatus } from '@prisma/client';
import type {
  AdCampaignDto,
  AdminDisputeItemDto,
  AdminUserSummaryDto,
  AuditLogDto,
  CommissionSettingsDto,
  PaginatedResponse,
  PromotionDto,
  PromotionValidationDto,
  SellerWalletBusinessBalanceDto,
  SellerWalletDto,
  WithdrawalRequestDto,
} from '@dukaamo/types';
import { invalidateUserSessionCache } from '../auth/auth.guard';
import { buildPaginationMeta } from '../common/pagination.dto';
import { PlatformService } from '../platform/platform.service';
import { PrismaService } from '../prisma/prisma.service';
import { invalidateUserAccessCache } from '../rbac/rbac.service';
import type {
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
  WithdrawalDecisionDto,
} from './dto/admin-governance.dto';

export type GovernanceAuditMeta = {
  actorId: string;
  actorRole: string;
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
};

const COMMISSIONS_KEY = 'platform.commissions';
const PROMOTIONS_KEY = 'marketing.promotions';
const ADS_KEY = 'marketing.ad_campaigns';
const WITHDRAWALS_KEY = 'finance.withdrawal_requests';

function maskAccount(raw: string): string {
  const clean = raw.trim();
  if (clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}

@Injectable()
export class AdminGovernanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly platformService: PlatformService,
  ) {}

  private async readSettingArray<T>(key: string): Promise<T[]> {
    const row = await this.prisma.platformSetting.findUnique({ where: { key } });
    return Array.isArray(row?.value) ? (row.value as unknown as T[]) : [];
  }

  private async writeSetting(
    key: string,
    value: unknown,
    description: string,
    actorId: string,
    isPublic = false,
  ): Promise<void> {
    await this.prisma.platformSetting.upsert({
      where: { key },
      create: {
        key,
        value: value as Prisma.InputJsonValue,
        isPublic,
        description,
        updatedBy: actorId,
      },
      update: {
        value: value as Prisma.InputJsonValue,
        updatedBy: actorId,
      },
    });
  }

  private audit(
    meta: GovernanceAuditMeta,
    action: string,
    resource: string,
    resourceId?: string,
    beforeState?: unknown,
    afterState?: unknown,
  ): void {
    void this.platformService
      .recordAuditLog({
        actorId: meta.actorId,
        actorRole: meta.actorRole,
        action,
        resource,
        resourceId,
        beforeState,
        afterState,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      })
      .catch(() => undefined);
  }

  // ───────────────────────────── Users (users.manage) ─────────────────────────────

  async listUsers(query: AdminUsersQueryDto): Promise<PaginatedResponse<AdminUserSummaryDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.UserWhereInput = {
      ...(query.accountType ? { accountType: query.accountType } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search?.trim()
        ? {
            OR: [
              { fullName: { contains: query.search.trim(), mode: 'insensitive' } },
              { email: { contains: query.search.trim(), mode: 'insensitive' } },
              { phone: { contains: query.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: rows.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        accountType: u.accountType,
        status: u.status,
        locale: u.locale === 'so' ? 'so' : 'en',
        mfaEnabled: u.mfaEnabled,
        emailVerified: u.emailVerifiedAt !== null,
        phoneVerified: u.phoneVerifiedAt !== null,
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
        createdAt: u.createdAt.toISOString(),
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async updateUserStatus(
    userId: string,
    dto: AdminUpdateUserStatusDto,
    meta: GovernanceAuditMeta,
  ): Promise<AdminUserSummaryDto> {
    if (userId === meta.actorId && dto.status !== 'ACTIVE') {
      throw new ForbiddenException({
        code: 'CANNOT_SUSPEND_SELF',
        message: 'Administrators cannot suspend or deactivate their own account',
      });
    }

    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User was not found' });
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { status: dto.status as UserStatus },
    });

    if (dto.status === 'SUSPENDED' || dto.status === 'DEACTIVATED') {
      await this.prisma.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: `ADMIN_${dto.status}` },
      });
    }
    invalidateUserSessionCache(userId);
    invalidateUserAccessCache(userId);

    this.audit(
      meta,
      'USER_STATUS_UPDATED',
      'users',
      userId,
      { status: existing.status },
      { status: dto.status, reason: dto.reason ?? null },
    );

    return {
      id: updated.id,
      fullName: updated.fullName,
      email: updated.email,
      phone: updated.phone,
      accountType: updated.accountType,
      status: updated.status,
      locale: updated.locale === 'so' ? 'so' : 'en',
      mfaEnabled: updated.mfaEnabled,
      emailVerified: updated.emailVerifiedAt !== null,
      phoneVerified: updated.phoneVerifiedAt !== null,
      lastLoginAt: updated.lastLoginAt?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  // ───────────────────────── Audit Logs (audit_logs.read) ─────────────────────────

  async listAuditLogs(query: AdminAuditLogsQueryDto): Promise<PaginatedResponse<AuditLogDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.AuditLogWhereInput = {
      ...(query.action?.trim()
        ? { action: { contains: query.action.trim(), mode: 'insensitive' } }
        : {}),
      ...(query.resource?.trim()
        ? { resource: { contains: query.resource.trim(), mode: 'insensitive' } }
        : {}),
      ...(query.actorId?.trim() ? { actorId: query.actorId.trim() } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        actorId: row.actorId,
        actorRole: row.actorRole,
        action: row.action,
        resource: row.resource,
        resourceId: row.resourceId,
        beforeState: row.beforeState,
        afterState: row.afterState,
        ipAddress: row.ipAddress,
        correlationId: row.correlationId,
        createdAt: row.createdAt.toISOString(),
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  // ────────────────────── Commissions (commissions.manage) ──────────────────────

  async getCommissions(): Promise<CommissionSettingsDto> {
    const row = await this.prisma.platformSetting.findUnique({ where: { key: COMMISSIONS_KEY } });
    const value =
      row?.value && typeof row.value === 'object'
        ? (row.value as Partial<CommissionSettingsDto>)
        : {};
    return {
      defaultRatePercent: typeof value.defaultRatePercent === 'number' ? value.defaultRatePercent : 5,
      minPayoutAmount: typeof value.minPayoutAmount === 'number' ? value.minPayoutAmount : 10,
      currency: 'USD',
      rules: Array.isArray(value.rules) ? value.rules : [],
      updatedAt: row?.updatedAt?.toISOString() ?? null,
      updatedBy: row?.updatedBy ?? null,
    };
  }

  async updateCommissions(
    dto: UpdateCommissionSettingsDto,
    meta: GovernanceAuditMeta,
  ): Promise<CommissionSettingsDto> {
    const before = await this.getCommissions();
    const next = {
      defaultRatePercent: dto.defaultRatePercent,
      minPayoutAmount: dto.minPayoutAmount ?? before.minPayoutAmount,
      currency: 'USD',
      rules: dto.rules ?? before.rules,
    };
    await this.writeSetting(
      COMMISSIONS_KEY,
      next,
      'Platform commission rates and seller payout thresholds',
      meta.actorId,
    );
    this.audit(meta, 'COMMISSIONS_UPDATED', 'commissions', COMMISSIONS_KEY, before, next);
    return this.getCommissions();
  }

  // ─────────────────────── Promotions (promotions.manage) ───────────────────────

  async listPromotions(): Promise<PromotionDto[]> {
    return this.readSettingArray<PromotionDto>(PROMOTIONS_KEY);
  }

  async createPromotion(dto: CreatePromotionDto, meta: GovernanceAuditMeta): Promise<PromotionDto> {
    const list = await this.listPromotions();
    const normalizedCode = dto.code.trim().toUpperCase();
    if (list.some((p) => p.code.toUpperCase() === normalizedCode)) {
      throw new ConflictException({
        code: 'PROMOTION_CODE_EXISTS',
        message: `Promotion code ${normalizedCode} already exists`,
      });
    }
    const item: PromotionDto = {
      id: randomUUID(),
      code: normalizedCode,
      title: dto.title.trim(),
      discountType: dto.discountType,
      discountValue: dto.discountValue,
      minOrderAmount: dto.minOrderAmount ?? 0,
      maxUses: dto.maxUses ?? null,
      usedCount: 0,
      active: dto.active ?? true,
      expiresAt: dto.expiresAt ?? null,
      createdAt: new Date().toISOString(),
    };
    await this.writeSetting(
      PROMOTIONS_KEY,
      [item, ...list],
      'Platform promotional codes and coupons',
      meta.actorId,
    );
    this.audit(meta, 'PROMOTION_CREATED', 'promotions', item.id, undefined, item);
    return item;
  }

  async updatePromotion(
    id: string,
    dto: UpdatePromotionDto,
    meta: GovernanceAuditMeta,
  ): Promise<PromotionDto> {
    const list = await this.listPromotions();
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) {
      throw new NotFoundException({ code: 'PROMOTION_NOT_FOUND', message: 'Promotion not found' });
    }
    const before = list[idx];
    const updated: PromotionDto = {
      ...before,
      ...(dto.code !== undefined ? { code: dto.code.trim().toUpperCase() } : {}),
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.discountType !== undefined ? { discountType: dto.discountType } : {}),
      ...(dto.discountValue !== undefined ? { discountValue: dto.discountValue } : {}),
      ...(dto.minOrderAmount !== undefined ? { minOrderAmount: dto.minOrderAmount } : {}),
      ...(dto.maxUses !== undefined ? { maxUses: dto.maxUses } : {}),
      ...(dto.active !== undefined ? { active: dto.active } : {}),
      ...(dto.expiresAt !== undefined ? { expiresAt: dto.expiresAt } : {}),
    };
    list[idx] = updated;
    await this.writeSetting(PROMOTIONS_KEY, list, 'Platform promotional codes and coupons', meta.actorId);
    this.audit(meta, 'PROMOTION_UPDATED', 'promotions', id, before, updated);
    return updated;
  }

  async deletePromotion(id: string, meta: GovernanceAuditMeta): Promise<{ deleted: true }> {
    const list = await this.listPromotions();
    const existing = list.find((p) => p.id === id);
    if (!existing) {
      throw new NotFoundException({ code: 'PROMOTION_NOT_FOUND', message: 'Promotion not found' });
    }
    await this.writeSetting(
      PROMOTIONS_KEY,
      list.filter((p) => p.id !== id),
      'Platform promotional codes and coupons',
      meta.actorId,
    );
    this.audit(meta, 'PROMOTION_DELETED', 'promotions', id, existing, undefined);
    return { deleted: true };
  }

  // ────────────────────────── Ad Campaigns (ads.manage) ──────────────────────────

  async listAds(): Promise<AdCampaignDto[]> {
    return this.readSettingArray<AdCampaignDto>(ADS_KEY);
  }

  async createAd(dto: CreateAdCampaignDto, meta: GovernanceAuditMeta): Promise<AdCampaignDto> {
    const list = await this.listAds();
    const item: AdCampaignDto = {
      id: randomUUID(),
      title: dto.title.trim(),
      placement: dto.placement,
      targetUrl: dto.targetUrl.trim(),
      imageUrl: dto.imageUrl?.trim() || null,
      businessId: dto.businessId?.trim() || null,
      status: dto.status ?? 'DRAFT',
      budgetUsd: dto.budgetUsd ?? 0,
      startsAt: dto.startsAt ?? null,
      endsAt: dto.endsAt ?? null,
      createdAt: new Date().toISOString(),
    };
    await this.writeSetting(ADS_KEY, [item, ...list], 'Marketplace advertising campaigns', meta.actorId);
    this.audit(meta, 'AD_CAMPAIGN_CREATED', 'ads', item.id, undefined, item);
    return item;
  }

  async updateAd(id: string, dto: UpdateAdCampaignDto, meta: GovernanceAuditMeta): Promise<AdCampaignDto> {
    const list = await this.listAds();
    const idx = list.findIndex((a) => a.id === id);
    if (idx === -1) {
      throw new NotFoundException({ code: 'AD_NOT_FOUND', message: 'Ad campaign not found' });
    }
    const before = list[idx];
    const updated: AdCampaignDto = {
      ...before,
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.placement !== undefined ? { placement: dto.placement } : {}),
      ...(dto.targetUrl !== undefined ? { targetUrl: dto.targetUrl.trim() } : {}),
      ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl?.trim() || null } : {}),
      ...(dto.businessId !== undefined ? { businessId: dto.businessId?.trim() || null } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.budgetUsd !== undefined ? { budgetUsd: dto.budgetUsd } : {}),
      ...(dto.startsAt !== undefined ? { startsAt: dto.startsAt } : {}),
      ...(dto.endsAt !== undefined ? { endsAt: dto.endsAt } : {}),
    };
    list[idx] = updated;
    await this.writeSetting(ADS_KEY, list, 'Marketplace advertising campaigns', meta.actorId);
    this.audit(meta, 'AD_CAMPAIGN_UPDATED', 'ads', id, before, updated);
    return updated;
  }

  async deleteAd(id: string, meta: GovernanceAuditMeta): Promise<{ deleted: true }> {
    const list = await this.listAds();
    const existing = list.find((a) => a.id === id);
    if (!existing) {
      throw new NotFoundException({ code: 'AD_NOT_FOUND', message: 'Ad campaign not found' });
    }
    await this.writeSetting(
      ADS_KEY,
      list.filter((a) => a.id !== id),
      'Marketplace advertising campaigns',
      meta.actorId,
    );
    this.audit(meta, 'AD_CAMPAIGN_DELETED', 'ads', id, existing, undefined);
    return { deleted: true };
  }

  // ──────────────────────── Disputes (disputes.resolve) ────────────────────────

  async listDisputes(): Promise<AdminDisputeItemDto[]> {
    const [escrows, orders] = await Promise.all([
      this.prisma.escrowRecord.findMany({
        where: { status: EscrowRecordStatus.DISPUTED },
        orderBy: { disputedAt: 'desc' },
        take: 100,
      }),
      this.prisma.order.findMany({
        where: { status: OrderStatus.DISPUTED },
        orderBy: { updatedAt: 'desc' },
        take: 100,
      }),
    ]);

    const items: AdminDisputeItemDto[] = escrows.map((e) => ({
      id: e.id,
      source: 'ESCROW',
      paymentId: e.paymentId,
      orderId: e.orderId,
      businessId: e.businessId,
      buyerId: e.buyerId,
      amount: Number(e.amount),
      currency: e.currency,
      status: e.status,
      reason: e.disputeReason,
      disputedAt: (e.disputedAt ?? e.updatedAt).toISOString(),
    }));

    const coveredOrderIds = new Set(escrows.map((e) => e.orderId));
    for (const o of orders) {
      if (coveredOrderIds.has(o.id)) continue;
      items.push({
        id: o.id,
        source: 'ORDER',
        paymentId: null,
        orderId: o.id,
        businessId: o.businessId,
        buyerId: o.buyerId,
        amount: Number(o.totalAmount),
        currency: o.currency,
        status: o.status,
        reason: o.note,
        disputedAt: o.updatedAt.toISOString(),
      });
    }

    return items;
  }

  async resolveDispute(
    paymentId: string,
    dto: ResolveDisputeDto,
    meta: GovernanceAuditMeta,
  ): Promise<{ resolved: true; paymentId: string; resolution: string }> {
    const escrow = await this.prisma.escrowRecord.findUnique({ where: { paymentId } });
    if (!escrow) {
      throw new NotFoundException({ code: 'DISPUTE_NOT_FOUND', message: 'Disputed escrow not found' });
    }
    if (escrow.status !== EscrowRecordStatus.DISPUTED) {
      throw new BadRequestException({
        code: 'ESCROW_NOT_DISPUTED',
        message: `Escrow record is currently ${escrow.status}`,
      });
    }

    const nextStatus =
      dto.resolution === 'REFUND_BUYER'
        ? EscrowRecordStatus.REFUNDED
        : dto.resolution === 'RELEASE_HOLD'
          ? EscrowRecordStatus.ELIGIBLE
          : EscrowRecordStatus.HELD;

    await this.prisma.escrowRecord.update({
      where: { id: escrow.id },
      data: {
        status: nextStatus,
        disputeReason: `RESOLVED (${dto.resolution}): ${dto.note.trim()}`,
      },
    });

    this.audit(
      meta,
      'DISPUTE_RESOLVED',
      'disputes',
      escrow.id,
      { status: escrow.status, reason: escrow.disputeReason },
      { status: nextStatus, resolution: dto.resolution, note: dto.note.trim() },
    );

    return { resolved: true, paymentId, resolution: dto.resolution };
  }

  // ───────────────────── Withdrawals (withdrawals.approve) ─────────────────────

  async listWithdrawals(): Promise<WithdrawalRequestDto[]> {
    return this.readSettingArray<WithdrawalRequestDto>(WITHDRAWALS_KEY);
  }

  async requestWithdrawal(
    userId: string,
    scopedBusinessIds: string[],
    dto: RequestWithdrawalDto,
  ): Promise<WithdrawalRequestDto> {
    if (!scopedBusinessIds.includes(dto.businessId)) {
      throw new ForbiddenException({
        code: 'BUSINESS_ACCESS_DENIED',
        message: 'You do not have access to request payouts for this business',
      });
    }
    const business = await this.prisma.business.findUnique({
      where: { id: dto.businessId },
      select: { id: true, displayName: true },
    });
    if (!business) {
      throw new NotFoundException({ code: 'BUSINESS_NOT_FOUND', message: 'Business not found' });
    }
    const list = await this.listWithdrawals();
    const item: WithdrawalRequestDto = {
      id: randomUUID(),
      businessId: business.id,
      businessName: business.displayName,
      requesterId: userId,
      amount: dto.amount,
      currency: 'USD',
      payoutChannel: dto.payoutChannel,
      payoutAccountMasked: maskAccount(dto.payoutAccount),
      status: 'PENDING',
      note: dto.note?.trim() || null,
      decisionNote: null,
      decidedBy: null,
      decidedAt: null,
      createdAt: new Date().toISOString(),
    };
    await this.writeSetting(
      WITHDRAWALS_KEY,
      [item, ...list],
      'Seller withdrawal requests awaiting admin approval',
      userId,
    );
    return item;
  }

  async decideWithdrawal(
    id: string,
    dto: WithdrawalDecisionDto,
    meta: GovernanceAuditMeta,
  ): Promise<WithdrawalRequestDto> {
    const list = await this.listWithdrawals();
    const idx = list.findIndex((w) => w.id === id);
    if (idx === -1) {
      throw new NotFoundException({
        code: 'WITHDRAWAL_NOT_FOUND',
        message: 'Withdrawal request not found',
      });
    }
    const before = list[idx];
    if (before.requesterId === meta.actorId) {
      throw new ForbiddenException({
        code: 'SELF_APPROVAL_FORBIDDEN',
        message: 'You cannot approve or reject your own withdrawal request',
      });
    }
    if (before.status !== 'PENDING') {
      throw new BadRequestException({
        code: 'WITHDRAWAL_ALREADY_DECIDED',
        message: `Withdrawal request is already ${before.status}`,
      });
    }

    const updated: WithdrawalRequestDto = {
      ...before,
      status: dto.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
      decisionNote: dto.note?.trim() || null,
      decidedBy: meta.actorId,
      decidedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    await this.writeSetting(
      WITHDRAWALS_KEY,
      list,
      'Seller withdrawal requests awaiting admin approval',
      meta.actorId,
    );
    this.audit(
      meta,
      `WITHDRAWAL_${dto.decision}`,
      'withdrawals',
      id,
      { status: before.status },
      { status: updated.status, decisionNote: updated.decisionNote },
    );
    return updated;
  }

  // ──────────── Seller Wallet & Withdrawals + Public Promos/Ads ────────────

  async listSellerWithdrawals(scopedBusinessIds: string[]): Promise<WithdrawalRequestDto[]> {
    if (scopedBusinessIds.length === 0) return [];
    const allowed = new Set(scopedBusinessIds);
    const all = await this.listWithdrawals();
    return all.filter((w) => allowed.has(w.businessId));
  }

  async getSellerWallet(scopedBusinessIds: string[]): Promise<SellerWalletDto> {
    const commissions = await this.getCommissions();
    if (scopedBusinessIds.length === 0) {
      return {
        currency: 'USD',
        totalAvailable: 0,
        totalHeldEscrow: 0,
        totalEligibleEscrow: 0,
        totalSettled: 0,
        totalPendingWithdrawals: 0,
        minPayoutAmount: commissions.minPayoutAmount,
        businesses: [],
      };
    }

    const [businesses, ledgerAccounts, escrows, withdrawals] = await Promise.all([
      this.prisma.business.findMany({
        where: { id: { in: scopedBusinessIds } },
        select: { id: true, displayName: true },
      }),
      this.prisma.ledgerAccount.findMany({
        where: { businessId: { in: scopedBusinessIds } },
        select: { businessId: true, balance: true, type: true },
      }),
      this.prisma.escrowRecord.findMany({
        where: { businessId: { in: scopedBusinessIds } },
        select: { businessId: true, status: true, amount: true, refundedAmount: true },
      }),
      this.listSellerWithdrawals(scopedBusinessIds),
    ]);

    const perBiz: SellerWalletBusinessBalanceDto[] = businesses.map((biz) => {
      const payable = ledgerAccounts
        .filter((a) => a.businessId === biz.id && a.type === 'SELLER_PAYABLE')
        .reduce((sum, a) => sum + Number(a.balance), 0);
      const bizEscrows = escrows.filter((e) => e.businessId === biz.id);
      const held = bizEscrows
        .filter((e) => e.status === EscrowRecordStatus.HELD)
        .reduce((sum, e) => sum + Math.max(0, Number(e.amount) - Number(e.refundedAmount)), 0);
      const eligible = bizEscrows
        .filter((e) => e.status === EscrowRecordStatus.ELIGIBLE)
        .reduce((sum, e) => sum + Math.max(0, Number(e.amount) - Number(e.refundedAmount)), 0);
      const settled = bizEscrows
        .filter((e) => e.status === EscrowRecordStatus.SETTLED)
        .reduce((sum, e) => sum + Math.max(0, Number(e.amount) - Number(e.refundedAmount)), 0);
      const pendingWd = withdrawals
        .filter((w) => w.businessId === biz.id && w.status === 'PENDING')
        .reduce((sum, w) => sum + w.amount, 0);
      const available = Math.max(0, Math.round((payable + eligible - pendingWd) * 100) / 100);

      return {
        businessId: biz.id,
        businessName: biz.displayName,
        availableBalance: available,
        heldEscrowAmount: Math.round(held * 100) / 100,
        eligibleEscrowAmount: Math.round(eligible * 100) / 100,
        settledEscrowAmount: Math.round(settled * 100) / 100,
        pendingWithdrawalAmount: Math.round(pendingWd * 100) / 100,
        currency: 'USD',
      };
    });

    const round = (n: number) => Math.round(n * 100) / 100;
    return {
      currency: 'USD',
      totalAvailable: round(perBiz.reduce((s, b) => s + b.availableBalance, 0)),
      totalHeldEscrow: round(perBiz.reduce((s, b) => s + b.heldEscrowAmount, 0)),
      totalEligibleEscrow: round(perBiz.reduce((s, b) => s + b.eligibleEscrowAmount, 0)),
      totalSettled: round(perBiz.reduce((s, b) => s + b.settledEscrowAmount, 0)),
      totalPendingWithdrawals: round(perBiz.reduce((s, b) => s + b.pendingWithdrawalAmount, 0)),
      minPayoutAmount: commissions.minPayoutAmount,
      businesses: perBiz,
    };
  }

  async listActivePromotions(): Promise<PromotionDto[]> {
    const now = Date.now();
    const list = await this.listPromotions();
    return list.filter(
      (p) =>
        p.active &&
        (!p.expiresAt || new Date(p.expiresAt).getTime() > now) &&
        (p.maxUses === null || p.usedCount < p.maxUses),
    );
  }

  async validatePromotion(code: string, orderAmount: number): Promise<PromotionValidationDto> {
    const normalized = code.trim().toUpperCase();
    const active = await this.listActivePromotions();
    const promo = active.find((p) => p.code.toUpperCase() === normalized);
    if (!promo) {
      return {
        valid: false,
        code: normalized,
        discountAmount: 0,
        finalAmount: orderAmount,
        reason: 'Coupon code is invalid or expired',
      };
    }
    if (orderAmount < promo.minOrderAmount) {
      return {
        valid: false,
        code: promo.code,
        discountAmount: 0,
        finalAmount: orderAmount,
        reason: `Minimum order of $${promo.minOrderAmount.toFixed(2)} required`,
      };
    }
    const rawDiscount =
      promo.discountType === 'PERCENT'
        ? (orderAmount * promo.discountValue) / 100
        : promo.discountValue;
    const discountAmount = Math.min(orderAmount, Math.round(rawDiscount * 100) / 100);
    return {
      valid: true,
      code: promo.code,
      title: promo.title,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      discountAmount,
      finalAmount: Math.max(0, Math.round((orderAmount - discountAmount) * 100) / 100),
    };
  }

  async listActiveAds(placement?: string): Promise<AdCampaignDto[]> {
    const now = Date.now();
    const list = await this.listAds();
    return list.filter((ad) => {
      if (ad.status !== 'ACTIVE') return false;
      if (placement && ad.placement !== placement) return false;
      if (ad.startsAt && new Date(ad.startsAt).getTime() > now) return false;
      if (ad.endsAt && new Date(ad.endsAt).getTime() < now) return false;
      return true;
    });
  }
}
