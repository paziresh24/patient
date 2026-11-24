/**
 * دادهٔ واقعیِ قیمت برای صفحه‌های «آزادسازی حق ویزیت» — همان صفحه‌های توافق‌شده (پروفایل، کارتِ مراجعه‌کننده،
 * فاکتور، رسید)، از وب‌سرویس‌های واقعی:
 *   فهرستِ قیمت   GET  /v1/luthuli-machine/providers/p24-owner-server/{owner}_{server}/price-list  (عمومی، بی کوکی، کش‌پذیر)
 *   برآوردِ سهم   GET  /v1/luthuli/providers/p24-owner-server/{owner}/price-estimates  (patient.primary_coverage.payer=…)
 *   استعلامِ بیمه POST /v1/luthuli/insurance-inquiries                                (بیمهٔ پایه و تکمیلیِ مراجعه‌کننده)
 *
 * کلیدِ روشن‌شدن: `centers[].rollout` در همان فهرستِ قیمت (لوتولی !916) — true یعنی این مطب برای همهٔ بیماران مسیرِ تازه را
 * می‌رود؛ false، نبودنِ فیلد، شکست یا کندیِ لوتولی یعنی مسیرِ امروز. پزشک با owner/serverِ خودش ثبت می‌شود (صفحهٔ پروفایل و
 * نوبت‌دهی آن را دارند)؛ نگاشتِ slug ⇒ owner_server فقط کشِ همین تب است. همگام می‌خوانَد و اگر نبود درخواست می‌دهد و بعد خبر می‌دهد.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { CENTERS } from '@/common/types/centers';
import { VISIT_FEE_V2_BASES, visitFeeV2Book } from './visitFeeV2';

export { isVisitFeeV2Book, rememberVisitFeeV2Book, visitFeeV2Book } from './visitFeeV2';
export type { VisitFeeV2Book } from './visitFeeV2';

// کلیدهای پیش‌نمایش؛ 'none' یعنی ندارد. birth: تاریخ تولد (YYYY-MM-DD) از استعلام یا ورود خود بیمار — سن برای قاعده‌های سنی لوتولی
export type RealIns = { base: string; supp: string; birth?: string };

/**
 * سن فقط در پیش‌نمایش شخصیِ فیلترهای جدید (?filter_sheet_navid=1 در همین مرورگر) به لوتولی می‌رود؛ برای بقیه — رزرو و قیمتِ
 * رول‌اوت هم — مثل قبل، بی patient_age. (همان کلید و کوکیِ useFilterSheetPreview، این‌جا سبک خوانده می‌شود تا این فایل
 * ماژول‌های جست‌وجو را نکشد.)
 */
const agePreviewOn = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    if (window.localStorage.getItem('filter_sheet_navid') === 'on') return true;
  } catch {
    /* ignore */
  }
  return /(?:^|;\s*)filter_sheet_navid=on/.test(document.cookie);
};

/** سنِ کامل (سال) از تاریخ تولد؛ نامعتبر ⇒ undefined */
const ageOf = (birth?: string, today = new Date()): number | undefined => {
  const m = String(birth ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return undefined;
  let age = today.getUTCFullYear() - Number(m[1]);
  const mo = today.getUTCMonth() + 1;
  if (mo < Number(m[2]) || (mo === Number(m[2]) && today.getUTCDate() < Number(m[3]))) age -= 1;
  return age >= 0 && age <= 150 ? age : undefined;
};

/** کلیدِ بیمهٔ پایهٔ پیش‌نمایش ⇒ payerِ لوتولی (کاتالوگِ Biko). تکمیلی‌ها همان کلیدند. */
const BASE_TO_PAYER: Record<string, string> = { tamin: 'tamin', salamat: 'salamat', mosalah: 'niruhaye-mosalah' };
const PAYER_TO_BASE: Record<string, string> = Object.fromEntries(Object.entries(BASE_TO_PAYER).map(([k, v]) => [v, k]));

export const insToCoverage = (ins?: RealIns | null) => {
  const out: { primary_coverage?: { payer: string }; secondary_coverage?: { payer: string }; patient_age?: number } = {};
  const base = ins && ins.base !== 'none' ? BASE_TO_PAYER[ins.base] : undefined;
  if (base) out.primary_coverage = { payer: base };
  if (ins && ins.supp && ins.supp !== 'none') out.secondary_coverage = { payer: ins.supp };
  // سنِ مراجعه‌کننده (ویژگیِ patient_age لوتولی): پزشکِ پرو با قاعدهٔ سنی (مثلاً «زیر ۱۵ سال · تامین») با آن قیمت می‌دهد؛ بقیه بی‌اثر
  const age = agePreviewOn() ? ageOf(ins?.birth) : undefined;
  if (age !== undefined) out.patient_age = age;
  return out;
};

export type RealService = {
  id: string;
  list_rial: number;
  place: 'online' | 'office';
  category?: string;
  /** بیمه‌هایی که قاعدهٔ قیمت دارند (طرف قراردادِ پزشک)؛ 'any' یعنی «هر بیمهٔ تکمیلی» */
  base: string[] | 'any';
  supp: string[] | 'any';
};

const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());
export const subscribeRealPrice = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** یک مطبِ پزشک در فهرستِ قیمت: کلیدِ rollout و خدمت‌های قیمت‌دار. */
export type RealOffice = { user_center_id: string; rollout: boolean; services: RealService[] };

/** کشِ فهرستِ قیمت با owner_server؛ slug ⇒ owner_server فقط نگاشتِ همین تب. */
type ListEntry = { at: number; value: RealOffice[] | 'loading' | 'failed'; refreshing?: boolean };
const lists = new Map<string, ListEntry>();
/** هم‌اندازهٔ s-maxageِ CDN: خاموش‌کردنِ rollout در لوتولی به تبِ باز هم می‌رسد */
const PRICE_LIST_TTL_MS = 60_000;
const doctors = new Map<string, string>();
const estimates = new Map<string, number | 'loading' | 'failed'>();
const inquiries = new Map<string, RealIns | 'loading' | 'failed'>();
const SS_DOCTORS = 'visit_fee_v2_doctors';
const PRICE_LIST_TIMEOUT_MS = 5000;
let generation = 0; // a reset drops answers still on their way

const ownerServerOf = (slug: string): string | undefined => {
  if (!slug) return undefined;
  const known = doctors.get(slug);
  if (known || typeof window === 'undefined') return known;
  try {
    const v = JSON.parse(sessionStorage.getItem(SS_DOCTORS) ?? '{}')[slug];
    if (typeof v === 'string' && v) doctors.set(slug, v);
    return typeof v === 'string' && v ? v : undefined;
  } catch {
    return undefined;
  }
};

/** پزشکِ این صفحه با owner/serverِ خودش؛ فهرستِ قیمتش یک‌بار خوانده می‌شود (هر پزشک، نه فهرستِ ثابت). */
export const registerVisitFeeV2Doctor = (slug?: string | null, ownerId?: string | null, serverId?: string | number | null) => {
  if (!slug || !ownerId || typeof window === 'undefined') return;
  const ownerServer = `${ownerId}_${serverId ?? 1}`;
  if (doctors.get(slug) !== ownerServer) {
    doctors.set(slug, ownerServer);
    try {
      const all = JSON.parse(sessionStorage.getItem(SS_DOCTORS) ?? '{}');
      sessionStorage.setItem(SS_DOCTORS, JSON.stringify({ ...all, [slug]: ownerServer }));
    } catch {
      /* بی‌اثر */
    }
  }
  loadPriceList(ownerServer);
};

const SS_SERVICE = 'visit_fee_v2_service';
type Selection = { service?: string; office?: string };
/** همان انتخاب در حافظهٔ این صفحه: sessionStorageِ بسته (حالتِ خصوصی، WebView) انتخاب را گم نکند */
const memSelection = new Map<string, Selection>();
/**
 * خدمت و مطبِ همین نوبت (صفحهٔ نوبت‌دهی می‌نویسد). office: user_center_id مطبِ انتخاب‌شده؛ '' یعنی این نوبت
 * مطبِ مسیرِ تازه نیست (مرکزِ ویزیتِ آنلاین، درمانگاه، …) و هیچ قیمتِ واقعی نشان داده نمی‌شود.
 */
export const setRealService = (slug: string, serviceId?: string | null, userCenterId?: string | null) => {
  const next: Selection = { service: serviceId ?? undefined, ...(userCenterId !== undefined ? { office: userCenterId ?? '' } : {}) };
  memSelection.set(slug, next);
  try {
    const all = JSON.parse(sessionStorage.getItem(SS_SERVICE) ?? '{}');
    sessionStorage.setItem(SS_SERVICE, JSON.stringify({ ...all, [slug]: next }));
  } catch {
    /* بی‌اثر */
  }
  notify();
};
const selection = (slug: string): Selection => {
  const mem = memSelection.get(slug);
  if (mem) return mem;
  try {
    const v = JSON.parse(sessionStorage.getItem(SS_SERVICE) ?? '{}')[slug];
    if (typeof v === 'string') return { service: v || undefined }; // شکلِ قدیم
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};

const getJson = async (url: string, init?: RequestInit) => {
  const r = await fetch(url, { credentials: 'include', ...init });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};

const payersOf = (rules: any[], attribute: string): string[] | 'any' => {
  const out = new Set<string>();
  for (const rule of rules ?? []) {
    if (rule?.status && rule.status !== 'active') continue;
    for (const c of rule?.conditions ?? []) {
      if (c?.attribute !== attribute) continue;
      if (c.operator === 'exists') {
        if (c.value === false) continue; // قاعده برای «بیمه ندارد»: کسی را طرفِ قرارداد نمی‌کند
        return 'any';
      }
      const vals = Array.isArray(c.value) ? c.value : [c.value];
      vals.forEach((v: any) => v?.payer && out.add(String(v.payer)));
    }
  }
  return Array.from(out);
};

export const parseServices = (priceList: any, userCenterId: string): RealService[] => {
  const center = (priceList?.centers ?? []).find((c: any) => c?.user_center_id === userCenterId);
  return (center?.services ?? [])
    .filter((s: any) => typeof s?.list_price?.amount === 'number')
    .map((s: any) => {
      const base = payersOf(s.pricing_rules, 'primary_coverage');
      return {
        id: String(s.service_id),
        list_rial: s.list_price.amount,
        place: s.payment_method === 'online' ? 'online' : 'office',
        category: s.category,
        base: base === 'any' ? 'any' : base.map(p => PAYER_TO_BASE[p] ?? p),
        supp: payersOf(s.pricing_rules, 'secondary_coverage'),
      } as RealService;
    });
};

/** فهرستِ قیمت ⇒ مطب‌ها؛ rollout فقط وقتی true است که لوتولی صریحاً true گفته باشد (نبودنِ فیلد = خاموش). */
export const parsePriceList = (priceList: any): RealOffice[] =>
  (priceList?.centers ?? [])
    .filter((c: any) => typeof c?.user_center_id === 'string' && c.user_center_id)
    .map((c: any) => ({ user_center_id: c.user_center_id, rollout: c.rollout === true, services: parseServices(priceList, c.user_center_id) }));

const loadPriceList = (ownerServer: string) => {
  if (typeof window === 'undefined') return;
  const cur = lists.get(ownerServer);
  if (cur && (cur.value === 'loading' || cur.refreshing || Date.now() - cur.at < PRICE_LIST_TTL_MS)) return;
  // کهنه: همان مقدار تا رسیدنِ تازه می‌ماند
  if (cur) cur.refreshing = true;
  else lists.set(ownerServer, { at: Date.now(), value: 'loading' });
  const gen = generation;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), PRICE_LIST_TIMEOUT_MS) : undefined;
  // مسیرِ عمومیِ ماشین: بی کوکی، تا CDN کش کند
  getJson(`${VISIT_FEE_V2_BASES.luthuliPublic}/providers/p24-owner-server/${ownerServer}/price-list`, {
    credentials: 'omit',
    ...(ctrl ? { signal: ctrl.signal } : {}),
  })
    .then(d => gen === generation && lists.set(ownerServer, { at: Date.now(), value: parsePriceList(d) }))
    .catch(() => gen === generation && lists.set(ownerServer, { at: Date.now(), value: 'failed' }))
    .finally(() => {
      if (timer) clearTimeout(timer);
      if (gen === generation) notify();
    });
};

/** وضعیتِ کلیدِ این پزشک: 'unknown' (ثبت نشده)، 'loading'، 'ready'، 'failed'. */
export const realPriceState = (slug: string): 'unknown' | 'loading' | 'ready' | 'failed' => {
  const os = ownerServerOf(slug);
  if (!os) return 'unknown';
  loadPriceList(os); // نخستین بار، یا کهنه‌تر از TTL
  const v = lists.get(os)?.value;
  if (v === undefined || v === 'loading') return 'loading';
  return v === 'failed' ? 'failed' : 'ready';
};

const officesOf = (slug: string): RealOffice[] | undefined => {
  const os = ownerServerOf(slug);
  if (os) loadPriceList(os);
  const v = os ? lists.get(os)?.value : undefined;
  return Array.isArray(v) ? v : undefined;
};

type CenterLike = { id?: string | number | null; user_center_id?: string | null; server_id?: number | string | null; center_type?: number | string | null };

/**
 * قاعدهٔ تصمیم (فقط وقتی همه برقرار است مسیرِ تازه): ۱) rolloutِ همین مطب در لوتولی true، ۲) خدمتِ انتخاب‌شده در همین مطب
 * list_price دارد، ۳) نوبتِ حضوری: نه مرکزِ ویزیتِ آنلاین (5532)، نه درمانگاهِ غیرِمطب، روی سرورِ ۱. فهرستِ نیامده ⇒ false.
 */
export const visitFeeV2Decision = (offices: RealOffice[] | undefined, center: CenterLike | null | undefined, serviceId?: string | null) => {
  if (!offices || !center?.user_center_id || !serviceId) return false;
  if (String(center.id ?? '') === CENTERS.CONSULT) return false;
  if (String(center.server_id ?? '1') !== '1') return false;
  if (center.center_type != null && String(center.center_type) !== '1') return false;
  const office = offices.find(o => o.user_center_id === center.user_center_id);
  return !!office?.rollout && office.services.some(s => s.id === String(serviceId));
};

/** همان قاعده، با کشِ این تب. */
export const isVisitFeeV2On = (slug: string | undefined | null, center: CenterLike | null | undefined, serviceId?: string | null) =>
  !!slug && visitFeeV2Decision(officesOf(slug), center, serviceId);

/** صفحهٔ نوبت‌دهی: پزشک را ثبت می‌کند و با رسیدنِ کلید دوباره می‌سنجد. */
export const useVisitFeeV2On = (
  slug: string | undefined | null,
  ownerId: string | undefined | null,
  serverId: string | number | undefined | null,
  center: CenterLike | null | undefined,
  serviceId?: string | null,
) => {
  useEffect(() => registerVisitFeeV2Doctor(slug, ownerId, serverId), [slug, ownerId, serverId]);
  return useSyncExternalStore(
    subscribeRealPrice,
    () => isVisitFeeV2On(slug, center, serviceId),
    () => false,
  );
};

/* ---------- نوبت‌هایی که واقعاً از مسیرِ تازه رفتند (فاکتور و رسید فقط برای این‌ها قیمتِ واقعی دارند) ---------- */

/** فاکتور/رسیدِ یک نوبتِ مسیرِ تازه: پزشک و مطب و خدمتِ همان نوبت برای قیمت‌ها. */
export const adoptVisitFeeV2Book = (bookId?: string | null) => {
  const b = visitFeeV2Book(bookId);
  if (!b || typeof window === 'undefined') return;
  const [owner, server] = [b.owner_server.replace(/_[^_]*$/, ''), b.owner_server.replace(/^.*_/, '')];
  registerVisitFeeV2Doctor(b.slug, owner, server);
  const cur = selection(b.slug);
  if (cur.office !== b.user_center_id || cur.service !== b.service_id) {
    memSelection.set(b.slug, { service: b.service_id, office: b.user_center_id });
    try {
      const all = JSON.parse(sessionStorage.getItem(SS_SERVICE) ?? '{}');
      sessionStorage.setItem(SS_SERVICE, JSON.stringify({ ...all, [b.slug]: { service: b.service_id, office: b.user_center_id } }));
    } catch {
      /* بی‌اثر */
    }
  }
};

const BOOKING_PATH = /^\/(booking|factor|receipt|visit-fee)\//;
const AFTER_BOOK_PATH = /^\/(factor|receipt|visit-fee)\//;

/**
 * مطبِ مسیرِ تازهٔ این پزشک در همین صفحه: در نوبت‌دهی مطبِ انتخاب‌شده (اگر rollout دارد)، در پروفایل اولین مطبِ rolloutدار.
 * فاکتور و رسیدِ نوبتی که از مسیرِ تازه رفته، همان مطب را نگه می‌دارند حتی اگر کلید بعداً خاموش شود.
 */
const realOffice = (slug: string): { office: RealOffice; inBooking: boolean; chosen?: string } | null => {
  const offices = officesOf(slug);
  if (!offices) return null;
  const path = typeof window !== 'undefined' ? window.location.pathname : '';
  const inBooking = BOOKING_PATH.test(path);
  if (inBooking) {
    // نوبت‌دهی، فاکتور و رسید: فقط مطبِ همین نوبت؛ نامعلوم ⇒ هیچ قیمتِ واقعی (هرگز مطبِ دیگرِ پزشک)
    const sel = selection(slug);
    if (sel.office === undefined) return null;
    const office = offices.find(o => o.user_center_id === sel.office);
    if (!office || (!office.rollout && !AFTER_BOOK_PATH.test(path))) return null;
    return { office, inBooking, chosen: sel.service };
  }
  // پروفایل: اولین مطبِ rolloutدارِ پزشک (فقط نمایشِ قیمت)
  const office = offices.find(o => o.rollout && o.services.length);
  return office ? { office, inBooking } : null;
};

/** خدمتِ این نوبت (اگر انتخاب شده) وگرنه ارزان‌ترین ویزیتِ حضوری — قیمتِ پروفایل. null: این‌جا مسیرِ تازه نیست. */
export const getRealService = (slug: string): RealService | null => {
  if (realPriceState(slug) !== 'ready') return null;
  const ctx = realOffice(slug);
  if (!ctx) return null;
  const all = ctx.office.services;
  if (!all.length) return null;
  // خدمتِ انتخاب‌شده فقط در همان نوبت (رزرو، فاکتور، رسید)؛ پروفایل قیمتِ ارزان‌ترین ویزیت را نشان می‌دهد.
  // خدمتِ انتخاب‌شده‌ای که در لوتولی قیمت ندارد: این نوبت مسیرِ امروز است، پس قیمتِ واقعی هم ندارد
  if (ctx.chosen) return all.find(s => s.id === ctx.chosen) ?? null;
  const visits = all.filter(s => s.category === 'in_person_visit');
  return [...(visits.length ? visits : all)].sort((a, b) => a.list_rial - b.list_rial)[0];
};

/** مطبِ (user_center_id) قیمتِ واقعیِ همین صفحه، برای برآوردِ سهم. */
const realOfficeId = (slug: string) => realOffice(slug)?.office.user_center_id;
/** همان مطب، بیرون از این فایل: کارتِ جستجو قیمت را فقط وقتی نشان می‌دهد که این مطب یکی از مطب‌های همان کارت باشد. */
export const getRealOfficeId = (slug: string): string | undefined => realOfficeId(slug);

const insKey = (ins?: RealIns | null) => `${ins?.base ?? 'none'}|${ins?.supp ?? 'none'}|${insToCoverage(ins).patient_age ?? ''}`;

/** سهمِ این بیمار (ریال) برای این خدمت با بیمه‌اش، از برآوردِ لوتولی؛ تا نیامده undefined. */
export const getRealShare = (slug: string, serviceId: string, ins?: RealIns | null): number | undefined => {
  const ownerServer = ownerServerOf(slug);
  const userCenterId = realOfficeId(slug);
  if (!ownerServer || !userCenterId) return undefined;
  const cov = insToCoverage(ins);
  if (!Object.keys(cov).length) return undefined; // بی بیمه: همان قیمتِ فهرست
  const key = `${ownerServer}|${userCenterId}|${serviceId}|${insKey(ins)}`;
  const v = estimates.get(key);
  if (typeof v === 'number') return v;
  if (v === undefined && typeof window !== 'undefined') {
    estimates.set(key, 'loading');
    const q = new URLSearchParams({ user_center_id: userCenterId });
    if (cov.primary_coverage) q.set('patient.primary_coverage.payer', cov.primary_coverage.payer);
    if (cov.secondary_coverage) q.set('patient.secondary_coverage.payer', cov.secondary_coverage.payer);
    if (cov.patient_age !== undefined) q.set('patient.patient_age', String(cov.patient_age));
    getJson(`${VISIT_FEE_V2_BASES.luthuli}/providers/p24-owner-server/${ownerServer}/price-estimates?${q}`)
      .then(d => {
        const center = (d?.centers ?? []).find((c: any) => c?.user_center_id === userCenterId);
        for (const s of center?.services ?? []) {
          const amount = s?.patient_responsibility?.amount;
          if (typeof amount === 'number') estimates.set(`${ownerServer}|${userCenterId}|${s.service_id}|${insKey(ins)}`, amount);
        }
        if (estimates.get(key) === 'loading') estimates.set(key, 'failed');
      })
      .catch(() => estimates.set(key, 'failed'))
      .finally(notify);
  }
  return undefined;
};

/** نامِ بیمه در پاسخِ استعلام ⇒ کلیدِ پیش‌نمایش. */
export const inquiryToIns = (res: any, suppCatalog: [string, string][]): RealIns => {
  const name = String(res?.Insurance ?? '');
  const base = /تامین|تأمین/.test(name)
    ? 'tamin'
    : /سلامت|خدمات درمانی|روستایی/.test(name)
    ? 'salamat'
    : /مسلح/.test(name)
    ? 'mosalah'
    : 'none';
  const insurer = String(res?.insurername ?? '');
  const norm = (s: string) => s.replace(/\s+/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک');
  const supp = /یافت نشد/.test(insurer)
    ? undefined
    : suppCatalog
        .filter(([, label]) => norm(insurer).includes(norm(label).replace(/^بیمه/, '')))
        .sort((a, b) => b[1].length - a[1].length)[0]; // طولانی‌ترین تطابق: «ایران معین» نه «ایران»
  // تاریخِ تولد هم در پاسخ استعلام هست (birthDate، YYYY-MM-DD)
  const birth = String(res?.birthDate ?? '').match(/^(19|20)\d\d-\d\d-\d\d/)?.[0];
  return { base, supp: supp ? supp[0] : 'none', ...(birth ? { birth } : {}) };
};

const INQUIRY_TIMEOUT_MS = 8000;

/** استعلامِ واقعیِ بیمهٔ یک مراجعه‌کننده با کدِ ملی؛ تا نیامده undefined، شکست ⇒ 'failed'. */
export const getRealInquiry = (nationalCode: string | undefined, suppCatalog: [string, string][]): RealIns | 'failed' | undefined => {
  const nc = String(nationalCode ?? '').trim();
  if (!/^\d{10}$/.test(nc)) return 'failed';
  const v = inquiries.get(nc);
  if (v && v !== 'loading') return v;
  if (v === undefined && typeof window !== 'undefined') {
    inquiries.set(nc, 'loading');
    // بی‌جوابی بیش از INQUIRY_TIMEOUT_MS ⇒ 'failed': صفحه «ثبت بیمه» می‌گوید، نه انتظارِ بی‌پایان
    Promise.race([
      getJson(`${VISIT_FEE_V2_BASES.luthuli.replace(/\/v1\/luthuli$/, '')}/v1/luthuli/insurance-inquiries`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ national_code: nc }),
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), INQUIRY_TIMEOUT_MS)),
    ])
      .then(d => inquiries.set(nc, inquiryToIns(d, suppCatalog)))
      .catch(() => inquiries.set(nc, 'failed'))
      .finally(notify);
  }
  return undefined;
};

/** استعلامِ ناموفقِ یک کدِ ملی را از کش برمی‌دارد تا دفعهٔ بعد دوباره پرسیده شود («دوباره» روی کارتِ فرد) */
export const retryInquiry = (nationalCode?: string | null) => {
  const nc = String(nationalCode ?? '').trim();
  if (inquiries.get(nc) === 'failed') {
    inquiries.delete(nc);
    notify();
  }
};

/** نتیجهٔ استعلامِ واقعیِ یک کدِ ملی که قبلاً آمده (بی درخواستِ تازه)؛ نبود ⇒ null. برای مبلغ نه: پیش‌فاکتور با بیمهٔ کارت (bookingInsurance) */
export const verifiedIns = (nationalCode?: string | null): RealIns | null => {
  const v = inquiries.get(String(nationalCode ?? '').trim());
  return v && v !== 'loading' && v !== 'failed' ? v : null;
};

/** فقط برای تست */
export const __resetRealPrice = () => {
  generation++;
  lists.clear();
  memSelection.clear();
  doctors.clear();
  estimates.clear();
  inquiries.clear();
};
