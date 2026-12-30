import type { OrderStatus } from '@dukaamo/types';
import { translate } from '@dukaamo/shared';

/** i18n keys for every order status label (SO/EN). */
export const ORDER_STATUS_KEY: Record<OrderStatus, Parameters<typeof translate>[1]> = {
  PENDING_PAYMENT: 'statusPendingPayment',
  PAYMENT_PROCESSING: 'statusPaymentProcessing',
  PAID: 'statusPaid',
  CONFIRMED: 'statusConfirmed',
  PROCESSING: 'statusProcessing',
  READY_FOR_DELIVERY: 'statusReadyForDelivery',
  SHIPPED: 'statusShipped',
  DELIVERED: 'statusDelivered',
  COMPLETED: 'statusCompleted',
  CANCELLATION_REQUESTED: 'statusCancellationRequested',
  CANCELLED: 'statusCancelled',
  REFUND_PENDING: 'statusRefundPending',
  REFUNDED: 'statusRefunded',
  DISPUTED: 'statusDisputed',
};

export function orderStatusBadgeClass(status: OrderStatus): string {
  switch (status) {
    case 'COMPLETED':
    case 'DELIVERED':
      return 'dk-badge dk-badge-verified';
    case 'CANCELLED':
    case 'REFUNDED':
    case 'DISPUTED':
      return 'dk-badge';
    default:
      return 'dk-badge dk-badge-wholesale';
  }
}
