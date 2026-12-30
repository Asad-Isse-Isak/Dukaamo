import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

function buildTunedDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (!url.searchParams.has('connection_limit')) {
      url.searchParams.set('connection_limit', '15');
    }
    if (!url.searchParams.has('pool_timeout')) {
      url.searchParams.set('pool_timeout', '25');
    }
    if (!url.searchParams.has('connect_timeout')) {
      url.searchParams.set('connect_timeout', '15');
    }
    return url.toString();
  } catch {
    return raw;
  }
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    const tunedUrl = buildTunedDatabaseUrl();
    super(tunedUrl ? { datasources: { db: { url: tunedUrl } } } : undefined);
  }

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_STARTUP_PING === 'true' || process.env.NODE_ENV === 'test') {
      return;
    }
    try {
      await Promise.race([
        this.$connect(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('PRISMA_STARTUP_CONNECT_TIMEOUT')), 5000),
        ),
      ]);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'UnknownError';
      this.logger.warn(JSON.stringify({ event: 'prisma_startup_connect_failed', reason }));
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect().catch(() => undefined);
  }

  async ping(timeoutMs = 5000): Promise<'up' | 'down'> {
    try {
      await Promise.race([
        this.$queryRaw`SELECT 1`,
        new Promise((_, reject) => setTimeout(() => reject(new Error('DB_PING_TIMEOUT')), timeoutMs)),
      ]);
      return 'up';
    } catch {
      return 'down';
    }
  }
}
