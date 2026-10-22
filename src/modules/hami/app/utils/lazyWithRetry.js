/**
 * React.lazy wrapper that recovers once from stale chunk / dynamic import failures
 * after a new deploy (old hashed files 404).
 *
 * Usage:
 *   const Page = lazyWithRetry(() => import("<path-to-page>"));
 */

import { lazy } from "react";
import { isChunkLoadError } from "./chunkLoadError";
import { recoverFromStaleBundle } from "./staleBundleRecovery";

const CHUNK_RETRY_KEY = "hami_lazy_chunk_retry";

/**
 * @template T
 * @param {() => Promise<{ default: T }>} factory
 * @returns {React.LazyExoticComponent<T>}
 */
export function lazyWithRetry(factory) {
  return lazy(async () => {
    try {
      const mod = await factory();
      try {
        sessionStorage.removeItem(CHUNK_RETRY_KEY);
      } catch {
        // ignore
      }
      return mod;
    } catch (error) {
      if (!isChunkLoadError(error)) throw error;

      let alreadyRetried = false;
      try {
        alreadyRetried = sessionStorage.getItem(CHUNK_RETRY_KEY) === "1";
      } catch {
        // ignore
      }

      if (!alreadyRetried) {
        try {
          sessionStorage.setItem(CHUNK_RETRY_KEY, "1");
        } catch {
          // ignore
        }
        await recoverFromStaleBundle("lazyWithRetry");
      }

      throw error;
    }
  });
}

export { isChunkLoadError };
