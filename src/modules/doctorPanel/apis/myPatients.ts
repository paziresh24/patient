import axios from 'axios';
import { panelGateway, panelLegacyV1 } from './client';
import { panelHeaders, panelUrl } from '../secretary/gateway';
import type {
  AppointmentBook,
  BookListCenter,
  FreeTurn,
  HamdastWidget,
  OtherAccountsResponse,
  UserCenterService,
  VisitChannel,
} from '../pages/myPatients/types';
import { GODARZ_USER_ID, ONLINE_VISIT_SERVICE_TYPE_ID } from '../pages/myPatients/types';
import {
  BOOK_DOCTOR_TYPE,
  extractRequestCode,
  isBookApiSuccess,
  parseFreeTurns,
} from '../pages/myPatients/utils/booking';
import {
  buildAllBooksCentersPayload,
  normalizeAllBooks,
  shouldShowOtherPlatform,
  sortAppointments,
  unwrapItems,
} from '../pages/myPatients/utils/books';
import { dayStartTimestamp, formatDateForApi } from '../pages/myPatients/utils/dates';
import { isBookListOnlineVisitCenter, resolveOnlineVisitTypeId } from '../pages/myPatients/utils/centerStatus';
import type { BookingStatus, CenterWithBookingStatus } from '../pages/myPatients/utils/centerStatus';
import { refreshMyWidgets } from '@/common/apis/services/notifications/widgetRefresh';
import { normalizeVisitChannels } from '../pages/myPatients/utils/visitChannels';

/** Mirrors nelson's services/bookListApi.ts — same endpoints, payloads and fallbacks (backend is shared). */

// ---- bootstrap -------------------------------------------------------------

export async function getOtherAccounts(): Promise<OtherAccountsResponse> {
  const res = await panelGateway.get('/v1/luthuli/n8n-nelson/webhook/get-other-accounts');
  return res.data ?? {};
}

const HAMDAST_WIDGETS_URL = 'https://hamdast.paziresh24.com/api/v1/widgets/';

export async function getHamdastWidgets(userId: number | string): Promise<HamdastWidget[]> {
  const res = await axios.get(panelUrl(HAMDAST_WIDGETS_URL), { params: { user_id: userId }, withCredentials: true, headers: panelHeaders() });
  return unwrapItems<HamdastWidget>(res.data);
}

export async function getBookListCenters(
  userId: number | string,
  showOtherPlatform?: boolean,
): Promise<BookListCenter[]> {
  const isGodarz = String(userId) === GODARZ_USER_ID;
  const url = isGodarz ? '/v1/n8n-nelson/webhook/godarz' : '/v1/n8n-nelson/webhook/v1/centers';
  const params: Record<string, unknown> = {};
  if (showOtherPlatform !== undefined) params.show_other_platform = showOtherPlatform;
  const res = await panelGateway.get(url, { params });
  return unwrapItems<BookListCenter>(res.data);
}

export async function getDoctorProfile(): Promise<{ id?: number | string; medical_code?: string | null; [key: string]: unknown }> {
  const res = await panelLegacyV1.get('/doctor/profile');
  return res.data?.data ?? res.data ?? {};
}

export async function getHolidaysNextYear(): Promise<unknown> {
  const res = await panelGateway.get('/v1/luthuli/holidays-next-year');
  return res.data;
}

/** پاسخ پایهٔ نمایش دکمهٔ نسخه: همان منبع Nest V2 (کوکی → Bearer روی apigw) */
export async function getInsurances(): Promise<unknown> {
  const res = await panelGateway.get('/prescription-v2/V1/insurances', {
    headers: { Accept: 'application/json' },
  });
  return res.data ?? null;
}

export async function getVisitChannels(): Promise<VisitChannel[]> {
  try {
    const fromDoctor = normalizeVisitChannels((await panelLegacyV1.get('/doctor/visit-channels')).data);
    if (fromDoctor.length > 0) return fromDoctor;
  } catch {
    // apigw fallback below
  }
  try {
    return normalizeVisitChannels((await panelGateway.get('/v1/visit-channels')).data);
  } catch {
    return [];
  }
}

// ---- appointments ----------------------------------------------------------

export interface AllBooksPayload {
  centers: Array<{ id: string; external_id?: string | number }>;
  date: string;
  show_other_platform?: boolean;
}

export async function getAllBooks(payload: AllBooksPayload): Promise<AppointmentBook[]> {
  const res = await panelGateway.post('/v1/n8n-nelson/webhook/v6/allbooks', payload, {
    headers: { 'Content-Type': 'application/json', accept: 'application/json, text/plain, */*' },
  });
  const data = res.data;
  if (Array.isArray(data)) return data as AppointmentBook[];
  if (data?.data && Array.isArray(data.data)) return data.data as AppointmentBook[];
  if (data?.books && Array.isArray(data.books)) return data.books as AppointmentBook[];
  return [];
}

/** یک درخواست allbooks — فقط برای یک روز */
export async function fetchAppointmentsForDay(
  centers: BookListCenter[],
  selectedCenter: string | number | 'all',
  dayTs: number,
  multiPlatform: boolean,
): Promise<AppointmentBook[]> {
  const centersPayload = buildAllBooksCentersPayload(centers, selectedCenter);
  if (centersPayload.length === 0) return [];
  const books = await getAllBooks({
    centers: centersPayload,
    date: formatDateForApi(dayStartTimestamp(dayTs)),
    show_other_platform: shouldShowOtherPlatform(selectedCenter, centers, multiPlatform),
  });
  return sortAppointments(normalizeAllBooks(books, centers, selectedCenter));
}

/** هر روز جداگانه (مثل نلسون) — برای نقطه‌های روزهای دارای نوبت در تقویم */
export async function fetchAppointmentsForDaysIncremental(
  centers: BookListCenter[],
  selectedCenter: string | number | 'all',
  dayTimestamps: number[],
  multiPlatform: boolean,
  handlers: {
    onDayLoaded: (dayTs: number, books: AppointmentBook[]) => void;
    onDayError?: (dayTs: number) => void;
    isCancelled?: () => boolean;
  },
): Promise<void> {
  const centersPayload = buildAllBooksCentersPayload(centers, selectedCenter);
  if (centersPayload.length === 0 || dayTimestamps.length === 0) return;
  const showOther = shouldShowOtherPlatform(selectedCenter, centers, multiPlatform);
  const uniqueDays = Array.from(new Set(dayTimestamps.map(d => dayStartTimestamp(d))));

  await Promise.all(
    uniqueDays.map(async dayTs => {
      if (handlers.isCancelled?.()) return;
      try {
        const books = await getAllBooks({ centers: centersPayload, date: formatDateForApi(dayTs), show_other_platform: showOther });
        if (handlers.isCancelled?.()) return;
        handlers.onDayLoaded(dayTs, sortAppointments(normalizeAllBooks(books, centers, selectedCenter)));
      } catch {
        if (handlers.isCancelled?.()) return;
        if (handlers.onDayError) handlers.onDayError(dayTs);
        else handlers.onDayLoaded(dayTs, []);
      }
    }),
  );
}

// ---- visit status / online visit ------------------------------------------

export async function markBookCame(bookId: string | number): Promise<unknown> {
  const res = await panelLegacyV1.put('/doctor/book/came', { book_id: String(bookId) });
  return res.data;
}

export async function updateBookDescription(
  centerId: string | number,
  bookId: string | number,
  description: string,
): Promise<unknown> {
  const res = await panelLegacyV1.patch(`/doctor/centers/${centerId}/books/${bookId}/description`, { description });
  return res.data;
}

export const VISIT_COMPLETE_DESCRIPTION = 'ویزیت شما انجام شد. امیدوارم سلامت باشید';

export const completeBookVisit = (centerId: string | number, bookId: string | number) =>
  updateBookDescription(centerId, bookId, VISIT_COMPLETE_DESCRIPTION);

export async function getUserCenterServices(userCenterId: string | number): Promise<UserCenterService[]> {
  const res = await panelGateway.get('/v1/luthuli/user-center-services', {
    params: { user_center_id: userCenterId, server_id: 1 },
  });
  if (Array.isArray(res.data)) return res.data as UserCenterService[];
  if (res.data?.data && Array.isArray(res.data.data)) return res.data.data as UserCenterService[];
  return [];
}

export function getOnlineVisitCanBooking(services: UserCenterService[] | null | undefined): number {
  if (!Array.isArray(services)) return 0;
  const online = services.find(row => Number(row?.service_type_id) === ONLINE_VISIT_SERVICE_TYPE_ID);
  return Number(online?.can_booking ?? 0);
}

export async function getOnlineVisitCountAfterDeactivation(userCenterId: string | number): Promise<number> {
  const res = await panelGateway.get('/v1/Onlinevisit-doctor-appointments-after-deactivation-time', {
    params: { user_center_id: userCenterId },
  });
  const data = res.data?.data ?? res.data ?? {};
  return Number(data.count_id ?? data.count ?? 0);
}

export async function toggleCanBooking(userCenterId: string | number, canBooking: number): Promise<number> {
  const res = await panelGateway.patch('/v1/luthuli/canbookingon&off', {
    can_booking: String(canBooking),
    user_center_id: userCenterId,
  });
  refreshMyWidgets();
  const rows = unwrapItems<{ can_booking?: number }>(res.data);
  return Number(rows[0]?.can_booking ?? 0);
}

export async function deleteBooksAfterDeactiveOnlineVisit(userCenterId: string | number): Promise<unknown> {
  const res = await panelGateway.patch('/v1/delete-book-after-deactive-online-visit', {
    can_booking: '0',
    user_center_id: userCenterId,
  });
  return res.data;
}

export type OnlineVisitGuardChat = {
  ticket_id: number;
  book_id?: string | null;
  patient_name?: string | null;
  hours_overdue?: number;
  chat_url?: string;
};

export type OnlineVisitGuardResponse = {
  allowed?: boolean;
  open_count?: number;
  chats?: OnlineVisitGuardChat[];
  future_count?: number;
  can_booking?: number | string;
  verified?: boolean;
};

export async function enableOnlineVisitGuarded(userCenterId: string | number): Promise<OnlineVisitGuardResponse> {
  const res = await panelGateway.post(`/v1/luthuli/online-visit-booking/user-centers/${userCenterId}/enable`);
  return res.data ?? {};
}

export async function disableOnlineVisitGuarded(userCenterId: string | number): Promise<OnlineVisitGuardResponse> {
  const res = await panelGateway.post(`/v1/luthuli/online-visit-booking/user-centers/${userCenterId}/disable`);
  return res.data ?? {};
}

export async function deleteBooksAfterDeactiveOnlineVisitGuarded(userCenterId: string | number): Promise<unknown> {
  const res = await panelGateway.patch('/v1/luthuli/delete-book-after-deactive-online-visit', {
    can_booking: '0',
    user_center_id: userCenterId,
  });
  return res.data;
}

export async function getOnlineVisitGuardStatus(userCenterId: string | number): Promise<boolean> {
  const res = await panelGateway.get(
    `/v1/luthuli/online-visit-booking/user-centers/${encodeURIComponent(String(userCenterId))}/guard`,
  );
  return res.data?.guarded === true;
}

export async function acceptPaymentRulesBookList(userId: number | string): Promise<void> {
  await panelGateway.post('/v1/luthuli/n8n-nelson/webhook/accept-payment-rules', { userid: userId, checkbox: '1' });
}

// ---- patient sheet ---------------------------------------------------------

export async function getPaymentInfo(bookId: string | number): Promise<unknown> {
  const res = await panelGateway.get('/v1/luthuli/n8n-nelson/webhook/get-payment-info', { params: { book_id: bookId } });
  return res.data;
}

export async function getPatientHistory(params: {
  refId: string;
  userCenterId: string | number;
  showOtherPlatform?: string;
}): Promise<unknown> {
  const res = await panelGateway.get('/v1/luthuli/n8n-nelson/webhook/PatientHistory', {
    params: { RefId: params.refId, UserCenterId: params.userCenterId, show_other_platform: params.showOtherPlatform },
  });
  return res.data;
}

export async function getBookComment(params: {
  bookId: string | number;
  centerId: string | number;
  userCenterId: string | number;
  refId: string;
}): Promise<unknown> {
  const res = await panelGateway.get('/v1/luthuli/n8n-nelson/webhook/book-comment', {
    params: {
      book_id: params.bookId,
      center_id: params.centerId,
      user_center_id: params.userCenterId,
      ref_id: params.refId,
    },
  });
  return res.data;
}

export async function saveBookComment(bookId: string | number, comment: string): Promise<unknown> {
  const res = await panelGateway.post('/v1/luthuli/n8n-nelson/webhook/book-comment', { book_id: bookId, comment });
  return res.data;
}

export async function getBookSafeCall(bookId: string | number): Promise<unknown> {
  const res = await panelGateway.post(`/v1/book-safe-call/${bookId}`);
  return res.data;
}

export const buildHamiChatUrl = (bookId: string | number): string => {
  return `${panelUrl('https://apigw.paziresh24.com/v1/luthuli/n8n-nelson/webhook/hami-chat')}?book_id=${encodeURIComponent(String(bookId))}`;
};

export async function getHamiChat(bookId: string | number): Promise<unknown> {
  const res = await fetch(buildHamiChatUrl(bookId), {
    method: 'GET',
    credentials: 'include',
    redirect: 'manual',
    headers: { accept: 'application/json, text/plain, */*' },
  });
  if (res.type === 'opaqueredirect' || res.status === 0) throw new Error('hami-chat opaque redirect');
  if ((res.status >= 200 && res.status < 300) || res.status === 302) {
    const text = await res.text();
    if (!text.trim()) return {};
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  }
  throw new Error(`hami-chat failed: ${res.status}`);
}

export async function getSelectedOnlineVisitChannels(bookId: string | number): Promise<unknown> {
  const res = await panelGateway.get('/v1/luthuli/n8n-nelson/webhook/selectedonlinevisitchannels', {
    params: { bookid: bookId },
  });
  return res.data;
}

export async function cancelBook(bookId: string | number): Promise<{ message?: string; [key: string]: unknown }> {
  const res = await panelLegacyV1.patch('/doctor/book', { id: bookId, status: 'cancel' });
  return res.data ?? {};
}

/** ثبت/ویرایش کدملی روی نوبت موجود */
export async function updateBookingNationalCode(payload: {
  bookId: string | number;
  nationalCode: string;
}): Promise<{ message?: string; [key: string]: unknown }> {
  const res = await panelGateway.patch('/v1/doctors/book', { id: payload.bookId, national_code: payload.nationalCode });
  return res.data ?? {};
}

export async function deleteBookFromPatientInfo(payload: {
  book_id: string | number;
  ref_id: string;
  national_code?: string;
  center_id: string | number;
}): Promise<{ message?: string; [key: string]: unknown }> {
  const res = await panelGateway.patch('/v1/doctors/book', payload);
  return res.data ?? {};
}

export type PatientBlacklistType = 'cell' | 'national_code';

export interface PatientBlacklistPayload {
  type: PatientBlacklistType;
  cell?: string;
  national_code?: string;
  center_id: string | number;
  user_center_id: string | number;
  /** jYYYY/jMM/jDD با ارقام لاتین */
  to: string;
  desc: string;
}

export async function addPatientToBlacklist(
  payload: PatientBlacklistPayload,
): Promise<{ message?: string; [key: string]: unknown }> {
  const res = await panelGateway.post(
    '/v1/n8n-nelson/webhook/blacklist',
    {
      action: 'add',
      type: payload.type,
      ...(payload.type === 'cell' ? { cell: payload.cell } : { national_code: payload.national_code }),
      user_center_id: String(payload.user_center_id),
      center_id: String(payload.center_id),
      to: payload.to,
      desc: payload.desc,
    },
    { headers: { 'Content-Type': 'application/json' } },
  );
  return res.data ?? {};
}

// ---- prescription (legacy insurance flow) ---------------------------------

export async function getBookPrescriptions(params: {
  identifier: string | number;
  created_at_gte: number;
  created_at_lte: number;
}): Promise<unknown[]> {
  const res = await panelGateway.get('/prescription/prescriptions', { params });
  if (Array.isArray(res.data)) return res.data;
  if (res.data?.data && Array.isArray(res.data.data)) return res.data.data;
  return [];
}

export async function createInsurancePrescription(payload: {
  patientCell: string;
  patientNationalCode: string;
  identifier: string | number;
  tags: Array<{ type: string; value: string | number }>;
  baseURL?: null;
}): Promise<{ message?: string; status?: number; [key: string]: unknown }> {
  const res = await panelGateway.post('/prescription/insurance/prescription', payload);
  return { ...(res.data ?? {}), status: res.status };
}

export async function getTaminPrescriptionChallenge(params: {
  centerId: string | number;
  doctorMedicalCode?: string | null;
  redirectBack?: string | null;
}): Promise<{ redirect_url?: string; [key: string]: unknown }> {
  const res = await panelGateway.get('/prescription/prescription-workflow/tamin/challenge', {
    params: {
      center_id: params.centerId,
      doctor_medical_code: params.doctorMedicalCode ?? undefined,
      redirect_back: params.redirectBack ?? undefined,
    },
  });
  return res.data ?? {};
}

export async function checkSalamatOtp(payload: {
  identifier: string | number;
  code: string;
}): Promise<{ status?: number; message?: string; [key: string]: unknown }> {
  const res = await panelGateway.post('/prescription//users-permissions/auth/local/checkOtp', payload);
  return { ...(res.data ?? {}), status: res.status };
}

export async function getInsuranceType(nationalCode: string): Promise<unknown> {
  const res = await panelGateway.post('/v1/luthuli/insurance-inquiries', { national_code: String(nationalCode ?? '') });
  return res.data;
}

const INSURANCE_TYPE_CACHE_TTL_MS = 5 * 60 * 1000;
const insuranceTypeCache = new Map<string, { at: number; data: unknown }>();

export async function getCachedInsuranceType(nationalCode: string): Promise<unknown> {
  const key = String(nationalCode ?? '').trim();
  const hit = insuranceTypeCache.get(key);
  if (hit && Date.now() - hit.at < INSURANCE_TYPE_CACHE_TTL_MS) return hit.data;
  const data = await getInsuranceType(key);
  insuranceTypeCache.set(key, { at: Date.now(), data });
  return data;
}

export const clearInsuranceTypeCache = () => insuranceTypeCache.clear();

// ---- add appointment ------------------------------------------------------

export async function lookupPatientData(nationalCode: string): Promise<Record<string, unknown>> {
  try {
    const res = await panelGateway.post('/v1/luthuli/patient-lookups', { national_code: nationalCode });
    return (res.data ?? {}) as Record<string, unknown>;
  } catch (e) {
    // «یافت نشد» → 404 و کنترل‌رقم غلط → 400 : فرم به مرحلهٔ نوبت می‌رود و نام دستی وارد می‌شود
    const status = (e as { response?: { status?: number } })?.response?.status;
    if (status === 404 || status === 400) return {};
    throw e;
  }
}

export async function getFreeTurns(params: {
  center_id: string | number;
  user_center_id: string | number;
  from: number;
  to: number;
}): Promise<FreeTurn[]> {
  const query = new URLSearchParams({
    user_center_id: String(params.user_center_id),
    from: String(params.from),
    to: String(params.to),
  });
  const res = await panelGateway.get(
    `/v1/luthuli/centers/${encodeURIComponent(String(params.center_id))}/free-turns?${query.toString()}`,
  );
  return parseFreeTurns(res.data);
}

export interface SuspendTurnPayload {
  center_id: string | number;
  user_center_id: string | number;
  from: number;
  to: number;
}

export async function suspendTurn(payload: SuspendTurnPayload): Promise<unknown> {
  const res = await panelGateway.post(
    '/v1/luthuli/v2/suspend',
    { ...payload, type: BOOK_DOCTOR_TYPE },
    { headers: { 'Content-Type': 'application/json', accept: 'application/json, text/plain, */*' } },
  );
  return res.data;
}

export interface BookPatientPayload {
  center_id: string | number;
  user_center_id: string | number;
  fullname: string;
  cell: string;
  national_code: string;
  request_code: string;
}

export async function bookPatient(payload: BookPatientPayload): Promise<{ message?: string; [key: string]: unknown }> {
  const res = await panelGateway.post(
    '/v1/luthuli/panel/book/v2',
    { ...payload, type: BOOK_DOCTOR_TYPE },
    { headers: { 'Content-Type': 'application/json', accept: 'application/json, text/plain, */*' } },
  );
  return res.data ?? {};
}

export interface DoctorBookResult {
  success: boolean;
  message?: string;
}

/** suspend → book pipeline */
export async function doctorBookTurn(
  suspendPayload: SuspendTurnPayload,
  bookPayload: Omit<BookPatientPayload, 'request_code'>,
): Promise<DoctorBookResult> {
  const suspendRes = await suspendTurn(suspendPayload);
  const request_code = extractRequestCode(suspendRes);
  if (!request_code) return { success: false, message: 'request_code_missing' };
  const bookRes = await bookPatient({ ...bookPayload, request_code });
  const message = typeof bookRes.message === 'string' ? bookRes.message : undefined;
  if (!isBookApiSuccess(bookRes)) return { success: false, message };
  return { success: true, message };
}

// ---- centers booking status (luthuli n8n, same contract as nelson doctor-centers-booking-status) -----

const BOOKING_STATUS_CHECK_URL = '/v1/luthuli/n8n-nelson/webhook/v1/booking-status/check';

const PHYSICAL_CLINIC_TYPE_ID = 1;

const readBool = (value: unknown): boolean => value === true || value === 1 || value === '1';

function unwrapCenters(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  const obj = data as Record<string, unknown>;
  if (Array.isArray(obj.centers)) return obj.centers;
  if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
    const inner = obj.data as Record<string, unknown>;
    if (Array.isArray(inner.centers)) return inner.centers;
    if (Array.isArray(inner.data)) return inner.data;
  }
  if (Array.isArray(obj.data)) return obj.data;
  return [];
}

function normalizeBookingStatus(raw: unknown): BookingStatus | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const source = row.booking_status ?? raw;
  if (!source || typeof source !== 'object') return null;
  const item = source as Record<string, unknown>;
  const type8 = item.has_service_type_8 ?? row.has_service_type_8;
  const type8Active = item.is_service_type_8_active ?? row.is_service_type_8_active;
  return {
    has_any_service: readBool(item.has_any_service),
    has_active_service: readBool(item.has_active_service),
    has_workhour: readBool(item.has_workhour),
    disable_booking: readBool(item.disable_booking),
    active_booking: readBool(item.active_booking),
    has_service_type_8: type8 == null ? undefined : readBool(type8),
    is_service_type_8_active: type8Active == null ? undefined : readBool(type8Active),
  };
}

const filterBookingStatusCenters = (centers: BookListCenter[]): BookListCenter[] =>
  centers.filter(center => isBookListOnlineVisitCenter(center) || Number(center.type_id ?? center.center_type ?? 0) === PHYSICAL_CLINIC_TYPE_ID);

export async function fetchDoctorCentersBookingStatus(centers: BookListCenter[]): Promise<CenterWithBookingStatus[]> {
  const eligible = filterBookingStatusCenters(centers);
  if (eligible.length === 0) return [];
  const payloadCenters = eligible.map(center => ({
    id: center.id,
    type_id: resolveOnlineVisitTypeId(center) || center.type_id || center.center_type,
    user_center_id: center.user_center_id ?? center.external_id,
    status: center.status,
    server_id: (center as BookListCenter & { server_id?: number }).server_id,
    name: center.name,
  }));
  const res = await panelGateway.post(
    BOOKING_STATUS_CHECK_URL,
    { centers: payloadCenters },
    { headers: { 'Content-Type': 'application/json', accept: 'application/json, text/plain, */*' } },
  );

  const statusByKey = new Map<string, BookingStatus>();
  for (const item of unwrapCenters(res.data)) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const status = normalizeBookingStatus(row);
    if (!status) continue;
    [row.id, row.center_id, row.user_center_id, row.userCenterId]
      .filter(v => v != null && String(v) !== '')
      .forEach(key => statusByKey.set(String(key), status));
  }
  return eligible.flatMap(center => {
    const keys = [String(center.id)];
    const uc = center.user_center_id ?? center.external_id;
    if (uc != null && String(uc) !== '') keys.push(String(uc));
    const booking_status = keys.map(key => statusByKey.get(key)).find(Boolean);
    return booking_status
      ? [{ ...center, server_id: Number((center as BookListCenter & { server_id?: number }).server_id ?? 1), booking_status }]
      : [];
  });
}
