import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  EscrowEligibilityDto,
  EscrowRecordDto,
  LedgerAccountDto,
  LedgerEntryDto,
  LedgerTransactionDto,
  LedgerTransactionSummaryDto,
  PaginatedResponse,
} from '@dukaamo/types';
import {
  EscrowRecordStatus,
  LedgerAccountType,
  LedgerEntryDirection,
  LedgerReferenceType,
  Prisma,
  type EscrowRecord,
  type LedgerAccount,
  type LedgerEntry,
  type LedgerTransaction,
} from '@prisma/client';
import { buildPaginationMeta } from '../common/pagination.dto';
import { PlatformService } from '../platform/platform.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  EscrowListQueryDto,
  LedgerTransactionListQueryDto,
} from './dto/ledger.dto';

/** Canonical platform-wide ledger account codes. */
export const LEDGER_ACCOUNT_CODES = {
  CLEARING: 'PLATFORM_CLEARING',
  ESCROW_LIABILITY: 'ESCROW_LIABILITY',
  COMMISSIONS: 'PLATFORM_COMMISSIONS',
  FEES: 'PLATFORM_FEES',
  REFUNDS: 'PLATFORM_REFUNDS',
  WITHDRAWALS: 'PLATFORM_WITHDRAWALS',
  ADJUSTMENTS: 'PLATFORM_ADJUSTMENTS',
} as const;

const SELLER_PAYABLE_PREFIX = 'SELLER_PAYABLE:';

/** Per-seller payable account; one account per business. */
export function sellerPayableAccountCode(businessId: string): string {
  return `${SELLER_PAYABLE_PREFIX}${businessId}`;
}

export type JournalLine = {
  code: string;
  direction: LedgerEntryDirection;
  amount: number;
};

export type PostJournalInput = {
  referenceType: LedgerReferenceType;
  referenceId: string;
  idempotencyKey: string;
  description: string;
  currency: string;
  metadata?: Prisma.InputJsonValue;
  postedByUserId?: string | null;
  lines: JournalLine[];
};

/** Any Prisma client capable of the operations the engine needs (tx or root). */
type LedgerClient = Pick<
  PrismaService,
  'ledgerAccount' | 'ledgerTransaction' | 'ledgerEntry'
>;

export type EscrowRecordInput = {
  paymentId: string;
  orderId: string;
  businessId: string;
  buyerId: string;
  amount: number;
  currency: string;
  postedByUserId?: string | null;
  note?: string | null;
};

@Injectable()
export class LedgerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly platformService: PlatformService,
  ) {}

  private round2(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private accountSpec(code: string): {
    type: LedgerAccountType;
    name: string;
    businessId: string | null;
  } {
    if (code.startsWith(SELLER_PAYABLE_PREFIX)) {
      const businessId = code.slice(SELLER_PAYABLE_PREFIX.length);
      return {
        type: LedgerAccountType.SELLER_PAYABLE,
        name: `Seller payable · ${businessId}`,
        businessId,
      };
    }
    switch (code) {
      case LEDGER_ACCOUNT_CODES.CLEARING:
        return { type: LedgerAccountType.CLEARING, name: 'Platform clearing', businessId: null };
      case LEDGER_ACCOUNT_CODES.ESCROW_LIABILITY:
        return {
          type: LedgerAccountType.ESCROW_LIABILITY,
          name: 'Escrow liability',
          businessId: null,
        };
      case LEDGER_ACCOUNT_CODES.COMMISSIONS:
        return { type: LedgerAccountType.COMMISSIONS, name: 'Platform commissions', businessId: null };
      case LEDGER_ACCOUNT_CODES.FEES:
        return { type: LedgerAccountType.FEES, name: 'Platform fees', businessId: null };
      case LEDGER_ACCOUNT_CODES.REFUNDS:
        return { type: LedgerAccountType.REFUNDS, name: 'Refunds issued', businessId: null };
      case LEDGER_ACCOUNT_CODES.WITHDRAWALS:
        return { type: LedgerAccountType.WITHDRAWALS, name: 'Seller withdrawals', businessId: null };
      case LEDGER_ACCOUNT_CODES.ADJUSTMENTS:
        return { type: LedgerAccountType.ADJUSTMENTS, name: 'Manual adjustments', businessId: null };
      default:
        throw new BadRequestException({
          code: 'LEDGER_ACCOUNT_UNKNOWN',
          message: `Unknown ledger account code ${code}`,
        });
    }
  }

  private async resolveAccount(
    client: LedgerClient,
    code: string,
    currency: string,
  ): Promise<LedgerAccount> {
    const existing = await client.ledgerAccount.findUnique({ where: { code } });
    if (existing) return existing;
    const spec = this.accountSpec(code);
    try {
      return await client.ledgerAccount.create({
        data: {
          code,
          name: spec.name,
          type: spec.type,
          currency,
          businessId: spec.businessId,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const raced = await client.ledgerAccount.findUnique({ where: { code } });
        if (raced) return raced;
      }
      throw error;
    }
  }

  // ───────────────────────────── Journal engine ─────────────────────────────

  /**
   * Post a balanced double-entry journal. Every journal must satisfy
   * Σ debits = Σ credits; the idempotency key makes replays no-ops, and a
   * journal is only ever created (never updated) so history stays immutable.
   */
  async postJournal(
    input: PostJournalInput,
  ): Promise<{ transactionId: string; created: boolean }> {
    const lines = input.lines
      .map((line) => ({ ...line, amount: this.round2(line.amount) }))
      .filter((line) => line.amount > 0);

    if (lines.length < 2) {
      throw new BadRequestException({
        code: 'LEDGER_JOURNAL_TOO_SMALL',
        message: 'A journal requires at least one debit and one credit line',
      });
    }

    const debitTotal = this.round2(
      lines
        .filter((line) => line.direction === LedgerEntryDirection.DEBIT)
        .reduce((sum, line) => sum + line.amount, 0),
    );
    const creditTotal = this.round2(
      lines
        .filter((line) => line.direction === LedgerEntryDirection.CREDIT)
        .reduce((sum, line) => sum + line.amount, 0),
    );
    if (debitTotal !== creditTotal) {
      throw new BadRequestException({
        code: 'LEDGER_UNBALANCED',
        message: `Journal is unbalanced: debits ${debitTotal} ≠ credits ${creditTotal}`,
      });
    }

    const existing = await this.prisma.ledgerTransaction.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) {
      return { transactionId: existing.id, created: false };
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const record = await tx.ledgerTransaction.create({
          data: {
            referenceType: input.referenceType,
            referenceId: input.referenceId,
            idempotencyKey: input.idempotencyKey,
            description: input.description,
            currency: input.currency,
            metadata: input.metadata,
            postedByUserId: input.postedByUserId ?? null,
          },
        });
        for (const line of lines) {
          const account = await this.resolveAccount(tx as LedgerClient, line.code, input.currency);
          await tx.ledgerEntry.create({
            data: {
              transactionId: record.id,
              accountId: account.id,
              direction: line.direction,
              amount: line.amount,
              currency: input.currency,
            },
          });
          const delta =
            line.direction === LedgerEntryDirection.CREDIT ? line.amount : -line.amount;
          await tx.ledgerAccount.update({
            where: { id: account.id },
            data: { balance: this.round2(Number(account.balance) + delta) },
          });
        }
        return { transactionId: record.id, created: true };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const raced = await this.prisma.ledgerTransaction.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (raced) return { transactionId: raced.id, created: false };
      }
      throw error;
    }
  }

  // ───────────────────────────── Escrow accounting ─────────────────────────────

  private async ensureEscrowRecord(input: EscrowRecordInput): Promise<EscrowRecord> {
    const existing = await this.prisma.escrowRecord.findUnique({
      where: { paymentId: input.paymentId },
    });
    if (existing) return existing;
    try {
      return await this.prisma.escrowRecord.create({
        data: {
          paymentId: input.paymentId,
          orderId: input.orderId,
          businessId: input.businessId,
          buyerId: input.buyerId,
          status: EscrowRecordStatus.HELD,
          amount: this.round2(input.amount),
          currency: input.currency,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const raced = await this.prisma.escrowRecord.findUnique({
          where: { paymentId: input.paymentId },
        });
        if (raced) return raced;
      }
      throw error;
    }
  }

  /**
   * Capture: funds leave the buyer and are held as an escrow liability.
   *   DEBIT  Platform clearing (asset ↑)
   *   CREDIT Escrow liability     (liability ↑)
   */
  async recordEscrowHold(input: EscrowRecordInput): Promise<void> {
    await this.ensureEscrowRecord(input);
    await this.postJournal({
      referenceType: LedgerReferenceType.PAYMENT,
      referenceId: input.paymentId,
      idempotencyKey: `journal:escrow_hold:${input.paymentId}`,
      description: input.note?.trim() || 'Escrow hold on captured payment',
      currency: input.currency,
      postedByUserId: input.postedByUserId ?? null,
      lines: [
        {
          code: LEDGER_ACCOUNT_CODES.CLEARING,
          direction: LedgerEntryDirection.DEBIT,
          amount: input.amount,
        },
        {
          code: LEDGER_ACCOUNT_CODES.ESCROW_LIABILITY,
          direction: LedgerEntryDirection.CREDIT,
          amount: input.amount,
        },
      ],
    });
  }

  /**
   * Settlement: the held liability becomes a seller payable.
   *   DEBIT  Escrow liability        (liability ↓)
   *   CREDIT Seller payable          (liability ↑ to the seller)
   */
  async recordEscrowRelease(input: EscrowRecordInput): Promise<void> {
    const record = await this.ensureEscrowRecord(input);
    const amount = this.round2(Number(record.amount));
    await this.postJournal({
      referenceType: LedgerReferenceType.ESCROW_RELEASE,
      referenceId: input.paymentId,
      idempotencyKey: `journal:escrow_release:${input.paymentId}`,
      description: input.note?.trim() || 'Escrow released to seller payable',
      currency: input.currency,
      postedByUserId: input.postedByUserId ?? null,
      lines: [
        {
          code: LEDGER_ACCOUNT_CODES.ESCROW_LIABILITY,
          direction: LedgerEntryDirection.DEBIT,
          amount,
        },
        {
          code: sellerPayableAccountCode(record.businessId),
          direction: LedgerEntryDirection.CREDIT,
          amount,
        },
      ],
    });
    await this.prisma.escrowRecord.update({
      where: { paymentId: input.paymentId },
      data: {
        status: EscrowRecordStatus.SETTLED,
        settledAt: new Date(),
        eligibleAt: record.eligibleAt ?? new Date(),
      },
    });
  }

  /**
   * Refund: compensating entries release value out of escrow (if still held)
   * or back out of the seller payable (if already settled).
   *   DEBIT  Escrow liability | Seller payable
   *   CREDIT Refunds issued
   */
  async recordEscrowRefund(
    input: EscrowRecordInput & { refundAmount: number; totalRefunded: number; fullyRefunded: boolean },
  ): Promise<void> {
    const record = await this.ensureEscrowRecord(input);
    const refundAmount = this.round2(input.refundAmount);
    const sourceCode =
      record.status === EscrowRecordStatus.SETTLED
        ? sellerPayableAccountCode(record.businessId)
        : LEDGER_ACCOUNT_CODES.ESCROW_LIABILITY;

    await this.postJournal({
      referenceType: LedgerReferenceType.REFUND,
      referenceId: input.paymentId,
      idempotencyKey: `journal:escrow_refund:${input.paymentId}:${this.round2(input.totalRefunded)}`,
      description: input.note?.trim() || 'Escrow refund issued',
      currency: input.currency,
      postedByUserId: input.postedByUserId ?? null,
      lines: [
        { code: sourceCode, direction: LedgerEntryDirection.DEBIT, amount: refundAmount },
        {
          code: LEDGER_ACCOUNT_CODES.REFUNDS,
          direction: LedgerEntryDirection.CREDIT,
          amount: refundAmount,
        },
      ],
    });

    await this.prisma.escrowRecord.update({
      where: { paymentId: input.paymentId },
      data: {
        refundedAmount: this.round2(input.totalRefunded),
        ...(input.fullyRefunded
          ? { status: EscrowRecordStatus.REFUNDED, refundedAt: new Date() }
          : {}),
      },
    });
  }

  /**
   * Settlement eligibility is reached once the related order is COMPLETED
   * (delivery confirmed) and the escrow is not under dispute. Called from the
   * order lifecycle; held records are promoted to ELIGIBLE.
   */
  async markEligibleForOrder(orderId: string): Promise<number> {
    const records = await this.prisma.escrowRecord.findMany({
      where: { orderId, status: { in: [EscrowRecordStatus.HELD] } },
    });
    let promoted = 0;
    for (const record of records) {
      await this.prisma.escrowRecord.update({
        where: { id: record.id },
        data: { status: EscrowRecordStatus.ELIGIBLE, eligibleAt: new Date() },
      });
      promoted += 1;
    }
    return promoted;
  }

  /**
   * A release is blocked while the escrow is under dispute (invariant) and is
   * meaningless once the escrow is already closed.
   */
  async assertEscrowReleasable(paymentId: string): Promise<EscrowRecord> {
    const record = await this.prisma.escrowRecord.findUnique({ where: { paymentId } });
    if (!record) {
      throw new NotFoundException({
        code: 'ESCROW_RECORD_NOT_FOUND',
        message: 'No escrow record exists for this payment',
      });
    }
    if (record.status === EscrowRecordStatus.DISPUTED) {
      throw new ConflictException({
        code: 'ESCROW_DISPUTED',
        message: 'Escrow is under dispute; settlement release is blocked',
      });
    }
    if (
      record.status === EscrowRecordStatus.SETTLED ||
      record.status === EscrowRecordStatus.REFUNDED
    ) {
      throw new BadRequestException({
        code: 'ESCROW_ALREADY_CLOSED',
        message: 'Escrow has already been settled or refunded',
      });
    }
    return record;
  }

  /** Flag an escrow hold as disputed, blocking any settlement release. */
  async flagDispute(
    paymentId: string,
    reason: string | undefined,
    actor: { id: string; role: string },
  ): Promise<EscrowRecordDto> {
    const record = await this.prisma.escrowRecord.findUnique({ where: { paymentId } });
    if (!record) {
      throw new NotFoundException({
        code: 'ESCROW_RECORD_NOT_FOUND',
        message: 'No escrow record exists for this payment',
      });
    }
    if (
      record.status === EscrowRecordStatus.SETTLED ||
      record.status === EscrowRecordStatus.REFUNDED
    ) {
      throw new BadRequestException({
        code: 'ESCROW_ALREADY_CLOSED',
        message: 'A settled or refunded escrow cannot be disputed',
      });
    }
    const updated = await this.prisma.escrowRecord.update({
      where: { paymentId },
      data: {
        status: EscrowRecordStatus.DISPUTED,
        disputedAt: new Date(),
        disputeReason: reason?.trim() || null,
      },
    });
    await this.platformService
      .recordAuditLog({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'ESCROW_DISPUTE_FLAGGED',
        resource: 'escrow',
        resourceId: paymentId,
        beforeState: { status: record.status },
        afterState: { status: EscrowRecordStatus.DISPUTED, reason: reason ?? null },
      })
      .catch(() => undefined);
    return this.toEscrowDto(updated);
  }

  async evaluateEligibility(paymentId: string): Promise<EscrowEligibilityDto> {
    const record = await this.prisma.escrowRecord.findUnique({ where: { paymentId } });
    if (!record) {
      throw new NotFoundException({
        code: 'ESCROW_RECORD_NOT_FOUND',
        message: 'No escrow record exists for this payment',
      });
    }
    const order = await this.prisma.order.findUnique({ where: { id: record.orderId } });
    const orderStatus = order?.status ?? 'UNKNOWN';
    const reasons: string[] = [];
    if (!order || orderStatus !== 'COMPLETED') reasons.push('ORDER_NOT_COMPLETED');
    if (record.status === EscrowRecordStatus.DISPUTED) reasons.push('ESCROW_DISPUTED');
    if (
      record.status === EscrowRecordStatus.SETTLED ||
      record.status === EscrowRecordStatus.REFUNDED
    ) {
      reasons.push('ESCROW_ALREADY_CLOSED');
    }
    return {
      paymentId,
      orderId: record.orderId,
      status: record.status as EscrowEligibilityDto['status'],
      orderStatus,
      eligible: reasons.length === 0,
      reasons,
    };
  }

  // ───────────────────────────── Admin read surface ─────────────────────────────

  private toAccountDto(account: LedgerAccount): LedgerAccountDto {
    return {
      id: account.id,
      code: account.code,
      name: account.name,
      type: account.type as LedgerAccountDto['type'],
      currency: account.currency,
      businessId: account.businessId,
      balance: Number(account.balance),
      isActive: account.isActive,
      updatedAt: account.updatedAt.toISOString(),
    };
  }

  private toEscrowDto(record: EscrowRecord): EscrowRecordDto {
    return {
      id: record.id,
      paymentId: record.paymentId,
      orderId: record.orderId,
      businessId: record.businessId,
      buyerId: record.buyerId,
      status: record.status as EscrowRecordDto['status'],
      amount: Number(record.amount),
      refundedAmount: Number(record.refundedAmount),
      currency: record.currency,
      heldAt: record.heldAt.toISOString(),
      eligibleAt: record.eligibleAt ? record.eligibleAt.toISOString() : null,
      settledAt: record.settledAt ? record.settledAt.toISOString() : null,
      refundedAt: record.refundedAt ? record.refundedAt.toISOString() : null,
      disputedAt: record.disputedAt ? record.disputedAt.toISOString() : null,
      disputeReason: record.disputeReason,
    };
  }

  async listAccounts(): Promise<LedgerAccountDto[]> {
    const accounts = await this.prisma.ledgerAccount.findMany({
      orderBy: { code: 'asc' },
    });
    return accounts.map((account) => this.toAccountDto(account));
  }

  private async summarizeTransactions(
    transactions: LedgerTransaction[],
  ): Promise<LedgerTransactionSummaryDto[]> {
    if (transactions.length === 0) return [];
    const ids = transactions.map((tx) => tx.id);
    const entries = await this.prisma.ledgerEntry.findMany({
      where: { transactionId: { in: ids } },
    });
    const byTx = new Map<string, LedgerEntry[]>();
    for (const entry of entries) {
      const list = byTx.get(entry.transactionId) ?? [];
      list.push(entry);
      byTx.set(entry.transactionId, list);
    }
    return transactions.map((tx) => {
      const txEntries = byTx.get(tx.id) ?? [];
      const debitTotal = txEntries
        .filter((entry) => entry.direction === LedgerEntryDirection.DEBIT)
        .reduce((sum, entry) => sum + Number(entry.amount), 0);
      return {
        id: tx.id,
        referenceType: tx.referenceType as LedgerTransactionSummaryDto['referenceType'],
        referenceId: tx.referenceId,
        idempotencyKey: tx.idempotencyKey,
        description: tx.description,
        currency: tx.currency,
        postedByUserId: tx.postedByUserId,
        postedAt: tx.postedAt.toISOString(),
        entryCount: txEntries.length,
        totalAmount: this.round2(debitTotal),
      };
    });
  }

  async listTransactions(
    query: LedgerTransactionListQueryDto,
  ): Promise<PaginatedResponse<LedgerTransactionSummaryDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.LedgerTransactionWhereInput = {
      ...(query.referenceType
        ? { referenceType: query.referenceType as LedgerReferenceType }
        : {}),
      ...(query.referenceId ? { referenceId: query.referenceId } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.ledgerTransaction.findMany({
        where,
        orderBy: { postedAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.ledgerTransaction.count({ where }),
    ]);
    return {
      items: await this.summarizeTransactions(items as LedgerTransaction[]),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getTransaction(transactionId: string): Promise<LedgerTransactionDto> {
    const transaction = await this.prisma.ledgerTransaction.findUnique({
      where: { id: transactionId },
    });
    if (!transaction) {
      throw new NotFoundException({
        code: 'LEDGER_TRANSACTION_NOT_FOUND',
        message: 'Ledger transaction was not found',
      });
    }
    const entries = await this.prisma.ledgerEntry.findMany({
      where: { transactionId },
      orderBy: { createdAt: 'asc' },
    });
    const accountIds = Array.from(new Set(entries.map((entry) => entry.accountId)));
    const accounts =
      accountIds.length > 0
        ? await this.prisma.ledgerAccount.findMany({ where: { id: { in: accountIds } } })
        : [];
    const accountById = new Map(accounts.map((account) => [account.id, account]));
    const entryDtos: LedgerEntryDto[] = entries.map((entry) => {
      const account = accountById.get(entry.accountId);
      return {
        id: entry.id,
        accountId: entry.accountId,
        accountCode: account?.code ?? '',
        accountType: (account?.type ?? 'ADJUSTMENTS') as LedgerEntryDto['accountType'],
        direction: entry.direction as LedgerEntryDto['direction'],
        amount: Number(entry.amount),
        currency: entry.currency,
      };
    });
    const debitTotal = entryDtos
      .filter((entry) => entry.direction === LedgerEntryDirection.DEBIT)
      .reduce((sum, entry) => sum + entry.amount, 0);
    return {
      id: transaction.id,
      referenceType: transaction.referenceType as LedgerTransactionDto['referenceType'],
      referenceId: transaction.referenceId,
      idempotencyKey: transaction.idempotencyKey,
      description: transaction.description,
      currency: transaction.currency,
      postedByUserId: transaction.postedByUserId,
      postedAt: transaction.postedAt.toISOString(),
      entryCount: entryDtos.length,
      totalAmount: this.round2(debitTotal),
      entries: entryDtos,
    };
  }

  async listEscrowRecords(
    query: EscrowListQueryDto,
  ): Promise<PaginatedResponse<EscrowRecordDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.EscrowRecordWhereInput = {
      ...(query.status ? { status: query.status as EscrowRecordStatus } : {}),
      ...(query.businessId ? { businessId: query.businessId } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.escrowRecord.findMany({
        where,
        orderBy: { heldAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.escrowRecord.count({ where }),
    ]);
    return {
      items: (items as EscrowRecord[]).map((record) => this.toEscrowDto(record)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }
}
