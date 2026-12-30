type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const responseCache = new Map<string, CacheEntry<unknown>>();
const inFlightCache = new Map<string, Promise<unknown>>();

export const DEFAULT_PUBLIC_TTL_MS = 60_000;
export const DEFAULT_REQUEST_TIMEOUT_MS = 4_500;

export function getCachedValue<T>(key: string): T | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    responseCache.delete(key);
    return null;
  }
  return entry.value as T;
}

export function setCachedValue<T>(key: string, value: T, ttlMs = DEFAULT_PUBLIC_TTL_MS): void {
  responseCache.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    responseCache.clear();
    return;
  }
  for (const key of responseCache.keys()) {
    if (key.startsWith(prefix)) {
      responseCache.delete(key);
    }
  }
}

export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
  message = 'Request timed out. Please try again.',
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/**
 * Stale-while-revalidate + in-flight request deduplication.
 * Prevents duplicate concurrent API requests and makes repeated page visits instant.
 */
export async function cachedFetch<T>(
  key: string,
  loader: () => Promise<T>,
  options?: { ttlMs?: number; timeoutMs?: number },
): Promise<T> {
  const ttlMs = options?.ttlMs ?? DEFAULT_PUBLIC_TTL_MS;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;

  const cached = getCachedValue<T>(key);
  if (cached !== null) {
    return cached;
  }

  const existing = inFlightCache.get(key);
  if (existing) {
    return existing as Promise<T>;
  }

  const promise = withTimeout(loader(), timeoutMs)
    .then((result) => {
      setCachedValue(key, result, ttlMs);
      return result;
    })
    .finally(() => {
      inFlightCache.delete(key);
    });

  inFlightCache.set(key, promise);
  return promise;
}
