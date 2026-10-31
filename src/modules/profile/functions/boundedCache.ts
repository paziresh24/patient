/**
 * Per-pod cache for optional SSR data (SEO internal links) whose fetch must never slow or break a page.
 *
 * - `get` waits at most `timeoutMs`; on timeout it resolves null, but the load keeps running in the
 *   background and fills the cache for the next request.
 * - Successful non-empty values live `ttlMs`; failures and empty values live `failTtlMs` so a down or
 *   invalid route is not retried (and waited on) by every request.
 * - Stale-while-revalidate: after `ttlMs`, a good value is still served at once for up to `staleMs`
 *   while one background load refreshes it; a failed or empty refresh keeps the good value.
 * - `emptyIsAnswer`: an empty value the loader RESOLVES is a definite answer («there is nothing»), so it replaces the
 *   stale value at once; only a REJECTED load (network error, timeout, 5xx) keeps serving the stale value.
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
  staleMs = 0,
  maxEntries = 2000,
  emptyIsAnswer = false,
}: {
  ttlMs: number;
  failTtlMs: number;
  staleMs?: number;
  maxEntries?: number;
  emptyIsAnswer?: boolean;
}): BoundedCache<T> => {
  const cache = new Map<string, { freshUntil: number; staleUntil: number; value: T | null }>();
  const inflight = new Map<string, Promise<T | null>>();

  const store = (key: string, value: T | null, failed: boolean) => {
    const now = Date.now();
    const previous = cache.get(key);
    if (isEmptyValue(value) && (failed || !emptyIsAnswer) && previous && !isEmptyValue(previous.value) && previous.staleUntil > now) {
      // failed/empty refresh: keep serving the good value, retry after failTtlMs
      previous.freshUntil = now + failTtlMs;
      return;
    }
    if (cache.size >= maxEntries && !cache.has(key)) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    const freshUntil = now + (isEmptyValue(value) ? failTtlMs : ttlMs);
    cache.set(key, { freshUntil, staleUntil: isEmptyValue(value) ? freshUntil : freshUntil + staleMs, value });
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
      .then(
        value => ({ value: value ?? null, failed: false }),
        () => ({ value: null, failed: true }),
      )
      .then(({ value, failed }) => {
        store(key, value, failed);
        return value;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, settled);
    return settled;
  };

  return {
    async get(key, loader, timeoutMs) {
      const hit = cache.get(key);
      const now = Date.now();
      if (hit && hit.freshUntil > now) return hit.value;
      if (hit && hit.staleUntil > now && !isEmptyValue(hit.value)) {
        void load(key, loader); // refresh in the background, answer now
        return hit.value;
      }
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
