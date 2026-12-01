import { useEffect, useState } from 'react';

export interface VfRolloutRule {
  key: string;
  city: string;
  categories: string[];
  texts: string[];
}

export const VF_ROLLOUT_QUERIES: VfRolloutRule[] = [
  {
    key: 'isfahan/otorhinolaryngology',
    city: 'isfahan',
    categories: ['otorhinolaryngology'],
    texts: ['گوش، حلق و بینی', 'گوش و حلق و بینی'],
  },
  {
    key: 'isfahan/exp-general-surgery',
    city: 'isfahan',
    categories: ['exp-general-surgery'],
    texts: ['جراحی عمومی', 'جراحی'],
  },
  {
    key: 'mashhad/otorhinolaryngology',
    city: 'mashhad',
    categories: ['otorhinolaryngology'],
    texts: ['گوش، حلق و بینی', 'گوش و حلق و بینی'],
  },
  {
    key: 'hamedan/general-practitioner',
    city: 'hamedan',
    categories: ['general-practitioner'],
    texts: ['پزشک عمومی'],
  },
  {
    key: 'hamedan/ophthalmology',
    city: 'hamedan',
    categories: ['ophthalmology'],
    texts: ['چشم پزشکی', 'چشم‌پزشکی'],
  },
  {
    key: 'shahrekord/otorhinolaryngology',
    city: 'shahrekord',
    categories: ['otorhinolaryngology'],
    texts: ['گوش، حلق و بینی', 'گوش و حلق و بینی'],
  },
  {
    key: 'shahrekord/cardiovascular',
    city: 'shahrekord',
    categories: ['cardiovascular'],
    texts: ['قلب و عروق'],
  },
  {
    key: 'karaj/surgery',
    city: 'karaj',
    categories: ['surgery', 'exp-general-surgery'],
    texts: ['جراحی', 'جراحی عمومی'],
  },
];

export type VfRolloutArm = 'treatment' | 'control';
const ARM_COOKIE = 'p24_vf_arm';
const ARM_LS = 'p24_vf_arm';
const ARM_COOKIE_RE = /(?:^|;\s*)p24_vf_arm=(0|1)/;

const listeners = new Set<() => void>();
// A snapshot + a re-entrancy guard: Set.forEach also visits members added WHILE iterating, so a listener that
// re-registered itself (a re-render during notify) made this loop forever.
let notifying = false;
const notify = () => {
  if (notifying) return;
  notifying = true;
  try {
    [...listeners].forEach(fn => fn());
  } finally {
    notifying = false;
  }
};

export function normalizeFaText(raw: unknown): string {
  if (raw == null) return '';
  return String(raw)
    .trim()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/[،,]/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function matchVfRolloutQuery(opts: {
  params?: unknown;
  text?: unknown;
  turnType?: unknown;
}): VfRolloutRule | null {
  const turn = String(opts.turnType ?? '').trim().toLowerCase();
  if (turn === 'consult') return null;

  const arr = Array.isArray(opts.params) ? opts.params.map(x => String(x ?? '').trim().toLowerCase()).filter(Boolean) : [];
  const city = arr[0] ?? '';
  if (!city) return null;

  const seg1 = arr[1] ?? '';
  const isTextRoute = !seg1 || seg1.startsWith('q-');
  const category = isTextRoute ? '' : seg1;
  const routeText = isTextRoute && seg1.startsWith('q-') ? decodeURIComponent(seg1.slice(2)) : '';
  const normText = normalizeFaText(opts.text ?? routeText);

  for (const rule of VF_ROLLOUT_QUERIES) {
    if (rule.city !== city) continue;
    if (category && rule.categories.includes(category)) return rule;
    if (!category && normText) {
      for (const t of rule.texts) {
        if (normalizeFaText(t) === normText) return rule;
      }
    }
  }
  return null;
}

function writeArm(v: '0' | '1' | null) {
  if (typeof window === 'undefined') return;
  // Notify only on a real change. `?vf_arm=1` stays in the URL for the whole session, so this used to write and
  // notify on every read; notify() runs Set.forEach, and each listener's compute() called readOrAssignVfArm again
  // ⇒ writeArm → notify → compute → writeArm … until the stack blew ("Maximum call stack size exceeded" and a
  // white page — the treatment page was dead on production 2026-12-01 while control stayed fine).
  let changed = false;
  try {
    const cur = window.localStorage.getItem(ARM_LS);
    if (v ? cur !== v : cur !== null) changed = true;
    if (v) window.localStorage.setItem(ARM_LS, v);
    else window.localStorage.removeItem(ARM_LS);
  } catch {
    /* ignore */
  }
  document.cookie = v
    ? `${ARM_COOKIE}=${v}; path=/; max-age=1209600; samesite=lax`
    : `${ARM_COOKIE}=; path=/; max-age=0`;
  if (changed) notify();
}

export function readOrAssignVfArm(matched: VfRolloutRule | null): VfRolloutArm | null {
  if (typeof window === 'undefined' || !matched) return null;
  const qs = new URLSearchParams(window.location.search);
  const override = qs.get('vf_arm')?.trim().toLowerCase();
  if (override === 'clear' || override === 'reset') {
    writeArm(null);
  } else if (override === '1' || override === 'treatment' || override === 'on') {
    writeArm('1');
    return 'treatment';
  } else if (override === '0' || override === 'control' || override === 'off') {
    writeArm('0');
    return 'control';
  }

  const m = document.cookie.match(ARM_COOKIE_RE);
  if (m) return m[1] === '1' ? 'treatment' : 'control';
  try {
    const ls = window.localStorage.getItem(ARM_LS);
    if (ls === '1' || ls === '0') {
      document.cookie = `${ARM_COOKIE}=${ls}; path=/; max-age=1209600; samesite=lax`;
      return ls === '1' ? 'treatment' : 'control';
    }
  } catch {
    /* ignore */
  }

  // Default is CONTROL, never a random split: the new ranking/sort/price UI must reach nobody but an
  // explicit tester (`?vf_arm=1` / `?vf_rank=<token>`). A random arm here would have put half of the real
  // visitors of these eight queries on an unreviewed ranking for as long as the cookie lived.
  return 'control';
}

export function readVfRolloutForLocation(): { matchedQuery: string | null; arm: VfRolloutArm | null } {
  if (typeof window === 'undefined') return { matchedQuery: null, arm: null };
  const url = new URL(window.location.href);
  if (!url.pathname.startsWith('/s/')) return { matchedQuery: null, arm: null };
  const segs = url.pathname.replace(/^\/s\//, '').replace(/\/+$/, '').split('/').filter(Boolean).map(s => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  });
  const matched = matchVfRolloutQuery({
    params: segs,
    text: url.searchParams.get('text') ?? undefined,
    turnType: url.searchParams.get('turn_type') ?? undefined,
  });
  if (!matched) return { matchedQuery: null, arm: null };
  const arm = readOrAssignVfArm(matched);
  return { matchedQuery: matched.key, arm };
}

export function useVfRollout(params?: unknown, query?: Record<string, any>): {
  matchedQuery: string | null;
  arm: VfRolloutArm | null;
  active: boolean;
} {
  const [state, setState] = useState<{ matchedQuery: string | null; arm: VfRolloutArm | null }>({
    matchedQuery: null,
    arm: null,
  });

  const paramsKey = Array.isArray(params) ? params.join('/') : '';
  const textVal = String(query?.text ?? '');
  const turnVal = String(query?.turn_type ?? '');
  const armOverride = String(query?.vf_arm ?? '');

  useEffect(() => {
    const compute = () => {
      const matched = paramsKey
        ? matchVfRolloutQuery({ params: paramsKey.split('/'), text: textVal || undefined, turnType: turnVal || undefined })
        : null;
      if (!matched) {
        setState({ matchedQuery: null, arm: null });
        return;
      }
      const arm = readOrAssignVfArm(matched);
      setState({ matchedQuery: matched.key, arm });
    };
    compute();
    listeners.add(compute);
    return () => {
      listeners.delete(compute);
    };
  }, [paramsKey, textVal, turnVal, armOverride]);

  return {
    matchedQuery: state.matchedQuery,
    arm: state.arm,
    active: state.arm === 'treatment',
  };
}

export function useVfRolloutActive(): boolean {
  const [active, setActive] = useState(false);
  useEffect(() => {
    let last: boolean | null = null;
    const check = () => {
      const next = readVfRolloutForLocation().arm === 'treatment';
      // only re-render on a real flip: setActive with the same value is a no-op, but this keeps the listener
      // from re-entering through the state update on every notify.
      if (next !== last) {
        last = next;
        setActive(next);
      }
    };
    check();
    listeners.add(check);
    return () => {
      listeners.delete(check);
    };
  }, []);
  return active;
}

export function vfRolloutSplunkTags(): Record<string, string> {
  const { matchedQuery, arm } = readVfRolloutForLocation();
  if (!matchedQuery || !arm) return {};
  return {
    vf_exp_arm: arm,
    vf_exp_query: matchedQuery,
  };
}

export function buildProfileCacheKey(insBasic: string, insSupp: string, age: number): string {
  const safeBase = (insBasic || 'none').replace(/[^a-z0-9_-]/gi, '') || 'none';
  const safeSupp = (insSupp || 'none').replace(/[^a-z0-9_-]/gi, '') || 'none';
  const safeAge = Number.isFinite(age) ? Math.max(0, Math.min(120, Math.round(age))) : 30;
  return `${safeBase}.${safeSupp}.a${safeAge}`;
}
