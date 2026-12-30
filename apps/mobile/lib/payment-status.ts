import type { EscrowStatus, PaymentStatus } from '@dukaamo/types';
import type { MessageKey } from '@dukaamo/shared';

/** i18n keys for every payment status label (SO/EN). */
export const PAYMENT_STATUS_KEY: Record<PaymentStatus, MessageKey> = {
  INITIATED: 'paymentStatusInitiated',
  PENDING: 'paymentStatusPending',
  SUCCEEDED: 'paymentStatusSucceeded',
  FAILED: 'paymentStatusFailed',
  CANCELLED: 'paymentStatusCancelled',
  REFUNDED: 'paymentStatusRefunded',
};

/** i18n keys for every escrow status label (SO/EN). */
export const ESCROW_STATUS_KEY: Record<EscrowStatus, MessageKey> = {
  NOT_HELD: 'escrowNotHeld',
  HELD: 'escrowHeld',
  RELEASED: 'escrowReleased',
  REFUNDED: 'escrowRefunded',
};
