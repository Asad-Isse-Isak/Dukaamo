import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { LedgerModule } from '../ledger/ledger.module';
import { PlatformModule } from '../platform/platform.module';
import { RbacModule } from '../rbac/rbac.module';
import {
  AdminOrdersController,
  BuyerOrdersController,
  SellerOrdersController,
} from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [AuthModule, RbacModule, PlatformModule, CatalogModule, LedgerModule],
  controllers: [BuyerOrdersController, SellerOrdersController, AdminOrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
