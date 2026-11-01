import { useQuery } from '@tanstack/react-query';
import { panelGateway, panelLegacyV1 } from './client';

export interface WorkhourItem {
  day?: number;
  day_of_week?: number;
  from?: string;
  to?: string;
  from_time?: string;
  to_time?: string;
  start?: string;
  end?: string;
  from_date?: string;
  to_date?: string;
  fromDate?: string;
  toDate?: string;
  /** شناسه رکورد ساعت کاری — برای delete در webhook n8n */
  workhour_id?: string | number;
  workhourId?: string | number;
  id?: string | number;
  [key: string]: unknown;
}

export interface DrService {
  user_center_id?: string | number;
  service_id: string | number;
  can_booking?: number;
  duration?: string;
  free_price?: number;
  alias_title: string;
  service_type_id?: number;
}

export interface WorkhoursResponse {
  duration: number;
  workhours: WorkhourItem[];
}

export interface WorkhourSlotPayload {
  day: number;
  from: string;
  to: string;
}

export interface SaveWorkhoursPayload {
  center_id: string;
  cost: number;
  duration: number | string;
  workHours: WorkhourSlotPayload[];
}

export interface SaveWorkhoursResponse {
  status?: string;
  message?: string;
  data?: { status?: string };
  [key: string]: unknown;
}

export interface BookingConflict {
  'count of book': string;
  date: string;
  from: string;
  to: string;
  user_center_id: string;
}

export interface WorkhourWebhookAddPayload {
  action: 'add';
  center_id: string;
  user_center_id: string;
  service_id: string;
  day: string;
  from: string;
  to: string;
  from_date: string;
  to_date: string;
  desk_workhour: string;
}

export interface WorkhourWebhookDeletePayload {
  action: 'delete';
  center_id: string;
  workhour_id: string;
}

const JSON_ACCEPT = { accept: 'application/json, text/plain, */*' };

// مدت‌های نمونه ویزیت (مضرب ۵ دقیقه)
let sampleDurationsCache: number[] | null = null;
let sampleDurationsInflight: Promise<number[]> | null = null;

export const getSampleDurations = async (): Promise<number[]> => {
  if (sampleDurationsCache) return sampleDurationsCache;
  if (sampleDurationsInflight) return sampleDurationsInflight;

  sampleDurationsInflight = (async () => {
    const { data } = await panelGateway.get('/v1/luthuli/sample-duration', { headers: JSON_ACCEPT });
    const raw: unknown[] = Array.isArray(data) ? data : data?.data && Array.isArray(data.data) ? data.data : [];
    const filtered = raw
      .map(n => Number(n))
      .filter(n => Number.isFinite(n) && n > 0)
      .map(n => Math.round(n / 5) * 5)
      .filter(n => n >= 5 && n <= 120);
    const result = Array.from(new Set(filtered)).sort((a, b) => a - b);
    sampleDurationsCache = result;
    return result;
  })();

  try {
    return await sampleDurationsInflight;
  } finally {
    sampleDurationsInflight = null;
  }
};

export const getWorkhours = async (centerId: number | string): Promise<WorkhoursResponse> => {
  const { data } = await panelLegacyV1.get('/doctor/center/workhours', {
    params: { center_id: centerId },
    headers: JSON_ACCEPT,
  });
  let workhours: WorkhourItem[] = [];
  let duration = 10;
  if (Array.isArray(data)) {
    workhours = data;
  } else if (data?.data?.workhours && Array.isArray(data.data.workhours)) {
    workhours = data.data.workhours;
    if (typeof data.data.duration === 'number') duration = data.data.duration;
  } else if (data?.data && Array.isArray(data.data)) {
    workhours = data.data;
  } else if (data?.workhours && Array.isArray(data.workhours)) {
    workhours = data.workhours;
  }
  if (typeof data?.duration === 'number') duration = data.duration;
  return { duration, workhours };
};

export const saveWorkhours = async (payload: SaveWorkhoursPayload): Promise<SaveWorkhoursResponse> => {
  const { data } = await panelLegacyV1.post('/doctor/center/workhours', payload, {
    headers: { 'Content-Type': 'application/json', ...JSON_ACCEPT },
  });
  if (data != null && typeof data === 'object') return data as SaveWorkhoursResponse;
  return {};
};

export const compareWorkhours = async (
  centerId: string,
  oldWorkhours: WorkhourItem[],
  newWorkhours: WorkhourSlotPayload[],
): Promise<BookingConflict | null> => {
  const response = await panelGateway.post(
    '/v1/n8n-nelson/webhook/CompareWorkhoure',
    { CenterId: centerId, OldWorkHoure: oldWorkhours, NewWorkHours: newWorkhours },
    { headers: { 'Content-Type': 'application/json', ...JSON_ACCEPT } },
  );
  let data = response.data;
  if (data && typeof data === 'object' && data.data != null) data = data.data;
  if (Array.isArray(data) && data.length > 0) data = data[0];
  if (data && typeof data === 'object' && data['count of book'] != null && parseInt(String(data['count of book']), 10) > 0) {
    return data as BookingConflict;
  }
  return null;
};

export const deleteBookOutOfWorkhour = async (
  centerId: string,
  checking: BookingConflict,
  missingWorkhours: WorkhourItem[],
): Promise<void> => {
  await panelGateway.post(
    '/v1/n8n-nelson/webhook/DeleteBookOutOfWorkHoure',
    { center_id: centerId, checking, missingWorkhours },
    { headers: { 'Content-Type': 'application/json', ...JSON_ACCEPT } },
  );
};

export const getDrServices = async (
  centerId: string | number,
  userCenterId: string | number,
  serviceTypeId: number,
): Promise<DrService[] | { message: string }> => {
  const { data } = await panelGateway.get('/v1/luthuli/n8n-nelson/webhook/get-dr-service', {
    params: { center_id: centerId, user_center_id: userCenterId, service_type_id: serviceTypeId },
    headers: JSON_ACCEPT,
  });
  if (data && typeof data === 'object' && !Array.isArray(data) && data.message === 'no-service') {
    return { message: 'no-service' };
  }
  if (Array.isArray(data)) return data as DrService[];
  if (data?.data && Array.isArray(data.data)) return data.data as DrService[];
  if (data?.data && typeof data.data === 'object' && data.data.message === 'no-service') {
    return { message: 'no-service' };
  }
  return [];
};

export const deleteWorkhourDateException = async (payload: WorkhourWebhookDeletePayload): Promise<void> => {
  await panelGateway.post('/v1/n8n-nelson/webhook/workhour', payload, {
    headers: { 'Content-Type': 'application/json', accept: 'application/json' },
  });
};

export const addWorkhourDateExceptions = async (payloads: WorkhourWebhookAddPayload[]): Promise<void> => {
  for (const payload of payloads) {
    await panelGateway.post('/v1/n8n-nelson/webhook/workhour', payload, {
      headers: { 'Content-Type': 'application/json', accept: 'application/json' },
    });
  }
};

export const workhoursKey = (centerId: string | number) => ['doctorPanel', 'workhours', String(centerId)];

export const useWorkhoursQuery = (centerId: string | number | undefined) =>
  useQuery(workhoursKey(centerId ?? ''), () => getWorkhours(centerId as string | number), {
    enabled: centerId != null,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });

export const useSampleDurationsQuery = () =>
  useQuery(['doctorPanel', 'sampleDurations'], getSampleDurations, { staleTime: Infinity, retry: 1, refetchOnWindowFocus: false });

/** خدمت‌های مطب حضوری (برای ثبت ساعت خاص) */
export const useOfficeServicesQuery = (centerId: string | number | undefined, userCenterId: string | number | undefined, enabled: boolean) =>
  useQuery(
    ['doctorPanel', 'officeServices', String(centerId), String(userCenterId)],
    async () => {
      const res = await getDrServices(centerId as string | number, (userCenterId ?? centerId) as string | number, 1);
      return Array.isArray(res) ? res.filter(s => s.service_id != null && String(s.service_id).trim() !== '') : [];
    },
    { enabled: enabled && centerId != null, staleTime: 5 * 60 * 1000, refetchOnWindowFocus: false },
  );
