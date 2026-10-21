import axios from 'axios';

/**
 * Online-visit messenger channels (port of Nelson's online-visit-channels page). Nelson calls these with a bare
 * client (cookies only, no Bearer/app headers); same here.
 */
const API = 'https://apigw.paziresh24.com';
const apiGatewayClient = {
  get: <T>(path: string) => axios.get<T>(`${API}${path}`, { withCredentials: true, headers: { accept: 'application/json, text/plain, */*' } }),
  put: (path: string, body: unknown) => axios.put(`${API}${path}`, body, { withCredentials: true, headers: { accept: 'application/json, text/plain, */*' } }),
};

export type DoctorInfo = {
  doctor_id: string;
  name?: string;
  family?: string;
  username?: string;
  user_id?: string;
  id?: string | number;
};

export type PlatformData = Record<string, string | undefined>;

export type DoctorPlatform = { platform_id: number; data: PlatformData | null; is_active: boolean };

export type PlatformCatalog = { Id: number; key_name: string; display_name: string; logo_url: string };

export type ChannelUpdate = { platform_id: number; data: PlatformData | null; is_active: boolean };

const getOrThrow = async <T>(url: string, message: string): Promise<T> => {
  try {
    const { data } = await apiGatewayClient.get<T>(url);
    return data;
  } catch {
    throw new Error(message);
  }
};

export const fetchDoctorInfo = () =>
  getOrThrow<DoctorInfo[]>('/v1/n8n-nelson/webhook/doctor_info', 'خطا در دریافت اطلاعات پزشک');

export const fetchDoctorPlatforms = (doctorId: string) =>
  getOrThrow<{ list: DoctorPlatform[] }>(
    `/v1/doctors/${encodeURIComponent(doctorId)}/platforms`,
    'خطا در دریافت پلتفرم‌های پزشک',
  );

export const fetchPlatformCatalog = () =>
  getOrThrow<{ list: PlatformCatalog[] }>('/doctors/v1/platforms/catalog', 'خطا در دریافت کاتالوگ پلتفرم‌ها');

export const updateMessengerChannels = async (doctorId: string, channels: ChannelUpdate[]) => {
  try {
    await apiGatewayClient.put(
      `/v1/n8n-nelson/webhook/922495a6-a5b1-4e06-ba73-90ffb7ed9756/v1/doctors/${encodeURIComponent(
        doctorId,
      )}/messenger-channels`,
      { channels },
    );
  } catch {
    throw new Error('خطا در ذخیره کانال‌ها');
  }
};
