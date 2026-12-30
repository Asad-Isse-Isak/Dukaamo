import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PlatformModule } from '../platform/platform.module';
import { RbacModule } from '../rbac/rbac.module';
import {
  AdminGovernanceController,
  PublicMarketingController,
  SellerWithdrawalsController,
} from './admin-governance.controller';
import { AdminGovernanceService } from './admin-governance.service';

@Module({
  imports: [AuthModule, RbacModule, PlatformModule],
  controllers: [AdminGovernanceController, SellerWithdrawalsController, PublicMarketingController],
  providers: [AdminGovernanceService],
})
export class AdminGovernanceModule {}
