import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LedgerModule } from '../ledger/ledger.module';
import { OrdersModule } from '../orders/orders.module';
import { PlatformModule } from '../platform/platform.module';
import { RbacModule } from '../rbac/rbac.module';
import {
  AdminPaymentsController,
  BuyerPaymentsController,
  PaymentWebhooksController,
  PublicPaymentConfigController,
} from './payments.controller';
import { PaymentsService } from './payments.service';
import { WaafipayAdapter } from './waafipay.adapter';

@Module({
  imports: [AuthModule, RbacModule, PlatformModule, OrdersModule, LedgerModule],
  controllers: [
    PublicPaymentConfigController,
    BuyerPaymentsController,
    AdminPaymentsController,
    PaymentWebhooksController,
  ],
  providers: [PaymentsService, WaafipayAdapter],
  exports: [PaymentsService],
})
export class PaymentsModule {}
