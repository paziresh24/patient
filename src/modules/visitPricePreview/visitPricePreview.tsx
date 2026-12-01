/**
 * Preview of free in-person visit pricing («آزادسازی قیمت ویزیت حضوری», item 3: what the patient gains).
 *
 * Two audiences. (1) A doctor's office that Luthuli rolled out («آزادسازی حق ویزیت», price list `rollout: true`): the
 * real price and the real screens below are on for EVERY patient, no flag (realPrice.ts decides; the booking itself
 * goes the new way only through useVisitFeeV2On at «ثبت نوبت»). (2) Everyone else: SAMPLE values, as follows.
 *
 * Off for everyone by default, on production too. A viewer turns it on for their own browser with
 * `?visit_price_preview=1` on any page (stored in localStorage + cookie) and off with
 * `?visit_price_preview=0` or the ✕ on the floating bar. A preview build (NEXT_PUBLIC_VISIT_PRICE_PREVIEW=1)
 * starts with it on. The server never renders it (no hydration difference for anyone): every piece
 * decides on the client after mount. Doctors cannot set an
 * in-person price yet, so the price, the payment place, the accepted insurances and the cancellation
 * policy are SAMPLE values derived from the doctor's slug (the same doctor shows the same values on the
 * card, the profile and the booking page). Nothing is sent to the backend; booking itself is unchanged.
 *
 * Owner decisions (2026-11-07) this follows:
 * - the price the doctor sets is the whole price — no deposit («بیعانه») in this scheme;
 * - no blanket money-back promise; Paziresh24 backs the doctor's own cancellation policy;
 * - the patient sees the cancellation policy before committing;
 * - insurance belongs to the person the visit is for (the account holder or a family member), so it is
 *   entered per person, by the patient, on the «select patient» step — the button must not suggest the
 *   system looks it up by itself;
 * - «what the visit includes» is a later step, not shown here.
 */
import Button from '@/common/components/atom/button/button';
import { supportChatPath } from '@/modules/hami/supportLink';
import Modal from '@/common/components/atom/modal/modal';
import { TomanPrice } from '@/common/components/atom/toman/toman';
import { compactTopTitle } from '@/modules/search/components/productCard/topTitle';
import Text from '@/common/components/atom/text/text';
import EditIcon from '@/common/components/icons/edit';
import Router from 'next/router';
import { Plus, ShieldCheck, ShieldPlus } from 'lucide-react';
import { isFilterSheetPreviewOn, useFilterSheetPersonal } from '@/modules/search/hooks/useFilterSheetPreview';
import { useVfRolloutActive } from './vfRollout';
import { INS_DEMO } from './insDemo';
import { CENTERS } from '@/common/types/centers';
import { getVisitFeeV2Price, subscribeVisitFeeV2Price } from '@/modules/visitFeeV2/visitFeeV2';
import {
  adoptVisitFeeV2Book,
  getRealInquiry,
  getRealService,
  getRealShare,
  isVisitFeeV2Book,
  realPriceState,
  subscribeRealPrice,
} from '@/modules/visitFeeV2/realPrice';
import { markFromSearchCard } from '@/modules/booking/utils/fromSearchCard';
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'visit_price_preview';

export const isPreviewBuild = () => process.env.NEXT_PUBLIC_VISIT_PRICE_PREVIEW === '1';

/**
 * Preview host only (never on *.paziresh24.com): the platform APIs answer CORS only for paziresh24
 * origins, so browser calls to them are sent through the preview server's relay (/__p/<host>/…).
 */
if (typeof window !== 'undefined' && isPreviewBuild() && !/paziresh24\.com$/.test(window.location.hostname)) {
  const rewrite = (u: unknown) => (typeof u === 'string' ? u.replace(/^https:\/\/([a-z0-9.-]+\.paziresh24\.com)(?=\/|$)/i, '/__p/$1') : u);
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: any[]) {
    return (open as any).call(this, method, rewrite(String(url)), ...rest);
  } as any;
  const f = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
    f(typeof input === 'string' || input instanceof URL ? (rewrite(String(input)) as string) : input, init)) as typeof fetch;
}

const COOKIE_RE = /(?:^|;\s*)visit_price_preview=(on|off)/;
const VF_RANK_STORAGE_KEY = 'p24_vf_rank_token';
const VF_RANK_COOKIE_RE = /(?:^|;\s*)p24_vf_rank_token=([A-Za-z0-9_-]{6,64})/;
const VF_RANK_TOKEN_RE = /^[A-Za-z0-9_-]{6,64}$/;

function writeVfRankToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(VF_RANK_STORAGE_KEY, token);
    else window.localStorage.removeItem(VF_RANK_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  document.cookie = token
    ? `p24_vf_rank_token=${encodeURIComponent(token)}; path=/; max-age=2592000; samesite=lax`
    : 'p24_vf_rank_token=; path=/; max-age=0';
}

export function clearVfRankToken() {
  if (typeof window === 'undefined') return;
  writeVfRankToken(null);
}

/** Client only: opt-in token from `?vf_rank=<token>` persisted in browser storage (never hardcoded, null on server). */
export function readVfRankToken(): string | null {
  if (typeof window === 'undefined') return null;
  const q = new URLSearchParams(window.location.search).get('vf_rank')?.trim() ?? null;
  if (q === '0' || q === 'off' || q === 'exit' || q === 'false') {
    writeVfRankToken(null);
    return null;
  }
  if (q && VF_RANK_TOKEN_RE.test(q)) {
    writeVfRankToken(q);
    return q;
  }
  let v: string | null = null;
  try {
    v = window.localStorage.getItem(VF_RANK_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  if (!v) v = document.cookie.match(VF_RANK_COOKIE_RE)?.[1] ?? null;
  return v && VF_RANK_TOKEN_RE.test(v) ? v : null;
}

export function useVfRankToken(): string | null {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => setToken(readVfRankToken()), []);
  return token;
}

export type VfServerInPersonPrice = {
  member?: boolean;
  matched_pay_irr?: number | null;
  list_min_irr?: number | null;
  supp_invoice?: boolean;
  refused?: boolean;
};

const vfServerPricesBySlug = new Map<string, VfServerInPersonPrice>();
export function setVfServerPricesFromSearch(results: Array<{ slug?: string; vf_inperson_price?: VfServerInPersonPrice }> | undefined) {
  if (!Array.isArray(results)) return;
  for (const item of results) {
    if (item?.slug && item?.vf_inperson_price) {
      vfServerPricesBySlug.set(String(item.slug), item.vf_inperson_price);
    }
  }
}
export function getVfServerPrice(slug: string | undefined): VfServerInPersonPrice | undefined {
  return slug ? vfServerPricesBySlug.get(slug) : undefined;
}

function writeMode(v: 'on' | 'off' | null) {
  try {
    if (v) window.localStorage.setItem(STORAGE_KEY, v);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  document.cookie = v ? `visit_price_preview=${v}; path=/; max-age=2592000; samesite=lax` : 'visit_price_preview=; path=/; max-age=0';
}

/** 'on' / 'off' once the viewer opted in (query param), null when they never did. Client only. */
function readMode(): 'on' | 'off' | null {
  const q = new URLSearchParams(window.location.search).get('visit_price_preview');
  if (q === '1' || q === 'on') writeMode('on');
  if (q === '0' || q === 'exit') writeMode(null);
  let v: string | null = null;
  try {
    v = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  if (!v) v = document.cookie.match(COOKIE_RE)?.[1] ?? null;
  return v === 'on' || v === 'off' ? v : null;
}

/** Client only; false on the server so the server HTML is the same for every visitor. */
export function isVisitPricePreviewOn(): boolean {
  if (typeof window === 'undefined') return false;
  const m = readMode();
  return m ? m === 'on' : isPreviewBuild();
}

export function useClientFlag() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(isVisitPricePreviewOn()), []);
  return on;
}

/* ---------- sample data ---------- */

export type PayPlace = 'online' | 'office';
// «خدمات درمانی» merged into «بیمه سلامت» (owner 2026-11-08): one base insurer
export type BaseIns = 'none' | 'tamin' | 'salamat' | 'mosalah';
/**
 * Supplementary insurers: the catalog of the insurance service (Biko, src/modules/insurance/catalog.js, 2026-10-05)
 * — key, name, logo file type. Logos are that service's public files.
 */
export const SUPP_CATALOG: [string, string, 'svg' | 'jpg'][] = [
  ['atieh-sazan-hafez', 'بیمه آتیه سازان حافظ', 'svg'],
  ['arman', 'بیمه آرمان', 'svg'],
  ['asmari', 'بیمه آسماری', 'svg'],
  ['asia', 'بیمه آسیا', 'svg'],
  ['alborz', 'بیمه البرز', 'svg'],
  ['iran', 'بیمه ایران', 'svg'],
  ['iran-moein', 'بیمه ایران معین', 'svg'],
  ['baran', 'بیمه باران', 'svg'],
  ['bank-tejarat', 'بیمه بانک تجارت', 'jpg'],
  ['refah-kargaran', 'بیمه بانک رفاه', 'jpg'],
  ['bank-sepah', 'بیمه بانک سپه', 'jpg'],
  ['bank-saderat', 'بیمه بانک صادرات', 'jpg'],
  ['sanat-va-madan', 'بیمه بانک صنعت و معدن', 'jpg'],
  ['bank-markazi', 'بیمه بانک مرکزی', 'jpg'],
  ['bank-maskan', 'بیمه بانک مسکن', 'jpg'],
  ['bank-melat', 'بیمه بانک ملت', 'jpg'],
  ['bank-meli', 'بیمه بانک ملی', 'jpg'],
  ['bank-keshavarzi', 'بیمه بانک کشاورزی', 'jpg'],
  ['tejaratno', 'بیمه تجارت نو', 'svg'],
  ["ta'avon", 'بیمه تعاون', 'svg'],
  ['toseeh', 'بیمه توسعه', 'svg'],
  ['bimeh-tosse-taeavon', 'بیمه تکمیلی بانک توسعه و تعاون', 'jpg'],
  ['hafez', 'بیمه حافظ', 'svg'],
  ['hekmat-saba', 'بیمه حکمت صبا', 'svg'],
  ['khavarmianeh', 'بیمه خاورمیانه', 'svg'],
  ['dana', 'بیمه دانا', 'svg'],
  ['day', 'بیمه دی', 'svg'],
  ['shahrdari', 'بیمه دفترچه شهرداری', 'jpg'],
  ['razi', 'بیمه رازی', 'svg'],
  ['saman', 'بیمه سامان', 'svg'],
  ['sarmad', 'بیمه سرمد', 'svg'],
  ['sina', 'بیمه سینا', 'svg'],
  ['naft-shaghelin', 'بیمه شرکت نفت', 'jpg'],
  ['ma', 'بیمه ما', 'svg'],
  ['moallem', 'بیمه معلم', 'svg'],
  ['mellat', 'بیمه ملت', 'svg'],
  ['mihan', 'بیمه میهن', 'svg'],
  ['novin', 'بیمه نوین', 'svg'],
  ['parsian', 'بیمه پارسیان', 'svg'],
  ['pasargad', 'بیمه پاسارگاد', 'svg'],
  ['karafarin', 'بیمه کارآفرین', 'svg'],
  ['kosar', 'بیمه کوثر', 'svg'],
  ['sos', 'بیمه SOS', 'jpg'],
];
export type SuppIns = string; // 'none' or a catalog key

export const BASE_LABEL: Record<BaseIns, string> = {
  none: 'بیمه آزاد',
  tamin: 'تامین اجتماعی',
  salamat: 'بیمه سلامت',
  mosalah: 'نیروهای مسلح',
};
export const SUPP_LABEL: Record<SuppIns, string> = { none: 'ندارد', ...Object.fromEntries(SUPP_CATALOG.map(([k, n]) => [k, n])) };
const LOGO_BUCKET = 'https://bimehnama.s3.ir-thr-at1.arvanstorage.ir/';
const BASE_LOGO: Partial<Record<BaseIns, string>> = { tamin: 'tamin', salamat: 'salamat', mosalah: 'niruhaye-mosalah' };
export const baseLogo = (k: BaseIns) => (BASE_LOGO[k] ? `${LOGO_BUCKET}base%2F${BASE_LOGO[k]}-insurance.svg` : undefined);
export const suppLogo = (k: SuppIns) => {
  const row = SUPP_CATALOG.find(r => r[0] === k);
  return row ? `${LOGO_BUCKET}insurances%2F${encodeURIComponent(row[0])}-insurance.${row[2]}` : undefined;
};
/* keys this preview saved before the catalog */
const OLD_SUPP: Record<string, SuppIns> = { dey: 'day', atieh: 'atieh-sazan-hafez' };

export interface CancelRule {
  text: string;
}

export interface VisitPrice {
  price: number; // toman — the whole price the doctor set
  places: PayPlace[];
  base: BaseIns[]; // accepted basic insurances
  supp: SuppIns[]; // accepted supplementary insurances
  baseCover: number; // toman the accepted basic insurance pays
  cancel: { hours: number; self: string };
  /** the prepaid test doctor (visitFeeV2): priced by Luthuli, not by the sample rule above */
  real?: { slug: string; serviceId: string; paidToman?: number; vatToman?: number };
}

/** «/dr/<slug>/», an encoded URL or a bare slug → the bare decoded slug. */
export function normaliseSlug(raw: unknown): string {
  let s = String(raw ?? '');
  try {
    s = decodeURIComponent(s);
  } catch {
    /* keep as is */
  }
  const m = s.match(/\/dr\/([^/?#]+)/);
  if (m) s = m[1];
  return s.replace(/^\/+|\/+$/g, '').trim();
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// plain, human wording (owner 2026-11-08); the doctor-cancels line comes first, it reassures
// the owner's own wording (2026-11-08)
const DOCTOR_CANCELS = 'بازگشت کل وجه در صورت لغو نوبت توسط پزشک یا عدم حضور وی.';
const CANCEL_POLICIES = [
  {
    hours: 24,
    self: 'بازگشت کل وجه پرداختی در صورت لغو نوبت توسط شما تا ۲۴ ساعت قبل از زمان نوبت.',
  },
  {
    hours: 3,
    self: 'بازگشت کل وجه پرداختی در صورت لغو نوبت توسط شما تا ۳ ساعت قبل از زمان نوبت.',
  },
];

/* For trying both factor forms on any doctor: ?vpp_place=online|office (this tab only), ?vpp_place=0 drops it. */
const SS_PLACE = 'visit_price_preview_place';
function placeOverride(): PayPlace | null {
  if (typeof window === 'undefined') return null;
  try {
    const m = window.location.search.match(/[?&]vpp_place=(online|office|0)(?:&|$)/);
    if (m) m[1] === '0' ? sessionStorage.removeItem(SS_PLACE) : sessionStorage.setItem(SS_PLACE, m[1]);
    const v = sessionStorage.getItem(SS_PLACE);
    return v === 'online' || v === 'office' ? v : null;
  } catch {
    return null;
  }
}

/**
 * The test doctor on the real prepaid flow («آزادسازی حق ویزیت», visitFeeV2): the same preview screens, priced
 * with that booking's real numbers (service price, then Luthuli's quote and Katibe's total). No sample for it.
 */
function realVisitPrice(slug: string): VisitPrice | null {
  // a doctor this page registered (profile/booking know owner/server); Luthuli's rollout key decides the office.
  // Luthuli's price list: the service of this booking (or the doctor's cheapest in-person visit), its payment place
  // and the insurers its price rules name — the doctor's «طرف قرارداد»
  const svc = getRealService(slug);
  if (!svc) return null;
  const quoted = getVisitFeeV2Price(slug); // after the quote: its refund hours (and the amount, used on factor/receipt)
  const hours = quoted && quoted.cancel_hours !== undefined ? quoted.cancel_hours : 5; // 5: p24core's default
  return {
    price: Math.round(svc.list_rial / 10),
    places: [svc.place],
    base: svc.base === 'any' ? (['tamin', 'salamat', 'mosalah'] as BaseIns[]) : (svc.base as BaseIns[]),
    supp: svc.supp === 'any' ? SUPP_CATALOG.map(([k]) => k) : svc.supp,
    baseCover: 0,
    cancel: {
      hours: hours ?? 0,
      self: hours
        ? `بازگشت کل وجه پرداختی در صورت لغو نوبت توسط شما تا ${fa(hours)} ساعت قبل از زمان نوبت.`
        : 'در صورت لغو نوبت توسط شما، وجه پرداختی بازگردانده نمی‌شود.',
    },
    real: { slug, serviceId: svc.id },
  };
}

/** Sample price for one doctor; null when there is nothing to seed it with. */
export function sampleVisitPrice(slugLike: unknown): VisitPrice | null {
  const slug = normaliseSlug(slugLike);
  if (!slug) return null;
  // a registered doctor: nothing until Luthuli's key is known; a rolled-out office in this context ⇒ the real price
  const state = realPriceState(slug);
  if (state === 'loading') return null;
  if (state === 'ready') {
    const real = realVisitPrice(slug);
    if (real) return real;
  }
  const h = hash(slug);
  const price = 300_000 + (h % 13) * 50_000;
  // the doctor sets one payment place (owner 2026-11-07: never the patient's choice)
  const placeSets: PayPlace[][] = [['online'], ['office']];
  // a doctor usually takes the base insurers and only some supplementary ones (owner 2026-11-08)
  const baseSets: BaseIns[][] = [
    ['tamin', 'salamat', 'mosalah'],
    ['tamin', 'salamat'],
  ];
  const suppSets: SuppIns[][] = [
    ['day', 'iran', 'asia'],
    ['atieh-sazan-hafez', 'dana'],
    ['day', 'iran', 'atieh-sazan-hafez', 'parsian', 'alborz'],
    ['sina', 'razi', 'saman'],
  ];
  return {
    price,
    places: (o => (o ? [o] : placeSets[(h >>> 4) % placeSets.length]))(placeOverride()),
    base: baseSets[(h >>> 6) % baseSets.length],
    supp: suppSets[(h >>> 8) % suppSets.length],
    baseCover: 135_000,
    cancel: CANCEL_POLICIES[(h >>> 10) % CANCEL_POLICIES.length],
  };
}

/**
 * The price a screen may show: the real one (rolled-out office) for everyone, a sample only to the opted-in viewer.
 */
export function shownVisitPrice(on: boolean, slugLike: unknown): VisitPrice | null {
  const p = sampleVisitPrice(slugLike);
  return p && (on || p.real) ? p : null;
}

/** The booking steps' pieces (patient card, amount next to «ادامه»): the preview, or this booking's office is rolled out. */
export function useVisitPriceOn(slugLike: unknown): boolean {
  const on = useClientFlag();
  usePreviewStore(); // re-read once Luthuli's key or the chosen office changes
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return on || (mounted && !!sampleVisitPrice(slugLike)?.real);
}

/** Persian digits with «٬» grouping, built by hand: Node and the browser format fa-IR differently (hydration mismatch). */
export const fa = (n: number) =>
  String(Math.round(n))
    .replace(/\B(?=(\d{3})+(?!\d))/g, '٬')
    .replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const placeText: Record<PayPlace, string> = { online: 'پرداخت آنلاین', office: 'پرداخت در مطب' };
/** The one payment place the doctor set: «پرداخت آنلاین» or «پرداخت در مطب». */
export const placesText = (places: PayPlace[]) => placeText[places[0]];

/* ---------- per-person insurance (entered by the patient, kept for this preview only) ---------- */

export function resolvePersonAge(ins?: PersonIns | null): number {
  if (typeof ins?.age === 'number' && Number.isFinite(ins.age) && ins.age >= 0 && ins.age <= 120) {
    return Math.round(ins.age);
  }
  if (ins?.birth) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ins.birth).trim());
    if (m) {
      const y = Number(m[1]);
      if (y > 1900) {
        const now = new Date();
        let a = now.getFullYear() - y;
        const mm = Number(m[2]);
        const dd = Number(m[3]);
        if (now.getMonth() + 1 < mm || (now.getMonth() + 1 === mm && now.getDate() < dd)) a -= 1;
        if (a >= 0 && a <= 120) return a;
      }
    }
  }
  return 30;
}

export interface PersonIns {
  base: BaseIns;
  supp: SuppIns;
  /** only on an entry that came from the automatic inquiry: the national code it was asked with (a changed code makes it stale) */
  nc?: string;
  /** date of birth (YYYY-MM-DD), from the inquiry or typed by the patient: its age prices age rules (Luthuli `patient_age`) */
  birth?: string;
}
/** forWhom: who the search is for — the account holder (undefined) or one of their family members (`sub:<id>`), and that person's name */
type Store = { selected?: string; slug?: string; ins: Record<string, PersonIns>; forWhom?: string; forName?: string };
let store: Store = { ins: {} };
/** the current state, for the «نوبت برای چه کسی؟» page (searchPerson.tsx) */
export const getStore = () => store;
const listeners = new Set<() => void>();
const LS_INS = 'visit_price_preview_ins';
const LS_FOR = 'search_for_person';
function load() {
  if (typeof window === 'undefined') return;
  try {
    const v = JSON.parse(window.localStorage.getItem(LS_INS) || '{}');
    const ins: Record<string, PersonIns> = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    // entries saved before the merge of «خدمات درمانی» into «بیمه سلامت»
    Object.values(ins).forEach(i => {
      if ((i?.base as string) === 'khadamat') i.base = 'salamat';
      if (i && OLD_SUPP[i.supp]) i.supp = OLD_SUPP[i.supp];
    });
    store = { ...store, ins };
    const f = JSON.parse(window.localStorage.getItem(LS_FOR) || '{}');
    if (f && typeof f.key === 'string')
      store = { ...store, forWhom: f.key.replace(/^sub:/, ''), forName: typeof f.name === 'string' ? f.name : undefined };
  } catch {
    /* ignore */
  }
  try {
    const b = JSON.parse(window.sessionStorage.getItem(SS_BOOKING) || '{}');
    store = {
      ...store,
      selected: typeof b.selected === 'string' ? b.selected : undefined,
      slug: typeof b.slug === 'string' ? b.slug : undefined,
    };
  } catch {
    /* ignore */
  }
}
const SS_BOOKING = 'visit_price_preview_booking';
let loaded = false;
export function emit(next: Store) {
  store = next;
  try {
    window.localStorage.setItem(LS_INS, JSON.stringify(store.ins));
    window.localStorage.setItem(LS_FOR, JSON.stringify(store.forWhom ? { key: store.forWhom, name: store.forName } : {}));
    window.sessionStorage.setItem(SS_BOOKING, JSON.stringify({ selected: store.selected, slug: store.slug }));
  } catch {
    /* ignore */
  }
  listeners.forEach(l => l());
}
export function usePreviewStore(): Store {
  return useSyncExternalStore(
    l => {
      if (!loaded) {
        load();
        loaded = true;
      }
      listeners.add(l);
      // the test doctor's real price changes after the quote: a new snapshot so the screens re-read it
      const bump = () => {
        store = { ...store };
        l();
      };
      const offPrice = subscribeVisitFeeV2Price(bump);
      const offReal = subscribeRealPrice(bump);
      return () => {
        listeners.delete(l);
        offPrice();
        offReal();
      };
    },
    () => store,
    () => store,
  );
}
/** The patient picked on the booking page, and that doctor — read again by the factor (payment) page. */
export const setSelectedPatient = (id: unknown, slug?: unknown, isHolder?: boolean) => {
  if (!isVisitPricePreviewOn() && !sampleVisitPrice(slug)?.real) return;
  const s = normaliseSlug(slug);
  const key = id == null ? undefined : String(id);
  // the account holder starts from the insurance chosen on the search page, everywhere after this step too
  const ins = key && isHolder && !store.ins[key] && store.ins[SELF] ? { ...store.ins, [key]: store.ins[SELF] } : store.ins;
  emit({ ...store, ins, selected: key, ...(s ? { slug: s } : {}) });
};

/** What this person pays with their own insurance at this doctor (estimate). */
export function personShare(p: VisitPrice, ins?: PersonIns) {
  if (p.real) {
    // real doctor: the amount Luthuli quoted for this booking, else its estimate for this person's insurance
    const estimate = p.real.paidToman ?? (() => {
      const rial = getRealShare(p.real.slug, p.real.serviceId, ins);
      return rial === undefined ? undefined : Math.round(rial / 10);
    })();
    const share = estimate ?? p.price;
    const usedReal: string[] = [];
    if (share < p.price && ins && ins.base !== 'none' && p.base.includes(ins.base)) usedReal.push(BASE_LABEL[ins.base]);
    if (share < p.price && ins && ins.supp !== 'none' && p.supp.includes(ins.supp)) usedReal.push(SUPP_LABEL[ins.supp]);
    return { share: Math.max(share, 0), used: usedReal };
  }
  let share = p.price;
  const used: string[] = [];
  if (ins && ins.base !== 'none' && p.base.includes(ins.base)) {
    share -= p.baseCover;
    used.push(BASE_LABEL[ins.base]);
  }
  if (ins && ins.supp !== 'none' && p.supp.includes(ins.supp)) {
    share -= Math.round((share * 0.6) / 1000) * 1000;
    used.push(SUPP_LABEL[ins.supp]);
  }
  return { share: Math.max(share, 0), used };
}

/** The account holder's own insurance (entered on the patient step) — what search and the profile price with. */
/**
 * What the automatic insurance inquiry found for a person (sample): the flow inquires everyone it does not know
 * yet, so on the patient step most people already carry a base insurer and some a supplementary one
 * (owner 2026-11-08). The patient's own choice always wins.
 */
export function inquiredIns(personId: unknown): PersonIns {
  const h = hash(`ins:${String(personId ?? '')}`);
  const bases: BaseIns[] = ['tamin', 'salamat', 'tamin', 'salamat', 'mosalah', 'tamin', 'salamat', 'none'];
  const supps: SuppIns[] = ['none', 'day', 'iran', 'none', 'atieh-sazan-hafez', 'dana', 'asia', 'parsian'];
  return { base: bases[h % bases.length], supp: supps[(h >>> 5) % supps.length] };
}

export function useViewerIns(): PersonIns | undefined {
  const st = usePreviewStore();
  return st.ins[st.forWhom ?? SELF];
}
/** The family member chosen on search (its id), read once by the booking step's «انتخاب بیمار» — undefined for the account holder. */
export function searchForPersonId(): string | undefined {
  // only for the owner's personal preview of the new filters, where the person is chosen
  if (typeof window === 'undefined' || !isFilterSheetPreviewOn()) return undefined;
  try {
    const f = JSON.parse(window.localStorage.getItem(LS_FOR) || '{}');
    return typeof f.key === 'string' && f.key && f.key !== SELF ? f.key.replace(/^sub:/, '') : undefined;
  } catch {
    return undefined;
  }
}
/** the key whose insurance search prices with: the chosen family member, else the account holder */
export const activeKey = () => store.forWhom ?? SELF;
export const SELF = 'self';

/** A final price: the doctor's price struck through and the price for this person, or just the price. */
export function PriceTag({ p, ins }: { p: VisitPrice; ins?: PersonIns }) {
  const { share } = personShare(p, ins);
  if (share >= p.price) return <TomanPrice>{fa(p.price)}</TomanPrice>;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <s className="font-normal text-slate-400">{fa(p.price)}</s>
      <TomanPrice>{fa(share)}</TomanPrice>
    </span>
  );
}

/* ---------- search sort: «ارزان‌ترین ویزیت حضوری» ---------- */

export const PREVIEW_SORT = 'inperson_price_asc';

export function previewOrderItems<T extends Record<string, unknown>>(orderItems: T, on: boolean): T {
  if (!on) return orderItems;
  return { ...orderItems, [PREVIEW_SORT]: 'ارزان‌ترین ویزیت حضوری' };
}

/** Cheapest in-person visit first (the viewer's own price); items without a doctor slug keep their place at the end. */
export function sortByInPersonPrice<T>(items: T[], ins?: PersonIns): T[] {
  const priced = items.map((it, i) => {
    const p = sampleVisitPrice((it as any)?.url ?? (it as any)?.slug);
    return { it, i, v: p ? personShare(p, ins).share : Number.POSITIVE_INFINITY };
  });
  return priced.sort((a, b) => a.v - b.v || a.i - b.i).map(x => x.it);
}

/* ---------- search card, two boxes: each service's price and payment terms inside its own box ---------- */

const TOMAN_RE = /^([\s\S]*?)([\d۰-۹][\d۰-۹,٬.]*)\s*تومان\s*$/;
/** «ویزیت آنلاین» button (the card's own action buttons carry only a title and a URL). */
export const isOnlineAction = (b: any) => /آنلاین/.test(String(b?.title ?? ''));
/** «نوبت‌دهی» / «دریافت نوبت» / «نوبت حضوری» button. */
export const isBookingAction = (b: any) => !isOnlineAction(b) && /نوبت/.test(String(b?.title ?? ''));

const ChatIcon = () => (
  <svg
    viewBox="0 0 24 24"
    width="13"
    height="13"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
  </svg>
);
const BuildingIcon = () => (
  <svg
    viewBox="0 0 24 24"
    width="13"
    height="13"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M5 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M16 10h2a2 2 0 0 1 2 2v9M3 21h18M9 7h3M9 11h3M9 15h3" />
  </svg>
);
const InfoIcon = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </svg>
);

type BoxKind = 'online' | 'office';

/* The card's «نوبت‌دهی» opens the doctor's profile, where the in-person box sits below the fold: a tap on it from
   the preview card asks the profile to bring that box into view once (this tab only). */
const SS_TO_PRESENCE = 'visit_price_preview_to_presence';

type TapCenter = { id: string; name: string; address?: string; user_center_id?: string };

/** The booking link the profile's in-person button builds: centre, and the service when there is only one. */
async function bookingHref(slug: string, center: TapCenter): Promise<string> {
  const base = `/booking/${encodeURIComponent(slug)}?centerId=${encodeURIComponent(center.id)}`;
  try {
    // loaded on tap only: the API client is heavy and the card renders everywhere
    const { getDoctorCenterServices } = await import('@/common/apis/services/doctor/getDoctorCenterServices');
    const { mapDoctorCenterServices, isBookableMappedCenterService, isInvalidProfileServiceId } = await import(
      '@/modules/booking/functions/mapDoctorCenterServices'
    );
    const services = mapDoctorCenterServices(await getDoctorCenterServices(slug, center.id), center.user_center_id).filter(
      s => isBookableMappedCenterService(s) && !isInvalidProfileServiceId(s.id),
    );
    return services.length === 1 ? `${base}&serviceId=${encodeURIComponent(String(services[0].id))}` : base;
  } catch {
    return base;
  }
}

/**
 * The search card's in-person button skips the profile (owner 2026-11-08) but keeps the profile button's steps:
 * one in-person centre → straight to booking at that centre (and its service when it has one); several → the
 * same «انتخاب مرکز درمانی» sheet first. The online-visit centre never counts.
 */
const SAMAN_TAP_WAIT_MS = 3000;
/** Saman's per-centre availability for one doctor, or null when it fails or takes longer than SAMAN_TAP_WAIT_MS. */
async function samanOrNull(slug: string) {
  try {
    const { samanDoctorAvailabilityStatus } = await import('@/common/apis/services/booking/samanDoctorAvailabilityStatus');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>(res => (timer = setTimeout(() => res(null), SAMAN_TAP_WAIT_MS)));
    const data = await Promise.race([samanDoctorAvailabilityStatus(slug).catch(() => null), late]);
    clearTimeout(timer);
    return data && Array.isArray(data.centers) ? data : null;
  } catch {
    return null;
  }
}

/** `openOnly`: only our search-card rollout (doctorCardV2 `live`) — Mr. Ghane's price preview keeps its own list (owner 2026-11-19). */
export function BookingTapMark({ slug, openOnly = false }: { slug: unknown; openOnly?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [centers, setCenters] = useState<TapCenter[] | null>(null);
  const [busy, setBusy] = useState(false);
  const tapping = useRef(false);
  const go = async (s: string, c: TapCenter) => {
    setBusy(true);
    try {
      const href = await bookingHref(s, c);
      markFromSearchCard(s);
      // Chosen in the sheet on a phone: the sheet's own history entry (`?sheets=vpp-centers`) becomes the booking page, so
      // Back goes straight to the results where they were. Left behind (push), that entry sat between the two and Back
      // sometimes landed on it — the list jumped up (owner 2026-11-11: «بک زدیم یکم اسکرول صفحه نتایج سرچ میره بالا»).
      const onSheetEntry = (new URLSearchParams(window.location.search).get('sheets') ?? '').split(',').includes('vpp-centers');
      await (onSheetEntry ? Router.replace(href) : Router.push(href));
    } catch {
      // the navigation threw (a cancelled one resolves false and fires routeChangeError instead): the sheet works again
      setBusy(false);
    }
  };
  // Mohammad 2026-11-10: «مودالِ مطب‌ها باز میشه و اگر انتخابش کنیم هنوز می‌مونه». The search page is kept alive (KeepAlivePages)
  // and the sheet is a portal on <body>: without this it stayed open over the booking page and, on Back, open and disabled.
  // It closes once the booking page is reached (not at routeChangeStart: on mobile the sheet's own history entry would then
  // be popped while Next is still moving, which can bounce the visitor back), and it is usable again if that navigation fails.
  useEffect(() => {
    const done = () => {
      setCenters(null);
      setBusy(false);
    };
    const failed = () => setBusy(false);
    const events = Router.events; // always there in the app; absent only where the router is stubbed
    if (!events) return;
    events.on('routeChangeComplete', done);
    events.on('routeChangeError', failed);
    return () => {
      events.off('routeChangeComplete', done);
      events.off('routeChangeError', failed);
    };
  }, []);
  useEffect(() => {
    const box = ref.current?.closest('.vpp-box');
    if (!box) return;
    const onTap = async (e: Event) => {
      // the new search card's own tooltips (address, insurance) sit inside its box link: a tap on them is not a booking
      if ((e.target as Element)?.closest?.('[data-card-tip]')) return;
      if (!(e.target as Element)?.closest?.('a')) return;
      const s = normaliseSlug(slug);
      if (!s) return;
      e.preventDefault();
      e.stopPropagation();
      // one tap at a time: a second tap while the centres load does nothing (no double events, no double sheet)
      if (tapping.current) return;
      const lock = (on: boolean) => {
        tapping.current = on;
        if (on) box.setAttribute('data-tap-busy', '');
        else box.removeAttribute('data-tap-busy');
      };
      lock(true);
      let list: TapCenter[];
      try {
        const { getDoctorCenters } = await import('@/common/apis/services/doctor/getDoctorCenters');
        // Saman holds the turns: a centre it calls closed (full, booking off, not opened yet) is never offered — the
        // booking page applies the same rule (owner 2026-11-19). Asked in parallel, only on a tap; if Saman fails or is
        // slow the list stays as before rather than becoming a dead tap.
        const [all, saman] = await Promise.all([getDoctorCenters(s), openOnly ? samanOrNull(s) : null]);
        list = all.filter(c => String(c.id) !== CENTERS.CONSULT && c.active_booking !== false);
        if (saman) {
          const { isCenterBookingAvailable } = await import('@/modules/booking/functions/mapSamanAvailabilityToCenters');
          list = list.filter(c => isCenterBookingAvailable(String(c.id), saman));
        }
      } catch {
        list = [];
      }
      // leaving for booking: further taps wait until the page has changed (or failed to), then the box works again —
      // also when the visitor comes Back to this kept-alive page
      const leave = (to: Promise<unknown> | unknown) => {
        const release = () => {
          lock(false);
          Router.events?.off('routeChangeComplete', release);
          Router.events?.off('routeChangeError', release);
        };
        Router.events?.on('routeChangeComplete', release);
        Router.events?.on('routeChangeError', release);
        window.setTimeout(release, 10000); // never locked for good
        return to;
      };
      // no centre read (or the request failed): the booking page asks for the centre itself — never a dead tap
      if (list.length === 0) {
        markFromSearchCard(s);
        return void leave(Router.push(`/booking/${encodeURIComponent(s)}`));
      }
      if (list.length === 1) return void leave(go(s, list[0]));
      lock(false);
      setCenters(list);
    };
    box.addEventListener('click', onTap, true);
    return () => box.removeEventListener('click', onTap, true);
  }, [slug, openOnly]);
  const s = normaliseSlug(slug);
  return (
    <>
      <span ref={ref} hidden />
      <Modal name="vpp-centers" title="انتخاب مرکز درمانی" isOpen={!!centers} onClose={() => setCenters(null)}>
        <div className="flex flex-col gap-2 pb-4" data-testid="vpp-centers">
          {(centers ?? []).map(c => (
            <button
              key={c.id}
              type="button"
              disabled={busy}
              className="flex flex-col items-start gap-1 p-3 text-start border border-solid rounded-lg border-slate-200"
              onClick={() => s && go(s, c)}
            >
              <span className="text-sm font-bold text-primary">{c.name}</span>
              {c.address && <span className="text-xs text-slate-500">{c.address}</span>}
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
}

/** On the profile, right after the in-person box: scrolls that box into view when the visitor came from its card. */
export function PresenceScrollMark({ slug }: { slug: unknown }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const wanted = () => {
      try {
        return sessionStorage.getItem(SS_TO_PRESENCE) === normaliseSlug(slug);
      } catch {
        return false;
      }
    };
    if (!wanted()) return;
    // the profile keeps growing, restores its scroll and may remount this box for a moment after it opens: the request
    // is dropped only after the last try, so a remount picks it up again
    const timers = [700, 1800, 3500].map((ms, i, all) =>
      setTimeout(() => {
        const box = ref.current?.previousElementSibling as HTMLElement | null;
        if (box) {
          const top = box.getBoundingClientRect().top;
          // scrollIntoView, not window.scrollTo: the profile may scroll an inner container rather than the window
          if (top < 60 || top > window.innerHeight * 0.4) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        if (i === all.length - 1) {
          try {
            sessionStorage.removeItem(SS_TO_PRESENCE);
          } catch {
            /* nothing to drop */
          }
        }
      }, ms),
    );
    return () => timers.forEach(clearTimeout);
  }, [slug]);
  return <span ref={ref} hidden data-vpp-scroll-mark="" />;
}

function BoxHeader({ kind }: { kind: BoxKind }) {
  return (
    // order-first: above the card's own badge too (the older card stack draws its badge itself)
    <span className="flex items-center order-first h-[18px] gap-1.5" data-vpp-box-header="">
      <span className="flex items-center justify-center w-[18px] h-[18px] rounded-md shrink-0 bg-primary/10 text-primary">
        {kind === 'online' ? <ChatIcon /> : <BuildingIcon />}
      </span>
      <span className="text-[13px] font-bold text-slate-800">{kind === 'online' ? 'ویزیت آنلاین' : 'ویزیت حضوری'}</span>
    </span>
  );
}

/** The button's own badge («نوبت: <b>فردا ۲ عصر</b>», «آنلاین: <b>یک ربع پیش</b>»); its row keeps its height when there is none. */
export function BoxBadge({ html, dot }: { html?: string; dot?: boolean }) {
  return (
    <span className="flex items-center w-full h-[22px] min-w-0" data-vpp-badge="">
      {html ? (
        <span className="inline-flex items-center h-[22px] min-w-0 max-w-full gap-1 px-2 overflow-hidden text-[11px] bg-white border border-solid rounded-md border-slate-300 text-slate-600 whitespace-nowrap [&_b]:font-bold [&_b]:text-primary [&_.top-title-optional]:hidden">
          {dot && <span aria-hidden className="w-1.5 h-1.5 rounded-full shrink-0 bg-primary" />}
          <span className="min-w-0 truncate" dangerouslySetInnerHTML={{ __html: html }} />
        </span>
      ) : null}
    </span>
  );
}

/**
 * One service's box: header, badge, price and payment terms, all right-aligned; every row has a fixed height,
 * so the two boxes stay level and nothing shifts when a part (a badge, the online price) is missing.
 */
function ActionBox({
  kind,
  badge,
  price,
  terms,
  legacy,
  slug,
}: {
  kind: BoxKind;
  badge?: string;
  price?: React.ReactNode;
  terms: string;
  legacy?: boolean;
  slug?: unknown;
}) {
  return (
    <>
      <BoxHeader kind={kind} />
      {kind === 'office' && slug ? <BookingTapMark slug={slug} /> : null}
      <span className="flex flex-col items-start w-full gap-1 text-start" data-vpp-action-price="">
        {!legacy && <BoxBadge html={badge} dot={kind === 'online'} />}
        <span className="relative flex flex-col items-start w-full mt-1 min-h-[36px]">
          {price ? (
            <>
              <span className="text-base font-bold leading-5 text-slate-900">{price}</span>
              {/* the whole sentence, never cut with «…» */}
              <span className="text-xs font-medium leading-4 whitespace-normal text-slate-600">{terms}</span>
            </>
          ) : null}
        </span>
      </span>
    </>
  );
}

/** Why this price: one tap on the «i» next to the in-person price (the only number insurance changes on search). */
function insuranceNote(p: VisitPrice, ins: PersonIns) {
  const { share, used } = personShare(p, ins);
  // health wording (owner 2026-11-08): a visit has a fee, a doctor has no «price»
  const payers = used.map(l => (l.startsWith('بیمه') ? l : `بیمه ${l}`)).join(' و ');
  if (used.length) return `ویزیت آزاد ${fa(p.price)} تومان است که ${fa(p.price - share)} تومان آن را ${payers} پوشش می‌دهد.`;
  const mine = [ins.base !== 'none' ? `بیمه ${BASE_LABEL[ins.base]}` : '', ins.supp !== 'none' ? SUPP_LABEL[ins.supp] : '']
    .filter(Boolean)
    .join(' و ');
  return `این پزشک با ${mine} قرارداد ندارد؛ ویزیت آزاد ${fa(p.price)} تومان است.`;
}

/** How the in-person fee is paid, for whoever wants to know (owner 2026-11-08: in the «i», not on the card). */
function payNote(p: VisitPrice): string[] {
  if (p.places[0] === 'office') return ['مبلغ ویزیت را روز ویزیت در مطب می‌پردازید؛ موقع گرفتن نوبت پرداختی ندارید.'];
  // no cancellation terms this early (owner 2026-11-08): they come on the factor
  return ['مبلغ ویزیت را موقع گرفتن نوبت آنلاین می‌پردازید و در مطب پرداختی ندارید.'];
}

/**
 * The in-person fee with its «i». `explainPay` (search card): the «i» also says how and when it is paid, so the
 * card itself keeps one short line; elsewhere the payment already has its own line and the «i» only explains
 * the insurance.
 */
export function BookingPrice({
  p,
  ins,
  anchored,
  explainPay,
}: {
  p: VisitPrice;
  ins?: PersonIns;
  anchored?: boolean;
  explainPay?: boolean;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    // capture phase: any tap anywhere (another card's «i» too) closes this one first
    const close = () => setOpen(false);
    document.addEventListener('pointerdown', close, true);
    return () => document.removeEventListener('pointerdown', close, true);
  }, [open]);
  const hasIns = !!ins && (ins.base !== 'none' || ins.supp !== 'none');
  const notes = [...(hasIns && ins ? [insuranceNote(p, ins)] : []), ...(explainPay ? payNote(p) : [])];
  return (
    // anchored: the tooltip sits on this price itself (profile, patient card); on the search card it spans the box
    <span className={`inline-flex items-center gap-1 ${anchored ? 'relative' : ''}`}>
      <PriceTag p={p} ins={ins} />
      {notes.length > 0 && (
        <button
          type="button"
          aria-label="توضیح مبلغ ویزیت"
          aria-expanded={open}
          className="relative flex items-center justify-center w-5 h-5 text-slate-500 before:absolute before:-inset-2.5 before:content-['']"
          onPointerDown={e => e.stopPropagation()}
          onClick={e => {
            e.preventDefault();
            e.stopPropagation();
            setOpen(!open);
          }}
        >
          <InfoIcon />
        </button>
      )}
      {open && notes.length > 0 && (
        <span
          role="tooltip"
          className={`absolute end-0 z-10 w-[220px] p-2 text-[11px] font-normal leading-5 text-white rounded-lg shadow-lg bg-slate-800 whitespace-normal ${
            // anchored prices sit at the top of their block (profile header): open below them
            anchored ? 'top-full mt-1' : 'bottom-full mb-1'
          }`}
        >
          {notes.map(n => (
            <span key={n} className="block [&+&]:mt-1">
              {n}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

/**
 * The amount of the card's «ویزیت آنلاین: …» line, without its label: a «… تومان» string (an explicit price) or
 * the `<>ویزیت آنلاین: <TomanPrice>…</TomanPrice></>` node built from the doctor's online-visit fee.
 */
export function onlinePriceAmount(line: unknown): React.ReactNode {
  if (typeof line === 'string') {
    const m = line.match(TOMAN_RE);
    if (m) return <TomanPrice>{m[2]}</TomanPrice>;
    // an explicit price without «تومان»: its text as it was, without the label
    const rest = line.replace(/^\s*(?:ویزیت|جلسه) آنلاین:\s*/, '').trim();
    return rest || null;
  }
  if (React.isValidElement(line as React.ReactNode)) {
    const kids = React.Children.toArray(((line as React.ReactElement).props as { children?: React.ReactNode }).children);
    // «ویزیت آنلاین: <TomanPrice/>» → the amount; any other element (e.g. the corporate struck fee) as it is
    return kids.find(k => React.isValidElement(k)) ?? (line as React.ReactElement);
  }
  return null;
}

/**
 * What the card gets in the preview. The middle price row is dropped only when the online amount will really
 * show inside the online button's box; otherwise it stays, so no price is ever lost. Cards without a doctor
 * (chatbot) and the single-outline-button case (the card may swap in its «risman» button, which has no box)
 * get no boxes at all.
 */
export function cardPreviewProps(
  props: { price?: unknown; actionButtons?: any; recordType?: string },
  slug: unknown,
  on: boolean,
  ins?: PersonIns,
): { price: unknown; actionPrice?: (b: any, stack?: 'legacy') => React.ReactNode } {
  if (!on || !slug || props.recordType === 'application.chatbot') return { price: props.price };
  const buttons: any[] = Array.isArray(props.actionButtons) ? props.actionButtons : props.actionButtons ? [props.actionButtons] : [];
  const maybeRisman = buttons.length === 1 && !!buttons[0]?.outline && !buttons[0]?.top_title;
  if (!buttons.length || maybeRisman) return { price: props.price };
  const onlineShown = !!onlinePriceAmount(props.price) && buttons.some(isOnlineAction);
  return {
    price: onlineShown || !props.price ? undefined : props.price,
    actionPrice: cardActionPrice(props.price, slug, true, ins),
  };
}

/**
 * The card's `actionPrice` prop: undefined when off (the card renders exactly as before). On: for each action
 * button, its own price and payment terms, shown inside that button's box between its badge and the button.
 */
export function cardActionPrice(
  onlinePrice: unknown,
  slug: unknown,
  on: boolean,
  ins?: PersonIns,
): ((b: any, stack?: 'legacy') => React.ReactNode) | undefined {
  if (!on) return undefined;
  const p = sampleVisitPrice(slug);
  const online = onlinePriceAmount(onlinePrice);
  return (b: any, stack?: 'legacy') => {
    // the current card stack hides its own badge while the preview draws the box, so the badge is drawn here;
    // the older stack keeps drawing its badge (it may come from another source), restyled by the card
    const legacy = stack === 'legacy';
    const badge = !legacy && b?.top_title ? compactTopTitle(b.top_title) : '';
    if (isOnlineAction(b)) return <ActionBox kind="online" badge={badge} price={online} terms="" legacy={legacy} />;
    if (isBookingAction(b) && p)
      return (
        <ActionBox
          kind="office"
          badge={badge}
          price={<BookingPrice p={p} ins={ins} explainPay />}
          // how it is paid lives in the price's «i» (owner 2026-11-08: no payment label on the search card)
          terms=""
          legacy={legacy}
          slug={slug}
        />
      );
    return badge ? <BoxBadge html={badge} /> : null;
  };
}

export function usePresenceBoxPreview(slug: unknown): { hint?: React.ReactNode; lines: string[] } | null {
  const on = useClientFlag();
  const ins = useViewerIns();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // the server and the first client render show nothing (same HTML for everyone)
  const p = mounted ? shownVisitPrice(on, slug) : null;
  if (!p) return null;
  // no payment or cancellation line on the profile (owner 2026-11-08): the patient meets both on the factor
  return { hint: <BookingPrice p={p} ins={ins} anchored />, lines: [] };
}

/* ---------- factor (payment) page: everything about money, insurance and cancellation ---------- */

/**
 * The factor page's doctor comes only from the book itself (no fallback to another page's doctor), and the
 * patient picked on the booking page counts only when it was picked for this same doctor; otherwise the
 * invoice is priced as «بیمه آزاد». The factor page exists only for an online-paid visit (an office-paid one
 * goes straight to the receipt), so the amount here is always paid online now.
 */
function factorContext(st: Store, slugLike: unknown, on: boolean, bookIdLike?: unknown) {
  const slug = normaliseSlug(slugLike);
  // the real price after booking only for a book that went the new way (a legacy book of the same doctor keeps today's)
  const bookId = bookIdLike != null && bookIdLike !== '' ? String(bookIdLike) : bookIdInPath();
  if (bookId) adoptVisitFeeV2Book(bookId);
  const v2Book = !!bookId && isVisitFeeV2Book(bookId);
  const any = slug ? sampleVisitPrice(slug) : null;
  const sample = any && (on || (any.real && v2Book)) ? any : null;
  // the real doctor's factor and receipt: the amount of its own quote / Katibe checkout, once there is one
  const quotedV2 = sample?.real ? getVisitFeeV2Price(slug) : null;
  const paid = quotedV2?.price_toman;
  const p = sample?.real && paid !== undefined ? { ...sample, real: { ...sample.real, paidToman: paid, vatToman: quotedV2?.vat_toman } } : sample;
  const ins = p && st.selected && st.slug === slug ? st.ins[st.selected] ?? personInsFallback(slug, st.selected) : undefined;
  return { p, ins, office: !!p && p.places[0] === 'office' };
}

/** The book of a factor, receipt or payment-return page (/factor/<centre>/<book>/…). */
function bookIdInPath(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const m = window.location.pathname.match(/^\/(?:factor|receipt|visit-fee)\/[^/]+\/([^/?#]+)/);
  if (!m) return undefined;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

/** No entry yet: the sample inquiry for sample doctors; the real doctor waits for the real inquiry (none until then). */
function personInsFallback(slug: string, personId: unknown): PersonIns {
  return sampleVisitPrice(slug)?.real ? { base: 'none', supp: 'none' } : inquiredIns(personId);
}

/**
 * The insurance a booking is priced with: the one on the selected person's card — Luthuli's inquiry, or the patient's
 * own correction with the pencil, which wins (owner 2026-11-17: self-declared insurance counts for the price, for now).
 * The amount next to «ادامه» and Luthuli's quote at «ثبت نوبت» both read this one rule. A service that accepts no
 * insurance at all prices with none (its card shows no insurance and runs no inquiry). To stop self-declared insurance
 * counting, change only this function.
 */
function bookingInsOf(
  ins: Store['ins'],
  p: VisitPrice | null,
  slug: unknown,
  personId: unknown,
  realBooking = false,
): PersonIns | undefined {
  if (personId == null || (p && acceptsNoInsurance(p))) return undefined;
  // nothing on the card yet: a real booking never takes the preview's sample inquiry, whatever the price list says now
  const saved = ins[String(personId)];
  // the quote and the amount know only the insurance itself, not which national code its inquiry was asked with
  if (saved) return { base: saved.base, supp: saved.supp };
  return realBooking ? { base: 'none', supp: 'none' } : personInsFallback(normaliseSlug(slug), personId);
}

/** {@link bookingInsOf} for the selected person at this doctor, read at «ثبت نوبت» for Luthuli's quote. */
export function bookingInsurance(slug: unknown, personId: unknown): PersonIns | undefined {
  if (!loaded) {
    load();
    loaded = true;
  }
  return bookingInsOf(store.ins, sampleVisitPrice(slug), slug, personId, true);
}

/** The sample amount paid online now on the factor page (toman), or null when the preview does not apply. */
export function useFactorPreviewAmount(slugLike: unknown): number | null {
  const on = useClientFlag();
  const st = usePreviewStore();
  const { p, ins } = factorContext(st, slugLike, on);
  if (!p) return null;
  return personShare(p, ins).share;
}

/** The factor page's sample: 'online' (paid here now), 'office' (paid in the office; the button only books), or null. */
export function useFactorPreviewMode(slugLike: unknown): 'online' | 'office' | null {
  const on = useClientFlag();
  const st = usePreviewStore();
  const { p, office } = factorContext(st, slugLike, on);
  if (!p) return null;
  return office ? 'office' : 'online';
}

/**
 * Booking flow, right after the book is made: in the preview every in-person sample goes on to the factor, even
 * when today the doctor takes no online payment and the flow would skip it — online-paid to pay, office-paid to
 * a factor whose button only books (owner 2026-11-08: «لینک ویژهٔ حالت حضوری»).
 */
export function previewOpensFactor(slugLike: unknown): boolean {
  // today's flow (/api/book) only: a rolled-out office never books that way, so this stays the opted-in preview
  if (!isVisitPricePreviewOn()) return false;
  return !!sampleVisitPrice(slugLike);
}

/** Hook for the factor page: true when the preview invoice replaces the current one. */
export function useFactorPreviewOn(slugLike: unknown): boolean {
  return useFactorPreviewAmount(slugLike) !== null;
}

/** The doctor's rule as one plain line: tags out, entities decoded (DOMParser runs no script and loads nothing). */
const plainText = (html: string) => {
  const text = new DOMParser().parseFromString(String(html), 'text/html').body.textContent ?? '';
  return text.replace(/\s+/g, ' ').trim();
};

/** Today's generic factor lines this invoice replaces (refunds, «paid online», extra services: said below in plain words). */
const GENERIC_RULE = /لغو|استرداد|به‌صورت آنلاین پرداخت|بیعانه|خدمات اضافی/;
const EXTRA_SERVICES = 'خدمات اضافه ارائه شده در مطب، هزینهٔ جداگانه دارد.';

/**
 * The preview invoice: one amount, then one quiet «جزئیات» that opens in place — how the amount is made up,
 * what happens if the visit is cancelled, and the rest of the small print (owner 2026-11-08: none of it in the
 * patient's eye until asked for).
 */
export function FactorPricePreview({ slug: slugLike, rules: allRules = [] }: { slug?: unknown; rules?: string[] }) {
  const on = useClientFlag();
  const st = usePreviewStore();
  const [more, setMore] = useState(false);
  const { p, ins, office } = factorContext(st, slugLike, on);
  if (!p) return null;
  const { share, used } = personShare(p, ins);
  const rules = allRules.map(r => plainText(r)).filter(r => r && !GENERIC_RULE.test(r));
  const row = (label: React.ReactNode, value: React.ReactNode, cls = '') => (
    <div className={`flex items-center justify-between gap-2 ${cls}`}>
      <span>{label}</span>
      <span className="whitespace-nowrap">{value}</span>
    </div>
  );
  return (
    <div className="flex flex-col px-5 py-5 space-y-3 bg-white md:rounded-lg shadow-card" data-testid="visit-price-factor">
      <div className="flex items-center justify-between gap-2">
        <Text fontSize="sm" fontWeight="medium">
          {office ? 'پرداخت در مطب، روز ویزیت' : 'مبلغ قابل پرداخت'}
        </Text>
        <Text fontSize="base" fontWeight="bold" className="whitespace-nowrap">
          <TomanPrice>{fa(share)}</TomanPrice>
        </Text>
      </div>
      <button
        type="button"
        aria-expanded={more}
        className="flex items-center gap-1 text-xs font-medium self-start text-primary"
        onClick={() => setMore(!more)}
        data-testid="visit-price-more"
      >
        جزئیات
        <span aria-hidden className={`transition-transform ${more ? 'rotate-180' : ''}`}>
          ⌄
        </span>
      </button>
      {more && (
        <div className="p-3 space-y-3 text-xs leading-5 rounded-lg bg-[#F8F9FA] text-slate-700" data-testid="visit-price-notes">
          <div className="space-y-1">
            {row('ویزیت آزاد', <TomanPrice>{fa(p.price)}</TomanPrice>)}
            {used.length > 0 && (
              <>
                {row(
                  `سهم ${used.join(' و ')}`,
                  <>
                    − <TomanPrice>{fa(p.price - share)}</TomanPrice>
                  </>,
                  'text-green-700',
                )}
                {row(
                  <b>سهم شما</b>,
                  <b>
                    <TomanPrice>{fa(share)}</TomanPrice>
                  </b>,
                )}
              </>
            )}
          </div>
          {office ? (
            <p>اینجا پرداختی ندارید؛ مبلغ را روز ویزیت در مطب می‌پردازید.</p>
          ) : (
            <ul className="space-y-1" data-testid="visit-price-cancel">
              {[DOCTOR_CANCELS, p.cancel.self].map(r => (
                <li key={r}>• {r}</li>
              ))}
            </ul>
          )}
          <ul className="space-y-1">
            {[EXTRA_SERVICES, ...rules].map(r => (
              <li key={r}>• {r}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * The same numbers and lines as FactorPricePreview's «جزئیات», for the prepaid test doctor (visitFeeV2), whose factor
 * keeps today's look — the «جزئیات پرداخت» card, with these lines as its small print, not a yellow box (owner 2026-11-16).
 */
export function useFactorPreviewBreakdown(
  slugLike: unknown,
  allRules: string[] = [],
): { priceToman: number; shareToman: number; vatToman: number; used: string[]; lines: string[] } | null {
  const on = useClientFlag();
  const st = usePreviewStore();
  const { p, ins, office } = factorContext(st, slugLike, on);
  if (!p || office) return null;
  const { share, used } = personShare(p, ins);
  // the amount quoted at the gateway includes Katibe's tax; the insurer's cut is price − (amount without tax)
  const vat = p.real?.vatToman && p.real.paidToman !== undefined ? Math.min(p.real.vatToman, share) : 0;
  const rules = allRules.map(r => plainText(r)).filter(r => r && !GENERIC_RULE.test(r));
  return { priceToman: p.price, shareToman: share - vat, vatToman: vat, used, lines: [DOCTOR_CANCELS, p.cancel.self, EXTRA_SERVICES, ...rules] };
}

/* ---------- after booking: receipt and «نوبت‌های من» ---------- */

/**
 * The receipt's «قوانین» list, preview only: the same refund lines the factor's «جزئیات» showed before paying
 * (owner's wording), first, then the rules the receipt already had. Office-paid: only the extra-services line.
 */
export function useReceiptPreviewRules(slug: unknown, rules: string[] | undefined, bookId?: unknown): string[] | undefined {
  const on = useClientFlag();
  const st = usePreviewStore();
  const { p, office } = factorContext(st, slug, on, bookId);
  if (!p) return rules;
  const mine = office ? [EXTRA_SERVICES] : [DOCTOR_CANCELS, p.cancel.self, EXTRA_SERVICES];
  return [...mine, ...(rules ?? [])];
}

/** The full-refund deadline as a real date and time («۱۷ آبان، ساعت ۱۴:۴۵»), or null without a visit time. */
function refundDeadline(bookTime: unknown, hours: number): string | null {
  const t = Number(bookTime);
  if (!Number.isFinite(t) || t <= 0) return null;
  const d = new Date((t < 1e12 ? t * 1000 : t) - hours * 3600_000);
  try {
    const day = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', timeZone: 'Asia/Tehran' }).format(d);
    const time = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tehran' }).format(d);
    return `${day}، ساعت ${time}`;
  } catch {
    return null;
  }
}

/**
 * «در مطب پرداخت جداگانه‌ای برای حق ویزیت داشتید؟» (owner's wording) → a support conversation, the same call support.paziresh24.com makes for a
 * patient (support-back «/api/external/tickets», the patient's own login cookie; www is an allowed CORS origin).
 * Marked urgent in its title; the visit's tracking code goes in custom field 12 as the support site does.
 */
export async function sendSecondPaymentTicket(d: {
  paid: number;
  bookId?: unknown;
  refCode?: unknown;
  doctorName?: string;
  visitTime?: string;
}): Promise<{ id?: string | number; error?: string }> {
  const body = new FormData();
  const doctor = d.doctorName?.replace(/^(دکتر\s+)+/, 'دکتر ').trim();
  body.append('title', `فوری: پرداخت دوبارهٔ ویزیت در مطب${doctor ? ` (${doctor})` : ''}`);
  body.append(
    'content',
    [
      'بیمار می‌گوید مبلغ ویزیت را آنلاین پرداخت کرده، ولی مطب دوباره پول ویزیت گرفته است.',
      `مبلغ پرداخت‌شدهٔ آنلاین: ${fa(d.paid)} تومان (مبلغ نمونهٔ پیش‌نمایش قیمت ویزیت)`,
      doctor ? `پزشک: ${doctor}` : '',
      d.visitTime ? `زمان نوبت: ${d.visitTime}` : '',
      d.refCode ? `کد پیگیری: ${d.refCode}` : '',
      d.bookId ? `شناسهٔ نوبت: ${d.bookId}` : '',
      'از: رسید نوبت',
    ]
      .filter(Boolean)
      .join('\n'),
  );
  body.append('to_department', '3');
  body.append('importance', '2');
  if (d.refCode) body.append('custom_fields', JSON.stringify([{ id: 12, value: String(d.refCode) }]));
  const res = await fetch('https://support-back.paziresh24.com/api/external/tickets', { method: 'POST', credentials: 'include', body });
  const json = await res.json().catch(() => ({}));
  if (res.ok && json?.status === 'CREATED') return { id: json?.data?.id };
  return { error: json?.message || 'ارسال نشد. دوباره امتحان کنید.' };
}

/**
 * The «پرداخت دوباره در مطب» report: the sheet that sends it and the line shown once it was sent. Shared by
 * today's paid note and the redesigned receipts so the ticket and its wording stay one.
 */
export function useSecondPaymentReport(d: { paid: number; bookId?: unknown; refCode?: unknown; doctorName?: string; visitTime?: string }) {
  const [report, setReport] = useState<'closed' | 'open' | 'sending' | 'sent'>('closed');
  const [ticket, setTicket] = useState<{ id?: string | number; error?: string }>({});
  const amount = <TomanPrice>{fa(d.paid)}</TomanPrice>;
  const send = async () => {
    setReport('sending');
    try {
      const res = await sendSecondPaymentTicket(d);
      setTicket(res);
      setReport(res.error ? 'open' : 'sent');
    } catch {
      setTicket({ error: 'ارسال نشد. دوباره امتحان کنید.' });
      setReport('open');
    }
  };
  const sentNote =
    report === 'sent' ? (
      <span className="text-xs font-medium text-green-700" data-testid="visit-paid-reported">
        به پشتیبانی فرستاده شد؛ جواب را پیامک می‌کنند.{' '}
        {ticket.id != null && (
          <a className="underline" href={supportChatPath(ticket.id)}>
            دیدن گفتگو
          </a>
        )}
      </span>
    ) : null;
  const modal = (
    <Modal name="vpp-report" title="پرداخت دوباره در مطب" isOpen={report === 'open' || report === 'sending'} onClose={() => setReport('closed')}>
      <div className="flex flex-col gap-3 pb-4 text-sm leading-6 text-slate-700">
        <p>
          مبلغ ویزیت ({amount}) را آنلاین پرداخت کرده‌اید. اگر مطب دوباره پول ویزیت گرفت، گزارش دهید تا پشتیبانی همین حالا پیگیری کند.
        </p>
        <p className="text-xs text-slate-500">
          همراه گزارش: شمارهٔ نوبت{d.bookId ? <bdi dir="ltr"> {String(d.bookId).slice(0, 8)}…</bdi> : null}، مبلغ پرداخت‌شده و نام پزشک.
        </p>
        {ticket.error && (
          <p className="text-xs text-red-600" role="alert">
            {ticket.error}
          </p>
        )}
        {d.refCode ? (
          <Button
            block
            data-testid="visit-fee-report-link"
            onClick={() =>
              Router.push(
                `/visit-fee-report/?tracking_code=${encodeURIComponent(String(d.refCode))}&source=receipt${
                  d.bookId ? `&source_ref=${encodeURIComponent(String(d.bookId).slice(0, 64))}` : ''
                }`,
              )
            }
          >
            ثبت گزارش مبلغ پرداختی در مطب
          </Button>
        ) : null}
        <Button block variant={d.refCode ? 'secondary' : 'primary'} loading={report === 'sending'} onClick={send}>
          ارسال فوری به پشتیبانی
        </Button>
      </div>
    </Modal>
  );
  return { sent: report === 'sent', open: () => setReport('open'), sentNote, modal };
}

/** The sample payment of a booked in-person visit (preview on only): the patient's own share, where it is paid, the doctor's refund hours. */
export function useReceiptPayment(slug: unknown, bookId?: unknown): { paid: number; office: boolean; hours: number } | null {
  const on = useClientFlag();
  const st = usePreviewStore();
  const { p, ins, office } = factorContext(st, slug, on, bookId);
  if (!p) return null;
  return { paid: personShare(p, ins).share, office, hours: p.cancel.hours };
}

/** The full-refund deadline of a visit: its moment (ms) and its day and time in Tehran, or null without a visit time. */
export function refundDeadlineAt(bookTime: unknown, hours: number): { ms: number; day: string; time: string } | null {
  const t = Number(bookTime);
  if (!Number.isFinite(t) || t <= 0) return null;
  const ms = (t < 1e12 ? t * 1000 : t) - hours * 3600_000;
  try {
    const d = new Date(ms);
    const day = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', timeZone: 'Asia/Tehran' }).format(d);
    const time = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tehran' }).format(d);
    return { ms, day, time };
  } catch {
    return null;
  }
}

/* ---------- which receipt design (preview only) ---------- */

export type ReceiptDesign = 'today' | 'gemini' | 'mine';
const RECEIPT_DESIGN_KEY = 'receipt_design';
/** ?receipt_design=gemini|mine picks a redesigned receipt for this browser (kept), ?receipt_design=0 back to today's. Client only. */
export function readReceiptDesign(): ReceiptDesign {
  if (typeof window === 'undefined') return 'today';
  try {
    const q = new URLSearchParams(window.location.search).get(RECEIPT_DESIGN_KEY);
    if (q === 'gemini' || q === 'mine') window.localStorage.setItem(RECEIPT_DESIGN_KEY, q);
    if (q === '0' || q === 'today') window.localStorage.removeItem(RECEIPT_DESIGN_KEY);
    const v = window.localStorage.getItem(RECEIPT_DESIGN_KEY);
    return v === 'gemini' || v === 'mine' ? v : 'today';
  } catch {
    return 'today';
  }
}
export function setReceiptDesign(v: ReceiptDesign) {
  try {
    if (v === 'today') window.localStorage.removeItem(RECEIPT_DESIGN_KEY);
    else window.localStorage.setItem(RECEIPT_DESIGN_KEY, v);
  } catch {
    /* ignore */
  }
}
/** The receipt design for this browser: always 'today' unless the visit-price preview is on. After mount only. */
export function useReceiptDesign(): ReceiptDesign {
  const on = useClientFlag();
  const [d, setD] = useState<ReceiptDesign>('today');
  useEffect(() => setD(readReceiptDesign()), []);
  return on ? d : 'today';
}

/**
 * One quiet line on a booked in-person visit: whether anything is left to pay in the office. `full` (the receipt)
 * adds, for an online-paid visit, until when a cancellation returns the whole amount (as a date), and a way to
 * say the office asked for money again. Priced like the factor: the patient's own share.
 */
export function VisitPaidNote({
  slug,
  full,
  bookTime,
  bookId,
  refCode,
  doctorName,
  visitTime,
}: {
  slug?: unknown;
  full?: boolean;
  bookTime?: unknown;
  bookId?: unknown;
  refCode?: unknown;
  doctorName?: string;
  visitTime?: string;
}) {
  const pay = useReceiptPayment(slug, bookId);
  const report = useSecondPaymentReport({ paid: pay?.paid ?? 0, bookId, refCode, doctorName, visitTime });
  if (!pay) return null;
  const amount = <TomanPrice>{fa(pay.paid)}</TomanPrice>;
  const deadline = full && !pay.office ? refundDeadline(bookTime, pay.hours) : null;
  return (
    <div className="flex flex-col gap-1 w-full p-3 px-4 text-sm leading-6 rounded-md bg-gray" data-testid="visit-paid-note">
      {pay.office ? (
        <span>
          پرداخت در مطب، روز ویزیت: <b>{amount}</b>
        </span>
      ) : (
        <>
          <span>
            ✓ {amount} آنلاین پرداخت شد؛ <b>در مطب چیزی برای ویزیت پرداخت نمی‌کنید.</b>
          </span>
          {deadline && (
            <span className="text-slate-600" data-testid="visit-paid-deadline">
              تا {deadline} لغو کنید، کل پولتان برمی‌گردد.
            </span>
          )}
          {full && !report.sent && (
            <button type="button" className="self-start text-xs font-medium text-primary" onClick={report.open}>
              در مطب پرداخت جداگانه‌ای برای حق ویزیت داشتید؟
            </button>
          )}
          {report.sentNote}
        </>
      )}
      {report.modal}
    </div>
  );
}

/* ---------- insurance picker: search page and the select-patient step ---------- */

function InsLogo({ src }: { src?: string }) {
  const [bad, setBad] = useState(false);
  if (!src || bad) return <span aria-hidden className="w-7 h-7 rounded-full shrink-0 bg-slate-100" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading="lazy" className="object-contain w-7 h-7 shrink-0" onError={() => setBad(true)} />;
}

/**
 * Base insurer as four logo tiles; the supplementary one from the whole catalog — a search box over a short
 * scrolling list of logo rows, the chosen one on top (owner 2026-11-08: the full list, easy to pick).
 */
export function InsurancePicker({
  value,
  onChange,
  onDone,
  onClear,
  top,
  page = false,
}: {
  value: PersonIns;
  onChange: (v: PersonIns) => void;
  onDone: () => void;
  onClear?: () => void;
  /** shown above the picker (the «for whom» row) */
  showAge?: boolean;
  top?: React.ReactNode;
  /** shown as a page of the filter sheet: the sheet's own type sizes, the list as long as the page, the buttons fixed at the bottom */
  page?: boolean;
}) {
  const [q, setQ] = useState('');
  const norm = (t: string) =>
    t
      .replace(/ي/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/^بیمه\s*/, '')
      .trim();
  // the list keeps its order: a pick stays where it was and is highlighted (owner 2026-11-08: it jumped away)
  const rows = SUPP_CATALOG.filter(([, n]) => !q.trim() || norm(n).includes(norm(q)));
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // opened with a supplementary insurer already set: show it, without moving the page
    const list = listRef.current;
    const sel = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    // as a page: only when an insurer further down is chosen (the page must not jump for «ندارم», the first row)
    // as a page it opens at its top (whose insurance, what it is now, the base tiles); the pick is highlighted in place
    if (page) return;
    if (list && sel) list.scrollTop = sel.offsetTop - list.offsetTop - list.clientHeight / 2 + sel.clientHeight / 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tile = (active: boolean) =>
    page
      ? `flex flex-col items-center justify-center text-center gap-1.5 px-1 py-3 text-[13px] leading-5 rounded-[10px] transition-colors active:scale-[0.98] ${
          active ? 'bg-[#EEF2FF] text-primary font-bold ring-1 ring-inset ring-primary' : 'bg-[#F2F2F2] text-[#222] font-medium'
        }`
      : `flex flex-col items-center justify-center text-center border border-solid ${page ? 'gap-1.5 px-1 py-3 text-[13px] leading-5 rounded-xl' : 'gap-1 p-2 text-[11px] leading-4 rounded-lg'} ${
      active ? 'border-primary bg-primary/10 text-primary font-bold' : 'border-slate-200 bg-white text-slate-700'
    }`;
  const row = (active: boolean) =>
    `flex items-center w-full text-start ${page ? 'gap-3 px-2 min-h-[52px] text-[15px] rounded-xl' : 'gap-2 px-2 py-2 text-sm rounded-lg'} ${active ? 'bg-primary/10 text-primary font-bold' : page ? 'text-[#222]' : ''}`;
  const heading = (text: string) =>
    page ? (
      <h3 className="mb-3 text-[15px] font-semibold text-[#222] inline-flex items-center gap-2.5">
        <ShieldCheck size={20} strokeWidth={1.5} className="text-[#3d4651]" aria-hidden />
        {text}
      </h3>
    ) : (
      <Text fontSize="xs" fontWeight="bold" className="block mb-1">
        {text}
      </Text>
    );
  return (
    <div className={page ? 'pb-24 [&>*]:py-5 [&>*]:border-t [&>*]:border-slate-100 [&>*:first-child]:border-t-0 [&>*:first-child]:pt-0' : 'pt-1 space-y-3'} data-testid="insurance-picker">
      {top}
      {showAge && (() => {
        const currentAge = resolvePersonAge(value);
        return (
          <div data-testid="insurance-picker-age">
            {heading('سن مراجعه‌کننده')}
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: 'کودک (زیر ۱۵)', v: 10 },
                { label: 'بزرگسال', v: 30 },
                { label: 'سالمند (۶۰+)', v: 65 },
              ].map(opt => {
                const active = (opt.v === 10 && currentAge < 15) || (opt.v === 30 && currentAge >= 15 && currentAge < 60) || (opt.v === 65 && currentAge >= 60);
                return (
                  <button
                    key={opt.v}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChange({ ...value, age: opt.v })}
                    className={
                      active
                        ? 'h-8 px-2.5 rounded-lg text-xs font-semibold bg-primary/10 text-primary border border-primary/40'
                        : 'h-8 px-2.5 rounded-lg text-xs bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
              <label className="inline-flex items-center gap-1 text-xs text-slate-600 ms-1">
                <span>سن:</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={currentAge}
                  onChange={e => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) onChange({ ...value, age: Math.max(0, Math.min(120, Math.round(n))) });
                  }}
                  className="w-14 h-8 px-2 rounded-lg border border-slate-200 text-center text-xs bg-white"
                  aria-label="سن بیمار"
                />
              </label>
            </div>
          </div>
        );
      })()}
      <div>
        {heading('بیمهٔ پایه')}
        <div className={`grid grid-cols-4 ${page ? 'gap-2' : 'gap-1'}`}>
          {(Object.keys(BASE_LABEL) as BaseIns[]).map(k => (
            <button
              key={k}
              type="button"
              aria-pressed={value.base === k}
              className={tile(value.base === k)}
              onClick={() => onChange({ ...value, base: k })}
            >
              {k === 'none' ? (
                <span aria-hidden className="flex items-center justify-center w-7 h-7 text-base">
                  —
                </span>
              ) : (
                <InsLogo src={baseLogo(k)} />
              )}
              <span>{k === 'none' ? 'ندارم' : BASE_LABEL[k]}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        {heading('بیمهٔ تکمیلی')}
        <input
          type="search"
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="جست‌وجوی نام بیمه"
          aria-label="جست‌وجوی بیمهٔ تکمیلی"
          style={page ? { outline: 'none', boxShadow: 'none' } : undefined}
          className={
            page
              ? 'w-full h-11 px-3 mb-2 text-sm appearance-none border border-solid rounded-xl border-slate-200 bg-white text-[#222] placeholder:text-slate-400 focus:border-primary'
              : 'w-full px-3 py-2 mb-1 text-sm border border-solid rounded-lg outline-none border-slate-200 focus:border-primary'
          }
        />
        <div ref={listRef} className={page ? '-mx-1 px-1' : 'overflow-y-auto max-h-[220px] -mx-1 px-1'} role="listbox" aria-label="بیمهٔ تکمیلی">
          {!q.trim() && (
            <button
              type="button"
              role="option"
              aria-selected={value.supp === 'none'}
              className={row(value.supp === 'none')}
              onClick={() => onChange({ ...value, supp: 'none' })}
            >
              <span aria-hidden className="flex items-center justify-center w-7 h-7 text-base shrink-0">
                —
              </span>
              <span>ندارم</span>
            </button>
          )}
          {rows.map(([k, n]) => (
            <button
              key={k}
              type="button"
              role="option"
              aria-selected={value.supp === k}
              className={row(value.supp === k)}
              onClick={() => onChange({ ...value, supp: k })}
            >
              <InsLogo src={suppLogo(k)} />
              <span className="flex-1">{n}</span>
              {value.supp === k && <span aria-hidden>✓</span>}
            </button>
          ))}
          {rows.length === 0 && (
            <Text fontSize="xs" className="block py-3 text-center text-slate-500">
              بیمه‌ای با این نام پیدا نشد.
            </Text>
          )}
        </div>
      </div>
      <div
        className={
          page
            ? 'fixed bottom-0 right-0 z-10 w-full flex gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white border-t border-slate-200'
            : 'flex gap-2 pt-1'
        }
      >
        <Button size={page ? undefined : 'sm'} block onClick={onDone}>
          تأیید
        </Button>
        {onClear &&
          (page ? (
            // quieter than «تأیید» so it is not tapped by mistake (Hallaj 2026-11-23)
            <button type="button" data-testid="insurance-clear-link" onClick={onClear} className="shrink-0 px-3 text-sm font-medium text-slate-500 underline-offset-4 active:text-red-600">
              حذف بیمه
            </button>
          ) : (
            <Button size="sm" variant="secondary" block onClick={onClear}>
              حذف بیمه
            </Button>
          ))}
      </div>
    </div>
  );
}

const insText = (ins?: PersonIns) =>
  ins ? `${BASE_LABEL[ins.base]}${ins.supp !== 'none' ? ' + ' + SUPP_LABEL[ins.supp] : ''}` : BASE_LABEL.none;

const BASE_SHORT: Record<BaseIns, string> = {
  none: 'بیمه آزاد',
  tamin: 'تامین',
  salamat: 'سلامت',
  mosalah: 'نیروهای مسلح',
};
const shortIns = (ins?: PersonIns) => {
  const ageSuffix = typeof ins?.age === 'number' && ins.age !== 30 ? (ins.age < 15 ? ' · کودک' : ` · ${fa(ins.age)}س`) : '';
  if (!ins || (ins.base === 'none' && ins.supp === 'none')) {
    return ageSuffix ? `آزاد${ageSuffix}` : 'بیمه و سن؟';
  }
  return `${ins.base !== 'none' ? BASE_SHORT[ins.base] : SUPP_LABEL[ins.supp]}${ins.base !== 'none' && ins.supp !== 'none' ? ' +۱' : ''}${ageSuffix}`;
};

const ShieldIcon = () => (
  <svg
    viewBox="0 0 24 24"
    width="15"
    height="15"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" />
  </svg>
);

/** In the filter row itself (no row of its own): the viewer's insurance, which the in-person prices are computed with. */
/** The viewer's own insurance as text, for the «بیمهٔ شما» row of the full filter sheet. */
/**
 * The person's insurance as the booking step knows it: a saved pick or inquiry for that person, else Luthuli's real inquiry with
 * their national code (the same service and the same store key as «انتخاب بیمار», so one inquiry serves both). The result is
 * kept on the person; a pick by hand always wins.
 */
export function useSelfInsurance() {
  const st = usePreviewStore();
  const ins = st.ins[activeKey()];
  const has = !!ins && (ins.base !== 'none' || ins.supp !== 'none' || (typeof ins.age === 'number' && ins.age !== 30));
  return { has, text: has ? insText(ins) : '', forName: st.forWhom ? st.forName : undefined };
}

let editTargetLabel = '';
const editTitleListeners = new Set<() => void>();
export function setEditTargetLabel(label: string) {
  if (editTargetLabel === label) return;
  editTargetLabel = label;
  editTitleListeners.forEach(l => l());
}

/** the sheet header of the insurance edit page: whose insurance it is (the name kept with the choice) */
export function InsuranceEditTitle() {
  const st = usePreviewStore();
  return <>{st.forWhom && st.forName ? `بیمهٔ ${st.forName}` : 'بیمهٔ خودم'}</>;
}

/** the sheet header of the birth-date page: whose birth date is being entered or edited */
export function BirthEditTitle() {
  const label = useSyncExternalStore(
    l => {
      editTitleListeners.add(l);
      return () => editTitleListeners.delete(l);
    },
    () => editTargetLabel,
    () => '',
  );
  return <>{label ? `تاریخ تولد ${label}` : 'تاریخ تولد'}</>;
}

/**
 * Whether the visitor is logged in, read lazily: the account store pulls the app's API clients in, and this file is read by
 * pages that must not load them. Only asked when `enabled` (the personal preview's insurance chip/section).
 */
export function useIsLoginLazy(enabled: boolean): boolean {
  const [login, setLogin] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const hasTokenCookie = typeof document !== 'undefined' && /(?:^|;\s*)token=/.test(document.cookie);
    if (hasTokenCookie) setLogin(true);
    let off: (() => void) | undefined;
    let alive = true;
    import('@/modules/login/store/userInfo')
      .then(m => {
        if (!alive) return;
        const store = m.useUserInfoStore as any;
        const stateLogin = !!store.getState().isLogin;
        if (stateLogin || hasTokenCookie) setLogin(true);
        off = store.subscribe((st: any) => setLogin(!!st.isLogin || hasTokenCookie));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      off?.();
    };
  }, [enabled]);
  return login;
}

export function SearchInsuranceChip({ modern = false, onOpen }: { modern?: boolean; onOpen?: () => void }) {
  const vfRankOn = Boolean(useVfRankToken());
  const on = useClientFlag() || vfRankOn;
  const st = usePreviewStore();
  const [open, setOpen] = useState(false);
  // the insurance only changes something (the in-person prices) inside the visit-price preview; anywhere else — the redesigned
  // filters included (owner 2026-11-14: «چیزی که کار نمیکنه توی رول اوت نباشه») — the chip is not shown at all
  // the redesigned filter row always carries it (owner 2026-11-22: «بیمه را بیاور بالا»); the old row only in the preview
  // the new look only in the owner's personal preview (?filter_sheet_navid=1), never for the rollout's `new` arm
  const personal = useFilterSheetPersonal();
  // a visitor not logged in has no people and no inquiry: insurance means nothing to them yet (owner 2026-11-24)
  const isLogin = useIsLoginLazy(modern && personal) || INS_DEMO;
  if (!on && !(modern && personal && isLogin)) return null;
  // «for whom» is the personal preview's; everyone else keeps the account holder's own insurance, as before
  const key = personal ? activeKey() : SELF;
  // first name only — short, it sits in the filter row (owner 2026-11-23)
  const forName = personal && st.forWhom ? st.forName?.split(' ')[0] : undefined;
  const openIt = () => (onOpen ? onOpen() : setOpen(true));
  const ins = st.ins[key];
  const has = !!ins && (ins.base !== 'none' || ins.supp !== 'none');
  const set = (next: PersonIns) => emit({ ...store, ins: { ...store.ins, [key]: next } });
  return (
    <>
      {modern ? (
        // redesigned filter row (visit-price preview on + the new filters): reads as a choice to make — «انتخاب بیمه» + a small ＋ while empty,
        // the chosen insurance with a check shield and a × (take it off at once) after the patient picked one
        <div
          role="button"
          tabIndex={0}
          data-testid="search-insurance-chip"
          aria-label={`بیمهٔ شما: ${insText(ins)}`}
          onClick={openIt}
          onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && openIt()}
          className={`shrink-0 h-[30px] ps-2 pe-2 rounded-[9px] border inline-flex items-center gap-1 text-xs whitespace-nowrap cursor-pointer select-none transition-all active:scale-[0.97] ${
            has ? 'text-primary border-primary/30 bg-[#F4F6FF] font-medium active:bg-[#EAEEFF]' : 'text-[#222] border-slate-200 bg-white font-medium active:bg-slate-100'
          }`}
        >
          {has ? (
            <ShieldCheck size={16} strokeWidth={1.5} className="text-primary" aria-hidden />
          ) : (
            <ShieldPlus size={16} strokeWidth={1.5} className="text-[#3d4651]" aria-hidden />
          )}
          {forName && (
            <span data-testid="search-for-person" className="max-w-[64px] truncate font-bold">
              {forName}
            </span>
          )}
          {forName && <span aria-hidden className="w-px h-3 bg-primary/25" />}
          <span className="max-w-[96px] truncate">{has ? shortIns(ins) : forName ? 'بیمه؟' : 'بیمه و سن'}</span>
          {has ? (
            <button
              type="button"
              aria-label="حذف بیمه"
              data-testid="search-insurance-clear"
              onClick={ev => {
                ev.stopPropagation();
                const { [key]: _drop, ...rest } = store.ins;
                emit({ ...store, ins: rest });
              }}
              className="relative w-4 h-4 shrink-0 rounded-full bg-primary/10 text-primary/80 flex items-center justify-center active:bg-primary/20 after:content-[''] after:absolute after:-inset-3"
            >
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                <path d="m2 2 6 6M8 2 2 8" />
              </svg>
            </button>
          ) : (
            <span aria-hidden className="w-4 h-4 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <Plus size={11} strokeWidth={2.4} />
            </span>
          )}
        </div>
      ) : (
        <button
          type="button"
          data-testid="search-insurance-chip"
          aria-label={`بیمهٔ شما: ${insText(ins)}`}
          onClick={() => setOpen(true)}
          className={`shrink-0 inline-flex items-center gap-1 py-[6px] px-3 border rounded-lg text-sm whitespace-nowrap ${
            has ? 'border-solid text-primary border-primary bg-[#DBE5FF]' : 'border-dashed text-primary border-primary/60 bg-white'
          }`}
        >
          <ShieldIcon />
          <span className="max-w-[96px] truncate">{shortIns(ins)}</span>
          {!has && <span aria-hidden className="w-1.5 h-1.5 rounded-full bg-primary" />}
        </button>
      )}
      <Modal name="vpp-insurance" title={forName ? `بیمهٔ ${forName}` : 'بیمهٔ شما'} isOpen={open} onClose={() => setOpen(false)}>
        {on && (
          <Text fontSize="xs" className="block mb-2 text-slate-500">
            مبلغ ویزیت حضوری با بیمهٔ همین فرد نشان داده می‌شود.
          </Text>
        )}
        <InsurancePicker
          showAge
          value={ins ?? { base: 'none', supp: 'none' }}
          onChange={set}
          onDone={() => setOpen(false)}
          onClear={
            ins
              ? () => {
                  const { [key]: _drop, ...rest } = store.ins;
                  emit({ ...store, ins: rest });
                  setOpen(false);
                }
              : undefined
          }
        />
      </Modal>
    </>
  );
}

/* ---------- select-patient step: who the visit is for, and their insurance — nothing else ---------- */

/** The service takes no insurance at all: both lists known and empty (Luthuli's 'any' arrives as a full list). */
export const acceptsNoInsurance = (p: VisitPrice) => !p.base.length && !p.supp.length;

/**
 * The chosen person's insurance at this doctor, and whether it is still being looked up. Nobody is shown «بیمه آزاد»
 * as a guess: on a real doctor, until Luthuli's inquiry answers there is no insurance yet (pending), and a failed
 * inquiry is «not entered», not «none» (owner 2026-11-18: the line said «آزاد», then flipped to the real insurer).
 */
function selectedPersonIns(
  st: Store,
  p: VisitPrice | null,
  userId: unknown,
  nationalCode: string | undefined,
  isHolder?: boolean,
): { ins?: PersonIns; pending: boolean; persist?: PersonIns } {
  if (!p || userId == null || userId === '' || acceptsNoInsurance(p)) return { pending: false };
  const id = String(userId);
  // an inquiry result is only valid for the national code it was asked with: the code edited (same person id) → ask again
  const saved = st.ins[id];
  const ncNow = String(nationalCode ?? '').trim();
  if (saved && !(saved.nc && saved.nc !== ncNow)) return { ins: saved, pending: false };
  // the holder's search-page insurance: shown, and kept on their own card so the quote at «ثبت نوبت» carries it too
  if (isHolder && st.ins[SELF]) return { ins: st.ins[SELF], pending: false, persist: st.ins[SELF] };
  if (!p.real) return { ins: inquiredIns(id), pending: false }; // the preview's sample inquiry
  const q = getRealInquiry(nationalCode, SUPP_CATALOG.map(([k, n]) => [k, n] as [string, string]));
  if (q === undefined) return { pending: true };
  if (q === 'failed') return { pending: false };
  return { ins: q as PersonIns, pending: false, persist: { ...(q as PersonIns), nc: ncNow } };
}

const insLine = (p: VisitPrice, ins: PersonIns) => {
  const items: { label: string; accepted: boolean }[] = [];
  if (ins.base !== 'none') items.push({ label: BASE_LABEL[ins.base], accepted: p.base.includes(ins.base) });
  if (ins.supp !== 'none') items.push({ label: SUPP_LABEL[ins.supp], accepted: p.supp.includes(ins.supp) });
  return items;
};

/**
 * Select-patient step: the chosen person's insurance, one line by the amount and «ادامه» — the cards themselves carry
 * none (owner 2026-11-18). Hidden when the chosen service takes no insurance, or while its price is not known yet.
 * While the inquiry runs: «در حال استعلام بیمه…». Each insurer says whether this doctor takes it; one text button
 * changes it (no pencil: the pencil on the card edits the person).
 */
export function PatientInsuranceLine({
  slug,
  userId,
  nationalCode,
  isHolder,
}: {
  slug?: unknown;
  userId: unknown;
  nationalCode?: string;
  isHolder?: boolean;
}) {
  const on = useClientFlag();
  const st = usePreviewStore();
  const [open, setOpen] = useState(false);
  const p = shownVisitPrice(on, slug);
  const { ins, pending, persist } = selectedPersonIns(st, p, userId, nationalCode, isHolder);
  // what the line shows becomes this person's insurance (the quote at «ثبت نوبت» reads it from the store): the real
  // inquiry, or the holder's search-page insurance
  useEffect(() => {
    if (!persist || userId == null) return;
    const have = store.ins[String(userId)];
    // an inquiry-made entry of an older national code is replaced; a manual one (no `nc`) always stays
    if (have && !(have.nc && persist.nc && have.nc !== persist.nc)) return;
    emit({ ...store, ins: { ...store.ins, [String(userId)]: persist } });
  }, [persist, userId]);
  // the national code of this person was edited: drop the insurance the old code's inquiry made at once, so «ادامه»
  // never quotes it while the new inquiry runs
  const ncNow = String(nationalCode ?? '').trim();
  useEffect(() => {
    if (userId == null || userId === '') return;
    const have = store.ins[String(userId)];
    if (!have?.nc || have.nc === ncNow) return;
    const { [String(userId)]: _stale, ...rest } = store.ins;
    emit({ ...store, ins: rest });
  }, [userId, ncNow]);
  if (!p || userId == null || userId === '' || acceptsNoInsurance(p)) return null;
  const id = String(userId);
  const set = (next: PersonIns) =>
    // the account holder's own insurance also prices search and the profile
    emit({ ...store, ins: { ...store.ins, [id]: next, ...(isHolder ? { [SELF]: next } : {}) } });
  const items = ins ? insLine(p, ins) : [];
  return (
    <div className="flex items-center justify-between w-full gap-2 min-h-[28px] text-xs" data-testid="patient-insurance">
      {/* no «بیمه:» label — the insurer names already say «بیمه» (owner 2026-11-18); a shield icon marks the line, each
          insurer a quiet capsule: noticed, since it changes what the patient pays, never louder than the amount */}
      <span className="flex flex-wrap items-center gap-1 text-slate-700" aria-label="بیمهٔ مراجعه‌کننده">
        <ShieldCheck size={16} strokeWidth={1.5} className="shrink-0 text-slate-500" aria-hidden />
        {pending ? (
          <span className="text-slate-500">در حال استعلام بیمه…</span>
        ) : !ins ? (
          <span className="text-slate-500">بیمه ثبت نشده</span>
        ) : items.length ? (
          items.map(it => (
            <span
              key={it.label}
              data-insurer=""
              data-accepted={it.accepted ? '' : undefined}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${
                it.accepted ? 'bg-slate-100 text-slate-700' : 'bg-slate-50 text-slate-400 border border-dashed border-slate-200'
              }`}
            >
              {it.label}
              {!it.accepted && <span className="text-[10px]">· طرف قرارداد نیست</span>}
            </span>
          ))
        ) : (
          <span className="text-slate-500">بدون بیمه</span>
        )}
      </span>
      {!pending && (
        <button type="button" className="font-bold shrink-0 text-primary" onClick={() => setOpen(true)}>
          {ins ? 'تغییر بیمه' : 'ثبت بیمه'}
        </button>
      )}
      {/* a sheet of its own: one button at a time, never under the step's «ادامه» (owner 2026-11-08) */}
      <Modal name="vpp-patient-insurance" title="بیمهٔ مراجعه‌کننده" isOpen={open} onClose={() => setOpen(false)}>
        <InsurancePicker value={ins ?? { base: 'none', supp: 'none' }} onChange={set} onDone={() => setOpen(false)} />
      </Modal>
    </div>
  );
}

/**
 * Select-patient step: the amount for the chosen person sits next to «ادامه» at the bottom, as on the factor
 * (owner 2026-11-08). Null when the preview is off or nobody is chosen yet. While that person's insurance is still
 * being looked up, a quiet placeholder of the same size: the list price would only drop a moment later.
 */
export function SelectStepPayable({ slug, nationalCode }: { slug?: unknown; nationalCode?: string }) {
  const on = useClientFlag();
  const st = usePreviewStore();
  const p = shownVisitPrice(on, slug);
  if (!p || !st.selected || st.slug !== normaliseSlug(slug)) return null;
  const { pending } = selectedPersonIns(st, p, st.selected, nationalCode);
  // the same insurance the quote at «ثبت نوبت» uses; a service with no insurance: the list price, no insurance note
  const ins = bookingInsOf(st.ins, p, slug, st.selected);
  return (
    // one row: what the number is on one side, the number on the other; the insurance line sits right under it
    <span className="flex items-center justify-between w-full gap-2" data-testid="select-step-payable">
      <span className="text-sm text-slate-700">{p.places[0] === 'office' ? 'مبلغ ویزیت (در مطب)' : 'مبلغ قابل پرداخت'}</span>
      <span className="text-base font-bold text-slate-900">
        {pending ? (
          <span role="status" aria-label="در حال استعلام بیمه" className="inline-block w-24 h-6 rounded bg-slate-100 animate-pulse" />
        ) : (
          <BookingPrice p={p} ins={ins} />
        )}
      </span>
    </span>
  );
}

/* ---------- floating switch: today vs proposed ---------- */

export function VisitPricePreviewBar() {
  const vfRankToken = useVfRankToken();
  const [state, setState] = useState<{ on: boolean; shown: boolean; factor?: string } | null>(null);
  useEffect(() => {
    // on a receipt: a way to the same booking's factor, which the booking flow opens only for online-paid doctors
    const m = window.location.pathname.match(/^\/receipt\/([^/]+)\/([^/]+)/);
    setState({
      on: isVisitPricePreviewOn(),
      shown: readMode() !== null || isPreviewBuild(),
      factor: m ? `/factor/${m[1]}/${m[2]}/` : undefined,
    });
  }, []);
  if (!state) return null;
  if (!state.shown && vfRankToken) {
    return (
      <div
        style={{ position: 'fixed', bottom: 72, right: 12, zIndex: 60 }}
        className="flex items-center gap-2 p-1.5 pr-3 rounded-lg shadow-lg bg-slate-800 text-white"
        data-testid="vf-rank-bar"
      >
        <span className="text-xs text-slate-200">حالت آزمایشی قیمت و رنکینگ حق ویزیت</span>
        <button
          type="button"
          className="px-2 py-0.5 text-xs text-slate-300 hover:text-white"
          aria-label="خروج از حالت آزمایشی حق ویزیت"
          onClick={() => {
            clearVfRankToken();
            window.location.reload();
          }}
        >
          ✕
        </button>
      </div>
    );
  }
  if (!state.shown) return null;
  const on = state.on;
  const set = (v: boolean | null) => {
    writeMode(v === null ? null : v ? 'on' : 'off');
    window.location.reload();
  };
  const btn = (active: boolean) => `px-3 py-1 rounded-md text-xs font-bold ${active ? 'bg-white text-slate-900' : 'text-slate-200'}`;
  return (
    <div
      style={{
        position: 'fixed',
        bottom: 72,
        right: 12,
        zIndex: 60 /* above the header/bottom nav (z-40/50), under every sheet (DsDrawer from 900) and modal (999) */,
      }}
      className="flex items-center gap-2 p-1 pr-3 rounded-lg shadow-lg bg-slate-800"
    >
      {/* preview host only: the dev error overlay fires on a pre-existing fa-IR digit mismatch (server Node without full ICU) */}
      {isPreviewBuild() && <style>{'nextjs-portal{display:none!important}'}</style>}
      <span className="text-xs text-slate-300">پیش‌نمایش مبلغ ویزیت (نمونه)</span>
      <button className={btn(!on)} onClick={() => set(false)}>
        امروز
      </button>
      <button className={btn(!!on)} onClick={() => set(true)}>
        پیشنهادی
      </button>
      {on && state.factor && (
        <a href={state.factor} className="px-2 text-xs font-bold text-white underline">
          فاکتور
        </a>
      )}
      {on && state.factor && (
        <select
          aria-label="طرح قبض"
          className="px-1 py-1 text-xs font-bold text-white rounded-md bg-slate-700"
          defaultValue={readReceiptDesign()}
          onChange={e => {
            setReceiptDesign(e.target.value as ReceiptDesign);
            window.location.reload();
          }}
        >
          <option value="today">قبض فعلی</option>
          <option value="gemini">قبض: فاکتور نوین</option>
          <option value="mine">قبض: پیشنهادی</option>
        </select>
      )}
      {!isPreviewBuild() && (
        <button className="px-2 text-xs text-slate-300" aria-label="خروج از پیش‌نمایش" onClick={() => set(null)}>
          ✕
        </button>
      )}
    </div>
  );
}
