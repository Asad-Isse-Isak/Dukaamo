import { Injectable } from '@nestjs/common';
import type { HealthStatus } from '@dukaamo/types';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async getHealth(): Promise<HealthStatus> {
    const [postgres, redis] = await Promise.all([this.prisma.ping(), this.redis.ping()]);
    const allUp = postgres === 'up' && redis === 'up';

    return {
      status: allUp ? 'ok' : 'degraded',
      service: 'dukaamo-api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
      checks: {
        postgres,
        redis,
      },
    };
  }
}
