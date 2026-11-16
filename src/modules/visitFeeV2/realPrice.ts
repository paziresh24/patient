/**
 * دادهٔ واقعیِ قیمت برای صفحه‌های پیش‌نمایشِ پزشکِ آزمایشیِ «آزادسازی حق ویزیت» — همان صفحه‌های توافق‌شده
 * (جستجو، پروفایل، کارتِ مراجعه‌کننده، فاکتور، رسید)، ولی از وب‌سرویس‌های واقعی به‌جای دادهٔ نمونه:
 *   فهرستِ قیمت   GET  /v1/luthuli/providers/p24-owner-server/{owner}/price-list      (قیمت، روشِ پرداخت، قاعده‌های بیمه)
 *   برآوردِ سهم   GET  /v1/luthuli/providers/p24-owner-server/{owner}/price-estimates  (patient.primary_coverage.payer=…)
 *   استعلامِ بیمه POST /v1/luthuli/insurance-inquiries                                (بیمهٔ پایه و تکمیلیِ مراجعه‌کننده)
 * همه با ورودِ خودِ بیمار از دروازه (کوکی). همگام می‌خوانَد و اگر نبود درخواست می‌دهد و بعد خبر می‌دهد.
 */
import { VISIT_FEE_V2_BASES } from './visitFeeV2';

export type RealIns = { base: string; supp: string }; // کلیدهای پیش‌نمایش؛ 'none' یعنی ندارد

export const VISIT_FEE_V2_DOCTORS: Record<string, { owner_server: string; user_center_id: string; center_id: string }> = {
  'دکتر-آیدا-اردانی-0': {
    owner_server: '330782db-15c6-11eb-9a32-005056b09c11_1',
    user_center_id: '3c7bfc72-a09a-4882-af1e-594e7961ae10',
    center_id: 'ab1c52ce-3812-43d0-b261-96ef05a50ba5',
  },
  ebrahimghane: {
    owner_server: 'e727f905-7998-11ea-8314-005056b09c11_1',
    user_center_id: '5cd6fc45-799a-11ea-8314-005056b09c11',
    center_id: '5a446c87-799a-11ea-8314-005056b09c11',
  },
};

/** کلیدِ بیمهٔ پایهٔ پیش‌نمایش ⇒ payerِ لوتولی (کاتالوگِ Biko). تکمیلی‌ها همان کلیدند. */
const BASE_TO_PAYER: Record<string, string> = { tamin: 'tamin', salamat: 'salamat', mosalah: 'niruhaye-mosalah' };
const PAYER_TO_BASE: Record<string, string> = Object.fromEntries(Object.entries(BASE_TO_PAYER).map(([k, v]) => [v, k]));

export const insToCoverage = (ins?: RealIns | null) => {
  const out: Record<string, { payer: string }> = {};
  const base = ins && ins.base !== 'none' ? BASE_TO_PAYER[ins.base] : undefined;
  if (base) out.primary_coverage = { payer: base };
  if (ins && ins.supp && ins.supp !== 'none') out.secondary_coverage = { payer: ins.supp };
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

const services = new Map<string, RealService[] | 'loading' | 'failed'>();
const estimates = new Map<string, number | 'loading' | 'failed'>();
const inquiries = new Map<string, RealIns | 'loading' | 'failed'>();

const SS_SERVICE = 'visit_fee_v2_service';
export const setRealService = (slug: string, serviceId?: string | null) => {
  try {
    const all = JSON.parse(sessionStorage.getItem(SS_SERVICE) ?? '{}');
    sessionStorage.setItem(SS_SERVICE, JSON.stringify({ ...all, [slug]: serviceId ?? undefined }));
  } catch {
    /* بی‌اثر */
  }
  notify();
};
const selectedServiceId = (slug: string): string | undefined => {
  try {
    return JSON.parse(sessionStorage.getItem(SS_SERVICE) ?? '{}')[slug] || undefined;
  } catch {
    return undefined;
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

const loadServices = (slug: string) => {
  const doc = VISIT_FEE_V2_DOCTORS[slug];
  if (!doc || services.has(slug) || typeof window === 'undefined') return;
  services.set(slug, 'loading');
  getJson(`${VISIT_FEE_V2_BASES.luthuli}/providers/p24-owner-server/${doc.owner_server}/price-list`)
    .then(d => services.set(slug, parseServices(d, doc.user_center_id)))
    .catch(() => services.set(slug, 'failed'))
    .finally(notify);
};

/** خدمتِ این نوبت (اگر انتخاب شده) وگرنه ارزان‌ترین ویزیتِ حضوری — قیمتِ پروفایل و جستجو. */
export const getRealService = (slug: string): RealService | null => {
  const all = services.get(slug);
  if (all === undefined) loadServices(slug);
  if (!Array.isArray(all) || !all.length) return null;
  // خدمتِ انتخاب‌شده فقط در همان نوبت (رزرو، فاکتور، رسید)؛ پروفایل و جستجو قیمتِ ارزان‌ترین ویزیت را نشان می‌دهند
  const inBooking = typeof window !== 'undefined' && /^\/(booking|factor|receipt|visit-fee)\//.test(window.location.pathname);
  const chosen = inBooking ? selectedServiceId(slug) : undefined;
  const byId = chosen ? all.find(s => s.id === chosen) : undefined;
  if (byId) return byId;
  const visits = all.filter(s => s.category === 'in_person_visit');
  return [...(visits.length ? visits : all)].sort((a, b) => a.list_rial - b.list_rial)[0];
};

const insKey = (ins?: RealIns | null) => `${ins?.base ?? 'none'}|${ins?.supp ?? 'none'}`;

/** سهمِ این بیمار (ریال) برای این خدمت با بیمه‌اش، از برآوردِ لوتولی؛ تا نیامده undefined. */
export const getRealShare = (slug: string, serviceId: string, ins?: RealIns | null): number | undefined => {
  const doc = VISIT_FEE_V2_DOCTORS[slug];
  if (!doc) return undefined;
  const cov = insToCoverage(ins);
  if (!Object.keys(cov).length) return undefined; // بی بیمه: همان قیمتِ فهرست
  const key = `${slug}|${serviceId}|${insKey(ins)}`;
  const v = estimates.get(key);
  if (typeof v === 'number') return v;
  if (v === undefined && typeof window !== 'undefined') {
    estimates.set(key, 'loading');
    const q = new URLSearchParams({ user_center_id: doc.user_center_id });
    if (cov.primary_coverage) q.set('patient.primary_coverage.payer', cov.primary_coverage.payer);
    if (cov.secondary_coverage) q.set('patient.secondary_coverage.payer', cov.secondary_coverage.payer);
    getJson(`${VISIT_FEE_V2_BASES.luthuli}/providers/p24-owner-server/${doc.owner_server}/price-estimates?${q}`)
      .then(d => {
        const center = (d?.centers ?? []).find((c: any) => c?.user_center_id === doc.user_center_id);
        for (const s of center?.services ?? []) {
          const amount = s?.patient_responsibility?.amount;
          if (typeof amount === 'number') estimates.set(`${slug}|${s.service_id}|${insKey(ins)}`, amount);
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
  return { base, supp: supp ? supp[0] : 'none' };
};

/** استعلامِ واقعیِ بیمهٔ یک مراجعه‌کننده با کدِ ملی؛ تا نیامده undefined، شکست ⇒ 'failed'. */
export const getRealInquiry = (nationalCode: string | undefined, suppCatalog: [string, string][]): RealIns | 'failed' | undefined => {
  const nc = String(nationalCode ?? '').trim();
  if (!/^\d{10}$/.test(nc)) return 'failed';
  const v = inquiries.get(nc);
  if (v && v !== 'loading') return v;
  if (v === undefined && typeof window !== 'undefined') {
    inquiries.set(nc, 'loading');
    getJson(`${VISIT_FEE_V2_BASES.luthuli.replace(/\/v1\/luthuli$/, '')}/v1/luthuli/insurance-inquiries`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ national_code: nc }),
    })
      .then(d => inquiries.set(nc, inquiryToIns(d, suppCatalog)))
      .catch(() => inquiries.set(nc, 'failed'))
      .finally(notify);
  }
  return undefined;
};

/** نتیجهٔ استعلامِ واقعیِ یک کدِ ملی که قبلاً آمده (بی درخواستِ تازه)؛ نبود ⇒ null */
export const verifiedIns = (nationalCode?: string | null): RealIns | null => {
  const v = inquiries.get(String(nationalCode ?? '').trim());
  return v && v !== 'loading' && v !== 'failed' ? v : null;
};

/** فقط برای تست */
export const __resetRealPrice = () => {
  services.clear();
  estimates.clear();
  inquiries.clear();
};
