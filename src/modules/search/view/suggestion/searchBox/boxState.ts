import { useCallback, useEffect, useLayoutEffect, useReducer, useRef } from 'react';

/* Small pieces of Plasmic's runtime semantics the search box relied on, so the plain-React box behaves the same way
 * (docs/performance.md §۳.۲۷, behaviour spec: plasmic-search-spec §4). */

export const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * A Plasmic `$state` cell: a mutable value. A render always reads its latest value, whichever update scheduled the
 * render (Plasmic's state is a proxy, written synchronously); a write re-renders the component. Handlers also read
 * the value right after writing it (`$state.x = v; … $state.x`).
 */
export function useMutableState<T>(init: T) {
  const current = useRef<T>(init);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const set = useCallback((next: T) => {
    current.current = next;
    rerender();
  }, []);
  return [current.current, set, current] as const;
}

/**
 * A Plasmic private state with an `initFunc` over a prop: it starts at the prop's value and is reset to it (in a
 * layout effect, before paint) whenever the prop's value changes — even if the state was changed in between.
 */
export function usePropResetState<T>(init: T) {
  const [value, set, current] = useMutableState<T>(init);
  const lastInit = useRef<T>(init);
  useIsomorphicLayoutEffect(() => {
    if (!Object.is(init, lastInit.current)) {
      lastInit.current = init;
      set(init);
    }
  });
  return [value, set, current] as const;
}

/**
 * Plasmic's action steps `await` every step that returned a promise (custom code steps are `async`), so what comes
 * after such a step runs a microtask later. The box keeps the same order.
 */
export const tick = () => Promise.resolve();

/**
 * Plasmic's «run an event handler prop» step: the handler's result is awaited only when it is a promise (the box's own
 * handlers are async, the page's callbacks are not), so the next step runs in the same task or a microtask later.
 */
export function runHandler<A extends unknown[]>(handler: ((...args: A) => unknown) | undefined, ...args: A): Promise<unknown> | undefined {
  const result = handler?.(...args);
  return result != null && typeof (result as any).then === 'function' ? (result as Promise<unknown>) : undefined;
}

/** Plasmic's expression guard: a `TypeError` (reading a field of `undefined`) yields the fallback; anything else throws. */
export function guard<T, F>(read: () => T, fallback: F): T | F {
  try {
    return read();
  } catch (error: any) {
    if (error instanceof TypeError || error?.plasmicType === 'PlasmicUndefinedDataError') return fallback;
    throw error;
  }
}

/** The `terminal_id` cookie as the box's Splunk payloads read it. */
export const terminalIdFromCookie = () => {
  try {
    return document.cookie.replace(/(?:(?:^|.*;\s*)terminal_id\s*=\s*([^;]*).*$)|^.*$/, '$1');
  } catch (e) {
    return null;
  }
};

/** Plasmic's `goToPage` action. */
export const goToPage = (router: { push: (url: string) => unknown } | undefined, destination: unknown) => {
  if (typeof destination === 'string' && destination.startsWith('#')) {
    document.getElementById(destination.substr(1))!.scrollIntoView({ behavior: 'smooth' });
  } else {
    router?.push(destination as string);
  }
};
