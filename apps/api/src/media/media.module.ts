import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RbacModule } from '../rbac/rbac.module';
import { MEDIA_CLEANUP_QUEUE, MediaCleanupProcessor } from './media-cleanup.processor';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';

@Module({
  imports: [
    AuthModule,
    RbacModule,
    BullModule.registerQueue({
      name: MEDIA_CLEANUP_QUEUE,
    }),
  ],
  controllers: [MediaController],
  providers: [
    MediaService,
    ...(process.env.NODE_ENV === 'test' ? [] : [MediaCleanupProcessor]),
  ],
  exports: [MediaService],
})
export class MediaModule {}
