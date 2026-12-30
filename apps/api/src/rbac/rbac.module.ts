import { forwardRef, Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PlatformModule } from '../platform/platform.module';
import { CaslAbilityFactory } from './casl-ability.factory';
import { PoliciesGuard } from './policies.guard';
import { RbacController } from './rbac.controller';
import { RbacService } from './rbac.service';

@Global()
@Module({
  imports: [forwardRef(() => AuthModule), PlatformModule],
  controllers: [RbacController],
  providers: [CaslAbilityFactory, RbacService, PoliciesGuard],
  exports: [CaslAbilityFactory, RbacService, PoliciesGuard],
})
export class RbacModule {}
