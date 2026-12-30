import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PlatformModule } from '../platform/platform.module';
import { RbacModule } from '../rbac/rbac.module';
import {
  BuyerQuotationController,
  BuyerRfqController,
  PublicWholesaleController,
  SupplierQuotationController,
  SupplierRfqController,
} from './wholesale.controller';
import { WholesaleService } from './wholesale.service';

@Module({
  imports: [AuthModule, RbacModule, PlatformModule, CatalogModule],
  controllers: [
    PublicWholesaleController,
    BuyerRfqController,
    BuyerQuotationController,
    SupplierRfqController,
    SupplierQuotationController,
  ],
  providers: [WholesaleService],
  exports: [WholesaleService],
})
export class WholesaleModule {}
