import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { buildRedisOptions } from '../redis/redis.service';
import { JobsService } from './jobs.service';
import { SYSTEM_TASKS_QUEUE, SystemTasksProcessor } from './system-tasks.processor';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connection: {
          ...buildRedisOptions(configService.get<string>('REDIS_URL', 'redis://localhost:6379')),
          enableOfflineQueue: true,
        },
      }),
    }),
    BullModule.registerQueue({
      name: SYSTEM_TASKS_QUEUE,
    }),
  ],
  providers: [
    JobsService,
    ...(process.env.NODE_ENV === 'test' ? [] : [SystemTasksProcessor]),
  ],
  exports: [JobsService, BullModule],
})
export class JobsModule {}
