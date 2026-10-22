import { apiGatewayClient } from '@/common/apis/client';
import { useQuery } from '@tanstack/react-query';

/** Public profile link; the QR/short-link always point here (same as Nelson's profilePublicLink). */
export const profilePublicLink = (slug: string) => `https://www.paziresh24.com/dr/${slug.trim()}`;

/** Short link for the profile (n8n webhook); any failure falls back to the full public link. */
export const getProfileShortLink = async (slug: string): Promise<string> => {
  const fallback = profilePublicLink(slug);
  try {
    const { data } = await apiGatewayClient.get('/v1/luthuli/n8n-nelson/webhook/profile-short-link', {
      params: { link: fallback },
    });
    const link = String(data?.link ?? data?.data?.link ?? '').trim();
    return link || fallback;
  } catch {
    return fallback;
  }
};

export const useProfileShortLink = (slug?: string) =>
  useQuery(['doctorHome', 'profileShortLink', slug], () => getProfileShortLink(slug!), {
    enabled: !!slug,
    staleTime: Infinity,
    cacheTime: Infinity,
    retry: false,
  });

const ONLINE_VISIT_SERVICE_TYPE_ID = 8;

type UserCenterServiceRow = {
  id?: string | number;
  service_type_id?: string | number;
  can_booking?: string | number;
  active_booking?: boolean;
};

export type OnlineVisitBookingInfo = {
  /** Direct online-visit booking page: /factor/v2/{slug}/{service id}/ */
  url: string | null;
  /** Online visit is on for this doctor (decides whether the «ویزیت آنلاین» poster exists). */
  active: boolean;
};

/** Luthuli's general route (the bare /v1/user-center-services is route-disabled on one gateway). */
export const getOnlineVisitBookingInfo = async (slug: string, userCenterId: string): Promise<OnlineVisitBookingInfo> => {
  const { data } = await apiGatewayClient.get('/v1/luthuli/user-center-services', {
    params: { user_center_id: userCenterId, server_id: 1 },
  });
  const rows: UserCenterServiceRow[] = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
  const service = rows.find(row => Number(row?.service_type_id) === ONLINE_VISIT_SERVICE_TYPE_ID);
  if (!service) return { url: null, active: false };
  const active = service.active_booking !== false && Number(service.can_booking ?? 1) === 1;
  const url =
    service.id != null ? `https://www.paziresh24.com/factor/v2/${encodeURIComponent(slug)}/${service.id}/` : null;
  return { url, active };
};

export const useOnlineVisitBookingInfo = (slug?: string, userCenterId?: string) =>
  useQuery(
    ['doctorHome', 'onlineVisitBookingInfo', slug, userCenterId],
    () => getOnlineVisitBookingInfo(slug!, userCenterId!),
    { enabled: !!slug && !!userCenterId, staleTime: 60 * 1000, retry: 1 },
  );
