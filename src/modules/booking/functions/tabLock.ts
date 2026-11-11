/**
 * One tab per browser «acts» (sends the request) for a doctor's opening; the others only show the countdown.
 * navigator.locks when the browser has it (the next tab in line takes over when the holder closes); otherwise a
 * localStorage lock kept alive by a heartbeat, with a BroadcastChannel (and the `storage` event) to tell the other
 * tabs when it is let go. With no storage at all the tab acts alone, as before.
 */

type ChannelLike = { postMessage: (message: unknown) => void; close: () => void; onmessage: ((event: { data: unknown }) => void) | null };
/** the part of navigator.locks (Web Locks API) used here */
export type LockManagerLike = {
  request: (
    name: string,
    options: { ifAvailable?: boolean; signal?: AbortSignal },
    callback: (lock: unknown) => Promise<void> | undefined,
  ) => Promise<unknown>;
};

export type TabLockDeps = {
  locks?: LockManagerLike | null;
  storage?: Storage | null;
  createChannel?: ((name: string) => ChannelLike | null) | null;
  now?: () => number;
  id?: string;
  /** window (or a stand-in) for `storage` / `pagehide` events */
  target?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
};

/** A lock record older than this belongs to a tab that is gone (closed, crashed, frozen). */
export const LOCK_STALE_MS = 6_000;
export const LOCK_HEARTBEAT_MS = 2_000;
const RELEASED = 'released';
/** tells apart locks asked for in the same page (Math.random alone may repeat, e.g. when mocked) */
let sequence = 0;

const defaultDeps = (): TabLockDeps => {
  const hasWindow = typeof window !== 'undefined';
  let storage: Storage | null = null;
  try {
    storage = hasWindow ? window.localStorage : null;
  } catch {
    storage = null;
  }
  return {
    // older Safari / some WebViews have no navigator.locks
    locks:
      hasWindow && typeof navigator !== 'undefined' && 'locks' in navigator && navigator.locks
        ? (navigator.locks as unknown as LockManagerLike)
        : null,
    storage,
    createChannel:
      hasWindow && typeof BroadcastChannel !== 'undefined' ? name => new BroadcastChannel(name) as unknown as ChannelLike : null,
    target: hasWindow ? window : null,
  };
};

/**
 * Asks for the lock `name`; `onChange(true)` when this tab holds it, `onChange(false)` when another tab does.
 * Returns the release function (call it on unmount).
 */
export const acquireTabLock = (name: string, onChange: (isLeader: boolean) => void, deps: TabLockDeps = defaultDeps()): (() => void) => {
  let active = true;
  const set = (isLeader: boolean) => active && onChange(isLeader);

  if (deps.locks) {
    const locks = deps.locks;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let letGo: () => void = () => undefined;
    const hold = () =>
      new Promise<void>(resolve => {
        letGo = resolve;
        set(true);
      });
    // ifAvailable first: the answer is immediate, so the page knows at once whether it acts
    locks
      .request(name, { ifAvailable: true }, lock => {
        if (lock) return hold();
        set(false);
        // in line behind the holder: take over when its tab goes away
        locks.request(name, controller ? { signal: controller.signal } : {}, () => (active ? hold() : undefined)).catch(() => undefined);
        return undefined;
      })
      .catch(() => set(true));
    return () => {
      active = false;
      controller?.abort();
      letGo();
    };
  }

  const storage = deps.storage;
  if (!storage) {
    set(true);
    return () => {
      active = false;
    };
  }

  const now = deps.now ?? Date.now;
  const id = deps.id ?? `${now()}-${(sequence += 1)}-${Math.random().toString(36).slice(2)}`;
  const read = (): { id: string; ts: number } | null => {
    try {
      return JSON.parse(storage.getItem(name) ?? 'null');
    } catch {
      return null;
    }
  };
  let isLeader: boolean | null = null;
  const tryClaim = () => {
    if (!active) return;
    const current = read();
    let mine = false;
    if (!current || current.id === id || now() - current.ts > LOCK_STALE_MS) {
      try {
        storage.setItem(name, JSON.stringify({ id, ts: now() }));
        mine = read()?.id === id;
      } catch {
        mine = true;
      }
    }
    if (mine !== isLeader) {
      isLeader = mine;
      set(mine);
    }
  };

  let channel: ChannelLike | null = null;
  try {
    channel = deps.createChannel?.(name) ?? null;
  } catch {
    channel = null;
  }
  if (channel) channel.onmessage = event => event.data === RELEASED && tryClaim();
  const onStorage = (event: StorageEvent) => event.key === name && !event.newValue && tryClaim();
  const release = () => {
    if (!active) return;
    active = false;
    clearInterval(timer);
    deps.target?.removeEventListener('storage', onStorage as (event: Event) => void);
    deps.target?.removeEventListener('pagehide', release);
    try {
      if (read()?.id === id) storage.removeItem(name);
    } catch {
      // ignore
    }
    try {
      channel?.postMessage(RELEASED);
      channel?.close();
    } catch {
      // ignore
    }
  };
  deps.target?.addEventListener('storage', onStorage as (event: Event) => void);
  deps.target?.addEventListener('pagehide', release);
  // the holder refreshes its record; the others claim it once it is stale
  const timer = setInterval(tryClaim, LOCK_HEARTBEAT_MS);
  tryClaim();
  return release;
};
