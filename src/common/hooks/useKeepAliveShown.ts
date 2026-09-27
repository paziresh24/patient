import { createContext, useContext, useEffect, useRef } from 'react';

/**
 * "This page was shown again" signal for pages kept alive by KeepAlivePages.
 *
 * A kept page is NOT remounted on Back, so code that runs "on mount" does not run again.
 * Where the old remount behavior is required — analytics events that must fire exactly as
 * before (docs/performance.md §۳.۵) — subscribe here and redo it explicitly.
 *
 * Deliberately a subscription with a stable identity, not React state: a state change at a
 * page root would re-render the whole kept page and cancel the point of keeping it.
 */

export type KeepAliveShownEmitter = {
  subscribe: (listener: () => void) => () => void;
  emit: () => void;
};

export function createKeepAliveShownEmitter(): KeepAliveShownEmitter {
  const listeners = new Set<() => void>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit() {
      listeners.forEach(listener => {
        try {
          listener();
        } catch {
          // one failing listener must not stop the others
        }
      });
    },
  };
}

export const KeepAliveShownContext = createContext<KeepAliveShownEmitter | null>(null);

/**
 * Calls `onShown` every time the surrounding kept page is shown again (Back to the same
 * URL). Never called on the first mount, and a no-op outside a kept page.
 */
export function useKeepAliveShown(onShown: () => void) {
  const emitter = useContext(KeepAliveShownContext);
  const latest = useRef(onShown);
  latest.current = onShown;

  useEffect(() => emitter?.subscribe(() => latest.current()), [emitter]);
}
