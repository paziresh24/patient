import { apiGatewayClient } from '@/common/apis/client';

/** Online-visit messenger channels (port of Nelson OnlineVisitChannelsPage APIs). */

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
