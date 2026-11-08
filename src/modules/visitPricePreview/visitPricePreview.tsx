/**
 * Preview of free in-person visit pricing («آزادسازی قیمت ویزیت حضوری», item 3: what the patient gains).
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
import Modal from '@/common/components/atom/modal/modal';
import { TomanPrice } from '@/common/components/atom/toman/toman';
import { compactTopTitle } from '@/modules/search/components/productCard/topTitle';
import Text from '@/common/components/atom/text/text';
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
export type BaseIns = 'none' | 'tamin' | 'salamat' | 'khadamat' | 'mosalah';
export type SuppIns = 'none' | 'dey' | 'iran' | 'atieh';

export const BASE_LABEL: Record<BaseIns, string> = {
  none: 'بیمه آزاد',
  tamin: 'تامین اجتماعی',
  salamat: 'سلامت ایرانیان',
  khadamat: 'خدمات درمانی',
  mosalah: 'نیروهای مسلح',
};
export const SUPP_LABEL: Record<SuppIns, string> = { none: 'ندارد', dey: 'بیمه دی', iran: 'بیمه ایران', atieh: 'آتیه‌سازان حافظ' };

export interface CancelRule {
  text: string;
}

export interface VisitPrice {
  price: number; // toman — the whole price the doctor set
  places: PayPlace[];
  base: BaseIns[]; // accepted basic insurances
  supp: SuppIns[]; // accepted supplementary insurances
  baseCover: number; // toman the accepted basic insurance pays
  cancel: { short: string; tip: string; rules: string[] };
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

const CANCEL_POLICIES = [
  {
    short: 'بازگشت وجه تا ۲۴ ساعت قبل از نوبت',
    tip: 'اگر نوبت را تا ۲۴ ساعت قبل لغو کنید، کل مبلغ برمی‌گردد.',
    rules: ['تا ۲۴ ساعت قبل از نوبت: کل مبلغ برمی‌گردد', 'کمتر از ۲۴ ساعت: نصف مبلغ برمی‌گردد', 'نیامدن بیمار: مبلغ برنمی‌گردد'],
  },
  {
    short: 'بازگشت وجه تا ۳ ساعت قبل از نوبت',
    tip: 'اگر نوبت را تا ۳ ساعت قبل لغو کنید، کل مبلغ برمی‌گردد.',
    rules: ['تا ۳ ساعت قبل از نوبت: کل مبلغ برمی‌گردد', 'بعد از آن یا نیامدن بیمار: مبلغ برنمی‌گردد'],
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

/** Sample price for one doctor; null when there is nothing to seed it with. */
export function sampleVisitPrice(slugLike: unknown): VisitPrice | null {
  const slug = normaliseSlug(slugLike);
  if (!slug) return null;
  const h = hash(slug);
  const price = 300_000 + (h % 13) * 50_000;
  // the doctor sets one payment place (owner 2026-11-07: never the patient's choice)
  const placeSets: PayPlace[][] = [['online'], ['office']];
  const baseSets: BaseIns[][] = [['tamin', 'salamat'], ['tamin', 'salamat', 'khadamat', 'mosalah'], [], ['tamin']];
  const suppSets: SuppIns[][] = [['dey', 'iran'], ['atieh'], [], ['dey', 'iran', 'atieh']];
  return {
    price,
    places: (o => (o ? [o] : placeSets[(h >>> 4) % placeSets.length]))(placeOverride()),
    base: baseSets[(h >>> 6) % baseSets.length],
    supp: suppSets[(h >>> 8) % suppSets.length],
    baseCover: 135_000,
    cancel: CANCEL_POLICIES[(h >>> 10) % CANCEL_POLICIES.length],
  };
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

export interface PersonIns {
  base: BaseIns;
  supp: SuppIns;
}
type Store = { selected?: string; slug?: string; ins: Record<string, PersonIns> };
let store: Store = { ins: {} };
const listeners = new Set<() => void>();
const LS_INS = 'visit_price_preview_ins';
function load() {
  if (typeof window === 'undefined') return;
  try {
    const v = JSON.parse(window.localStorage.getItem(LS_INS) || '{}');
    store = { ...store, ins: v && typeof v === 'object' && !Array.isArray(v) ? v : {} };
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
function emit(next: Store) {
  store = next;
  try {
    window.localStorage.setItem(LS_INS, JSON.stringify(store.ins));
    window.sessionStorage.setItem(SS_BOOKING, JSON.stringify({ selected: store.selected, slug: store.slug }));
  } catch {
    /* ignore */
  }
  listeners.forEach(l => l());
}
function usePreviewStore(): Store {
  return useSyncExternalStore(
    l => {
      if (!loaded) {
        load();
        loaded = true;
      }
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => store,
    () => store,
  );
}
/** The patient picked on the booking page, and that doctor — read again by the factor (payment) page. */
export const setSelectedPatient = (id: unknown, slug?: unknown) => {
  if (!isVisitPricePreviewOn()) return;
  const s = normaliseSlug(slug);
  emit({ ...store, selected: id == null ? undefined : String(id), ...(s ? { slug: s } : {}) });
};

/** What this person pays with their own insurance at this doctor (estimate). */
export function personShare(p: VisitPrice, ins?: PersonIns) {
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
export function useViewerIns(): PersonIns | undefined {
  const st = usePreviewStore();
  return st.ins[SELF];
}
const SELF = 'self';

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

function BookingTapMark({ slug }: { slug: unknown }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const box = ref.current?.closest('.vpp-box');
    if (!box) return;
    const onTap = (e: Event) => {
      if (!(e.target as Element)?.closest?.('a')) return;
      try {
        sessionStorage.setItem(SS_TO_PRESENCE, normaliseSlug(slug));
      } catch {
        /* storage off: the profile simply opens at the top */
      }
    };
    box.addEventListener('click', onTap, true);
    return () => box.removeEventListener('click', onTap, true);
  }, [slug]);
  return <span ref={ref} hidden />;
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
  return ['مبلغ ویزیت را موقع گرفتن نوبت آنلاین می‌پردازید و در مطب پرداختی ندارید.', p.cancel.tip];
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
    const rest = line.replace(/^\s*ویزیت آنلاین:\s*/, '').trim();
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

/** «شرایط لغو: …» with its policy in bold, the same shape as the payment line (owner 2026-11-08). */
export const cancelLine = (p: VisitPrice) => `شرایط لغو: <strong>${p.cancel.short}</strong>`;

export function usePresenceBoxPreview(slug: unknown): { hint?: React.ReactNode; lines: string[] } | null {
  const on = useClientFlag();
  const ins = useViewerIns();
  if (!on) return null;
  const p = sampleVisitPrice(slug);
  if (!p) return null;
  // the insurance's effect lives in the «i» next to the price (owner 2026-11-08), not as a body line
  const lines = [
    p.places[0] === 'online' ? 'پرداخت: <strong>آنلاین، هنگام گرفتن نوبت</strong>' : 'پرداخت: <strong>در مطب، روز ویزیت</strong>',
  ];
  if (p.places[0] === 'online') lines.push(cancelLine(p));
  return { hint: <BookingPrice p={p} ins={ins} anchored />, lines };
}

/* ---------- factor (payment) page: everything about money, insurance and cancellation ---------- */

/**
 * The factor page's doctor comes only from the book itself (no fallback to another page's doctor), and the
 * patient picked on the booking page counts only when it was picked for this same doctor; otherwise the
 * invoice is priced as «بیمه آزاد». The factor page exists only for an online-paid visit (an office-paid one
 * goes straight to the receipt), so the amount here is always paid online now.
 */
function factorContext(st: Store, slugLike: unknown) {
  const slug = normaliseSlug(slugLike);
  const p = slug ? sampleVisitPrice(slug) : null;
  const ins = p && st.selected && st.slug === slug ? st.ins[st.selected] : undefined;
  return { p, ins, office: !!p && p.places[0] === 'office' };
}

/** The sample amount paid online now on the factor page (toman), or null when the preview does not apply. */
export function useFactorPreviewAmount(slugLike: unknown): number | null {
  const on = useClientFlag();
  const st = usePreviewStore();
  const { p, ins, office } = factorContext(st, slugLike);
  if (!on || !p) return null;
  // paid in the office: nothing is paid on this page
  return office ? 0 : personShare(p, ins).share;
}

/**
 * Booking flow, right after the book is made: in the preview a doctor whose sample is paid online goes on to the
 * factor (as the proposal would), even when today the doctor takes no online payment and the flow would skip it.
 */
export function previewPaysOnline(slugLike: unknown): boolean {
  if (!isVisitPricePreviewOn()) return false;
  return sampleVisitPrice(slugLike)?.places[0] === 'online';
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

function Note({ icon, children, onMore }: { icon: 'check' | 'info'; children: React.ReactNode; onMore?: () => void }) {
  return (
    <li className="flex items-start gap-2">
      <span aria-hidden className="w-4 font-bold text-center shrink-0">
        {icon === 'check' ? '✓' : 'ⓘ'}
      </span>
      <span className="flex-1 min-w-0 line-clamp-1">{children}</span>
      {onMore && (
        <button type="button" className="font-medium shrink-0 text-primary" onClick={onMore}>
          جزئیات
        </button>
      )}
    </li>
  );
}

/**
 * The preview invoice: the visit price (and the insurance cover when there is one), then every note in one quiet
 * grey box — one colour, one size, at most one short line each; the long texts open in a bottom sheet.
 */
export function FactorPricePreview({ slug: slugLike, rules: allRules = [] }: { slug?: unknown; rules?: string[] }) {
  const on = useClientFlag();
  const st = usePreviewStore();
  const [sheet, setSheet] = useState<'cancel' | 'rules' | null>(null);
  const { p, ins, office } = factorContext(st, slugLike);
  if (!on || !p) return null;
  const { share, used } = personShare(p, ins);
  // today's generic factor lines on refunds and «paid online» are what the doctor's own terms above replace:
  // kept, they would contradict them (e.g. «۵ ساعت» under «۳ ساعت»)
  const rules = allRules.filter(r => !/لغو|استرداد|به‌صورت آنلاین پرداخت|بیعانه/.test(plainText(r)));
  const row = (label: React.ReactNode, value: React.ReactNode, cls = '') => (
    <div className={`flex items-center justify-between gap-2 ${cls}`}>
      <Text fontSize="sm">{label}</Text>
      <Text fontSize="sm" className="whitespace-nowrap">
        {value}
      </Text>
    </div>
  );
  const close = () => setSheet(null);
  return (
    <div className="flex flex-col px-5 py-5 space-y-3 bg-white md:rounded-lg shadow-card" data-testid="visit-price-factor">
      {row('هزینهٔ ویزیت', <TomanPrice>{fa(p.price)}</TomanPrice>)}
      {/* the payable line only when an insurance changed the amount; otherwise the sticky bar already shows it */}
      {used.length > 0 && (
        <>
          {row(
            `پوشش ${used.join(' و ')}`,
            <>
              − <TomanPrice>{fa(p.price - share)}</TomanPrice>
            </>,
            'text-green-700',
          )}
          {row(
            <b>{office ? 'مبلغ ویزیت شما' : 'مبلغ قابل پرداخت'}</b>,
            <b>
              <TomanPrice>{fa(share)}</TomanPrice>
            </b>,
          )}
        </>
      )}
      <ul className="p-3 space-y-2 text-xs leading-5 rounded-lg bg-[#F8F9FA] text-slate-700" data-testid="visit-price-notes">
        {office ? (
          <Note icon="check">پرداخت در مطب (اینجا پرداختی ندارید)</Note>
        ) : (
          <>
            <Note icon="check">تسویه کامل (بدون پرداخت در مطب)</Note>
            <Note icon="info" onMore={() => setSheet('cancel')}>
              شرایط لغو: <b>{p.cancel.short}</b>
            </Note>
          </>
        )}
        {rules.length > 0 && (
          <Note icon="info" onMore={() => setSheet('rules')}>
            {plainText(rules[0])}
          </Note>
        )}
        <Note icon="info">مبلغ نمونه؛ پرداخت غیرفعال</Note>
      </ul>
      <Modal name="vpp-cancel" title="شرایط لغو" isOpen={sheet === 'cancel'} onClose={close}>
        <ul className="pb-4 space-y-2 text-sm text-slate-700">
          {[...p.cancel.rules, 'پزشک نیامد یا خودش لغو کرد: کل مبلغ برمی‌گردد'].map(r => (
            <li key={r}>• {r}</li>
          ))}
        </ul>
      </Modal>
      <Modal name="vpp-rules" title="نکات مطب" isOpen={sheet === 'rules'} onClose={close}>
        <ul className="pb-4 space-y-3 text-sm text-slate-700">
          {rules.map((r, i) => (
            <li key={i} dangerouslySetInnerHTML={{ __html: `• ${r}` }} />
          ))}
        </ul>
      </Modal>
    </div>
  );
}

/* ---------- after booking: receipt and «نوبت‌های من» ---------- */

/**
 * One quiet line on a booked in-person visit: whether anything is left to pay in the office. `full` (the receipt)
 * adds the cancellation terms of an online-paid visit. Priced like the factor: the insurance counts only when it
 * was picked for this same doctor.
 */
export function VisitPaidNote({ slug, full }: { slug?: unknown; full?: boolean }) {
  const on = useClientFlag();
  const st = usePreviewStore();
  const { p, ins, office } = factorContext(st, slug);
  if (!on || !p) return null;
  const amount = <TomanPrice>{fa(personShare(p, ins).share)}</TomanPrice>;
  return (
    <div className="flex flex-col gap-1 w-full p-3 px-4 text-sm leading-6 rounded-md bg-gray" data-testid="visit-paid-note">
      {office ? (
        <span>
          پرداخت در مطب، روز ویزیت: <b>{amount}</b>
        </span>
      ) : (
        <>
          <span>
            ✓ {amount} پرداخت شد؛ <b>در مطب پرداختی ندارید</b>
          </span>
          {full && <span dangerouslySetInnerHTML={{ __html: cancelLine(p) }} />}
        </>
      )}
    </div>
  );
}

/* ---------- insurance picker: search page and the select-patient step ---------- */

function InsurancePicker({
  value,
  onChange,
  onDone,
  onClear,
}: {
  value: PersonIns;
  onChange: (v: PersonIns) => void;
  onDone: () => void;
  onClear?: () => void;
}) {
  const chip = (active: boolean) =>
    `px-2 py-1 rounded-full border text-xs ${active ? 'border-primary bg-primary/10 text-primary font-bold' : 'border-slate-200 bg-white'}`;
  return (
    <div className="pt-1 space-y-2">
      <div className="flex flex-wrap items-center gap-1">
        <Text fontSize="xs" className="ml-1">
          پایه:
        </Text>
        {(Object.keys(BASE_LABEL) as BaseIns[]).map(k => (
          <button key={k} type="button" className={chip(value.base === k)} onClick={() => onChange({ ...value, base: k })}>
            {BASE_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Text fontSize="xs" className="ml-1">
          تکمیلی:
        </Text>
        {(Object.keys(SUPP_LABEL) as SuppIns[]).map(k => (
          <button key={k} type="button" className={chip(value.supp === k)} onClick={() => onChange({ ...value, supp: k })}>
            {SUPP_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="flex gap-2 pt-2">
        <Button size="sm" block onClick={onDone}>
          تأیید
        </Button>
        {onClear && (
          <Button size="sm" variant="secondary" block onClick={onClear}>
            حذف بیمه
          </Button>
        )}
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
  khadamat: 'خدمات درمانی',
  mosalah: 'نیروهای مسلح',
};
const shortIns = (ins?: PersonIns) =>
  !ins || (ins.base === 'none' && ins.supp === 'none')
    ? 'بیمهٔ شما؟'
    : `${ins.base !== 'none' ? BASE_SHORT[ins.base] : SUPP_LABEL[ins.supp]}${ins.base !== 'none' && ins.supp !== 'none' ? ' +۱' : ''}`;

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
export function SearchInsuranceChip() {
  const on = useClientFlag();
  const st = usePreviewStore();
  const [open, setOpen] = useState(false);
  if (!on) return null;
  const ins = st.ins[SELF];
  const has = !!ins && (ins.base !== 'none' || ins.supp !== 'none');
  const set = (next: PersonIns) => emit({ ...store, ins: { ...store.ins, [SELF]: next } });
  return (
    <>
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
      <Modal name="vpp-insurance" title="بیمهٔ شما" isOpen={open} onClose={() => setOpen(false)}>
        <Text fontSize="xs" className="block mb-2 text-slate-500">
          مبلغ ویزیت حضوری با همین بیمه نشان داده می‌شود.
        </Text>
        <InsurancePicker
          value={ins ?? { base: 'none', supp: 'none' }}
          onChange={set}
          onDone={() => setOpen(false)}
          onClear={
            ins
              ? () => {
                  const { [SELF]: _drop, ...rest } = store.ins;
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

const maskNc = (nc?: string) => {
  const d = String(nc ?? '').trim();
  if (d.length < 4) return d ? '•••' : '—';
  return `•••••••${d.slice(-3)}`;
};

/**
 * Rows inside the patient's own card (one card, no grey box under it). Every card: national code and insurance
 * name. The selected card only: each insurance with whether this doctor accepts it, the change button with its
 * chips, and this person's visit price (struck through when an insurance covers part of it).
 */
export function PatientInsuranceLine({
  slug,
  userId,
  nationalCode,
  isHolder,
  selected,
}: {
  slug?: unknown;
  userId: unknown;
  nationalCode?: string;
  isHolder?: boolean;
  selected?: boolean;
}) {
  const on = useClientFlag();
  const st = usePreviewStore();
  const [open, setOpen] = useState(false);
  if (!on || userId == null) return null;
  const id = String(userId);
  // no entry yet: «بیمه آزاد»; the holder starts from what they chose on the search page
  const ins = st.ins[id] ?? (isHolder ? st.ins[SELF] : undefined);
  const set = (next: PersonIns) =>
    // the account holder's own insurance also prices search and the profile
    emit({ ...store, ins: { ...store.ins, [id]: next, ...(isHolder ? { [SELF]: next } : {}) } });
  const p = sampleVisitPrice(slug);
  const items: { label: string; accepted: boolean }[] = [];
  if (p && ins && ins.base !== 'none') items.push({ label: BASE_LABEL[ins.base], accepted: p.base.includes(ins.base) });
  if (p && ins && ins.supp !== 'none') items.push({ label: SUPP_LABEL[ins.supp], accepted: p.supp.includes(ins.supp) });
  return (
    <div className="flex flex-col" data-testid="patient-insurance">
      <div className="px-4 pb-3 -mt-2 ps-12">
        <Text fontSize="xs" className="text-slate-500">
          کد ملی: <bdi dir="ltr">{maskNc(nationalCode)}</bdi>
          {/* the selected card lists its insurances right below; the name is not repeated here */}
          {!selected && (
            <>
              {' · '}
              <span className="font-medium text-slate-700">{insText(ins)}</span>
            </>
          )}
        </Text>
      </div>
      {selected && (
        <div className="px-4 pt-3 pb-4 mx-0 space-y-3 border-t border-slate-100" onClick={e => e.stopPropagation()}>
          {items.length > 0 && (
            <Text fontSize="xs" className="block -mb-2 text-slate-500">
              وضعیت پوشش بیمه نزد این پزشک:
            </Text>
          )}
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {items.length ? (
                items.map(it => (
                  <span
                    key={it.label}
                    data-accepted={it.accepted ? '' : undefined}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs border border-solid rounded-full ${
                      it.accepted ? 'border-green-200 bg-green-50 text-green-800' : 'border-slate-200 bg-slate-100 text-slate-500'
                    }`}
                  >
                    <span aria-hidden className="font-bold">
                      {it.accepted ? '✓' : '✕'}
                    </span>
                    <span>{it.label}</span>
                    <span className="sr-only">{it.accepted ? 'طرف قرارداد پزشک' : 'عدم قرارداد'}</span>
                  </span>
                ))
              ) : (
                <Text fontSize="xs" className="text-slate-500">
                  بیمه آزاد
                </Text>
              )}
            </div>
            <button type="button" className="text-xs font-bold shrink-0 text-primary" onClick={() => setOpen(!open)}>
              {ins ? 'تغییر بیمه' : 'ثبت بیمه'}
            </button>
          </div>
          {open && <InsurancePicker value={ins ?? { base: 'none', supp: 'none' }} onChange={set} onDone={() => setOpen(false)} />}
          {p && (
            <div className="flex items-center justify-between gap-2">
              <Text fontSize="sm">مبلغ قابل پرداخت:</Text>
              <Text fontSize="sm" fontWeight="bold">
                <BookingPrice p={p} ins={ins} anchored />
              </Text>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- floating switch: today vs proposed ---------- */

export function VisitPricePreviewBar() {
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
  if (!state || !state.shown) return null;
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
      {!isPreviewBuild() && (
        <button className="px-2 text-xs text-slate-300" aria-label="خروج از پیش‌نمایش" onClick={() => set(null)}>
          ✕
        </button>
      )}
    </div>
  );
}
