import { Injectable } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';

type MemoryEntry<T> = {
  value: T;
  expiresAt: number;
  staleUntil: number;
};

const STALE_FALLBACK_MS = 10 * 60 * 1000;
const TRANSIENT_PRISMA_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'P2024']);

function isTransientDbError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  if (typeof code === 'string' && TRANSIENT_PRISMA_CODES.has(code)) return true;
  const msg = err instanceof Error ? err.message : '';
  return msg.includes('TIMEOUT') || msg.includes("Can't reach database server");
}

/**
 * Two-tier cache (in-process memory + Redis) so repeated reads against the
 * remote Supabase PostgreSQL pooler resolve in <5ms instead of 1-5s.
 */
@Injectable()
export class PublicResponseCache {
  private readonly memory = new Map<string, MemoryEntry<unknown>>();
  private readonly inFlight = new Map<string, Promise<unknown>>();

  constructor(private readonly redis: RedisService) {}

  private isCacheEnabled(): boolean {
    return process.env.NODE_ENV !== 'test' || process.env.ENABLE_TEST_CACHE === 'true';
  }

  private safeRedisSet(key: string, value: unknown, ttlSeconds: number): void {
    try {
      if (typeof this.redis?.setJson !== 'function') return;
      void Promise.resolve(this.redis.setJson(key, value, ttlSeconds)).catch(() => undefined);
    } catch {
      // Ignore Redis errors
    }
  }

  private safeRedisDelete(key: string): void {
    try {
      const client =
        typeof this.redis?.getClient === 'function' ? this.redis.getClient() : undefined;
      if (typeof client?.del !== 'function') return;
      void Promise.resolve(client.del(`dukaamo:${key}`)).catch(() => undefined);
    } catch {
      // Ignore Redis errors
    }
  }

  async getOrSet<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
    if (!this.isCacheEnabled()) {
      return loader();
    }

    const now = Date.now();
    const mem = this.memory.get(key);
    if (mem && mem.expiresAt > now) {
      return mem.value as T;
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      return pending as Promise<T>;
    }

    const task = (async () => {
      try {
        if (typeof this.redis?.getJson === 'function') {
          const redisHit = await Promise.resolve(this.redis.getJson<T>(key)).catch(() => null);
          if (redisHit !== null && redisHit !== undefined) {
            const hitAt = Date.now();
            this.memory.set(key, {
              value: redisHit,
              expiresAt: hitAt + ttlSeconds * 1000,
              staleUntil: hitAt + Math.max(ttlSeconds * 1000, STALE_FALLBACK_MS),
            });
            return redisHit;
          }
        }
      } catch {
        // Ignore Redis errors and fall through to DB loader
      }

      try {
        const fresh = await loader();
        const doneAt = Date.now();
        this.memory.set(key, {
          value: fresh,
          expiresAt: doneAt + ttlSeconds * 1000,
          staleUntil: doneAt + Math.max(ttlSeconds * 1000, STALE_FALLBACK_MS),
        });
        this.safeRedisSet(key, fresh, ttlSeconds);
        return fresh;
      } catch (err) {
        if (mem && mem.staleUntil > Date.now() && isTransientDbError(err)) {
          return mem.value as T;
        }
        throw err;
      }
    })().finally(() => {
      this.inFlight.delete(key);
    });

    this.inFlight.set(key, task);
    return task;
  }

  set<T>(key: string, value: T, ttlSeconds: number): void {
    if (!this.isCacheEnabled()) return;
    const now = Date.now();
    this.memory.set(key, {
      value,
      expiresAt: now + ttlSeconds * 1000,
      staleUntil: now + Math.max(ttlSeconds * 1000, STALE_FALLBACK_MS),
    });
    this.safeRedisSet(key, value, ttlSeconds);
  }

  delete(key: string): void {
    this.memory.delete(key);
    this.safeRedisDelete(key);
  }

  invalidatePrefix(prefix: string): void {
    for (const key of this.memory.keys()) {
      if (key.startsWith(prefix)) {
        this.memory.delete(key);
      }
    }
  }
}
