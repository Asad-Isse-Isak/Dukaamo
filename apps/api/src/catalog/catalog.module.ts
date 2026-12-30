import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PlatformModule } from '../platform/platform.module';
import { RbacModule } from '../rbac/rbac.module';
import {
  AdminCatalogController,
  PublicCatalogController,
  SellerCatalogController,
} from './catalog.controller';
import { CatalogService } from './catalog.service';
import { PricingEngine } from './pricing.engine';
import {
  DefaultSponsoredPlacementProvider,
  SPONSORED_PLACEMENT_PROVIDER,
} from './sponsored-placement.provider';

@Module({
  imports: [AuthModule, RbacModule, PlatformModule],
  controllers: [PublicCatalogController, SellerCatalogController, AdminCatalogController],
  providers: [
    CatalogService,
    PricingEngine,
    DefaultSponsoredPlacementProvider,
    { provide: SPONSORED_PLACEMENT_PROVIDER, useExisting: DefaultSponsoredPlacementProvider },
  ],
  exports: [CatalogService, PricingEngine, SPONSORED_PLACEMENT_PROVIDER],
})
export class CatalogModule {}

