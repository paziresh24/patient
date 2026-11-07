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
import { TomanPrice } from '@/common/components/atom/toman/toman';
import Text from '@/common/components/atom/text/text';
import React, { useEffect, useState, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'visit_price_preview';

export const isPreviewBuild = () => process.env.NEXT_PUBLIC_VISIT_PRICE_PREVIEW === '1';

/**
 * Preview host only (never on *.paziresh24.com): the platform APIs answer CORS only for paziresh24
 * origins, so browser calls to them are sent through the preview server's relay (/__p/<host>/…).
 */
if (typeof window !== 'undefined' && isPreviewBuild() && !/paziresh24\.com$/.test(window.location.hostname)) {
  const rewrite = (u: unknown) =>
    typeof u === 'string' ? u.replace(/^https:\/\/([a-z0-9.-]+\.paziresh24\.com)(?=\/|$)/i, '/__p/$1') : u;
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
  cancel: { short: string; rules: string[] };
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
    short: 'لغو رایگان تا ۲۴ ساعت قبل از نوبت',
    rules: ['تا ۲۴ ساعت قبل از نوبت: کل مبلغ برمی‌گردد', 'کمتر از ۲۴ ساعت: نصف مبلغ برمی‌گردد', 'نیامدن بیمار: مبلغ برنمی‌گردد'],
  },
  {
    short: 'لغو رایگان تا ۳ ساعت قبل از نوبت',
    rules: ['تا ۳ ساعت قبل از نوبت: کل مبلغ برمی‌گردد', 'بعد از آن یا نیامدن بیمار: مبلغ برنمی‌گردد'],
  },
];

/** Sample price for one doctor; null when there is nothing to seed it with. */
export function sampleVisitPrice(slugLike: unknown): VisitPrice | null {
  const slug = normaliseSlug(slugLike);
  if (!slug) return null;
  const h = hash(slug);
  const price = 300_000 + (h % 13) * 50_000;
  const placeSets: PayPlace[][] = [['online'], ['online', 'office'], ['office'], ['online']];
  const baseSets: BaseIns[][] = [['tamin', 'salamat'], ['tamin', 'salamat', 'khadamat', 'mosalah'], [], ['tamin']];
  const suppSets: SuppIns[][] = [['dey', 'iran'], ['atieh'], [], ['dey', 'iran', 'atieh']];
  return {
    price,
    places: placeSets[(h >>> 4) % placeSets.length],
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
/** «پرداخت آنلاین یا در مطب» — one «پرداخت», so it fits a phone-width card. */
export const placesText = (places: PayPlace[]) => (places.length > 1 ? 'پرداخت آنلاین یا در مطب' : placeText[places[0]]);

/* ---------- per-person insurance (entered by the patient, kept for this preview only) ---------- */

export interface PersonIns {
  base: BaseIns;
  supp: SuppIns;
}
type Store = { selected?: string; slug?: string; place?: PayPlace; ins: Record<string, PersonIns> };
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
    store = { ...store, selected: typeof b.selected === 'string' ? b.selected : undefined, slug: typeof b.slug === 'string' ? b.slug : undefined };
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

/** How the doctor set payment: online, in the office, or the patient's choice. */
export const placeRule = (p: VisitPrice) =>
  p.places.length > 1 ? 'به انتخاب شما: آنلاین یا در مطب' : p.places[0] === 'online' ? 'آنلاین' : 'حضوری در مطب';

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

function ActionPrice({ price, terms }: { price: React.ReactNode; terms: string }) {
  return (
    <span className="flex flex-col items-start w-full gap-0.5" data-vpp-action-price="">
      <span className="text-base font-bold text-slate-900">{price}</span>
      {/* the whole sentence, on its own line, never cut with «…» */}
      <span className="text-xs leading-5 whitespace-normal text-slate-500">{terms}</span>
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
): { price: unknown; actionPrice?: (b: any) => React.ReactNode } {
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
export function cardActionPrice(onlinePrice: unknown, slug: unknown, on: boolean, ins?: PersonIns): ((b: any) => React.ReactNode) | undefined {
  if (!on) return undefined;
  const p = sampleVisitPrice(slug);
  const online = onlinePriceAmount(onlinePrice);
  return (b: any) => {
    if (isOnlineAction(b)) return online ? <ActionPrice price={online} terms="پرداخت آنلاین" /> : null;
    if (isBookingAction(b) && p) return <ActionPrice price={<PriceTag p={p} ins={ins} />} terms={placesText(p.places)} />;
    return null;
  };
}

export function usePresenceBoxPreview(slug: unknown): { hint?: React.ReactNode; lines: string[] } | null {
  const on = useClientFlag();
  const ins = useViewerIns();
  if (!on) return null;
  const p = sampleVisitPrice(slug);
  if (!p) return null;
  const lines = [placesText(p.places)];
  if (p.places.includes('online')) lines.push(`قوانین لغو: ${p.cancel.short}`);
  return { hint: <PriceTag p={p} ins={ins} />, lines };
}

/* ---------- factor (payment) page: everything about money, insurance and cancellation ---------- */

export function CancellationPolicy({ p }: { p: VisitPrice }) {
  return (
    <div className="p-3 space-y-1 rounded-md bg-slate-50">
      <Text fontSize="sm" fontWeight="bold" className="block">
        قوانین لغو این پزشک
      </Text>
      {[...p.cancel.rules, 'پزشک نیامد یا خودش نوبت را لغو کرد: کل مبلغ برمی‌گردد'].map(r => (
        <Text key={r} fontSize="sm" className="block">
          • {r}
        </Text>
      ))}
      <Text fontSize="xs" className="block text-slate-500">
        پذیرش۲۴ پشتیبان اجرای همین قوانین است.
      </Text>
    </div>
  );
}

/** The factor page only exists when the visit is paid online, so an «office only» sample is shown as online here. */
const factorPlaces = (p: VisitPrice): PayPlace[] => (p.places.includes('online') ? p.places : ['online']);

/**
 * The factor page's doctor comes only from the book itself (no fallback to another page's doctor), and the
 * patient picked on the booking page counts only when it was picked for this same doctor; otherwise the
 * invoice is priced as «بیمه آزاد».
 */
function factorContext(st: Store, slugLike: unknown) {
  const slug = normaliseSlug(slugLike);
  const p = slug ? sampleVisitPrice(slug) : null;
  const ins = p && st.selected && st.slug === slug ? st.ins[st.selected] : undefined;
  return { p, ins };
}

/** The sample amount paid online now on the factor page (toman; 0 when the patient chose the office), or null when the preview does not apply. */
export function useFactorPreviewAmount(slugLike: unknown): number | null {
  const on = useClientFlag();
  const st = usePreviewStore();
  const { p, ins } = factorContext(st, slugLike);
  if (!on || !p) return null;
  const place = st.place && factorPlaces(p).includes(st.place) ? st.place : factorPlaces(p)[0];
  return place === 'online' ? personShare(p, ins).share : 0;
}

/** Hook for the factor page: true when the preview invoice replaces the current one. */
export function useFactorPreviewOn(slugLike: unknown): boolean {
  return useFactorPreviewAmount(slugLike) !== null;
}

export function FactorPricePreview({ slug: slugLike }: { slug?: unknown }) {
  const on = useClientFlag();
  const st = usePreviewStore();
  const { p, ins } = factorContext(st, slugLike);
  if (!on || !p) return null;
  const places = factorPlaces(p);
  const current = st.place && places.includes(st.place) ? st.place : places[0];
  // kept in the store so the bottom bar's amount follows the choice
  const setPlace = (m: PayPlace) => emit({ ...store, place: m });
  const { share, used } = personShare(p, ins);
  const row = (label: React.ReactNode, value: React.ReactNode, cls = '') => (
    <div className={`flex items-center justify-between gap-2 ${cls}`}>
      <Text fontSize="sm">{label}</Text>
      <Text fontSize="sm" className="whitespace-nowrap">
        {value}
      </Text>
    </div>
  );
  return (
    <div className="flex flex-col gap-3 pb-28 md:pb-0" data-testid="visit-price-factor">
      <div className="flex flex-col px-5 py-5 space-y-3 bg-white md:rounded-lg shadow-card">
        <Text fontWeight="bold">صورت‌حساب ویزیت</Text>
        {row('هزینهٔ ویزیت (تعیین‌شده توسط پزشک)', <TomanPrice>{fa(p.price)}</TomanPrice>)}
        {row('بیمهٔ بیمار', ins ? `${BASE_LABEL[ins.base]}${ins.supp !== 'none' ? ' + ' + SUPP_LABEL[ins.supp] : ''}` : BASE_LABEL.none)}
        {used.length > 0 && row(`پوشش ${used.join(' و ')}`, <>− <TomanPrice>{fa(p.price - share)}</TomanPrice></>, 'text-green-700')}
        {row(<b>مبلغ کل ویزیت</b>, <b><TomanPrice>{fa(share)}</TomanPrice></b>)}
        <div className="pt-3 space-y-2 border-t border-slate-100">
          {row('روش پرداخت (تعیین‌شده توسط پزشک)', <b>{placeRule({ ...p, places })}</b>)}
          {places.length > 1 && (
            <div className="flex gap-4">
              {places.map(m => (
                <label key={m} className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="visit-pay-place" checked={current === m} onChange={() => setPlace(m)} />
                  <Text fontSize="sm">{placeText[m]}</Text>
                </label>
              ))}
            </div>
          )}
        </div>
        <div className="p-3 space-y-1 rounded-md bg-green-50">
          {current === 'online' ? (
            <>
              {row(<b>الان آنلاین می‌پردازید</b>, <b><TomanPrice>{fa(share)}</TomanPrice></b>)}
              <Text fontSize="sm" className="block font-bold text-green-700">
                این کل مبلغ ویزیت است؛ در مطب برای این ویزیت هیچ مبلغ دیگری نمی‌پردازید.
              </Text>
            </>
          ) : (
            <>
              {row(<b>در مطب می‌پردازید</b>, <b><TomanPrice>{fa(share)}</TomanPrice></b>)}
              <Text fontSize="sm" className="block font-bold text-green-700">
                الان هیچ مبلغی نمی‌پردازید؛ در مطب هم بیشتر از همین مبلغ از شما گرفته نمی‌شود.
              </Text>
            </>
          )}
        </div>
        <Text fontSize="xs" className="block text-slate-500">
          این مبلغ برای این نوبت ثابت است؛ اگر پزشک بعداً قیمتش را عوض کند، روی نوبت شما اثری ندارد.
        </Text>
        <Text fontSize="xs" className="block p-2 font-bold rounded-md text-amber-800 bg-amber-50">
          این صورت‌حساب پیش‌نمایش با مبلغ نمونه است؛ در حالت پیش‌نمایش دکمهٔ پرداخت غیرفعال است.
        </Text>
      </div>
      <CancellationPolicy p={p} />
    </div>
  );
}

/* ---------- insurance picker: search page and the select-patient step ---------- */

function InsurancePicker({ value, onChange, onDone }: { value: PersonIns; onChange: (v: PersonIns) => void; onDone: () => void }) {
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
      <button type="button" className="text-xs font-bold text-primary" onClick={onDone}>
        تأیید
      </button>
    </div>
  );
}

const insText = (ins?: PersonIns) => (ins ? `${BASE_LABEL[ins.base]}${ins.supp !== 'none' ? ' + ' + SUPP_LABEL[ins.supp] : ''}` : BASE_LABEL.none);

/** Under the search filter row: the viewer's active insurance, which every price on the page is computed with. */
export function SearchInsuranceBar() {
  const on = useClientFlag();
  const st = usePreviewStore();
  const [open, setOpen] = useState(false);
  if (!on) return null;
  const ins = st.ins[SELF];
  const set = (next: PersonIns) => emit({ ...store, ins: { ...store.ins, [SELF]: next } });
  return (
    <div className="w-full px-3 py-2 border-t md:px-0 border-slate-100" data-testid="search-insurance-bar">
      <div className="container mx-auto">
        <div className="flex items-center justify-between gap-2">
          <Text fontSize="sm">
            بیمهٔ شما: <b>{insText(ins)}</b>
            <span className="hidden text-xs md:inline text-slate-500"> · قیمت‌ها با همین بیمه نشان داده می‌شوند</span>
          </Text>
          <button type="button" className="text-sm font-bold shrink-0 text-primary" onClick={() => setOpen(!open)}>
            تغییر بیمه
          </button>
        </div>
        {open && <InsurancePicker value={ins ?? { base: 'none', supp: 'none' }} onChange={set} onDone={() => setOpen(false)} />}
      </div>
    </div>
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
          {' · '}
          <span className="font-medium text-slate-700">{insText(ins)}</span>
        </Text>
      </div>
      {selected && (
        <div className="px-4 pt-3 pb-4 mx-0 space-y-3 border-t border-slate-100" onClick={e => e.stopPropagation()}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {items.length ? (
                items.map(it => (
                  <span key={it.label} className="px-2 py-1 text-xs border rounded-full border-slate-200 bg-slate-50 text-slate-700">
                    {it.label}{' '}
                    <span className={it.accepted ? 'text-green-700' : 'text-slate-500'}>({it.accepted ? 'طرف قرارداد پزشک' : 'عدم قرارداد'})</span>
                  </span>
                ))
              ) : (
                <Text fontSize="xs" className="text-slate-500">
                  بیمه آزاد — بیمه‌ای برای این فرد ثبت نشده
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
              <Text fontSize="sm">مبلغ ویزیت این مراجعه‌کننده:</Text>
              <Text fontSize="sm" fontWeight="bold">
                <PriceTag p={p} ins={ins} />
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
  const [state, setState] = useState<{ on: boolean; shown: boolean } | null>(null);
  useEffect(() => setState({ on: isVisitPricePreviewOn(), shown: readMode() !== null || isPreviewBuild() }), []);
  if (!state || !state.shown) return null;
  const on = state.on;
  const set = (v: boolean | null) => {
    writeMode(v === null ? null : v ? 'on' : 'off');
    window.location.reload();
  };
  const btn = (active: boolean) => `px-3 py-1 rounded-md text-xs font-bold ${active ? 'bg-white text-slate-900' : 'text-slate-200'}`;
  return (
    <div style={{ position: 'fixed', bottom: 72, right: 12, zIndex: 60 /* above the header/bottom nav (z-40/50), under every sheet (DsDrawer from 900) and modal (999) */ }} className="flex items-center gap-2 p-1 pr-3 rounded-lg shadow-lg bg-slate-800">
      {/* preview host only: the dev error overlay fires on a pre-existing fa-IR digit mismatch (server Node without full ICU) */}
      {isPreviewBuild() && <style>{'nextjs-portal{display:none!important}'}</style>}
      <span className="text-xs text-slate-300">پیش‌نمایش قیمت (مبلغ‌ها نمونه)</span>
      <button className={btn(!on)} onClick={() => set(false)}>
        امروز
      </button>
      <button className={btn(!!on)} onClick={() => set(true)}>
        پیشنهادی
      </button>
      {!isPreviewBuild() && (
        <button className="px-2 text-xs text-slate-300" aria-label="خروج از پیش‌نمایش" onClick={() => set(null)}>
          ✕
        </button>
      )}
    </div>
  );
}
