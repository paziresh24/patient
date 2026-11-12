import { getCookie } from 'cookies-next';
import getConfig from 'next/config';

/**
 * No-category consult-bar A/B (owner, 2026-11-11). On search pages without a specialty (e.g. /s/?text=سردرد) the bar is a
 * single line («همین الان با پزشک متخصص گفت‌وگو کنید») that goes to the online-visit list. For one bounded window, part
 * of the terminals see it drawn like the specialty bar («rich»: photos of online-visit doctors + «گفت‌وگو با پزشک») and
 * the rest today's line («plain»). Specialty pages are not in the test. The pattern is the !803 test's (removed by !807):
 * - a hash of `terminal_id` with its own salt, decided in the BROWSER only: the HTML of /s/* is shared by the CDN, so a
 *   server-side split would hand one visitor's arm to everyone. The server draws both bars; CSS keyed on
 *   `html[data-consult-bar-nocat]` shows one, and a pre-paint script sets that attribute before either bar is painted, so
 *   the page never switches from one bar to the other and React hydrates the same markup for everyone;
 * - a visitor without a terminal (first visit, crawlers) is outside the test: today's plain bar, no arm on any event;
 * - decided once per page load. When the window closes, the next search of that page load goes back to the plain bar.
 *
 * Runtime env (publicRuntimeConfig, read at process start ⇒ set in platform-gitops and restart; no rebuild):
 * - `CONSULT_BAR_NOCAT_RICH_PCT`: share 0..100 of terminals in the rich arm; the rest are the plain arm. 0, unset or not a
 *   number ⇒ the test is off and the page is exactly today's.
 * - `CONSULT_BAR_NOCAT_AB_START` / `CONSULT_BAR_NOCAT_AB_END`: the window [start, end). ISO 8601 with an explicit offset
 *   with a colon (`2026-11-12T10:00:00+03:30` or `…Z`; not `+0330`), epoch seconds (10 digits) or epoch ms (13 digits).
 *   Both required, end after start, at most 7 days apart; anything else ⇒ off. A time without a zone is refused: the
 *   server (UTC) and a phone (Tehran) would read it 3.5 hours apart.
 */

export type ConsultBarNocatArm = 'rich' | 'plain';
export type ConsultBarNocatConfig = { pct: number; start: number; end: number };

/** On <html>: `rich` | `plain` (in the test) or `off` (decided: not in the test on this page load). */
export const CONSULT_BAR_NOCAT_ATTR = 'data-consult-bar-nocat';
/** On each bar's own box: which arm it is. Present only while the test is configured. */
export const CONSULT_BAR_NOCAT_VARIANT_ATTR = 'data-consult-bar-nocat-variant';
export const CONSULT_BAR_NOCAT_MAX_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const SALT = 'consult_bar_nocat:';

export const parseConsultBarNocatPct = (raw: unknown): number => {
  const text = String(raw ?? '').trim();
  if (!/^\d+$/.test(text)) return 0;
  return Math.min(Number.parseInt(text, 10), 100);
};

export const parseConsultBarNocatTime = (raw: unknown): number | null => {
  const text = String(raw ?? '').trim();
  if (/^\d{10}$/.test(text)) return Number(text) * 1000;
  if (/^\d{13}$/.test(text)) return Number(text);
  // Only the forms every browser's Date.parse reads the same (ECMAScript date-time format; review 2026-11-11: `+0330`,
  // lowercase `z` or long fractions are V8-only and would give iPhones another config than the server ⇒ hydration mismatch).
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(text)) return null;
  const t = Date.parse(text);
  return Number.isFinite(t) ? t : null;
};

export const consultBarNocatConfig = (env: Record<string, unknown> | undefined | null): ConsultBarNocatConfig | null => {
  const pct = parseConsultBarNocatPct(env?.CONSULT_BAR_NOCAT_RICH_PCT);
  const start = parseConsultBarNocatTime(env?.CONSULT_BAR_NOCAT_AB_START);
  const end = parseConsultBarNocatTime(env?.CONSULT_BAR_NOCAT_AB_END);
  if (!pct || start === null || end === null || end <= start || end - start > CONSULT_BAR_NOCAT_MAX_WINDOW_MS) return null;
  return { pct, start, end };
};

/** The same on the server and in the browser (`__NEXT_DATA__.runtimeConfig`), so both render the same markup. */
export const runtimeConsultBarNocatConfig = (): ConsultBarNocatConfig | null => {
  try {
    return consultBarNocatConfig(getConfig()?.publicRuntimeConfig);
  } catch {
    return null;
  }
};

const fnv1a32 = (input: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};
/** MurmurHash3's finaliser: FNV-1a's low bits alone are poorly spread (doctorCardV2/experiment.ts, review 2026-10-30). */
const fmix32 = (h: number): number => {
  let x = h >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return x >>> 0;
};
/** 0..99, independent of every other split keyed on the same terminal. */
export const consultBarNocatBucket = (terminalId: string): number => fmix32(fnv1a32(`${SALT}${terminalId}`)) % 100;

export const decideConsultBarNocatArm = ({
  config,
  terminalId,
  now,
}: {
  config: ConsultBarNocatConfig | null;
  terminalId?: string | null;
  now: number;
}): ConsultBarNocatArm | null => {
  if (!config || !terminalId || now < config.start || now >= config.end) return null;
  return consultBarNocatBucket(String(terminalId)) < config.pct ? 'rich' : 'plain';
};

/**
 * Inline, before both bars in the server HTML: the same decision as `decideConsultBarNocatArm`, written on <html> before the
 * bars are painted (spec: the script and the code agree on every terminal). Only the numbers of the config are inlined.
 */
export const consultBarNocatScript = ({ pct, start, end }: ConsultBarNocatConfig): string =>
  `(function(){try{var d=document.documentElement;if(d.hasAttribute('${CONSULT_BAR_NOCAT_ATTR}'))return;var v='off',n=Date.now();` +
  `if(n>=${Math.floor(start)}&&n<${Math.floor(
    end,
  )}){var m=document.cookie.match(/(?:^|; )terminal_id=([^;]*)/),t=m?decodeURIComponent(m[1]):'';` +
  `if(t){var h=0x811c9dc5,s='${SALT}'+t;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193);}` +
  `h=h>>>0;h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;h=h>>>0;` +
  `v=(h%100)<${Math.floor(pct)}?'rich':'plain';}}d.setAttribute('${CONSULT_BAR_NOCAT_ATTR}',v);}catch(e){}})();`;

/** Shows the bar of this page load's arm; outside the test (attribute `off` or absent) only today's plain bar shows. */
export const CONSULT_BAR_NOCAT_CSS =
  `html:not([${CONSULT_BAR_NOCAT_ATTR}=rich]) [${CONSULT_BAR_NOCAT_VARIANT_ATTR}=rich]{display:none!important}` +
  `html[${CONSULT_BAR_NOCAT_ATTR}=rich] [${CONSULT_BAR_NOCAT_VARIANT_ATTR}=plain]{display:none!important}`;

type Decision = ConsultBarNocatArm | 'off';
let pageDecision: Decision | undefined;
/** tests only */
export const __resetConsultBarNocatArm = () => {
  pageDecision = undefined;
};

const setPageDecision = (value: Decision) => {
  pageDecision = value;
  document.documentElement.setAttribute(CONSULT_BAR_NOCAT_ATTR, value);
};

/**
 * The arm of this page load, or null outside the test. Adopts what the pre-paint script wrote on <html> (also `off`);
 * on a page load without it (the visitor reached /s/* by a client-side navigation) decides now, once.
 */
export const currentConsultBarNocatArm = (): ConsultBarNocatArm | null => {
  if (typeof document === 'undefined') return null;
  const config = runtimeConsultBarNocatConfig();
  if (!config) return null;
  if (pageDecision === undefined) {
    const fromScript = document.documentElement.getAttribute(CONSULT_BAR_NOCAT_ATTR);
    if (fromScript === 'rich' || fromScript === 'plain' || fromScript === 'off') pageDecision = fromScript;
    else {
      let terminalId: string | undefined;
      try {
        terminalId = getCookie('terminal_id') as string | undefined;
      } catch {
        terminalId = undefined; // a malformed cookie (decodeURIComponent throws): outside the test, like the script
      }
      setPageDecision(decideConsultBarNocatArm({ config, terminalId, now: Date.now() }) ?? 'off');
    }
  }
  return pageDecision === 'off' || pageDecision === undefined ? null : pageDecision;
};

/** Called by the bar whenever it shows a new search: the arm, and the end of the window (back to the plain bar). */
export const syncConsultBarNocatArm = (): ConsultBarNocatArm | null => {
  const arm = currentConsultBarNocatArm();
  const config = runtimeConsultBarNocatConfig();
  if (arm && config && Date.now() >= config.end) {
    setPageDecision('off');
    return null;
  }
  return arm;
};

/**
 * Spread into an event: `{ consult_bar_nocat_arm }` while this page load is in the test, nothing otherwise — also nothing from
 * the end of the window on, even before the bar on screen goes back to plain (that happens on the next search).
 */
export const consultBarNocatArmField = (): { consult_bar_nocat_arm?: ConsultBarNocatArm } => {
  try {
    const arm = currentConsultBarNocatArm();
    const config = runtimeConsultBarNocatConfig();
    return arm && config && Date.now() < config.end ? { consult_bar_nocat_arm: arm } : {};
  } catch {
    return {};
  }
};
