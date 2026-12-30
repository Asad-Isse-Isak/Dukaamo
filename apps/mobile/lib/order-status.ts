import type { OrderStatus } from '@dukaamo/types';
import type { MessageKey } from '@dukaamo/shared';

/** i18n keys for every order status label (SO/EN). */
export const ORDER_STATUS_KEY: Record<OrderStatus, MessageKey> = {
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

/** Seller-actionable target statuses with their button labels. */
export const SELLER_ACTION_LABEL: Partial<Record<OrderStatus, MessageKey>> = {
  CONFIRMED: 'markConfirmed',
  PROCESSING: 'markProcessing',
  READY_FOR_DELIVERY: 'markReadyForDelivery',
  SHIPPED: 'markShipped',
  DELIVERED: 'markDelivered',
  COMPLETED: 'markCompleted',
};

export const SELLER_TARGETS: OrderStatus[] = [
  'CONFIRMED',
  'PROCESSING',
  'READY_FOR_DELIVERY',
  'SHIPPED',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
];

/** Seller-reachable targets intersect the backend allowed transitions. */
export function sellerTargets(allowedTransitions: OrderStatus[]): OrderStatus[] {
  return allowedTransitions.filter((status) => SELLER_TARGETS.includes(status));
}
