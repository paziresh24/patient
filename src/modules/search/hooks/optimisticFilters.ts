import { useSyncExternalStore } from 'react';

/**
 * Optimistic filter state (only with ?filter_sheet_navid=1): a tap shows its result at once instead of waiting for the
 * search API to answer. `value` = chosen value, `null` = removed. An entry goes away as soon as the real data agrees
 * with it (see settleOptimistic), or after TTL_MS if the request never comes back, so a stale entry can't stick.
 */
export type Overrides = Record<string, string | null>;

const TTL_MS = 12000;
const EMPTY: Overrides = {};

let state: Overrides = EMPTY;
const listeners = new Set<() => void>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

const notify = () => listeners.forEach(l => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const getOptimistic = () => state;

const drop = (name: string) => {
  const t = timers.get(name);
  if (t) clearTimeout(t);
  timers.delete(name);
  if (!(name in state)) return;
  const { [name]: _gone, ...rest } = state;
  state = Object.keys(rest).length ? rest : EMPTY;
};

export const setOptimistic = (name: string, value: string | null) => {
  drop(name);
  state = { ...state, [name]: value };
  timers.set(
    name,
    setTimeout(() => {
      drop(name);
      notify();
    }, TTL_MS),
  );
  notify();
};

const same = (real: unknown, optimistic: string | null) => {
  const empty = real === undefined || real === null || real === '' || real === false;
  if (optimistic === null) return empty;
  return !empty && String(real) === optimistic;
};

/** Called with the real (router + API) filters: forget every entry the real data has caught up with. */
export const settleOptimistic = (real: Record<string, unknown>) => {
  const names = Object.keys(state).filter(n => same(real[n], state[n]));
  if (!names.length) return;
  names.forEach(drop);
  notify();
};

export const applyOptimistic = <T extends Record<string, any>>(base: T, overrides: Overrides): T => {
  const names = Object.keys(overrides);
  if (!names.length) return base;
  const next: Record<string, any> = { ...base };
  for (const n of names) {
    if (overrides[n] === null) delete next[n];
    else next[n] = overrides[n];
  }
  return next as T;
};

export const resetOptimistic = () => {
  timers.forEach(t => clearTimeout(t));
  timers.clear();
  state = EMPTY;
  notify();
};

export const useOptimisticFilters = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY,
  );
