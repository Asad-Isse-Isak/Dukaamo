import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PlatformModule } from '../platform/platform.module';
import { RbacModule } from '../rbac/rbac.module';
import {
  AdminBusinessesController,
  PublicBusinessesController,
  SellerBusinessesController,
} from './businesses.controller';
import { BusinessesService } from './businesses.service';

@Module({
  imports: [AuthModule, RbacModule, PlatformModule],
  controllers: [
    PublicBusinessesController,
    SellerBusinessesController,
    AdminBusinessesController,
  ],
  providers: [BusinessesService],
  exports: [BusinessesService],
})
export class BusinessesModule {}
