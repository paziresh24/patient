/**
 * Local test build only (NEXT_PUBLIC_INS_DEMO=1 at build time; off everywhere else): a signed-in account with made-up family
 * members and a made-up insurance inquiry, so «نوبت برای چه کسی؟» can be exercised end-to-end on localhost without a real login.
 */
import { useSyncExternalStore } from 'react';
import type { PersonIns } from './visitPricePreview';

export const INS_DEMO = process.env.NEXT_PUBLIC_INS_DEMO === '1';

const KEY = 'ins_demo_people_v1';
const SELF_KEY = 'ins_demo_self_v1';

// ?ins_demo_reset=1 wipes any saved demo state, so a fresh run starts at the default states
if (INS_DEMO && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('ins_demo_reset') === '1') {
  try {
    window.localStorage.removeItem(KEY);
    window.localStorage.removeItem(SELF_KEY);
    window.localStorage.removeItem('visit_price_preview_state');
    window.localStorage.removeItem('search_person_birth');
  } catch {
    /* ignore */
  }
}

const DEFAULT_SELF = {
  id: 'demo-self',
  name: 'مهدی',
  family: 'آزمایشی',
  national_code: '0499370899',
  cell: '09120000000',
  gender: 'male',
};

let demoSelfState: typeof DEFAULT_SELF | null = null;
export function getDemoSelf() {
  if (demoSelfState) return demoSelfState;
  if (typeof window === 'undefined') return DEFAULT_SELF;
  try {
    const raw = window.localStorage.getItem(SELF_KEY);
    demoSelfState = raw ? { ...DEFAULT_SELF, ...JSON.parse(raw) } : { ...DEFAULT_SELF };
  } catch {
    demoSelfState = { ...DEFAULT_SELF };
  }
  return demoSelfState!;
}
export const DEMO_SELF = DEFAULT_SELF;

type DemoPerson = {
  id: string;
  name: string;
  family: string;
  national_code?: string;
  gender?: string;
  cell?: string;
  is_foreigner?: string;
  created_at: string;
};

// Every checkdigit here passes Iranian national-code validation except مینا's, which is wrong on purpose (typo case).
// Duplicate self row (`dup-self`) mirrors legacy `sub_users` rows that repeat the account holder's national code — `usePeople` filters it out.
const SEED: DemoPerson[] = [
  { id: 'dup-self', name: 'مهدی', family: 'آزمایشی', national_code: '0499370899', cell: '09120000000', gender: 'male', created_at: '2026-01-06' },
  { id: 'p-sara', name: 'سارا', family: 'آزمایشی', national_code: '0011111121', cell: '09121112233', gender: 'female', created_at: '2026-01-05' },
  { id: 'p-ali', name: 'علی', family: 'آزمایشی', national_code: '0022222235', cell: '09123334455', gender: 'male', created_at: '2026-01-04' },
  { id: 'p-pedar', name: 'پدر', family: 'آزمایشی', national_code: '0033333349', gender: 'male', created_at: '2026-01-03' },
  { id: 'p-madar', name: 'مادر', family: 'آزمایشی', national_code: '', gender: 'female', created_at: '2026-01-02' },
  { id: 'p-mina', name: 'مینا', family: 'آزمایشی', national_code: '0499370890', gender: 'female', created_at: '2026-01-01' },
  { id: 'p-reza', name: 'رضا', family: 'آزمایشی', national_code: '0055555577', gender: 'male', created_at: '2025-12-30' },
];

const ANSWERS: Record<string, PersonIns> = {
  '0499370899': { base: 'tamin', supp: 'dana', birth: '1990-03-21' },
  '0011111121': { base: 'salamat', supp: 'alborz', birth: '2018-06-02' },
  '0022222235': { base: 'none', supp: 'none' },
};

let people: DemoPerson[] | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

function load(): DemoPerson[] {
  if (people) return people;
  try {
    const raw = window.localStorage.getItem(KEY);
    people = raw ? JSON.parse(raw) : SEED.map(p => ({ ...p }));
  } catch {
    people = SEED.map(p => ({ ...p }));
  }
  return people!;
}
function persist() {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(people));
  } catch {
    /* ignore */
  }
  notify();
}

const EMPTY: DemoPerson[] = [];

export function useDemoPeople(): DemoPerson[] {
  return useSyncExternalStore(
    l => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (INS_DEMO && typeof window !== 'undefined' ? load() : EMPTY),
    () => EMPTY,
  );
}

export function demoAddPerson(d: { name: string; family: string; national_code?: string; gender?: string; cell?: string; is_foreigner?: string }): DemoPerson {
  const next: DemoPerson = {
    id: `p-${Date.now()}`,
    name: d.name,
    family: d.family,
    national_code: d.national_code || '',
    gender: d.gender || 'male',
    cell: d.cell || '',
    is_foreigner: d.is_foreigner || '0',
    created_at: new Date().toISOString(),
  };
  people = [next, ...load()];
  persist();
  return next;
}

export function demoUpdatePerson(id: string, d: { name?: string; family?: string; national_code?: string; gender?: string; cell?: string; is_foreigner?: string }) {
  people = load().map(p => (p.id === id ? { ...p, ...d } : p));
  persist();
}

export function demoUpdateSelf(d: { name?: string; family?: string; national_code?: string; gender?: string }) {
  demoSelfState = { ...getDemoSelf(), ...d };
  try {
    window.localStorage.setItem(SELF_KEY, JSON.stringify(demoSelfState));
  } catch {
    /* ignore */
  }
  notify();
}

export function demoSetNationalCode(id: string, nc: string) {
  demoUpdatePerson(id, { national_code: nc });
}

const cache = new Map<string, PersonIns | 'pending' | 'failed'>();
let pedarFailedOnce = false;

export function demoInquiry(nc: string): PersonIns | 'failed' | undefined {
  const hit = cache.get(nc);
  if (hit && hit !== 'pending') return hit;
  if (!hit) {
    cache.set(nc, 'pending');
    setTimeout(() => {
      if (nc === '0055555577') {
        cache.set(nc, 'failed');
      } else if (nc === '0033333349' && !pedarFailedOnce) {
        pedarFailedOnce = true;
        cache.set(nc, 'failed');
      } else if (nc === '0033333349') {
        cache.set(nc, { base: 'tamin', supp: 'none', birth: '1952-07-01' });
      } else {
        cache.set(nc, ANSWERS[nc] ?? { base: 'salamat', supp: 'none' });
      }
      notify();
    }, 350);
  }
  return undefined;
}

export function demoRetry(nc: string) {
  cache.delete(nc);
  notify();
}

export function subscribeDemo(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
