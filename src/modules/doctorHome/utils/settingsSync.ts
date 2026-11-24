import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { create } from 'zustand';
import { syncLog } from './syncLog';
import { SETTINGS_SYNC_STORAGE_KEY } from './settingsSyncPending';

/**
 * One queue for every change made on the profile/settings screens.
 *
 *  - The screen changes at once: `change()` writes the new value into the query cache before anything is sent.
 *  - The server is told one change at a time, in the order they were made, whichever screen they came from.
 *  - The queue lives in localStorage and runs from the app root (SettingsSyncRunner), so it goes on when the doctor
 *    leaves the screen, goes to another page, refreshes or closes the tab (it resumes the next time the app loads).
 *  - After a refresh the changes still waiting are drawn over the freshly read data again, so nothing jumps back,
 *    and `SettingsSyncStatus` says that they are still being applied.
 *  - A failure (weak connection, busy server) is retried with growing pauses; only when it keeps failing is the
 *    change dropped and the screen shown with what the server has.
 */
export type SyncOp = { id: string; type: string; payload: unknown; attempts: number };

type Target = { key: QueryKey; apply: (data: any) => any };
type Handler<P> = {
  /** The request that makes the change real. */
  run: (payload: P) => Promise<unknown>;
  /** The cached screen data this change touches and how it looks after the change. */
  targets: (payload: P) => Target[];
};

const STORAGE_KEY = SETTINGS_SYNC_STORAGE_KEY;
const RETRY_AFTER_MS = [2_000, 5_000, 10_000, 20_000, 30_000, 60_000];
const handlers = new Map<string, Handler<any>>();
let client: QueryClient | null = null;

type State = { ops: SyncOp[]; retrying: boolean; /** changes of the appointment-SMS queue, which has its own list */ extra: number };
export const useSettingsSyncStore = create<State>(() => ({ ops: [], retrying: false, extra: 0 }));
export const setExtraPending = (extra: number) => useSettingsSyncStore.setState({ extra });

const read = (): SyncOp[] => {
  if (typeof window === 'undefined') return [];
  try {
    const list = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
const persist = (ops: SyncOp[]) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ops));
  } catch {
    // private mode / quota
  }
};
const setOps = (ops: SyncOp[]) => {
  persist(ops);
  useSettingsSyncStore.setState({ ops });
};
if (typeof window !== 'undefined') useSettingsSyncStore.setState({ ops: read() });

/** The server understood and said no (400–499): trying again changes nothing. A busy server, a timeout, 408 and 429 are worth another try. */
const isRefusal = (error: unknown) => {
  const status = (error as { response?: { status?: number } })?.response?.status ?? 0;
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
};

const same = (a: QueryKey, b: QueryKey) => JSON.stringify(a) === JSON.stringify(b);

/** Registers a kind of change and returns the function that makes one. */
export const defineSync = <P,>(type: string, handler: Handler<P>) => {
  handlers.set(type, handler);
  return (payload: P) => change(type, payload);
};

/** Draws the change over the cached data of the screens it touches (a no-op when the data is not loaded yet). */
const applyToCache = (type: string, payload: unknown) => {
  const handler = handlers.get(type);
  if (!client || !handler) return;
  for (const { key, apply } of handler.targets(payload)) {
    const old = client.getQueryData(key);
    if (old === undefined) continue;
    const next = apply(old);
    if (JSON.stringify(next) !== JSON.stringify(old)) client.setQueryData(key, next);
  }
};

export const change = <P,>(type: string, payload: P) => {
  const op: SyncOp = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, type, payload, attempts: 0 };
  setOps([...useSettingsSyncStore.getState().ops, op]);
  syncLog('QUEUE', `${type} ${JSON.stringify(payload).slice(0, 120)} (waiting: ${useSettingsSyncStore.getState().ops.length})`);
  applyToCache(type, payload);
  void drain();
};

let draining = false;
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const drain = async () => {
  if (draining) return;
  draining = true;
  try {
    for (;;) {
      const [op] = useSettingsSyncStore.getState().ops;
      if (!op) break;
      const handler = handlers.get(op.type);
      if (!handler) {
        // A kind of change this version of the app no longer knows.
        setOps(useSettingsSyncStore.getState().ops.filter(item => item.id !== op.id));
        continue;
      }
      try {
        syncLog('SEND', `${op.type} try ${op.attempts + 1}`);
        await handler.run(op.payload);
        syncLog('OK', op.type);
      } catch (error) {
        op.attempts += 1;
        syncLog('FAIL', `${op.type} try ${op.attempts} status=${(error as { response?: { status?: number } })?.response?.status ?? (error as Error)?.message}`);
        persist(useSettingsSyncStore.getState().ops);
        if (!isRefusal(error) && op.attempts <= RETRY_AFTER_MS.length) {
          useSettingsSyncStore.setState({ retrying: true });
          await sleep(RETRY_AFTER_MS[op.attempts - 1]);
          continue;
        }
        // Refused, or it keeps failing: stop pretending, show what the server has.
        syncLog('DROP', op.type);
        setOps(useSettingsSyncStore.getState().ops.filter(item => item.id !== op.id));
        handler.targets(op.payload).forEach(({ key }) => client?.invalidateQueries(key));
        continue;
      }
      useSettingsSyncStore.setState({ retrying: false });
      const keys = handler.targets(op.payload).map(target => target.key);
      setOps(useSettingsSyncStore.getState().ops.filter(item => item.id !== op.id));
      // The cache already shows the change; the refresh only confirms it (and fetches what the server added, like an id).
      keys.forEach(key => client?.invalidateQueries(key));
    }
  } finally {
    draining = false;
    useSettingsSyncStore.setState({ retrying: false });
  }
};

/**
 * Called once from the app root: gives the queue the query cache, redraws the changes still waiting over every
 * fresh read, and starts sending what a refresh or a closed tab left behind. Returns the cleanup.
 */
export const startSettingsSync = (queryClient: QueryClient) => {
  client = queryClient;
  syncLog('LOAD', `${typeof location === 'undefined' ? '' : location.pathname + location.search} waiting=${useSettingsSyncStore.getState().ops.length}`);
  const cache = queryClient.getQueryCache();
  const redraw = (key: QueryKey) => {
    for (const op of useSettingsSyncStore.getState().ops) {
      const handler = handlers.get(op.type);
      if (!handler) continue;
      for (const target of handler.targets(op.payload)) {
        if (!same(target.key, key)) continue;
        const old = queryClient.getQueryData(key);
        if (old === undefined) continue;
        const next = target.apply(old);
        if (JSON.stringify(next) !== JSON.stringify(old)) {
          syncLog('REDRAW', `${op.type} over fresh ${JSON.stringify(key)}`);
          queryClient.setQueryData(key, next);
        }
      }
    }
  };
  const unsubscribe = cache.subscribe(event => {
    if (event.type === 'updated' && event.action.type === 'success' && useSettingsSyncStore.getState().ops.length) redraw(event.query.queryKey);
  });
  // What is already in the cache (persisted or loaded before the runner started).
  useSettingsSyncStore.getState().ops.forEach(op => applyToCache(op.type, op.payload));
  void drain();
  return unsubscribe;
};

/** For tests. */
export const resetSettingsSync = () => {
  client = null;
  setOps([]);
};
