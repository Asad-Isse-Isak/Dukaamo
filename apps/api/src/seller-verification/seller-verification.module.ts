import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PlatformModule } from '../platform/platform.module';
import { RbacModule } from '../rbac/rbac.module';
import { AdminSellerVerificationController } from './admin-verification.controller';
import { SellerOnboardingController } from './seller-verification.controller';
import { SellerVerificationService } from './seller-verification.service';

@Module({
  imports: [AuthModule, RbacModule, PlatformModule],
  controllers: [SellerOnboardingController, AdminSellerVerificationController],
  providers: [SellerVerificationService],
  exports: [SellerVerificationService],
})
export class SellerVerificationModule {}
