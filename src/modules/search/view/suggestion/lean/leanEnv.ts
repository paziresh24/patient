/* The home island's Plasmic environment, without loading Plasmic, GrowthBook, the user store, Splunk… up front.
 *
 * Today the box sits inside SearchGlobalContextsProvider (auth, Fragment, GrowthBook, Splunk, PWA, embedded CSS, Hamdast
 * apps modal): ~0.7 MB of JS and the GrowthBook flag processing before the box can work. Here the box gets:
 *  - `$ctx` from this store: placeholder values until the real providers run, then exactly what they provide;
 *  - global actions through a shim: a call made before the real providers run is queued (name + arguments, computed at
 *    call time, so the payload is the one the box built then) and replayed in the same order through the real actions
 *    as soon as they exist; after that every call goes straight to the real action.
 * The real providers are the generated SearchGlobalContextsProvider itself, mounted in its own React root
 * (deferredContexts.tsx) once the page is quiet after the island woke up or the first call was queued (see
 * scheduleDeferredContexts) —
 * and kept until the island is gone and nothing is left in the queue (a click that navigates away still gets its events
 * out). docs/performance.md §۳.۲۸ */
import { useSyncExternalStore } from 'react';

type Env = Record<string, any>;
type Actions = Record<string, ((...args: any[]) => unknown) | undefined>;

/** What the providers give before they have read anything (AuthGlobalContext of an empty user store, GrowthBook not
 * ready, Fragment without an API config). Also the server value. */
export const PLACEHOLDER_ENV: Env = Object.freeze({
  'auth': { isLogin: false, isPending: true, info: { is_doctor: false, provider: { job_title: null } } },
  'Fragment': { apiConfig: {}, previewApiConfig: {} },
  'Growthbook': { features: undefined, isReady: false, attributes: {} },
  'Fragment/PWA': { isPWAUser: false },
});

let env: Env = PLACEHOLDER_ENV;
let realActions: Actions | null = null;
const queue: { name: string; args: unknown[] }[] = [];
const listeners = new Set<() => void>();

/** Island sessions: the query client and the real providers belong to one (a remount starts a new one, as a remount of
 * the old island started with fresh providers). */
let session = 0;
let retained = 0;
type Deferred = { session: number; unmount?: () => void; loading: boolean };
let deferred = null as Deferred | null;

const notify = () => listeners.forEach(listener => listener());

/** Called by the real providers (deferredContexts.tsx) whenever their `$ctx` or actions change. */
const capture = (forSession: number) => (nextEnv: Env, nextActions: Actions) => {
  if (forSession !== session) return;
  const first = !realActions;
  realActions = nextActions;
  if (first) {
    // the calls made before, in their order, before anything new can be called
    for (const { name, args } of queue.splice(0)) {
      try {
        realActions[name]?.apply(null, args);
      } catch (error) {
        // as the box: an action that throws does not stop the others
        console.error(error);
      }
    }
  }
  if (nextEnv !== env) {
    env = nextEnv;
    notify();
  }
  maybeUnmount();
};

const maybeUnmount = () => {
  if (retained > 0 || !deferred || deferred.loading || queue.length) return;
  const { unmount } = deferred;
  // not from inside the providers' own commit (capture runs in their layout effect)
  if (unmount) setTimeout(unmount, 0);
  deferred = null;
  realActions = null;
  env = PLACEHOLDER_ENV;
};

/** Loads and mounts the real providers (once per session). */
export const ensureDeferredContexts = () => {
  if (typeof window === 'undefined' || deferred) return;
  const current: Deferred = { session, loading: true };
  deferred = current;
  Promise.all([import('./deferredContexts'), testGate])
    .then(([{ mountDeferredContexts }]) => {
      if ((deferred as Deferred | null) !== current) return;
      current.unmount = mountDeferredContexts(capture(current.session), current.session);
      current.loading = false;
      maybeUnmount();
    })
    .catch(error => {
      // a failed chunk: try again on the next contact
      if ((deferred as Deferred | null) === current) deferred = null;
      console.error(error);
    });
};

/**
 * Mounting the real providers is ~0.6 MB of script plus GrowthBook's flag download and evaluation: not while the
 * visitor is tapping and typing. Asked for (at idle, or by a queued call), they come once the page has loaded, a quiet
 * moment has passed and the browser is idle (at most a few seconds later); the queue waits for them.
 */
let scheduled = false;
const QUIET_MS = 1500;
export const scheduleDeferredContexts = () => {
  if (typeof window === 'undefined' || deferred || scheduled) return;
  scheduled = true;
  const run = () => {
    scheduled = false;
    ensureDeferredContexts();
  };
  const idle = () => {
    const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: { timeout: number }) => number);
    if (typeof ric === 'function') ric(run, { timeout: 4000 });
    else setTimeout(run, 0);
  };
  const afterLoad = () => setTimeout(idle, QUIET_MS);
  if (document.readyState === 'complete') afterLoad();
  else window.addEventListener('load', afterLoad, { once: true });
};

/** The actions as the box sees them (`$globalActions`): queued until the real ones exist. A queued call returns nothing,
 * as `GrowthbookGlobalContext.setAttributes` does, so no step of the box waits for a module to load; the box never uses
 * what `Splunk.sendLog` resolves to. */
export const shimActions: Actions = new Proxy({} as Actions, {
  get(_target, name) {
    if (typeof name !== 'string') return undefined;
    return (...args: unknown[]) => {
      if (realActions) return realActions[name]?.apply(null, args);
      queue.push({ name, args });
      scheduleDeferredContexts();
      return undefined;
    };
  },
});

/** For lazy Plasmic subtrees (city picker, instant results): the real actions object once it exists. */
export const getBridgeActions = (): Actions => realActions ?? shimActions;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const getEnv = () => env;
const getServerEnv = () => PLACEHOLDER_ENV;

/** `$ctx` for the box. */
export const useLeanEnv = () => useSyncExternalStore(subscribe, getEnv, getServerEnv);

/** The island mounted: a new session if none is running. */
export const retainIsland = () => {
  if (retained === 0 && !deferred) session++;
  retained++;
  return session;
};

/** The island unmounted: the real providers go once nothing is waiting for them. */
export const releaseIsland = () => {
  retained = Math.max(0, retained - 1);
  maybeUnmount();
};

export const currentIslandSession = () => session;

let testGate: Promise<unknown> | undefined;
/** Test seam: the real providers load only once `gate` resolves (a slow network). */
export const __gateDeferredForTests = (gate: Promise<unknown> | undefined) => {
  testGate = gate;
};

/** Test seam. */
export const __resetLeanEnvForTests = () => {
  deferred?.unmount?.();
  deferred = null;
  scheduled = false;
  realActions = null;
  env = PLACEHOLDER_ENV;
  queue.length = 0;
  retained = 0;
  session++;
  notify();
};
export const __queuedForTests = () => queue.map(({ name, args }) => ({ name, args }));
