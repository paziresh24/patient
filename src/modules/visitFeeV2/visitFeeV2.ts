/**
 * «آزادسازی حق ویزیت» — مسیرِ تازهٔ نوبت حضوری با پیش‌پرداخت (ghane docs/specs/visit-fee-payment-architecture.md §۵).
 *
 *   پیش‌فاکتور  luthuli  POST /v1/luthuli/providers/p24-owner-server/{owner}_{server}/quotes
 *   نگه‌داشت    booking  POST https://clinic.paziresh24.com/booking/v2/reservations   (quote_token)
 *   پرداخت      katibe   POST /katibe/v1/checkouts (quote_token + hold_token) ⇒ payment_url
 *   برگشت       katibe   GET  /katibe/v1/checkouts/{id}  (pending | paid_confirmed | expired | refunded)
 *
 * هر سه سرویس ورودِ خودِ بیمار (کوکیِ gozargah) را می‌پذیرند و CORS را برای www با credentials باز کرده‌اند
 * (سنجیده ۲۰۲۶-۱۱-۱۴). اپ هیچ مبلغی نمی‌سازد: مبلغِ نمایش از پیش‌فاکتور و مبلغِ نهایی از کتیبه است.
 *
 * روشن‌شدن برای هر مطب با کلیدِ `rollout` در فهرستِ قیمتِ لوتولی است، برای همهٔ بیماران (realPrice.ts: visitFeeV2Decision)؛
 * هر مطبِ دیگر، یا لوتولیِ بی‌جواب، دقیقاً مسیرِ امروز را می‌رود.
 */

/**
 * قیمتِ واقعیِ همین نوبت برای صفحه‌های پیش‌نمایش (کارتِ مراجعه‌کننده، فاکتور، رسید) — به‌جای دادهٔ نمونه.
 * از خدمتِ انتخاب‌شده، و بعد از پیش‌فاکتور/جلسهٔ کتیبه با مبلغِ قطعی به‌روز می‌شود. sessionStorage: همین تب.
 */
/** price_toman = مبلغ نهایی که بیمار می‌پردازد (با مالیات کتیبه)؛ vat_toman = همان مالیات به‌تنهایی (اگر کتیبه گرفته باشد). */
export type VisitFeeV2Price = { price_toman: number; vat_toman?: number; cancel_hours?: number | null };
const PRICE_KEY = (slug: string) => `visit_fee_v2_price:${slug}`;
const priceListeners = new Set<() => void>();

export const setVisitFeeV2Price = (slug: string, price: VisitFeeV2Price) => {
  try {
    sessionStorage.setItem(PRICE_KEY(slug), JSON.stringify(price));
  } catch {
    /* بی‌اثر */
  }
  priceListeners.forEach(l => l());
};

/** نوبتِ تازه: مبلغِ پیش‌فاکتورِ نوبتِ قبلی روی فاکتورِ این یکی نماند. */
export const clearVisitFeeV2Price = (slug: string) => {
  try {
    sessionStorage.removeItem(PRICE_KEY(slug));
  } catch {
    /* بی‌اثر */
  }
  priceListeners.forEach(l => l());
};

export const getVisitFeeV2Price = (slug: string): VisitFeeV2Price | null => {
  try {
    const v = JSON.parse(sessionStorage.getItem(PRICE_KEY(slug)) ?? 'null');
    return v && typeof v.price_toman === 'number' ? v : null;
  } catch {
    return null;
  }
};

export const subscribeVisitFeeV2Price = (l: () => void) => {
  priceListeners.add(l);
  return () => priceListeners.delete(l);
};

/** پله‌های شرطِ لغو ⇒ ساعتِ «بازگشتِ کامل تا N ساعت قبل» (نبود ⇒ null). */
export const fullRefundHours = (policy?: Array<{ until_hours_before?: number; refund_percent?: number }> | null) => {
  const full = (policy ?? []).find(s => s?.refund_percent === 100 && (s?.until_hours_before ?? 0) > 0);
  return full ? Number(full.until_hours_before) : null;
};

export const VISIT_FEE_V2_BASES = {
  luthuli: 'https://apigw.paziresh24.com/v1/luthuli',
  /** همان لوتولی از مسیرِ عمومیِ ماشین (بی کوکی، کش‌پذیر در CDN) — فقط خواندنِ فهرستِ قیمت */
  luthuliPublic: 'https://apigw.paziresh24.com/v1/luthuli-machine',
  booking: 'https://clinic.paziresh24.com/booking/v2',
  katibe: 'https://apigw.paziresh24.com/katibe/v1',
} as const;

export class VisitFeeV2Error extends Error {
  /** where it failed: 'input' (nothing sent), 'quote' (before the legacy hold was released), 'reservation' (after it) */
  public step?: 'input' | 'quote' | 'reservation';
  constructor(public code: string, message: string, public status?: number) {
    super(message);
  }
}

const TEHRAN_OFFSET_S = 3.5 * 3600;

/** epoch (ثانیه) ⇒ ISO با منطقهٔ تهران، همان شکلی که لوتولی و نوبت‌دهی در slot_from می‌خواهند. */
export const toTehranIso = (epochSeconds: number) =>
  `${new Date((epochSeconds + TEHRAN_OFFSET_S) * 1000).toISOString().slice(0, 19)}+03:30`;

/** «00:15:00» ⇒ ۹۰۰ ثانیه؛ نامعلوم ⇒ ۱۵ دقیقه. */
export const durationSeconds = (duration?: string | null) => {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(duration ?? '');
  const s = m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0) : 0;
  return s > 0 ? s : 15 * 60;
};

/** موبایل به شکلِ ۱۱ رقمیِ 09…؛ نوبت‌دهی شکلِ ۱۰ رقمی (بی صفر، همان که حساب نگه می‌دارد) را bad_request می‌کند. */
export const normalizeCell = (cell?: string | null) => {
  let d = String(cell ?? '')
    .replace(/[۰-۹]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
    .replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    .replace(/\D/g, '');
  if (d.startsWith('0098')) d = d.slice(4);
  else if (d.startsWith('98') && d.length === 12) d = d.slice(2);
  if (d.length === 10 && d.startsWith('9')) d = `0${d}`;
  return /^09\d{9}$/.test(d) ? d : undefined;
};

export const decodeJwtClaims = (token?: string | null): Record<string, any> | null => {
  try {
    const part = String(token).split('.')[1];
    const b64 = part
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(part.length / 4) * 4, '=');
    const bin = atob(b64);
    // UTF-8 بی TextDecoder (WebViewهای قدیمی و jsdom)
    return JSON.parse(decodeURIComponent(Array.from(bin, c => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')));
  } catch {
    return null;
  }
};

type Json = Record<string, any>;

const request = async (url: string, init: { method?: string; body?: Json } = {}) => {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method ?? 'GET',
      credentials: 'include',
      headers: init.body ? { 'content-type': 'application/json' } : undefined,
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new VisitFeeV2Error('network', 'ارتباط برقرار نشد؛ اینترنت را بررسی کنید و دوباره تلاش کنید.');
  }
  let json: Json | null = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
};

/**
 * مبلغِ پیش‌فاکتورِ یک نوبتِ مطبی (تومان) از خودِ لوتولی: `GET …/quotes/{quote_id}` با ورودِ خودِ بیمار.
 * برای رسیدی که روی دستگاهی باز می‌شود که نوبت را نگرفته (علامتِ مرورگر نیست). هر خطا/جوابِ ناجور ⇒ null: عددی ساخته نمی‌شود.
 */
export const fetchQuotePayableToman = async (ownerId: unknown, serverId: unknown, quoteId: unknown): Promise<number | null> => {
  if (!ownerId || serverId == null || !quoteId || !/^[\w.-]{1,80}$/.test(String(quoteId))) return null;
  try {
    const r = await request(
      `${VISIT_FEE_V2_BASES.luthuli}/providers/p24-owner-server/${encodeURIComponent(String(ownerId))}_${encodeURIComponent(String(serverId))}/quotes/${encodeURIComponent(String(quoteId))}`,
    );
    if (r.status !== 200) return null;
    const rial = Number(r.json?.display?.payable?.amount ?? r.json?.data?.display?.payable?.amount);
    return Number.isFinite(rial) && rial > 0 ? Math.round(rial / 10) : null;
  } catch {
    return null;
  }
};

const codeOf = (json: Json | null) => String(json?.code ?? json?.error ?? '');

const MESSAGES: Record<string, string> = {
  slot_taken: 'این زمان همین حالا گرفته شد؛ لطفاً زمانِ دیگری انتخاب کنید.',
  slot_unavailable: 'این زمان دیگر خالی نیست؛ لطفاً زمانِ دیگری انتخاب کنید.',
  invalid_slot_from: 'این زمان قابلِ نوبت‌دهی نیست؛ لطفاً زمانِ دیگری انتخاب کنید.',
  invalid_national_code: 'کد ملیِ مراجعه‌کننده درست نیست.',
  bad_national_code: 'کد ملیِ مراجعه‌کننده درست نیست.',
  quote_expired: 'مهلتِ این پیش‌فاکتور تمام شد؛ دوباره تلاش کنید.',
  quote_invalid: 'پیش‌فاکتور معتبر نیست؛ دوباره تلاش کنید.',
  quote_used: 'این پیش‌فاکتور قبلاً استفاده شده؛ دوباره تلاش کنید.',
  quote_patient_mismatch: 'اطلاعاتِ مراجعه‌کننده با پیش‌فاکتور یکی نیست؛ دوباره تلاش کنید.',
};

const fail = (step: string, status: number, json: Json | null): never => {
  const code = codeOf(json);
  // ۴۰۳ با کدِ خودش (center_not_in_rollout، not_enrolled، …) ورود نیست؛ فقط ۴۰۱ یا ۴۰۳ِ بی‌کد
  if (status === 401 || (status === 403 && !code)) throw new VisitFeeV2Error('unauthorized', 'لطفاً دوباره وارد حساب کاربری شوید.', status);
  throw new VisitFeeV2Error(
    code || `${step}_${status}`,
    MESSAGES[code] ?? json?.message ?? 'ثبتِ نوبت انجام نشد؛ دوباره تلاش کنید.',
    status,
  );
};

export type VisitFeeV2Patient = { name?: string; family?: string; national_code?: string; cell?: string };

export type VisitFeeV2State = {
  v: 1;
  book_id: string;
  center_id: string;
  reservation_id: string;
  quote_token: string;
  hold_token: string;
  hold_expires_at?: string;
  slot_from: string;
  display?: Json;
  doctor?: { name?: string; slug?: string };
  /** type = center_typeِ پروفایل (۱ = مطبِ شخصی)؛ نگه‌داشت‌های قدیم آن را ندارند */
  center?: { name?: string; address?: string; type?: number };
  service?: { title?: string };
  checkout?: { id: string; payment_url?: string; amount?: Json; expires_at?: string };
  /** زمانِ رفتن به درگاه؛ صفحهٔ برگشت با آن چند دقیقه وضعیت را دوباره می‌پرسد */
  paying_at?: number;
};

/**
 * نامِ مرکز روی فاکتورِ نوبتِ نگه‌داشته، هم‌شکلِ فاکتورِ قدیم (center_nameِ سرویسِ جزئیاتِ نوبت): مطبِ شخصی ⇒
 * «مطب دکتر <نام پزشک>»، چون نامِ خامِ رکوردِ مطب ممکن است هر چیزی باشد (live: «اتاق دیزاین محصول ۵۴۳-قانع»،
 * یا مطبِ مشترک به نامِ پزشکِ دیگر)؛ مرکزِ دیگر یا نگه‌داشتِ قدیمیِ بی نوع ⇒ همان نامِ ذخیره‌شده.
 * «دکتر» ثابت است حتی برای غیرپزشک، چون فاکتورِ قدیم هم همین را نشان می‌دهد: live 2026-11-17 برای
 * «محمدابراهیم قانع» (طراح محصول) و «بهرام اردانی» (کارشناس ارشد) هر دو «مطب دکتر …» (patient/.shots/cmp543/old-06-invoice.png،
 * .shots/cmp/old-07-invoice.png). داده از localStorage می‌آید: فقط رشته پذیرفته می‌شود.
 */
const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
export const visitFeeV2CenterName = (s: Pick<VisitFeeV2State, 'center' | 'doctor'>): string | undefined => {
  const doctor = str(s?.doctor?.name).replace(/^(دکتر(\s+|$))+/, '').trim();
  if (Number(s?.center?.type) === 1 && doctor) return `مطب دکتر ${doctor}`;
  return str(s?.center?.name) || undefined;
};

const KEY = (bookId: string) => `visit_fee_v2:${bookId}`;

export const saveVisitFeeV2State = (state: VisitFeeV2State) => {
  try {
    localStorage.setItem(KEY(state.book_id), JSON.stringify(state));
  } catch {
    /* بی ذخیره هم صفحهٔ پرداخت از همین تب کار می‌کند */
  }
};

export const loadVisitFeeV2State = (bookId: string): VisitFeeV2State | null => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY(bookId)) ?? 'null');
    return s?.v === 1 ? s : null;
  } catch {
    return null;
  }
};

/* ---------- نوبت‌هایی که واقعاً از مسیرِ تازه رفتند (فاکتور و رسید فقط برای این‌ها قیمتِ واقعی دارند) ---------- */

const LS_BOOKS = 'visit_fee_v2_books';
export type VisitFeeV2Book = {
  slug: string;
  owner_server: string;
  user_center_id: string;
  service_id: string;
  /** «پرداخت در مطب»: نوبت قطعی شد و پولی آنلاین نرفت؛ رسید همین را می‌داند */
  office?: boolean;
  /** مبلغِ پیش‌فاکتورِ همین نوبت (تومان)، برای رسیدِ پرداخت در مطب */
  payable_toman?: number;
};
const readBooks = (): Record<string, VisitFeeV2Book> => {
  try {
    const v = JSON.parse(localStorage.getItem(LS_BOOKS) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
};
/** true فقط وقتی واقعاً نوشته شد (localStorageِ بسته/پر ⇒ false) */
export const rememberVisitFeeV2Book = (bookId: string, book: VisitFeeV2Book): boolean => {
  try {
    const all = readBooks();
    const ids = Object.keys(all);
    // فقط چند نوبتِ آخر
    const kept = Object.fromEntries(ids.slice(Math.max(0, ids.length - 19)).map(k => [k, all[k]]));
    localStorage.setItem(LS_BOOKS, JSON.stringify({ ...kept, [bookId]: book }));
    return true;
  } catch {
    return false;
  }
};
export const visitFeeV2Book = (bookId?: string | null): VisitFeeV2Book | null => (bookId ? readBooks()[String(bookId)] ?? null : null);
export const isVisitFeeV2Book = (bookId?: string | null) => !!bookId && (!!visitFeeV2Book(bookId) || !!loadVisitFeeV2State(String(bookId)));

export type StartVisitFeeV2Input = {
  ownerId: string;
  serverId: string | number;
  center: { id: string; user_center_id: string; name?: string; address?: string; center_type?: number };
  service: { id: string; alias_title?: string; duration?: string | null };
  from: number; // epoch seconds
  patient: VisitFeeV2Patient;
  doctor?: { name?: string; slug?: string };
  /** پیش از نگه‌داشت: آزاد کردنِ وقتی که مسیرِ قدیم برای همین بیمار معلق کرده (وگرنه نوبت‌دهی «وقت پر است» می‌گوید) */
  beforeReserve?: () => Promise<unknown>;
  /** بیمهٔ مراجعه‌کننده برای قاعده‌های قیمتِ لوتولی: {primary_coverage:{payer}, secondary_coverage:{payer}} */
  coverage?: Record<string, { payer: string }>;
};

export type StartVisitFeeV2Result = {
  kind: 'held' | 'confirmed';
  bookId: string;
  reservationId: string;
  /** علامتِ نوبت (فاکتور و رسیدِ مسیرِ تازه) واقعاً ذخیره شد */
  remembered?: boolean;
};

const PARTY_NAME_MAX = 50;
/** نام نمایشی: فقط رشتهٔ trim‌شده، تا ۵۰ نویسه؛ تهی ⇒ undefined */
const partyName = (v?: string) => {
  const t = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, PARTY_NAME_MAX) : '';
  return t || undefined;
};

/** پیش‌فاکتور ⇒ نگه‌داشت. برای پیش‌پرداخت، وضعیت را برای صفحهٔ پرداخت نگه می‌دارد. */
export const startVisitFeeV2 = async (input: StartVisitFeeV2Input): Promise<StartVisitFeeV2Result> => {
  const stage: { at: 'input' | 'quote' | 'reservation' } = { at: 'input' };
  try {
    return await runVisitFeeV2(input, stage);
  } catch (e) {
    if (e instanceof VisitFeeV2Error && !e.step) e.step = stage.at;
    throw e;
  }
};

const runVisitFeeV2 = async (input: StartVisitFeeV2Input, stage: { at: 'input' | 'quote' | 'reservation' }): Promise<StartVisitFeeV2Result> => {
  const { ownerId, serverId, center, service, from, patient } = input;
  const nationalCode = String(patient.national_code ?? '').trim();
  if (!/^\d{10}$/.test(nationalCode))
    throw new VisitFeeV2Error('no_national_code', 'برای این نوبت کد ملیِ ۱۰ رقمیِ مراجعه‌کننده لازم است.');

  const cell = normalizeCell(patient.cell);
  const slotFrom = toTehranIso(from);
  const slotTo = toTehranIso(from + durationSeconds(service.duration));

  stage.at = 'quote';
  const q = await request(`${VISIT_FEE_V2_BASES.luthuli}/providers/p24-owner-server/${ownerId}_${serverId}/quotes`, {
    method: 'POST',
    body: {
      user_center_id: center.user_center_id,
      service_id: service.id,
      center_id: center.id,
      slot_from: slotFrom,
      patient: {
        national_code: nationalCode,
        // نام فرد مورد رزرو (خودش یا زیرمجموعه) برای عنوان فاکتور کتیبه؛ ادعای کاربر و فقط نمایشی است. لوتولی فارسی/۵۰ نویسه را می‌سنجد
        // و نامعتبر یا نبودن آن فقط claim را حذف می‌کند (quote رد نمی‌شود)؛ پس خالی نمی‌فرستیم.
        ...(partyName(patient.name) ? { name: partyName(patient.name) } : {}),
        ...(partyName(patient.family) ? { family: partyName(patient.family) } : {}),
        ...(input.coverage && Object.keys(input.coverage).length ? { attributes: input.coverage } : {}),
      },
    },
  });
  if (q.status !== 201 && q.status !== 200) fail('quote', q.status, q.json);
  const quoteToken: string | undefined = q.json?.token;
  if (!quoteToken) throw new VisitFeeV2Error('quote_no_token', 'قیمتِ این خدمت هنوز آمادهٔ پرداخت نیست.');

  // از این‌جا وقتِ معلقِ مسیرِ امروز آزاد شده: دیگر راهِ برگشت به /api/book نیست
  stage.at = 'reservation';
  if (input.beforeReserve) await input.beforeReserve().catch(() => null);

  const r = await request(`${VISIT_FEE_V2_BASES.booking}/reservations`, {
    method: 'POST',
    body: {
      quote_token: quoteToken,
      slot_from: slotFrom,
      slot_to: slotTo,
      patient: {
        name: patient.name ?? '',
        family: patient.family ?? '',
        national_code: nationalCode,
        ...(cell ? { cell } : {}),
      },
    },
  });
  if (r.status !== 200 && r.status !== 201) fail('reservation', r.status, r.json);
  const res = r.json ?? {};
  const holdToken: string | undefined = res.hold_token ?? res.order_ref_token;
  const claims = decodeJwtClaims(holdToken);
  const reservationId = String(res.reservation_id ?? res.receipt_id ?? '');
  // کاربر کد پیگیریِ عددی (ref_id) را در آدرس و رسید می‌بیند؛ book_id (uuid) برای پیگیری‌های سیستمی است. پرداخت در مطب: بوکینگ فوراً تأیید می‌کند و reservation_id همان ref_id است.
  const bookIdRaw =
    claims?.metadata?.ref_id ?? res.ref_id ?? claims?.metadata?.book_id ?? res.book_id ?? res.book_info?.id ?? (res.status === 'confirmed' ? res.reservation_id : undefined);
  const bookId = bookIdRaw ? String(bookIdRaw) : '';

  // فاکتور و رسیدِ همین نوبت (حتی بعد از برگشت از درگاه) بدانند از مسیرِ تازه رفته و قیمتش از کدام مطب و خدمت است
  const quotedRial = Number(q.json?.display?.payable?.amount);
  const rememberBook = (office = false) =>
    !!input.doctor?.slug &&
    rememberVisitFeeV2Book(bookId, {
      slug: input.doctor.slug,
      owner_server: `${ownerId}_${serverId}`,
      user_center_id: center.user_center_id,
      service_id: String(service.id),
      ...(office ? { office: true, ...(Number.isFinite(quotedRial) && quotedRial > 0 ? { payable_toman: Math.round(quotedRial / 10) } : {}) } : {}),
    });
  if (res.status === 'confirmed') {
    if (!bookId) throw new VisitFeeV2Error('no_book_id', 'نوبت ثبت شد ولی شناسهٔ رسید نیامد؛ آن را در «نوبت‌های من» ببینید.');
    return { kind: 'confirmed', bookId, reservationId, remembered: rememberBook(true) };
  }
  // نگه‌داشت بی توکن یا بی شناسهٔ نوبت: نه رسیدِ درستی هست نه پرداختی؛ ادامه نمی‌دهیم
  if (res.status !== 'held' || !holdToken || !bookId) throw new VisitFeeV2Error('bad_reservation', 'ثبتِ نوبت کامل نشد؛ دوباره تلاش کنید.');

  const remembered = rememberBook();
  saveVisitFeeV2State({
    v: 1,
    book_id: bookId,
    center_id: center.id,
    reservation_id: reservationId,
    quote_token: quoteToken,
    hold_token: holdToken,
    hold_expires_at: res.hold_expires_at,
    slot_from: slotFrom,
    display: q.json?.display,
    doctor: input.doctor,
    center: { name: center.name, address: center.address, ...(center.center_type != null ? { type: Number(center.center_type) } : {}) },
    service: { title: service.alias_title },
  });
  return { kind: 'held', bookId, reservationId, remembered };
};

export type VisitFeeV2Next =
  | { kind: 'go'; url: string; held: boolean; bookId: string }
  | { kind: 'legacy' }
  | { kind: 'error'; message: string; toTime: boolean };

/**
 * «ثبت نوبت» در مطبِ rolloutدار: کجا برود.
 * - پیش‌فاکتور رد شد (مطب در rollout نیست، قیمت ندارد، ثبت‌نام نشده، لوتولی خطا داد) پیش از آزادسازیِ وقت ⇒ 'legacy':
 *   همان وقتِ معلق با مسیرِ امروز ثبت شود. فقط «دوباره وارد شوید» و نبودِ کدِ ملی پیام می‌مانند.
 * - بعد از آزادسازیِ وقت، نگه‌داشت رد شد (مثلاً commerce خاموش) ⇒ پیام و برگشت به انتخابِ زمان.
 * - قطعی و پرداخت در مطب ⇒ رسید (کدِ پیگیری فاکتور ندارد؛ /factor «فاکتور پیدا نشد» می‌داد).
 */
export const visitFeeV2Next = async (
  start: () => Promise<StartVisitFeeV2Result>,
  o: { centerId: string; officePaid: () => boolean },
): Promise<VisitFeeV2Next> => {
  try {
    const r = await start();
    // قطعی (پرداخت در مطب): شناسهٔ نوبت همان کدِ پیگیری (ref_id) است و برای آن فاکتوری وجود ندارد: صفحهٔ /factor آن را با getBooks
    // می‌جوید و «فاکتور پیدا نشد» می‌دهد (چون state پرداخت فقط برای «نگه‌داشت» ذخیره می‌شود). رسید با ref_id باز می‌شود.
    if (r.kind === 'confirmed') return { kind: 'go', url: `/receipt/${o.centerId}/${r.bookId}`, held: false, bookId: r.bookId };
    return { kind: 'go', url: `/factor/${o.centerId}/${r.bookId}`, held: true, bookId: r.bookId };
  } catch (error) {
    const e = error instanceof VisitFeeV2Error ? error : null;
    if (e?.step === 'quote' && e.code !== 'unauthorized') return { kind: 'legacy' };
    return { kind: 'error', message: e?.message ?? 'ثبتِ نوبت انجام نشد؛ دوباره تلاش کنید.', toTime: e?.step === 'reservation' };
  }
};

/** درگاهِ بانکی (همان گروهِ «پرداخت آنلاین با کارت بانکی» در فاکتور). */
/**
 * روش‌هایی که صفحهٔ topupsِ کتیبه (نشانیِ پرداختِ جلسه) با payment_method می‌پذیرد — همان مسیرِ فاکتورِ امروز:
 * درگاه‌های بانکی و بلو بانک (blue؛ آزموده روی پروداکشن ۲۰۲۶-۱۱-۱۶: به درگاهِ سِپ با ترمینالِ بلو می‌رود).
 * اسنپ‌پی، اعتبارِ سازمانی و کیفِ پول مسیرِ دیگری دارند و این‌جا نیستند.
 */
export const isCheckoutPaymentMethod = (method?: string | null) =>
  /^(saman|mellat|parsian|pasargad|saderat|sep|sadad|zarinpal|blue)$/i.test(String(method ?? ''));

/** درگاهِ انتخاب‌شده روی نشانیِ پرداختِ کتیبه (topups همان payment_method مسیرِ قدیم را می‌پذیرد). */
export const withPaymentMethod = (url: string, method?: string | null) => {
  if (!isCheckoutPaymentMethod(method)) return url;
  // بقیهٔ نشانی دست نمی‌خورد (returnlink و امضا همان بایت‌ها بمانند)؛ مثلِ appendPaymentMethodToUrlِ مسیرِ قدیم
  const [base, hash] = url.split('#');
  const clean = base.replace(/([?&])payment_method=[^&]*(&?)/, (_m, p1, p2) => (p2 ? p1 : '')).replace(/[?&]$/, '');
  const joined = `${clean}${clean.includes('?') ? '&' : '?'}payment_method=${String(method)}`;
  return hash !== undefined ? `${joined}#${hash}` : joined;
};

export const removeVisitFeeV2State = (bookId: string) => {
  try {
    localStorage.removeItem(KEY(bookId));
  } catch {
    /* بی‌اثر */
  }
};

/** فقط درگاهِ https روی دامنه‌های پذیرش۲۴ (کتیبه) دنبال می‌شود. */
export const isSafePaymentUrl = (url?: string | null) => {
  try {
    const u = new URL(String(url));
    return u.protocol === 'https:' && (u.hostname === 'paziresh24.com' || u.hostname.endsWith('.paziresh24.com'));
  } catch {
    return false;
  }
};

export const visitFeeV2ReturnUrl = (state: Pick<VisitFeeV2State, 'center_id' | 'book_id'>) =>
  `${typeof window !== 'undefined' ? window.location.origin : 'https://www.paziresh24.com'}/visit-fee/${encodeURIComponent(
    state.center_id,
  )}/${encodeURIComponent(state.book_id)}/`;

/** جلسهٔ پرداختِ کتیبه؛ تکرار با همان دو توکن همان جلسه را برمی‌گرداند. */
type Checkout = NonNullable<VisitFeeV2State['checkout']>;
const inFlight = new Map<string, Promise<Checkout>>();
const nap = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const postCheckout = async (state: VisitFeeV2State, retryDelaysMs: number[]): Promise<Checkout> => {
  const body = { quote_token: state.quote_token, hold_token: state.hold_token, return_url: visitFeeV2ReturnUrl(state) };
  for (let attempt = 0; ; attempt++) {
    const r = await request(`${VISIT_FEE_V2_BASES.katibe}/checkouts`, { method: 'POST', body });
    if (r.status === 200 || r.status === 201) {
      const checkout = {
        id: String(r.json?.checkout_id),
        payment_url: r.json?.payment_url,
        amount: r.json?.amount,
        expires_at: r.json?.expires_at,
      };
      saveVisitFeeV2State({ ...state, checkout });
      return checkout;
    }
    // دو درخواستِ هم‌زمان برای همین دو توکن (دو تب، دوبار بالا آمدنِ صفحه): کتیبه دومی را quote_used می‌دهد،
    // ولی کمی بعد همان درخواست جلسهٔ ساخته‌شده را با ۲۰۰ برمی‌گرداند
    if (r.status === 409 && codeOf(r.json) === 'quote_used' && attempt < retryDelaysMs.length) {
      await nap(retryDelaysMs[attempt]);
      continue;
    }
    return fail('checkout', r.status, r.json);
  }
};

/** جلسهٔ پرداختِ کتیبه؛ تکرار با همان دو توکن همان جلسه را برمی‌گرداند. در هر تب فقط یک درخواست برای هر نوبت. */
export const createVisitFeeV2Checkout = (state: VisitFeeV2State, retryDelaysMs: number[] = [1500, 3000]) => {
  const pending = inFlight.get(state.book_id);
  if (pending) return pending;
  const p = postCheckout(state, retryDelaysMs).finally(() => inFlight.delete(state.book_id));
  inFlight.set(state.book_id, p);
  return p;
};

export type VisitFeeV2CheckoutStatus = 'pending' | 'paid_confirmed' | 'expired' | 'refunded' | string;

export const getVisitFeeV2Checkout = async (checkoutId: string) => {
  const r = await request(`${VISIT_FEE_V2_BASES.katibe}/checkouts/${encodeURIComponent(checkoutId)}`);
  if (r.status !== 200) fail('checkout_status', r.status, r.json);
  return r.json as { status: VisitFeeV2CheckoutStatus; amount?: Json; receipt_id?: string; expires_at?: string };
};
