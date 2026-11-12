import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useFilterChange } from './useFilterChange';
import { useSearch } from './useSearch';
import { freeturnItems } from '../components/filters/sort';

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
/** Everything the visitor narrowed by is kept (owner 2026-11-12: «هرچی انتخاب می‌کنه»): these radio groups, every switch filter
 * («خوش برخورد», …) whatever its name, the «first free turn», the neighbourhood and the specialty. Only the sort is left out — it
 * orders the list, it does not filter it.
 * The neighbourhood is offered again only where this search really lists it (same city + specialty: it is that listing's page).
 * The specialty is a PAGE too: it is offered only while no specialty is chosen (a visitor on the «قلب» page chose it on purpose —
 * offering «پوست» there would swap the page, not narrow it). */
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

const readStored = (): PreviousEntry[] => {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || 'null');
    if (raw && Array.isArray(raw.items) && typeof raw.at === 'number' && Date.now() - raw.at < TTL_MS) return raw.items.filter(isEntry).slice(0, 12);
  } catch {
    /* blocked or broken storage */
  }
  return [];
};

/** The set stored before this page load (read once). */
export const loadPrevious = (): PreviousEntry[] => {
  if (snapshot) return snapshot;
  if (typeof window === 'undefined') return EMPTY;
  snapshot = EMPTY;
  const items = readStored();
  if (items.length) snapshot = items;
  return snapshot ?? EMPTY;
};

/**
 * Keep the current choices for the next visit. The specialty and the filters are kept apart: opening a specialty page with no filter
 * on it updates the specialty and keeps the last filters, and a filter chosen where no specialty is set keeps the last specialty.
 */
export const rememberFilters = (entries: PreviousEntry[]) => {
  loadPrevious(); // the snapshot must be taken before the first write of this visit
  if (typeof window === 'undefined' || !entries.length) return;
  const stored = readStored();
  const category = entries.find(e => e.name === 'category') ?? stored.find(e => e.name === 'category');
  const filters = entries.filter(e => e.name !== 'category');
  const items = [...(category ? [category] : []), ...(filters.length ? filters : stored.filter(e => e.name !== 'category'))];
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), items }));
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
export const pickEntries = (groups: any[] = [], selected: Record<string, any> = {}, category?: { value: string; title: string }): PreviousEntry[] => {
  const out: PreviousEntry[] = [];
  if (category?.value && category.title) out.push({ name: 'category', value: category.value, label: category.title });
  const turn = selected.freeturn as keyof typeof freeturnItems | undefined;
  for (const g of groups) {
    const value = selected[g.name];
    if (!value || g.disabled) continue;
    if (g.name === 'area') {
      const item = g.items?.find((i: any) => i.value === value);
      if (item) out.push({ name: 'area', value: item.value, label: item.title });
    } else if (g.type === 'switch') {
      if (String(value) === 'true') out.push({ name: g.name, value: 'true', label: g.title });
    } else if (g.type === 'radio' && RADIOS.includes(g.name)) {
      const item = g.items?.find((i: any) => i.value === value);
      if (item) out.push({ name: g.name, value: item.value, label: g.name === 'turn_type' ? TURN_TYPE_LABEL[item.value] ?? item.title : item.title });
    }
  }
  // «اولین نوبت خالی» is not a group of the API: its options are the site's own list
  if (turn && turn !== 'all' && freeturnItems[turn]) out.push({ name: 'freeturn', value: turn, label: freeturnItems[turn] });
  return out;
};

/** The previous choices that can be offered here: still a real option of this search, and not already chosen. */
export const offerable = (
  previous: PreviousEntry[],
  groups: any[] = [],
  selected: Record<string, any> = {},
  /** this search's specialty list, and whether one is chosen now */
  categories: any[] = [],
  hasCategory = true,
): PreviousEntry[] =>
  previous.filter(e => {
    if (e.name === 'category') return !hasCategory && categories.some(c => c.value === e.value && typeof c.url === 'string');
    if (selected[e.name] !== undefined && selected[e.name] !== null && selected[e.name] !== '' && String(selected[e.name]) === e.value) return false;
    if (e.name === 'freeturn') return e.value !== 'all' && e.value in freeturnItems;
    const g = groups.find(i => i.name === e.name);
    if (!g || g.disabled) return false;
    // the neighbourhood needs this listing's own link to it
    if (e.name === 'area') return !!g.items?.some((i: any) => i.value === e.value && typeof i.href === 'string');
    if (g.type === 'switch') return e.value === 'true';
    return g.type === 'radio' && !!g.items?.some((i: any) => i.value === e.value);
  });

/** Mounted wherever the redesigned filters are on screen: keeps the current choices for the next visit. */
export const useRememberFilters = (on: boolean) => {
  const { filters: groups, isLoading, selectedCategory } = useSearch();
  const { filters: selected } = useFilterChange();
  useEffect(() => {
    if (!on || isLoading) return;
    rememberFilters(pickEntries(groups, selected, selectedCategory));
  }, [on, isLoading, groups, selected, selectedCategory]);
};

/** The previous choices to offer on top of the filter sheet (empty on the server and when there is nothing to offer). */
export const usePreviousFilters = () => {
  const { filters: groups, categories, selectedCategory } = useSearch();
  const { filters: selected } = useFilterChange();
  const previous = useSyncExternalStore(subscribe, loadPrevious, () => EMPTY);
  return useMemo(() => offerable(previous, groups, selected, categories, !!selectedCategory), [previous, groups, selected, categories, selectedCategory]);
};
