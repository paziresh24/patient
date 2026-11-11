import { LOCK_HEARTBEAT_MS, LOCK_STALE_MS, LockManagerLike, acquireTabLock } from './tabLock';

/** two «tabs» of one browser: the same localStorage, one BroadcastChannel bus */
const browser = () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  } as unknown as Storage;
  const channels: any[] = [];
  const createChannel = () => {
    const channel: any = {
      onmessage: null,
      postMessage: (data: unknown) => channels.filter(other => other !== channel).forEach(other => other.onmessage?.({ data })),
      close: () => channels.splice(channels.indexOf(channel), 1),
    };
    channels.push(channel);
    return channel;
  };
  return { store, tab: (id: string) => ({ locks: null, storage, createChannel, id, target: null, now: () => Date.now() }) };
};

describe('acquireTabLock — localStorage + BroadcastChannel fallback (no navigator.locks)', () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(1_000_000));
  afterEach(() => jest.useRealTimers());

  it('the first tab acts, the second only watches', () => {
    const { tab } = browser();
    const a = jest.fn();
    const b = jest.fn();
    acquireTabLock('p24:open-lock:booking:x', a, tab('A'));
    acquireTabLock('p24:open-lock:booking:x', b, tab('B'));
    expect(a).toHaveBeenLastCalledWith(true);
    expect(b).toHaveBeenLastCalledWith(false);
    // the holder's heartbeat keeps the lock: still one actor much later
    jest.advanceTimersByTime(10 * LOCK_STALE_MS);
    expect(a).toHaveBeenLastCalledWith(true);
    expect(b).toHaveBeenLastCalledWith(false);
  });

  it('the holder closes its tab: the other takes over at once (channel message)', () => {
    const { tab } = browser();
    const b = jest.fn();
    const releaseA = acquireTabLock('lock', jest.fn(), tab('A'));
    acquireTabLock('lock', b, tab('B'));
    releaseA();
    expect(b).toHaveBeenLastCalledWith(true);
  });

  it('the holder dies without a word: the other takes over once its record is stale', () => {
    const { store, tab } = browser();
    store.set('lock', JSON.stringify({ id: 'dead', ts: Date.now() }));
    const b = jest.fn();
    acquireTabLock('lock', b, tab('B'));
    expect(b).toHaveBeenLastCalledWith(false);
    jest.advanceTimersByTime(LOCK_STALE_MS + LOCK_HEARTBEAT_MS);
    expect(b).toHaveBeenLastCalledWith(true);
  });

  it('no storage at all: the tab acts alone, as before', () => {
    const onChange = jest.fn();
    acquireTabLock('lock', onChange, { locks: null, storage: null });
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('acquireTabLock — navigator.locks', () => {
  it('ifAvailable: the holder acts, the next one waits in line and takes over when it is released', async () => {
    let held = false;
    const queue: Array<() => void> = [];
    const locks = {
      request: (_name: string, options: any, callback: (lock: unknown) => any) => {
        if (options.ifAvailable && held) return Promise.resolve(callback(null));
        if (held) return new Promise<void>(resolve => queue.push(() => resolve(grant(callback))));
        return Promise.resolve(grant(callback));
      },
    } as unknown as LockManagerLike;
    const grant = (callback: (lock: unknown) => any) => {
      held = true;
      return Promise.resolve(callback({})).then(() => {
        held = false;
        queue.shift()?.();
      });
    };
    const a = jest.fn();
    const b = jest.fn();
    const releaseA = acquireTabLock('lock', a, { locks });
    await Promise.resolve();
    acquireTabLock('lock', b, { locks });
    await Promise.resolve();
    expect(a).toHaveBeenLastCalledWith(true);
    expect(b).toHaveBeenLastCalledWith(false);
    releaseA();
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(b).toHaveBeenLastCalledWith(true);
  });
});
