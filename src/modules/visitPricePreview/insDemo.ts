/**
 * Local test build only (NEXT_PUBLIC_INS_DEMO=1 at build time; off everywhere else): a signed-in account with made-up family
 * members and a made-up insurance inquiry, so «نوبت برای چه کسی؟» can be tried end to end without a real account.
 * Kept in localStorage; `?ins_demo_reset=1` starts over.
 */
import { useSyncExternalStore } from 'react';

export const INS_DEMO = process.env.NEXT_PUBLIC_INS_DEMO === '1';

export type DemoPerson = {
  id: string;
  name: string;
  family: string;
  national_code: string;
  gender?: string;
  cell?: string;
  is_foreigner?: string;
  created_at: string;
};
type Ins = { base: 'none' | 'tamin' | 'salamat' | 'mosalah'; supp: string; birth?: string };

const LS = 'ins_demo_people';
const SELF_LS = 'ins_demo_self';

// `?ins_demo_reset=1`: start over — the people, and the insurances and the chosen person kept from earlier tries
if (INS_DEMO && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('ins_demo_reset')) {
  try {
    [LS, SELF_LS, 'visit_price_preview_ins', 'search_for_person', 'search_person_birth'].forEach(k => window.localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

export const DEMO_SELF = { id: 'demo-self', name: 'مهدی', family: 'آزمایشی', national_code: '0012345679', cell: '09120000000', gender: 'male' };

let selfState: typeof DEMO_SELF | null = null;
export function getDemoSelf() {
  if (selfState) return selfState;
  if (typeof window === 'undefined') return DEMO_SELF;
  try {
    const raw = JSON.parse(window.localStorage.getItem(SELF_LS) || 'null');
    selfState = raw && typeof raw === 'object' ? { ...DEMO_SELF, ...raw } : { ...DEMO_SELF };
  } catch {
    selfState = { ...DEMO_SELF };
  }
  return selfState!;
}

const SEED: DemoPerson[] = [
  // legacy duplicate row repeating the account holder's own national code — filtered out by `usePeople`
  { id: 'dup-self', name: 'مهدی', family: 'آزمایشی', national_code: '0012345679', cell: '09120000000', created_at: '2026-01-07' },
  { id: 'd1', name: 'سارا', family: 'آزمایشی', national_code: '0011111127', created_at: '2026-01-06' },
  { id: 'd2', name: 'علی', family: 'آزمایشی', national_code: '0022222235', created_at: '2026-01-05' },
  { id: 'd3', name: 'پدر', family: 'آزمایشی', national_code: '0044444451', created_at: '2026-01-04' },
  { id: 'd4', name: 'رضا', family: 'آزمایشی', national_code: '0055555561', created_at: '2026-01-03' },
  { id: 'd5', name: 'مینا', family: 'آزمایشی', national_code: '0066666666', created_at: '2026-01-02' },
  { id: 'd6', name: 'مادر', family: 'آزمایشی', national_code: '', created_at: '2026-01-01' },
];
/** what the made-up inquiry answers per code; 'fail-once' fails the first time only, 'fail' always (the service is down) */
const ANSWERS: Record<string, Ins | 'fail' | 'fail-once'> = {
  '0012345679': { base: 'tamin', supp: 'none', birth: '1990-03-21' },
  // a child: the age rules (e.g. «زیر ۱۵ سال») apply
  '0011111127': { base: 'salamat', supp: 'day', birth: '2018-06-02' },
  // uninsured (matches real Luthuli NOT_DETECTED: no birthDate returned by the gateway)
  '0022222235': { base: 'none', supp: 'none' },
  '0044444451': 'fail-once',
  '0055555561': 'fail',
};
const ONCE_ANSWER: Ins = { base: 'mosalah', supp: 'none', birth: '1958-01-15' };
const NEW_PERSON_ANSWER: Ins = { base: 'tamin', supp: 'iran' };

let people: DemoPerson[] | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());
function load(): DemoPerson[] {
  if (people) return people;
  if (typeof window === 'undefined') return SEED;
  try {
    if (new URLSearchParams(window.location.search).has('ins_demo_reset')) window.localStorage.removeItem(LS);
    const v = JSON.parse(window.localStorage.getItem(LS) || 'null');
    people = Array.isArray(v) ? v : SEED;
  } catch {
    people = SEED;
  }
  return people;
}
function save(next: DemoPerson[]) {
  people = next;
  try {
    window.localStorage.setItem(LS, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  notify();
}
export function useDemoPeople(): DemoPerson[] {
  return useSyncExternalStore(
    l => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    load,
    () => SEED,
  );
}
export function demoAddPerson(d: { name: string; family: string; national_code?: string; gender?: string; cell?: string; is_foreigner?: string }): DemoPerson {
  const p: DemoPerson = {
    id: `d${Date.now()}`,
    name: d.name,
    family: d.family,
    national_code: d.national_code ?? '',
    gender: d.gender,
    cell: d.cell,
    is_foreigner: d.is_foreigner,
    created_at: new Date().toISOString(),
  };
  save([p, ...load()]);
  return p;
}
export function demoUpdatePerson(id: string, d: { name?: string; family?: string; national_code?: string; gender?: string; cell?: string; is_foreigner?: string }) {
  save(load().map(p => (p.id === id ? { ...p, ...d } : p)));
}
export function demoUpdateSelf(d: { name?: string; family?: string; national_code?: string; gender?: string }) {
  selfState = { ...getDemoSelf(), ...d };
  try {
    window.localStorage.setItem(SELF_LS, JSON.stringify(selfState));
  } catch {
    /* ignore */
  }
  notify();
}
export function demoSetNationalCode(id: string, nc: string) {
  demoUpdatePerson(id, { national_code: nc });
}

const inquiries = new Map<string, Ins | 'loading' | 'failed'>();
const failedOnce = new Set<string>();
/** the made-up inquiry, same contract as getRealInquiry: undefined while asking, 'failed', or the insurance */
export function demoInquiry(nc: string): Ins | 'failed' | undefined {
  const v = inquiries.get(nc);
  if (v && v !== 'loading') return v;
  if (v === undefined && typeof window !== 'undefined') {
    inquiries.set(nc, 'loading');
    setTimeout(() => {
      const a = ANSWERS[nc];
      let r: Ins | 'failed';
      if (a === 'fail') r = 'failed';
      else if (a === 'fail-once') {
        r = failedOnce.has(nc) ? ONCE_ANSWER : 'failed';
        failedOnce.add(nc);
      } else r = a ?? NEW_PERSON_ANSWER;
      inquiries.set(nc, r);
      notify();
    }, 600);
  }
  return undefined;
}
export function demoRetry(nc: string) {
  if (inquiries.get(nc) === 'failed') {
    inquiries.delete(nc);
    notify();
  }
}
export const subscribeDemo = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
