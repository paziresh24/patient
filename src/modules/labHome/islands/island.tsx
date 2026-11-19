/**
 * Deferred islands of the lean home (docs/performance.md §۳.۳۰).
 *
 * An island is a normal part of the page: rendered on the server inside the page's own tree (same markup as the full
 * page), but its code is a separate chunk behind `React.lazy` that the client only requests when the island's gate
 * opens — after the page is idle, or at the first touch/hover/focus inside it. Until then React keeps the server's
 * HTML as a dehydrated Suspense boundary; when the code arrives React hydrates it in place (no re-render, no flash).
 *
 * React 18 drops a click on a boundary it cannot hydrate synchronously (its code is not there yet). The inline
 * script (ISLAND_CAPTURE_JS, runs before any bundle) catches such clicks in the capture phase, opens the island
 * and replays the click on the same DOM node once the island hydrated — hydration adopts the server's nodes, so
 * the node is still the one the user touched. Links (`<a href>`) are left alone: the browser follows them.
 *
 * Islands are memo'd with stable props: a dehydrated boundary that receives an update before its code arrived is
 * thrown away by React and client-rendered (an empty frame), so the page must never re-render into one.
 */
import { LoadableContext } from 'next/dist/shared/lib/loadable-context.shared-runtime';
import { ComponentType, lazy, memo, Suspense, useEffect } from 'react';

declare global {
  interface Window {
    __leanIslands?: { ready: Record<string, true>; pending: Record<string, Element | undefined>; want: Record<string, true> };
  }
}

export const ISLAND_WANT_EVENT = 'lean-island-want';
const isServer = typeof window === 'undefined';

/** Before any bundle: catch clicks on islands that are not hydrated yet (see above). */
export const ISLAND_CAPTURE_JS = `(function(){var s=window.__leanIslands=window.__leanIslands||{ready:{},pending:{},want:{}};
function want(n){if(s.want[n])return;s.want[n]=true;try{window.dispatchEvent(new CustomEvent('${ISLAND_WANT_EVENT}',{detail:n}))}catch(e){}}
function island(t){var e=t&&t.closest?t.closest('[data-island]'):null;return e&&!s.ready[e.getAttribute('data-island')]?e.getAttribute('data-island'):null}
['pointerdown','touchstart','mouseover','focusin'].forEach(function(type){document.addEventListener(type,function(e){var n=island(e.target);if(n)want(n)},{capture:true,passive:true})});
document.addEventListener('click',function(e){var n=island(e.target);if(!n)return;var a=e.target.closest('a[href]');if(a&&a.getAttribute('href')!=='#')return;
e.preventDefault();e.stopImmediatePropagation();s.pending[n]=e.target;want(n)},true);})();`;

const noReport = () => undefined;
const state = () => (window.__leanIslands ??= { ready: {}, pending: {}, want: {} });

type Gate = { promise: Promise<void>; open: () => void };
const gates = new Map<string, Gate>();
const gate = (name: string): Gate => {
  let entry = gates.get(name);
  if (!entry) {
    let open = () => {};
    const promise = new Promise<void>(resolve => (open = resolve));
    entry = { promise, open };
    gates.set(name, entry);
  }
  return entry;
};

/** Opens an island's gate now (its code is requested and it hydrates as soon as it arrives). */
export const openIsland = (name: string) => gate(name).open();

let idlePromise: Promise<void> | null = null;
/** After the load event, at the browser's next idle moment (at most 2 s later) — the "page is interactive" point. */
export const whenPageIdle = (): Promise<void> => {
  if (isServer) return Promise.resolve();
  idlePromise ??= new Promise<void>(resolve => {
    const idle = () => {
      const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: { timeout: number }) => number);
      if (typeof ric === 'function') ric(() => resolve(), { timeout: 2000 });
      else setTimeout(resolve, 1500);
    };
    if (document.readyState === 'complete') idle();
    else window.addEventListener('load', idle, { once: true });
  });
  return idlePromise;
};

/** Wires the gates: interactions recorded by the inline script (before and after this runs) and the idle point. */
export const startIslands = (names: string[]) => {
  if (isServer) return;
  const s = state();
  Object.keys(s.want).forEach(openIsland);
  window.addEventListener(ISLAND_WANT_EVENT, event => openIsland(String((event as CustomEvent).detail)));
  void whenPageIdle().then(() => names.forEach(openIsland));
};

const IslandReady = ({ name }: { name: string }) => {
  useEffect(() => {
    const s = state();
    s.ready[name] = true;
    document.querySelector(`[data-island="${name}"]`)?.setAttribute('data-island-ready', '');
    const target = s.pending[name];
    s.pending[name] = undefined;
    // after this commit's effects (the island's own listeners) are in place
    if (target) setTimeout(() => target.isConnected && (target as HTMLElement).click?.(), 0);
  }, [name]);
  return null;
};

/**
 * `load` must resolve to a module whose default export is the island's root, and whose optional `preload()` loads every
 * next/dynamic component that root draws on its first render (else hydration meets their empty first render). `className` lands on the wrapper (it is
 * `display: contents` otherwise, so it adds no box).
 */
export function createIsland<P extends object>(name: string, load: () => Promise<{ default: ComponentType<P>; preload?: () => Promise<unknown> }>) {
  const withReady = () =>
    load().then(async module => {
      // the island's own next/dynamic children, before the first (hydrating) render — utils/preloadDynamic.ts
      if (!isServer) await module.preload?.().catch(() => undefined);
      const Root = module.default as ComponentType<any>;
      const Ready = (props: P) => (
        <>
          <Root {...props} />
          {!isServer && <IslandReady name={name} />}
        </>
      );
      return { default: Ready };
    });
  const Lazy = lazy(() => (isServer ? withReady() : gate(name).promise.then(withReady)));
  const Island = (props: P & { className?: string }) => {
    const { className, ...rest } = props;
    return (
      <div data-island={name} className={className} style={className ? undefined : { display: 'contents' }}>
        {/* Server: the island's next/dynamic children are not reported to Next, so their chunks are not in the page's
            first scripts — the island loads them itself when its gate opens (`preload`). */}
        <LoadableContext.Provider value={noReport}>
          <Suspense fallback={null}>
            <Lazy {...(rest as any)} />
          </Suspense>
        </LoadableContext.Provider>
      </div>
    );
  };
  Island.displayName = `Island(${name})`;
  return memo(Island);
}
