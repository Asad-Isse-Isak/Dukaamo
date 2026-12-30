import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis, { type RedisOptions } from 'ioredis';

export function buildRedisOptions(redisUrl: string): RedisOptions {
  const parsed = new URL(redisUrl);
  const useTls = parsed.protocol === 'rediss:';
  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 6379,
    username: parsed.username || undefined,
    password: parsed.password || undefined,
    db: parsed.pathname && parsed.pathname.length > 1 ? Number(parsed.pathname.slice(1)) || 0 : 0,
    tls: useTls ? {} : undefined,
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: null,
    retryStrategy: (times) => Math.min(times * 500, 5000),
  };
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;
  private readonly keyPrefix = 'dukaamo:';

  constructor(private readonly configService: ConfigService) {
    const redisUrl = this.configService.get<string>('REDIS_URL', 'redis://localhost:6379');
    this.client = new Redis(buildRedisOptions(redisUrl));
    this.client.on('error', (err) => {
      if (process.env.NODE_ENV !== 'test') {
        this.logger.warn(JSON.stringify({ event: 'redis_client_error', code: err.message }));
      }
    });
  }

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_STARTUP_PING === 'true' || process.env.NODE_ENV === 'test') {
      return;
    }
    if (this.client.status === 'wait') {
      void this.client.connect().catch(() => undefined);
    }
  }

  getClient(): Redis {
    return this.client;
  }

  async ping(timeoutMs = 1500): Promise<'up' | 'down'> {
    if (process.env.SKIP_STARTUP_PING === 'true') {
      return 'down';
    }
    try {
      if (this.client.status === 'wait') {
        await Promise.race([
          this.client.connect(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('REDIS_CONNECT_TIMEOUT')), timeoutMs)),
        ]);
      } else if (this.client.status !== 'ready') {
        return 'down';
      }
      const res = await Promise.race([
        this.client.ping(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('REDIS_PING_TIMEOUT')), timeoutMs)),
      ]);
      return res === 'PONG' ? 'up' : 'down';
    } catch {
      return 'down';
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
    const serialized = JSON.stringify(value);
    const fullKey = `${this.keyPrefix}${key}`;
    if (ttlSeconds && ttlSeconds > 0) {
      await this.client.set(fullKey, serialized, 'EX', ttlSeconds);
    } else {
      await this.client.set(fullKey, serialized);
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(`${this.keyPrefix}${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  }

  async onModuleDestroy(): Promise<void> {
    try {
      if (this.client.status !== 'end') {
        await this.client.quit();
      }
    } catch {
      this.client.disconnect();
    }
  }
}
