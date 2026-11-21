import { apiGatewayClient } from '@/common/apis/client';
import axios from 'axios';
import { normalizeDigitInput } from '@/common/utils/normalizeDigitInput';
import { digitsFaToEn } from '@persian-tools/persian-tools';

/**
 * Insurer auth for e-prescription (port of Nelson prescriptionInsurancesAuthApi).
 * Nest V2 via apigw `/prescription-v2` (cookie → Bearer): read GET /V1/insurances,
 * write POST /V1/insurance-auth/{tamin|salamat}/start + /otp. Never log passwords/OTPs.
 */
const RX = '/prescription-v2';

/** 10-min client lock: never request a fresh SMS while one is pending (mirrors V2). */
const OTP_SMS_LOCK_MS = 10 * 60 * 1000;

export type TaminDoctorRecord = {
  id?: number | string;
  docId?: string;
  medicalCode?: string;
  nationalCode?: string;
  mobileNo?: string;
  username?: string;
  password?: string;
  updated_at?: string;
  created_at?: string;
};

export type SalamatDoctorRecord = {
  id?: number | string;
  identifier?: string;
  medicalCode?: string;
  username?: string;
  password?: string;
  is_invalid?: boolean;
  updated_at?: string;
  created_at?: string;
};

export type SakhadDoctorRecord = {
  username?: string;
  mobile?: string;
  cid?: number | string;
  nomedicalSystem?: string | null;
  nomedical_system?: string | null;
};

export type PrescriptionInsurancesPayload = {
  tamin?: TaminDoctorRecord | TaminDoctorRecord[] | null;
  salamat?: SalamatDoctorRecord[] | null;
  /** نیروهای مسلح (ساخد) — same shape the prescription page reads. */
  sakhad?: SakhadDoctorRecord | null;
  sakhad_doctors?: SakhadDoctorRecord[] | null;
  sakhadPilot?: boolean;
};

export type SalamatCenterStatus = 'not_registered' | 'invalid' | 'incomplete' | 'ready';
export type InsuranceAuthInsurer = 'tamin' | 'salamat';

export type CenterLike = {
  id?: number | string;
  name?: string;
  title?: string;
  address?: string;
  type_id?: number;
  typeId?: number;
};

export const SALAMAT_OFFICE_ONLINE_GROUP_KEY = 'office-online';
export const SALAMAT_OFFICE_ONLINE_TITLE = 'مطب و ویزیت آنلاین';
export const SALAMAT_ONLINE_VISIT_CENTER_ID = '5532';

export type SalamatAuthRow = {
  key: string;
  title: string;
  subtitle?: string;
  identifiers: string[];
  /** office + online visit group (submitted with identifiers[]) */
  isOfficeOnlineGroup: boolean;
};

/* Module state (survives sheet close/reopen) — same role as V2 `state.*`. */
let otpSmsLockUntil = 0;
let otpPanelOpen = false;
let pendingOtpSessionId = '';
let pendingOtpInsurer: InsuranceAuthInsurer | null = null;

export const setOtpPanelOpen = (open: boolean) => {
  otpPanelOpen = open;
};
const isOtpSmsLocked = () => Date.now() < otpSmsLockUntil;
const markOtpSmsSent = () => {
  otpSmsLockUntil = Date.now() + OTP_SMS_LOCK_MS;
};
const setPendingOtpSession = (sessionId: string, insurer: InsuranceAuthInsurer | null) => {
  pendingOtpSessionId = String(sessionId || '').trim();
  pendingOtpInsurer = insurer;
};

const unwrapData = (raw: unknown): unknown => {
  if (raw && typeof raw === 'object' && 'data' in (raw as object)) {
    const inner = (raw as { data: unknown }).data;
    if (inner != null) return inner;
  }
  return raw;
};

const stringifyApiMessage = (msg: unknown): string => {
  if (msg == null) return '';
  if (typeof msg === 'string') return msg;
  if (typeof msg === 'number' || typeof msg === 'boolean') return String(msg);
  try {
    return JSON.stringify(msg);
  } catch {
    return '';
  }
};

/** Mirrors V2 `friendlyError`. */
export const friendlyInsuranceError = (data: unknown, fallback: string): string => {
  if (!data) return fallback;
  if (typeof data === 'string') {
    if (/<html/i.test(data)) {
      if (/504|Gateway Time-out/i.test(data)) return 'سرور پاسخ نداد (۵۰۴) — چند لحظه بعد دوباره تلاش کنید.';
      return fallback;
    }
    return data.length > 200 ? fallback : data;
  }
  if (typeof data !== 'object') return fallback;
  const obj = data as Record<string, unknown>;
  if (obj.error === 'Upstream timeout') {
    return (
      (typeof obj.hint === 'string' && obj.hint) ||
      'استعلام بیمه بیش از حد طول کشید. مرکز درمانی را بررسی کنید (باید احراز سلامت داشته باشد) یا دوباره تلاش کنید.'
    );
  }
  const msg =
    stringifyApiMessage(
      obj.message || (obj.output as { payload?: { message?: unknown } })?.payload?.message || obj.error,
    ) || fallback;
  if (/internal server error/i.test(String(msg)) || Number(obj.statusCode) === 500) {
    return 'خطای داخلی سرور بیمه/نسخه. لطفاً چند لحظه بعد دوباره تلاش کنید.';
  }
  return msg;
};

export const extractApiErrorMessage = (err: unknown, fallback: string): string => {
  if (!axios.isAxiosError(err)) return err instanceof Error && err.message ? err.message : fallback;
  return friendlyInsuranceError(err.response?.data, fallback);
};

const extractApiHttpStatus = (err: unknown): number | undefined => {
  if (!axios.isAxiosError(err)) return undefined;
  const status = err.response?.status;
  return typeof status === 'number' && status > 0 ? status : undefined;
};

const isOtpPayload = (status: number, data: unknown): boolean => {
  if (status === 401) return false;
  if (status === 202) return true;
  if (typeof data === 'string') return /OTP|دو مرحله|کد تایید/i.test(data);
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  if (d.statusCode === 401) return false;
  if (d.statusCode === 202 || d.error === 'OTP') return true;
  return /کد تایید دو مرحله|دو مرحله‌ای|OTP/i.test(String(d.message || ''));
};

const isOtpInputError = (data: unknown): boolean => {
  const msg = String(
    (data && typeof data === 'object'
      ? (data as { message?: unknown }).message || (data as { error?: unknown }).error
      : data) || '',
  );
  return /اطلاعات ورودی|معتبر نیست|OTP|کد تایید|کد تأیید/i.test(msg);
};

/* ---------- record evaluation ---------- */

export const pickTaminRecord = (payload?: PrescriptionInsurancesPayload | null): TaminDoctorRecord | null => {
  const t = payload?.tamin;
  if (!t) return null;
  return Array.isArray(t) ? t[0] ?? null : t;
};

export const pickSalamatRecords = (payload?: PrescriptionInsurancesPayload | null): SalamatDoctorRecord[] => {
  const list = payload?.salamat;
  return Array.isArray(list) ? list.filter(Boolean) : [];
};

const isTaminRegistered = (record?: TaminDoctorRecord | null) =>
  !!record && typeof record === 'object' && Boolean(String(record.docId || record.medicalCode || '').trim() || record.id != null);

const salamatCredentialsOk = (record?: SalamatDoctorRecord | null) =>
  !!record && record.is_invalid !== true && Boolean(String(record.username || '').trim());

/** Newest valid record for a center — mirrors V2. */
export const pickSalamatRecordForCenter = (
  records: SalamatDoctorRecord[],
  centerId: string,
  includeInvalid = false,
): SalamatDoctorRecord | null => {
  const id = String(centerId || '');
  if (!id) return null;
  const list = (records || []).filter(s => s && String(s.identifier) === id);
  if (!list.length) return null;
  const valid = list.filter(s => s.is_invalid !== true);
  let pool = includeInvalid ? list : valid.length ? valid : list;
  const cred = pool.filter(s => String(s.username || '').trim() && String(s.password || '').trim());
  if (cred.length) pool = cred;
  const time = (s: SalamatDoctorRecord) => Date.parse(s.updated_at || s.created_at || '') || 0;
  return pool.slice().sort((a, b) => time(b) - time(a))[0] ?? null;
};

const salamatStatusForCenter = (records: SalamatDoctorRecord[], centerId: string): SalamatCenterStatus => {
  const id = String(centerId || '');
  if (!id) return 'not_registered';
  const matched = (records || []).filter(s => s && String(s.identifier) === id);
  if (!matched.length) return 'not_registered';
  if (!matched.some(s => s.is_invalid !== true)) return 'invalid';
  return salamatCredentialsOk(pickSalamatRecordForCenter(records, id, false)) ? 'ready' : 'incomplete';
};

/** Group status: ready only when every identifier is ready. */
export const salamatStatusForIdentifiers = (
  records: SalamatDoctorRecord[],
  identifiers: string[],
): SalamatCenterStatus => {
  const ids = (identifiers || []).map(id => String(id || '').trim()).filter(Boolean);
  if (!ids.length) return 'not_registered';
  const statuses = ids.map(id => salamatStatusForCenter(records, id));
  if (statuses.every(s => s === 'ready')) return 'ready';
  if (statuses.some(s => s === 'invalid')) return 'invalid';
  if (statuses.some(s => s === 'incomplete' || s === 'ready')) return 'incomplete';
  return 'not_registered';
};

export const pickBestSalamatRecordForIdentifiers = (
  records: SalamatDoctorRecord[],
  identifiers: string[],
): SalamatDoctorRecord | null => {
  const score = { ready: 4, incomplete: 2, invalid: 1, not_registered: 0 };
  let best: SalamatDoctorRecord | null = null;
  let bestScore = -1;
  for (const rawId of identifiers || []) {
    const id = String(rawId || '').trim();
    if (!id) continue;
    const rec = pickSalamatRecordForCenter(records, id, true);
    if (!rec) continue;
    const s = score[salamatStatusForCenter(records, id)];
    if (s > bestScore) {
      best = rec;
      bestScore = s;
    }
  }
  return best;
};

const centerTypeId = (center: CenterLike) => Number(center.type_id ?? center.typeId ?? 0);
const isOnlineVisitCenter = (center: CenterLike) => String(center?.id ?? '') === SALAMAT_ONLINE_VISIT_CENTER_ID;
const isOfficeCenter = (center: CenterLike) => !isOnlineVisitCenter(center) && centerTypeId(center) === 1;

/** Office centers (type 1) + online visit 5532 → one row «مطب و ویزیت آنلاین»; others separate. */
export const buildSalamatAuthRows = (centers: CenterLike[]): SalamatAuthRow[] => {
  const group: string[] = [];
  const other: CenterLike[] = [];
  const office: CenterLike[] = [];
  const online: CenterLike[] = [];
  for (const center of centers || []) {
    if (!center || center.id == null || center.id === '') continue;
    if (isOnlineVisitCenter(center)) online.push(center);
    else if (isOfficeCenter(center)) office.push(center);
    else other.push(center);
  }
  for (const c of [...office, ...online]) if (!group.includes(String(c.id))) group.push(String(c.id));
  const rows: SalamatAuthRow[] = [];
  if (group.length) {
    rows.push({
      key: SALAMAT_OFFICE_ONLINE_GROUP_KEY,
      title: SALAMAT_OFFICE_ONLINE_TITLE,
      identifiers: group,
      isOfficeOnlineGroup: true,
    });
  }
  for (const center of other) {
    rows.push({
      key: String(center.id),
      title: String(center.name || center.title || 'مرکز'),
      subtitle: String(center.address || '').trim() || undefined,
      identifiers: [String(center.id)],
      isOfficeOnlineGroup: false,
    });
  }
  return rows;
};

export const evaluateInsurances = (payload?: PrescriptionInsurancesPayload | null) => {
  const taminRecord = pickTaminRecord(payload);
  const salamatRecords = pickSalamatRecords(payload);
  return {
    taminRecord,
    salamatRecords,
    hasTamin: isTaminRegistered(taminRecord),
    hasSalamat: salamatRecords.some(s => salamatCredentialsOk(s)),
  };
};

export const isAnyInsurerReady = (payload: PrescriptionInsurancesPayload | null | undefined, centers: CenterLike[] = []) => {
  if (isTaminRegistered(pickTaminRecord(payload))) return true;
  const records = pickSalamatRecords(payload);
  if (centers.length) return centers.some(c => salamatStatusForCenter(records, String(c.id)) === 'ready');
  return records.some(s => salamatCredentialsOk(s));
};

const normalizeDedupeText = (value: unknown) =>
  String(value || '')
    .replace(/[‌‎‏]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** Drop centers sharing exact title + address; keep the one with better auth — mirrors V2. */
export const dedupeCentersByTitleAddress = <T extends CenterLike>(list: T[], records: SalamatDoctorRecord[] = []): T[] => {
  if (!Array.isArray(list) || list.length < 2) return Array.isArray(list) ? list.slice() : [];
  const prefer = (c: CenterLike) => {
    const st = salamatStatusForCenter(records, String(c.id ?? ''));
    if (st === 'ready') return 4;
    if (st === 'incomplete') return 2;
    return pickSalamatRecordForCenter(records, String(c.id ?? ''), true) ? 1 : 0;
  };
  const out: T[] = [];
  const indexByKey = new Map<string, number>();
  for (const center of list) {
    if (!center) continue;
    const name = normalizeDedupeText(center.name || center.title);
    const address = normalizeDedupeText(center.address);
    const key = name || address ? `${name}|${address}` : '';
    if (!key) {
      out.push(center);
      continue;
    }
    const idx = indexByKey.get(key);
    if (idx === undefined) {
      indexByKey.set(key, out.length);
      out.push(center);
    } else if (prefer(center) > prefer(out[idx])) {
      out[idx] = center;
    }
  }
  return out;
};

/* ---------- API ---------- */

export const fetchPrescriptionInsurances = async (): Promise<PrescriptionInsurancesPayload> => {
  const { data } = await apiGatewayClient.get(`${RX}/V1/insurances`, { headers: { Accept: 'application/json' } });
  const raw = unwrapData(data) ?? data ?? {};
  return (raw && typeof raw === 'object' ? raw : {}) as PrescriptionInsurancesPayload;
};

export const pickSakhadRecord = (payload?: PrescriptionInsurancesPayload | null): SakhadDoctorRecord | null => {
  const s = payload?.sakhad;
  if (s && typeof s === 'object') return s;
  const list = payload?.sakhad_doctors;
  return Array.isArray(list) ? list[0] ?? null : null;
};

/** Same rule as prescription-v2.html `hasSakhad`. */
export const isSakhadRegistered = (record?: SakhadDoctorRecord | null) =>
  !!record && Boolean(String(record.username || '').trim() && String(record.mobile || '').trim() && Number(record.cid) > 0);

/** GET /V1/sakhad/status → `authenticated`. */
export const fetchSakhadAuthenticated = async (): Promise<boolean> => {
  const { data } = await apiGatewayClient.get(`${RX}/V1/sakhad/status`, { headers: { Accept: 'application/json' } });
  const raw = (unwrapData(data) ?? data) as { authenticated?: unknown } | null;
  return raw?.authenticated === true;
};

const SAKHAD_MOBILE_RE = /^09\d{9}$/;
const SAKHAD_OTP_INVALID_RE = /1010|اطلاعات کاربری یا نوع ورود/;
/** 1004: SMS interval not respected — the previous code is still valid. */
const SAKHAD_OTP_INTERVAL_RE = /فاصله زمانی|1004/;
const SAKHAD_OTP_HINT = 'کد پیامک نیروهای مسلح به موبایل شما ارسال شد.';
const SAKHAD_OTP_REUSE_HINT = 'کد پیامک قبلی هنوز معتبر است — همان را وارد کنید.';

export type SakhadSubmitResult =
  | { ok: true; kind: 'otp_required'; hint: string }
  | { ok: false; message: string; saved?: boolean };

/**
 * Armed Forces auth (same contract as prescription-v2 `submitSakhadInsuranceAuth`):
 * 1) POST /V1/insurances/sakhad saves username/mobile/medical code (cid is a backend default),
 * 2) POST /V1/sakhad/send-otp sends the SMS, 3) `verifySakhadOtp` finishes the login.
 */
export const submitSakhadInsuranceAuth = async (input: {
  username: string;
  mobile: string;
  nomedicalSystem?: string;
  cid?: number | string;
}): Promise<SakhadSubmitResult> => {
  const username = digitsFaToEn(String(input.username || '')).trim();
  const mobile = normalizeDigitInput(input.mobile);
  const nomedicalSystem = String(input.nomedicalSystem || '').trim();
  if (!username || !mobile) return { ok: false, message: 'کدملی/نام کاربری و موبایل الزامی است.' };
  if (!SAKHAD_MOBILE_RE.test(mobile)) return { ok: false, message: 'شماره موبایل را ۱۱ رقمی و با ۰۹ وارد کنید.' };
  const cid = Number(input.cid);
  try {
    const { data } = await apiGatewayClient.post(
      `${RX}/V1/insurances/sakhad`,
      {
        cid: cid > 0 ? cid : undefined,
        username,
        mobile,
        nomedicalSystem: nomedicalSystem || undefined,
        medicalSystemType: 1,
      },
      { headers: { Accept: 'application/json' } },
    );
    if ((data as { ok?: unknown } | null)?.ok === false) {
      return { ok: false, message: friendlyInsuranceError(data, 'ذخیره اعتبار ناموفق بود.') };
    }
  } catch (err) {
    return { ok: false, message: extractApiErrorMessage(err, 'ذخیره اعتبار ناموفق بود.') };
  }
  try {
    await apiGatewayClient.post(`${RX}/V1/sakhad/send-otp`, { username, mobile }, { headers: { Accept: 'application/json' } });
    return { ok: true, kind: 'otp_required', hint: SAKHAD_OTP_HINT };
  } catch (err) {
    const message = extractApiErrorMessage(err, 'ارسال کد پیامک نیروهای مسلح ناموفق بود.');
    if (SAKHAD_OTP_INTERVAL_RE.test(message)) return { ok: true, kind: 'otp_required', hint: SAKHAD_OTP_REUSE_HINT };
    return { ok: false, message, saved: true };
  }
};

/** POST /V1/sakhad/verify-otp { answer } — the card turns green only after this succeeds. */
export const verifySakhadOtp = async (code: string): Promise<{ ok: true } | { ok: false; message: string }> => {
  const answer = normalizeDigitInput(code);
  if (!answer) return { ok: false, message: 'کد پیامک را وارد کنید.' };
  try {
    await apiGatewayClient.post(`${RX}/V1/sakhad/verify-otp`, { answer }, { headers: { Accept: 'application/json' } });
    return { ok: true };
  } catch (err) {
    const raw = extractApiErrorMessage(err, 'تأیید کد پیامک ناموفق بود.');
    return {
      ok: false,
      message: SAKHAD_OTP_INVALID_RE.test(raw) ? 'سخاد اطلاعات ورود شما (نام کاربری، موبایل یا مرکز) را نپذیرفت. اطلاعات را بررسی و دوباره ارسال کد را بزنید؛ اگر ادامه داشت با پشتیبانی تماس بگیرید.' : raw,
    };
  }
};

/** Full doctor center list (incl. clinics/hospitals) from Nest V2. */
export const fetchDoctorCentersForInsurances = async (): Promise<CenterLike[]> => {
  const { data } = await apiGatewayClient.get(`${RX}/V1/doctor/centers`, { headers: { Accept: 'application/json' } });
  const raw = unwrapData(data) as any;
  const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : Array.isArray(raw?.centers) ? raw.centers : [];
  return (arr as CenterLike[]).filter(c => c && c.id != null && c.id !== '');
};

type StartResult =
  | { kind: 'saved' }
  | { kind: 'otp_required'; sessionId: string; message?: string }
  | { kind: 'failed'; message: string; httpStatus?: number };

const readSessionId = (data: unknown) =>
  data && typeof data === 'object'
    ? String((data as Record<string, unknown>).session_id || (data as Record<string, unknown>).sessionId || '').trim()
    : '';

/** Nest response: ok/saved, or otp_required + session_id. */
const parseStartResponse = (status: number, data: unknown): StartResult => {
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    if (obj.otp_required === true || obj.otpRequired === true) {
      const sessionId = readSessionId(obj);
      if (!sessionId) return { kind: 'failed', message: 'کد تأیید لازم است ولی شناسهٔ نشست برنگشت.' };
      return { kind: 'otp_required', sessionId, message: typeof obj.message === 'string' ? obj.message : undefined };
    }
    if (obj.ok === true || obj.saved === true) return { kind: 'saved' };
    if (obj.ok === false) {
      return {
        kind: 'failed',
        message: friendlyInsuranceError(obj, 'احراز بیمه ناموفق بود.'),
        httpStatus: status > 0 ? status : undefined,
      };
    }
  }
  if (isOtpPayload(status, data)) {
    const sessionId = readSessionId(data);
    if (sessionId) return { kind: 'otp_required', sessionId };
  }
  if (status >= 200 && status < 300) return { kind: 'saved' };
  return {
    kind: 'failed',
    message: friendlyInsuranceError(data, 'احراز بیمه ناموفق بود.'),
    httpStatus: status > 0 ? status : undefined,
  };
};

export type AuthSubmitResult =
  | { ok: true; kind: 'saved' }
  | { ok: true; kind: 'otp_required' | 'otp_reuse'; sessionId: string; hint: string; identifier?: string }
  | { ok: false; message: string; httpStatus?: number };

const OTP_REUSE_HINT = 'کد پیامک قبلی هنوز معتبر است — پیامک تازه ارسال نشد.';

const runStart = async (
  insurer: InsuranceAuthInsurer,
  body: Record<string, unknown>,
  defaultHint: string,
  failFallback: string,
  identifier?: string,
): Promise<AuthSubmitResult> => {
  const handle = (parsed: StartResult): AuthSubmitResult | null => {
    if (parsed.kind === 'otp_required') {
      markOtpSmsSent();
      setPendingOtpSession(parsed.sessionId, insurer);
      return { ok: true, kind: 'otp_required', sessionId: parsed.sessionId, hint: parsed.message || defaultHint, identifier };
    }
    if (parsed.kind === 'failed') return { ok: false, message: parsed.message, httpStatus: parsed.httpStatus };
    return null;
  };
  try {
    const res = await apiGatewayClient.post(`${RX}/V1/insurance-auth/${insurer}/start`, body, {
      headers: { Accept: 'application/json' },
    });
    return handle(parseStartResponse(res.status, unwrapData(res.data) ?? res.data)) ?? { ok: true, kind: 'saved' };
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const handled = handle(parseStartResponse(err.response?.status ?? 0, err.response?.data));
      if (handled) return handled;
    }
    return { ok: false, message: extractApiErrorMessage(err, failFallback), httpStatus: extractApiHttpStatus(err) };
  }
};

const pendingReuse = (insurer: InsuranceAuthInsurer, identifier?: string): AuthSubmitResult | null =>
  (otpPanelOpen || isOtpSmsLocked()) && pendingOtpInsurer === insurer && pendingOtpSessionId
    ? { ok: true, kind: 'otp_reuse', sessionId: pendingOtpSessionId, hint: OTP_REUSE_HINT, identifier }
    : null;

/** Empty password on update = keep the stored one (Nest side). */
export const submitTaminInsuranceAuth = async (input: {
  docId: string;
  nationalCode: string;
  mobileNo: string;
  username: string;
  password: string;
}): Promise<AuthSubmitResult> => {
  const docId = input.docId.trim();
  const nationalCode = input.nationalCode.trim();
  const mobileNo = input.mobileNo.trim();
  const username = input.username.trim() || nationalCode;
  const password = input.password.trim();
  if (!docId || !nationalCode || !mobileNo) return { ok: false, message: 'کد نظام، کد ملی و موبایل الزامی است.' };
  return (
    pendingReuse('tamin') ??
    runStart(
      'tamin',
      { docId, nationalCode, mobileNo, username, password },
      'برای تکمیل احراز تأمین اجتماعی، کد پیامک را وارد کنید.',
      'احراز تأمین اجتماعی ناموفق بود.',
    )
  );
};

export const submitSalamatInsuranceAuth = async (input: {
  medicalCode: string;
  identifiers: string[];
  asIdentifiersArray?: boolean;
  username: string;
  password: string;
  records: SalamatDoctorRecord[];
}): Promise<AuthSubmitResult> => {
  const medicalCode = input.medicalCode.trim();
  const identifiers = input.identifiers.map(id => String(id || '').trim()).filter(Boolean);
  const username = input.username.trim();
  let password = input.password.trim();
  const existing = pickBestSalamatRecordForIdentifiers(input.records, identifiers);
  if (!password && existing?.password) password = String(existing.password);
  const primaryId = identifiers[0] || '';
  if (!medicalCode || !identifiers.length || !username || !password) {
    return { ok: false, message: 'کد نظام، مرکز، نام‌کاربری و رمز الزامی است.' };
  }
  const reuse = pendingReuse('salamat', primaryId);
  if (reuse) return reuse;
  const body =
    input.asIdentifiersArray || identifiers.length > 1
      ? { medicalCode, username, password, identifiers }
      : { medicalCode, username, password, identifier: primaryId };
  return runStart(
    'salamat',
    body,
    'برای تکمیل احراز بیمه سلامت این مرکز، کد پیامک را وارد کنید.',
    'احراز بیمه سلامت ناموفق بود.',
    primaryId,
  );
};

export const submitInsuranceAuthOtp = async (input: {
  insurer: InsuranceAuthInsurer;
  code: string;
  sessionId?: string;
}): Promise<{ ok: true } | { ok: false; message: string }> => {
  const code = String(input.code || '').replace(/\D/g, '');
  if (!code) return { ok: false, message: 'کد پیامک را وارد کنید.' };
  const sessionId = String(input.sessionId || pendingOtpSessionId || '').trim();
  if (!sessionId) return { ok: false, message: 'نشست تأیید منقضی شده؛ لطفاً احراز را دوباره شروع کنید.' };
  try {
    await apiGatewayClient.post(
      `${RX}/V1/insurance-auth/${input.insurer}/otp`,
      { session_id: sessionId, otp: code },
      { headers: { Accept: 'application/json' } },
    );
    otpSmsLockUntil = 0;
    setPendingOtpSession('', null);
    otpPanelOpen = false;
    return { ok: true };
  } catch (err) {
    const raw = extractApiErrorMessage(err, 'کد تأیید نادرست است.');
    if (isOtpInputError(axios.isAxiosError(err) ? err.response?.data : undefined)) {
      return {
        ok: false,
        message:
          'این کد با پیامک فعلی هم‌خوان نیست (ممکن است منقضی یا مربوط به پیامک قبلی باشد). ' +
          '۱) فیلد را خالی کنید ۲) اگر پیامک تازه‌تری آمده همان را بزنید ۳) وگرنه فرم را دوباره بزنید تا پیامک جدید بیاید. ' +
          `(${raw})`,
      };
    }
    return { ok: false, message: raw };
  }
};

/** n8n: add the doctor to GrowthBook feature `my-patients-prescription-v2`. */
export const registerMyPatientsPrescriptionV2UserId = async (userId: string) => {
  const id = String(userId || '').trim();
  if (!id) return;
  await apiGatewayClient.post('/v1/n8n-nelson/webhook/my-patients-prescription-v2-user', {
    user_id: Number.isFinite(Number(id)) ? Number(id) : id,
  });
};

export type InsuranceAuthTelegramPayload = {
  user_id: string;
  name?: string;
  family?: string;
  cell?: string;
  medical_code?: string;
  national_code?: string;
  insurer: 'tamin' | 'salamat' | 'salamat_otp';
  center_id?: string | null;
  center_name?: string | null;
  tamin_doc_id?: string | null;
  has_tamin?: boolean;
  has_salamat?: boolean;
  slug?: string;
};

/** Fire-and-forget owner notify. Never include passwords or OTPs. */
export const notifyInsuranceAuthTelegram = (payload: InsuranceAuthTelegramPayload) => {
  const userId = String(payload.user_id || '').trim();
  if (!userId) return;
  const clean = (v?: string | null) => String(v ?? '').trim() || undefined;
  apiGatewayClient
    .post('/v1/n8n-nelson/webhook/insurance-auth-telegram-notify', {
      user_id: Number.isFinite(Number(userId)) ? Number(userId) : userId,
      name: clean(payload.name),
      family: clean(payload.family),
      cell: clean(payload.cell),
      medical_code: clean(payload.medical_code),
      national_code: clean(payload.national_code),
      insurer: payload.insurer,
      center_id: clean(payload.center_id),
      center_name: clean(payload.center_name),
      tamin_doc_id: clean(payload.tamin_doc_id),
      has_tamin: payload.has_tamin === true,
      has_salamat: payload.has_salamat === true,
      slug: clean(payload.slug),
    })
    .catch(() => undefined);
};

/** Psychology medical codes (marked with «ر») have no insurer e-prescription. */
export const shouldShowPrescriptionInsuranceUi = (medicalCode?: string | null) =>
  !String(medicalCode ?? '')
    .replace(/[يى]/g, 'ی')
    .replace(/‌/g, '')
    .includes('ر');
