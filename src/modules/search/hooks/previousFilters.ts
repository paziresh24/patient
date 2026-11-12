import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useFilterChange } from './useFilterChange';
import { useSearch } from './useSearch';

/**
 * «انتخاب‌های قبلی شما» (only with ?filter_sheet_navid=1): the filters a visitor chose are kept in THIS browser (localStorage, no
 * login, nothing sent to a server) and offered again on a later visit, on top of the filter sheet. They are only offered — never
 * applied by themselves — so a shared link or a Google landing always shows exactly what its URL says.
 *
 * «Previous» means «from before this page load»: the stored set is read once per load and that snapshot is what gets offered, so a
 * filter taken off a moment ago does not pop up as a «previous choice» in the same visit.
 */
export type PreviousEntry = { name: string; value: string; label: string };

const KEY = 'p24:search:previous-filters';
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Choices that mean the same in every city and specialty. Switch filters («خوش برخورد», …) are kept too, whatever their name.
 * Left out ON PURPOSE (owner agreed, 2026-11-12): the neighbourhood (belongs to one city + specialty), the «first free turn» (a
 * «today» chosen days ago is stale) and the sort (not a filter). */
const RADIOS = ['gender', 'turn_type', 'degree', 'result_type'];
const TURN_TYPE_LABEL: Record<string, string> = { 'non-consult': 'نوبت حضوری', consult: 'ویزیت آنلاین' };

const EMPTY: PreviousEntry[] = [];
let snapshot: PreviousEntry[] | undefined;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

const isEntry = (e: any): e is PreviousEntry => !!e && typeof e.name === 'string' && typeof e.value === 'string' && typeof e.label === 'string';

/** The set stored before this page load (read once). */
export const loadPrevious = (): PreviousEntry[] => {
  if (snapshot) return snapshot;
  if (typeof window === 'undefined') return EMPTY;
  snapshot = EMPTY;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || 'null');
    if (raw && Array.isArray(raw.items) && typeof raw.at === 'number' && Date.now() - raw.at < TTL_MS) {
      const items = raw.items.filter(isEntry).slice(0, 12);
      if (items.length) snapshot = items;
    }
  } catch {
    /* blocked or broken storage: nothing to offer */
  }
  return snapshot ?? EMPTY;
};

/** Keep the current choices for the next visit. An empty selection keeps the last non-empty one. */
export const rememberFilters = (entries: PreviousEntry[]) => {
  loadPrevious(); // the snapshot must be taken before the first write of this visit
  if (typeof window === 'undefined' || !entries.length) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), items: entries }));
  } catch {
    /* ignore */
  }
};

export const forgetPrevious = () => {
  snapshot = EMPTY;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  listeners.forEach(l => l());
};

/** test only */
export const resetPreviousFilters = () => {
  snapshot = undefined;
};

/** What is chosen right now, with the label the visitor saw. */
export const pickEntries = (groups: any[] = [], selected: Record<string, any> = {}): PreviousEntry[] => {
  const out: PreviousEntry[] = [];
  for (const g of groups) {
    const value = selected[g.name];
    if (!value || g.disabled) continue;
    if (g.type === 'switch') {
      if (String(value) === 'true') out.push({ name: g.name, value: 'true', label: g.title });
    } else if (g.type === 'radio' && RADIOS.includes(g.name)) {
      const item = g.items?.find((i: any) => i.value === value);
      if (item) out.push({ name: g.name, value: item.value, label: g.name === 'turn_type' ? TURN_TYPE_LABEL[item.value] ?? item.title : item.title });
    }
  }
  return out;
};

/** The previous choices that can be offered here: still a real option of this search, and not already chosen. */
export const offerable = (previous: PreviousEntry[], groups: any[] = [], selected: Record<string, any> = {}): PreviousEntry[] =>
  previous.filter(e => {
    const g = groups.find(i => i.name === e.name);
    if (!g || g.disabled) return false;
    if (selected[e.name] !== undefined && selected[e.name] !== null && selected[e.name] !== '' && String(selected[e.name]) === e.value) return false;
    if (g.type === 'switch') return e.value === 'true';
    return g.type === 'radio' && !!g.items?.some((i: any) => i.value === e.value);
  });

/** Mounted wherever the redesigned filters are on screen: keeps the current choices for the next visit. */
export const useRememberFilters = (on: boolean) => {
  const { filters: groups, isLoading } = useSearch();
  const { filters: selected } = useFilterChange();
  useEffect(() => {
    if (!on || isLoading) return;
    rememberFilters(pickEntries(groups, selected));
  }, [on, isLoading, groups, selected]);
};

/** The previous choices to offer on top of the filter sheet (empty on the server and when there is nothing to offer). */
export const usePreviousFilters = () => {
  const { filters: groups } = useSearch();
  const { filters: selected } = useFilterChange();
  const previous = useSyncExternalStore(subscribe, loadPrevious, () => EMPTY);
  return useMemo(() => offerable(previous, groups, selected), [previous, groups, selected]);
};
