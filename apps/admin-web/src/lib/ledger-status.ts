import type {
  EscrowRecordStatus,
  LedgerAccountType,
  LedgerEntryDirection,
  LedgerReferenceType,
} from '@dukaamo/types';
import { translate } from '@dukaamo/shared';

type MessageKey = Parameters<typeof translate>[1];

/** i18n keys for every ledger account type (SO/EN). */
export const LEDGER_ACCOUNT_TYPE_KEY: Record<LedgerAccountType, MessageKey> = {
  CLEARING: 'ledgerAccountTypeClearing',
  ESCROW_LIABILITY: 'ledgerAccountTypeEscrowLiability',
  SELLER_PAYABLE: 'ledgerAccountTypeSellerPayable',
  COMMISSIONS: 'ledgerAccountTypeCommissions',
  FEES: 'ledgerAccountTypeFees',
  REFUNDS: 'ledgerAccountTypeRefunds',
  WITHDRAWALS: 'ledgerAccountTypeWithdrawals',
  ADJUSTMENTS: 'ledgerAccountTypeAdjustments',
};

/** i18n keys for every ledger reference type (SO/EN). */
export const LEDGER_REFERENCE_TYPE_KEY: Record<LedgerReferenceType, MessageKey> = {
  PAYMENT: 'ledgerReferencePayment',
  ESCROW_RELEASE: 'ledgerReferenceEscrowRelease',
  REFUND: 'ledgerReferenceRefund',
  WITHDRAWAL: 'ledgerReferenceWithdrawal',
  ADJUSTMENT: 'ledgerReferenceAdjustment',
};

/** i18n keys for every escrow record status (SO/EN). */
export const ESCROW_RECORD_STATUS_KEY: Record<EscrowRecordStatus, MessageKey> = {
  HELD: 'escrowRecordHeld',
  ELIGIBLE: 'escrowRecordEligible',
  SETTLED: 'escrowRecordSettled',
  REFUNDED: 'escrowRecordRefunded',
  DISPUTED: 'escrowRecordDisputed',
};

/** i18n keys for double-entry line directions (SO/EN). */
export const LEDGER_DIRECTION_KEY: Record<LedgerEntryDirection, MessageKey> = {
  DEBIT: 'ledgerDebitLabel',
  CREDIT: 'ledgerCreditLabel',
};

export function escrowRecordBadgeClass(status: EscrowRecordStatus): string {
  switch (status) {
    case 'SETTLED':
      return 'dk-badge dk-badge-verified';
    case 'ELIGIBLE':
      return 'dk-badge dk-badge-retail';
    case 'DISPUTED':
      return 'dk-badge';
    default:
      return 'dk-badge dk-badge-wholesale';
  }
}
