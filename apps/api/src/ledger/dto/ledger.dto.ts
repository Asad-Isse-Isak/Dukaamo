import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination.dto';

export const LEDGER_ACCOUNT_TYPES = [
  'CLEARING',
  'ESCROW_LIABILITY',
  'SELLER_PAYABLE',
  'COMMISSIONS',
  'FEES',
  'REFUNDS',
  'WITHDRAWALS',
  'ADJUSTMENTS',
] as const;
export type LedgerAccountTypeValue = (typeof LEDGER_ACCOUNT_TYPES)[number];

export const LEDGER_REFERENCE_TYPES = [
  'PAYMENT',
  'ESCROW_RELEASE',
  'REFUND',
  'WITHDRAWAL',
  'ADJUSTMENT',
] as const;
export type LedgerReferenceTypeValue = (typeof LEDGER_REFERENCE_TYPES)[number];

export const ESCROW_RECORD_STATUSES = [
  'HELD',
  'ELIGIBLE',
  'SETTLED',
  'REFUNDED',
  'DISPUTED',
] as const;
export type EscrowRecordStatusValue = (typeof ESCROW_RECORD_STATUSES)[number];

export class LedgerTransactionListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: LEDGER_REFERENCE_TYPES })
  @IsOptional()
  @IsIn(LEDGER_REFERENCE_TYPES)
  referenceType?: LedgerReferenceTypeValue;

  @ApiPropertyOptional({ description: 'Filter to a single reference (e.g. a payment id)' })
  @IsOptional()
  @MaxLength(120)
  referenceId?: string;
}

export class EscrowListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ESCROW_RECORD_STATUSES })
  @IsOptional()
  @IsIn(ESCROW_RECORD_STATUSES)
  status?: EscrowRecordStatusValue;

  @ApiPropertyOptional({ description: 'Filter to a single seller business' })
  @IsOptional()
  @IsUUID()
  businessId?: string;
}

export class FlagEscrowDisputeDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @MaxLength(500)
  reason?: string;
}
