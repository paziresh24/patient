/**
 * Per-pod cache for optional SSR data (SEO internal links) whose fetch must never slow or break a page.
 *
 * - `get` waits at most `timeoutMs`; on timeout it resolves null, but the load keeps running in the
 *   background and fills the cache for the next request.
 * - Successful non-empty values live `ttlMs`; failures and empty values live `failTtlMs` so a down or
 *   invalid route is not retried (and waited on) by every request.
 * - Concurrent requests for the same key share one in-flight load.
 */
export type BoundedCache<T> = {
  get: (key: string, loader: () => Promise<T | null>, timeoutMs: number) => Promise<T | null>;
  clear: () => void;
};

const isEmptyValue = (value: unknown) => value == null || (Array.isArray(value) && value.length === 0);

export const createBoundedCache = <T>({
  ttlMs,
  failTtlMs,
  maxEntries = 2000,
}: {
  ttlMs: number;
  failTtlMs: number;
  maxEntries?: number;
}): BoundedCache<T> => {
  const cache = new Map<string, { expiresAt: number; value: T | null }>();
  const inflight = new Map<string, Promise<T | null>>();

  const store = (key: string, value: T | null) => {
    if (cache.size >= maxEntries && !cache.has(key)) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, { expiresAt: Date.now() + (isEmptyValue(value) ? failTtlMs : ttlMs), value });
  };

  const load = (key: string, loader: () => Promise<T | null>) => {
    const running = inflight.get(key);
    if (running) return running;
    let promise: Promise<T | null>;
    try {
      promise = Promise.resolve(loader());
    } catch {
      promise = Promise.resolve(null);
    }
    const settled = promise
      .catch(() => null)
      .then(value => {
        store(key, value ?? null);
        return value ?? null;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, settled);
    return settled;
  };

  return {
    async get(key, loader, timeoutMs) {
      const hit = cache.get(key);
      if (hit && hit.expiresAt > Date.now()) return hit.value;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<null>(resolve => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      });
      try {
        return await Promise.race([load(key, loader), timeout]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
    clear() {
      cache.clear();
      inflight.clear();
    },
  };
};
