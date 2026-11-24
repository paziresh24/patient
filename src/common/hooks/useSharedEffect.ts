/**
 * A mount effect that runs once per page load however many components ask for it, and keeps running while at least
 * one of them is mounted. When the last one unmounts it stops only if nobody mounted again in the same commit.
 *
 * Why: the lean `/` (docs/performance.md §۳.۳۰) runs the app's router-wide work (route-transition RUM, Elastic route
 * changes, the route fade, `/_next/data` prefetch) from its session island; on the first navigation that island
 * unmounts and the full app mounts its own copy in the same commit. Stopping and starting again there would lose
 * the very transition that is in flight. With one full app mounted for the whole visit (every other page) this is
 * exactly a `useEffect(start, [])`.
 */
import { useEffect } from 'react';

type Entry = { count: number; stop?: () => void };
const entries = new Map<string, Entry>();

export const useSharedEffect = (key: string, start: () => (() => void) | void) => {
  useEffect(() => {
    let entry = entries.get(key);
    if (!entry) {
      entry = { count: 0 };
      entries.set(key, entry);
    }
    if (entry.count++ === 0 && !entry.stop) entry.stop = start() || (() => undefined);
    const current = entry;
    return () => {
      current.count--;
      if (current.count > 0) return;
      // the cleanups of a commit run before its new effects: wait for them before stopping
      queueMicrotask(() => {
        if (current.count > 0 || !current.stop) return;
        const stop = current.stop;
        current.stop = undefined;
        stop();
      });
    };
    // start once per mount, like useEffect(start, [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
};
