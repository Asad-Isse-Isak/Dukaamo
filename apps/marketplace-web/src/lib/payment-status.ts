import type { EscrowStatus, PaymentProvider, PaymentStatus } from '@dukaamo/types';
import { translate } from '@dukaamo/shared';

/** i18n keys for every payment status label (SO/EN). */
export const PAYMENT_STATUS_KEY: Record<PaymentStatus, Parameters<typeof translate>[1]> = {
  INITIATED: 'paymentStatusInitiated',
  PENDING: 'paymentStatusPending',
  SUCCEEDED: 'paymentStatusSucceeded',
  FAILED: 'paymentStatusFailed',
  CANCELLED: 'paymentStatusCancelled',
  REFUNDED: 'paymentStatusRefunded',
};

/** i18n keys for every escrow status label (SO/EN). */
export const ESCROW_STATUS_KEY: Record<EscrowStatus, Parameters<typeof translate>[1]> = {
  NOT_HELD: 'escrowNotHeld',
  HELD: 'escrowHeld',
  RELEASED: 'escrowReleased',
  REFUNDED: 'escrowRefunded',
};

/** i18n keys for the payment provider label. */
export const PAYMENT_PROVIDER_KEY: Record<PaymentProvider, Parameters<typeof translate>[1]> = {
  WAAFIPAY: 'paymentProviderWaafipay',
  EVC_PLUS: 'paymentProviderWaafipay',
  ZAAD: 'paymentProviderWaafipay',
  SAHAL: 'paymentProviderWaafipay',
  BANK_TRANSFER: 'paymentProviderWaafipay',
};

export function paymentStatusBadgeClass(status: PaymentStatus): string {
  switch (status) {
    case 'SUCCEEDED':
      return 'dk-badge dk-badge-verified';
    case 'FAILED':
    case 'CANCELLED':
    case 'REFUNDED':
      return 'dk-badge';
    default:
      return 'dk-badge dk-badge-wholesale';
  }
}
