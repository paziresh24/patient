import { panelDrProfile, panelGateway, panelLegacyV1 } from './client';

const JSON_ACCEPT = { accept: 'application/json, text/plain, */*' };

export const BOOKING_SETTING_KEYS = {
  bookingDateRange: 'booking:booking_date_range',
  delayToDeleteRefund: 'booking:delay_to_delete_book_refund',
  activateOnlinePayment: 'booking:activate_online_payment',
} as const;

export interface NelsonSettingRecord {
  key?: string;
  value?: string;
  message?: string;
}

export interface BookingSettingsSaveResult {
  success: boolean;
  message?: string;
}

/** ids of the selected center for PATCH /v1/nelson/setting/update */
export interface BookingSettingsUpdateContext {
  userId: number;
  centerId: string | number;
  userCenterId: string | number;
}

const isRecord = (value: unknown): value is Record<string, unknown> => value != null && typeof value === 'object' && !Array.isArray(value);

/** Same call nelson's getCenters makes (drprofile, uncached by `t`). */
export const fetchBookingCenters = async (userId: number | string): Promise<unknown> => {
  const response = await panelDrProfile.get(`/api/users/${userId}/centers`, { withCredentials: false, params: { t: Date.now() } });
  return response.data;
};

export const fetchNelsonSetting = async (key: string, userId: number, centerId: string | number): Promise<NelsonSettingRecord[]> => {
  const response = await panelGateway.get('/nelson/v1/setting', {
    params: { key, userid: userId, centerid: centerId },
    headers: JSON_ACCEPT,
  });
  const data = response.data;
  if (Array.isArray(data)) return data as NelsonSettingRecord[];
  if (isRecord(data) && Array.isArray(data.data)) return data.data as NelsonSettingRecord[];
  if (isRecord(data) && data.message != null) return [{ message: String(data.message) }];
  return [];
};

const centerParams = (context: BookingSettingsUpdateContext) => ({
  userid: context.userId,
  centerid: context.centerId,
  user_center_id: context.userCenterId,
});

const toSaveResult = (data: unknown): BookingSettingsSaveResult => ({
  success: Boolean(isRecord(data) && data.success === true),
  message: isRecord(data) && data.message != null ? String(data.message) : undefined,
});

export const updateBookingDateRange = async (from: string, to: string, context: BookingSettingsUpdateContext) => {
  const response = await panelGateway.patch('/v1/nelson/setting/update', null, {
    params: { key: BOOKING_SETTING_KEYS.bookingDateRange, from, to, pattern_base: 1, ...centerParams(context) },
    headers: JSON_ACCEPT,
  });
  return toSaveResult(response.data);
};

export const updateRefundDelay = async (value: string, context: BookingSettingsUpdateContext) => {
  const response = await panelGateway.patch('/v1/nelson/setting/update', null, {
    params: { key: BOOKING_SETTING_KEYS.delayToDeleteRefund, value, pattern_base: 1, ...centerParams(context) },
    headers: JSON_ACCEPT,
  });
  return toSaveResult(response.data);
};

export const loadBookingSettingsBundle = async (userId: number, centerId: string | number) => {
  const [bookingDateRange, refundDelay, onlinePayment] = await Promise.all([
    fetchNelsonSetting(BOOKING_SETTING_KEYS.bookingDateRange, userId, centerId),
    fetchNelsonSetting(BOOKING_SETTING_KEYS.delayToDeleteRefund, userId, centerId),
    fetchNelsonSetting(BOOKING_SETTING_KEYS.activateOnlinePayment, userId, centerId),
  ]);
  return { bookingDateRange, refundDelay, onlinePayment };
};

/** Doctor slug from GET /V1/doctor/profile (used when the user store has none). */
export const fetchDoctorSlug = async (): Promise<string> => {
  const response = await panelLegacyV1.get('/doctor/profile', { headers: JSON_ACCEPT });
  const raw = response.data;
  let d: any = isRecord(raw) && isRecord(raw.data) ? raw.data : raw;
  if (isRecord(d) && isRecord(d.profile)) d = { ...d, ...d.profile };
  if (isRecord(d) && isRecord(d.doctor)) d = { ...d, ...d.doctor };
  const slug = [d?.slug, d?.username_slug, d?.profile_slug].find(v => typeof v === 'string' && v.trim());
  return slug ? String(slug).trim() : '';
};
