import axios, { AxiosResponse } from 'axios';
import { panelGateway } from './client';
import { panelHeaders, panelUrl } from '../secretary/gateway';

/**
 * Port of nelson's prescriptionV2ButtonApi.ts + visitStatusApi.ts.
 * The prescription-v2 button is reached through the apigw cookie→Bearer proxy (`/prescription-v2`),
 * exactly like nelson's production request base.
 */

export type PrescriptionV2ButtonAction =
  | 'auth'
  | 'prescribe'
  | 'view'
  | 'select_insurance'
  | 'coming_soon'
  | 'enter_national_code';

/** بیمهٔ بیمار برای query پشت دکمه — ساخد/نفت هم دارد */
export type PatientInsuranceType = 'tamin' | 'salamat' | 'free' | 'sakhad' | 'naft';

export type PrescriptionInsuranceOption = {
  id: string;
  label: string;
  enabled: boolean;
  hint: string | null;
};

/** بیمهٔ نسخه برای آیکون/tooltip لیست؛ null = آزاد / نامشخص */
export type PrescriptionTrackingInsurer = 'tamin' | 'salamat' | null;

export type PrescriptionTrackingEntry = {
  code: string;
  insurer: PrescriptionTrackingInsurer;
};

export type PrescriptionV2ButtonResponse = {
  action: PrescriptionV2ButtonAction;
  label: string;
  authUrl?: string | null;
  prescribeUrl?: string | null;
  viewUrl?: string | null;
  pdfStreamPath?: string | null;
  pdfStreamUrl?: string | null;
  prescriptionId?: number | string | null;
  trackingCode?: string | null;
  insuranceType?: PrescriptionTrackingInsurer;
  finalized?: boolean;
  authInsurer?: PrescriptionTrackingInsurer;
  insuranceOptions?: PrescriptionInsuranceOption[];
  patientInsurance?: PatientInsuranceType | null;
  match?: string | null;
};

export class PrescriptionV2ButtonAuthError extends Error {
  readonly status = 401;
  constructor(message = 'unauthorized') {
    super(message);
    this.name = 'PrescriptionV2ButtonAuthError';
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value != null && typeof value === 'object' && !Array.isArray(value);

const readOptionalString = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
};

const parseAction = (value: unknown): PrescriptionV2ButtonAction | null => {
  if (
    value === 'auth' ||
    value === 'prescribe' ||
    value === 'view' ||
    value === 'select_insurance' ||
    value === 'coming_soon' ||
    value === 'enter_national_code'
  ) {
    return value;
  }
  return null;
};

/** پیوست insurance به لینک تجویز: فقط بیمهٔ قطعی تأمین/سلامت (نفت از مسیر سلامت). */
export function appendInsuranceToPrescribeHref(href: string, insuranceType: PatientInsuranceType | null): string {
  const route: 'tamin' | 'salamat' | null =
    insuranceType === 'tamin' || insuranceType === 'salamat' ? insuranceType : insuranceType === 'naft' ? 'salamat' : null;
  if (!route) return href;
  try {
    const url = new URL(href);
    url.searchParams.set('insurance', route);
    return url.toString();
  } catch {
    return href;
  }
}

/** استحقاق‌سنجی انتخاب بیمهٔ بیمار؛ آزاد و نفت از مسیر سلامت می‌روند. */
export function evaluatePrescriptionEligibility(selected: PatientInsuranceType, detected: PatientInsuranceType | null): boolean {
  if (!detected) return false;
  const toSalamatRoute = (type: PatientInsuranceType): PatientInsuranceType =>
    type === 'free' || type === 'naft' ? 'salamat' : type;
  return toSalamatRoute(selected) === toSalamatRoute(detected);
}

const normalizeInsuranceText = (value: string): string => value.replace(/ي/g, 'ی').replace(/أ/g, 'ا').trim().toLowerCase();

/** بیمهٔ بیمار برای query — نفت اینجا «نفت» است نه سلامت */
export function parsePatientInsuranceType(value: unknown): PatientInsuranceType | null {
  if (value === 'tamin' || value === 'salamat' || value === 'free' || value === 'sakhad' || value === 'naft') return value;
  if (typeof value !== 'string') return null;
  const normalized = normalizeInsuranceText(value);
  if (!normalized) return null;
  if (normalized === 'tamin' || normalized.includes('تامین')) return 'tamin';
  if (normalized === 'salamat' || normalized.includes('سلامت')) return 'salamat';
  if (normalized === 'naft' || normalized.includes('نفت')) return 'naft';
  if (normalized === 'sakhad' || normalized.includes('ساخد')) return 'sakhad';
  if (normalized === 'free' || normalized.includes('آزاد')) return 'free';
  return null;
}

const parseInsuranceOptions = (value: unknown): PrescriptionInsuranceOption[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const options: PrescriptionInsuranceOption[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const id = readOptionalString(raw.id) ?? readOptionalString(raw.value);
    if (!id) continue;
    options.push({
      id,
      label: readOptionalString(raw.label) ?? id,
      enabled: raw.enabled !== false,
      hint: readOptionalString(raw.hint),
    });
  }
  return options;
};

/** نام/شناسهٔ بیمه → tamin|salamat|null */
export function parseInsuranceTypeField(value: unknown): PrescriptionTrackingInsurer {
  if (value === 'tamin' || value === 'salamat') return value;
  if (typeof value !== 'string') return null;
  const normalized = normalizeInsuranceText(value);
  if (!normalized) return null;
  if (normalized === 'tamin' || normalized.includes('تامین')) return 'tamin';
  if (normalized === 'salamat' || normalized.includes('سلامت')) return 'salamat';
  if (normalized.includes('نفت')) return 'salamat';
  return null;
}

export function resolvePrescriptionTrackingInsurer(
  button: Pick<
    PrescriptionV2ButtonResponse,
    'insuranceType' | 'viewUrl' | 'pdfStreamUrl' | 'pdfStreamPath' | 'prescribeUrl' | 'authUrl' | 'label'
  >,
): PrescriptionTrackingInsurer {
  if (button.insuranceType === 'tamin' || button.insuranceType === 'salamat') return button.insuranceType;
  const blob = [button.viewUrl, button.pdfStreamUrl, button.pdfStreamPath, button.prescribeUrl, button.authUrl, button.label]
    .filter(Boolean)
    .join(' ');
  if (/tamin|تامین|تأمين/i.test(blob)) return 'tamin';
  if (/salamat|سلامت/i.test(blob)) return 'salamat';
  return null;
}

export function toPrescriptionTrackingEntry(button: PrescriptionV2ButtonResponse): PrescriptionTrackingEntry | null {
  const code = button.trackingCode?.trim();
  if (!code) return null;
  return { code, insurer: resolvePrescriptionTrackingInsurer(button) };
}

export function parsePrescriptionV2ButtonResponse(data: unknown): PrescriptionV2ButtonResponse | null {
  if (!isRecord(data)) return null;
  const action = parseAction(data.action);
  if (!action) return null;
  const insuranceType =
    parseInsuranceTypeField(data.insuranceType) ?? parseInsuranceTypeField(data.insurer) ?? parseInsuranceTypeField(data.insurance);
  return {
    action,
    label: readOptionalString(data.label) ?? '',
    authUrl: readOptionalString(data.authUrl),
    prescribeUrl: readOptionalString(data.prescribeUrl),
    viewUrl: readOptionalString(data.viewUrl),
    pdfStreamPath: readOptionalString(data.pdfStreamPath),
    pdfStreamUrl: readOptionalString(data.pdfStreamUrl),
    prescriptionId: (data.prescriptionId as number | string | null | undefined) ?? null,
    trackingCode: readOptionalString(data.trackingCode),
    insuranceType,
    finalized: data.finalized === true,
    authInsurer: parseInsuranceTypeField(data.authInsurer),
    match: readOptionalString(data.match),
    insuranceOptions: parseInsuranceOptions(data.insuranceOptions),
    patientInsurance: parsePatientInsuranceType(data.patientInsurance),
  };
}

// ---- requests -------------------------------------------------------------

/** apigw `/prescription-v2` = پروکسی کوکی→Bearer (پایهٔ production نلسون). */
const PRESCRIPTION_V2_PROXY_PREFIX = '/prescription-v2';
const PRESCRIPTION_V2_UPSTREAM_ORIGIN = 'https://prescription-v2-api.paziresh24.com';
const PRESCRIPTION_V2_APIGW_BASE = 'https://apigw.paziresh24.com/prescription-v2';

/** اگر URL به upstream V2 بود، از طریق پروکسی برو */
export function toPrescriptionV2RequestUrl(absoluteOrPath: string): string {
  const raw = absoluteOrPath.trim();
  if (!raw) return raw;
  if (raw.startsWith(PRESCRIPTION_V2_UPSTREAM_ORIGIN)) {
    return `${PRESCRIPTION_V2_APIGW_BASE}${raw.slice(PRESCRIPTION_V2_UPSTREAM_ORIGIN.length)}`;
  }
  if (raw.startsWith('/')) return `${PRESCRIPTION_V2_APIGW_BASE}${raw}`;
  return raw;
}

const optionalQuery = (params: Record<string, string | number | null | undefined>): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    const trimmed = String(value ?? '').trim();
    if (trimmed) out[key] = trimmed;
  }
  return out;
};

const prescriptionV2Get = (path: string, query: Record<string, string>): Promise<AxiosResponse<unknown>> =>
  panelGateway.get(`${PRESCRIPTION_V2_PROXY_PREFIX}${path}`, {
    params: query,
    headers: { Accept: 'application/json' },
  });

const parseButtonOrThrow = (res: AxiosResponse<unknown>): PrescriptionV2ButtonResponse => {
  const parsed = parsePrescriptionV2ButtonResponse(res.data);
  if (!parsed) throw new Error('invalid_prescription_button_payload');
  return parsed;
};

const mapGetError = (err: unknown): never => {
  if (err instanceof PrescriptionV2ButtonAuthError) throw err;
  if (axios.isAxiosError(err) && err.response?.status === 401) throw new PrescriptionV2ButtonAuthError();
  throw err;
};

export type FetchPrescriptionV2ButtonParams = {
  bookingId: string | number;
  patientNationalCode: string;
  centerId: string | number;
  insuranceType?: PatientInsuranceType | null;
  patientName?: string | null;
  patientCell?: string | null;
  centerName?: string | null;
};

export type FetchPrescriptionV2PatientButtonParams = {
  nationalCode: string;
  centerId: string | number;
  /** id نوبت allbooks — فقط غیرپذیرش۲۴ */
  externalVisitId?: string | number | null;
  insuranceType?: PatientInsuranceType | null;
  patientName?: string | null;
  patientCell?: string | null;
  centerName?: string | null;
};

/** GET /prescription-v2/V1/bookings/{bookingId}/prescription-button */
export async function fetchPrescriptionV2Button(params: FetchPrescriptionV2ButtonParams): Promise<PrescriptionV2ButtonResponse> {
  const path = `/V1/bookings/${encodeURIComponent(String(params.bookingId))}/prescription-button`;
  const query = optionalQuery({
    patientNationalCode: params.patientNationalCode,
    centerId: params.centerId,
    insuranceType: params.insuranceType,
    patientName: params.patientName,
    patientCell: params.patientCell,
    centerName: params.centerName,
  });
  try {
    return parseButtonOrThrow(await prescriptionV2Get(path, query));
  } catch (err: unknown) {
    return mapGetError(err);
  }
}

/** GET /prescription-v2/V1/patients/{nationalCode}/prescription-button */
export async function fetchPrescriptionV2PatientButton(
  params: FetchPrescriptionV2PatientButtonParams,
): Promise<PrescriptionV2ButtonResponse> {
  const nationalCode = String(params.nationalCode ?? '').trim();
  if (!nationalCode) throw new Error('missing_national_code');
  const path = `/V1/patients/${encodeURIComponent(nationalCode)}/prescription-button`;
  const query = optionalQuery({
    centerId: params.centerId,
    externalVisitId: params.externalVisitId,
    insuranceType: params.insuranceType,
    patientName: params.patientName,
    patientCell: params.patientCell,
    centerName: params.centerName,
  });
  try {
    return parseButtonOrThrow(await prescriptionV2Get(path, query));
  } catch (err: unknown) {
    return mapGetError(err);
  }
}

const resolvePdfStreamUrl = (button: PrescriptionV2ButtonResponse): string | null => {
  if (button.pdfStreamUrl) return toPrescriptionV2RequestUrl(button.pdfStreamUrl);
  if (button.pdfStreamPath) {
    const path = button.pdfStreamPath.startsWith('/') ? button.pdfStreamPath : `/${button.pdfStreamPath}`;
    return toPrescriptionV2RequestUrl(path);
  }
  return null;
};

const openPdfBlob = (data: ArrayBuffer | string) => {
  const blob = new Blob([data], { type: 'application/pdf' });
  const objectUrl = URL.createObjectURL(blob);
  window.open(objectUrl, '_blank', 'noopener,noreferrer');
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
};

/** باز کردن PDF نسخه از طریق پروکسی (کوکی→Bearer) */
export async function openPrescriptionV2Pdf(button: PrescriptionV2ButtonResponse): Promise<void> {
  if (button.viewUrl) {
    const href = toPrescriptionV2RequestUrl(button.viewUrl);
    if (href.startsWith('/') || href.includes('/prescription-v2')) {
      const res = await panelGateway.get(href, { headers: { Accept: 'application/pdf' }, responseType: 'blob' });
      openPdfBlob(res.data);
      return;
    }
    window.open(href, '_blank', 'noopener,noreferrer');
    return;
  }

  const streamUrl = resolvePdfStreamUrl(button);
  if (!streamUrl) throw new Error('missing_pdf_url');
  const res = await panelGateway.get(streamUrl, { headers: { Accept: 'application/pdf' }, responseType: 'blob' });
  if (res.status === 401) throw new PrescriptionV2ButtonAuthError();
  openPdfBlob(res.data);
}

// ---- visit status (luthuli proxy over «حامی») -----------------------------

export type VisitStatusState = 'done' | 'needs_you' | 'waiting_patient';
export type VisitStatusVia =
  | 'secure_call'
  | 'doctor_replied'
  | 'doctor_replied_no_patient_message'
  | 'no_doctor_reply'
  | 'last_patient_message_unanswered'
  | 'no_patient_message';

export type VisitStatusEntry = { state: VisitStatusState; via: VisitStatusVia };

// fetch-based calls bypass the shared clients, so they map to the secretary gateway at call time (a no-op for doctors)
// these two use fetch, so they bypass the shared clients: map to the secretary gateway at call time (a no-op for doctors)
const visitStatusUrl = (path: string) => panelUrl(`https://apigw.paziresh24.com${path}`);

export function parseVisitStatusEntry(data: unknown): VisitStatusEntry | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as { state?: unknown; via?: unknown };
  const states: VisitStatusState[] = ['done', 'needs_you', 'waiting_patient'];
  const vias: VisitStatusVia[] = [
    'secure_call',
    'doctor_replied',
    'doctor_replied_no_patient_message',
    'no_doctor_reply',
    'last_patient_message_unanswered',
    'no_patient_message',
  ];
  if (!states.includes(record.state as VisitStatusState)) return null;
  if (!vias.includes(record.via as VisitStatusVia)) return null;
  return { state: record.state as VisitStatusState, via: record.via as VisitStatusVia };
}

/**
 * GET /v1/luthuli/visit-status?book_id=… — هر خطا → null (چیپ روی book_status می‌ماند).
 * fresh: لوتولی کش را دور می‌زند (بعد از بستن چت).
 */
export async function fetchVisitStatus(bookId: string | number, opts: { fresh?: boolean } = {}): Promise<VisitStatusEntry | null> {
  try {
    const res = await fetch(
      visitStatusUrl(`/v1/luthuli/visit-status?book_id=${encodeURIComponent(String(bookId))}${opts.fresh ? '&fresh=1' : ''}`),
      { credentials: 'include', headers: { accept: 'application/json', ...panelHeaders() } },
    );
    if (!res.ok) return null;
    return parseVisitStatusEntry(await res.json());
  } catch {
    return null;
  }
}

/**
 * POST /v1/luthuli/visit-status/batch — وضعیت همهٔ ردیف‌های یک صفحه با یک درخواست.
 * شکست کل درخواست → null؛ شکست یک نوبت → null همان نوبت.
 */
export async function fetchVisitStatusBatch(bookIds: string[]): Promise<Map<string, VisitStatusEntry | null> | null> {
  try {
    const res = await fetch(visitStatusUrl('/v1/luthuli/visit-status/batch'), {
      method: 'POST',
      credentials: 'include',
      headers: { accept: 'application/json', 'content-type': 'application/json', ...panelHeaders() },
      body: JSON.stringify({ book_ids: bookIds }),
    });
    if (!res.ok) return null;
    const items = ((await res.json()) as { items?: unknown } | null)?.items;
    if (!items || typeof items !== 'object') return null;
    const record = items as Record<string, unknown>;
    return new Map(bookIds.map(id => [id, parseVisitStatusEntry(record[id])]));
  } catch {
    return null;
  }
}
