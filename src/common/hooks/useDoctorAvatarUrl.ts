import { useQuery } from '@tanstack/react-query';
import getConfig from 'next/config';
import { DoctorSlugValidationResponse, validateDoctorSlug } from '@/common/apis/services/doctor/validateDoctorSlug';
import { pickDoctorAvatarUrl } from '@/common/utils/pickDoctorAvatarUrl';

const { publicRuntimeConfig } = getConfig() ?? {};

/**
 * The doctor's photo for a slug, always from the same source the search card and the profile use
 * (`pic.paziresh24.com/api/image/<user_id>`). `userId` skips the lookup when the caller already has it;
 * `image` is only a fallback (see pickDoctorAvatarUrl). `isPending` = nothing safe to show yet.
 */
export const useDoctorAvatarUrl = (
  slug: string | undefined,
  { enabled = true, userId, image }: { enabled?: boolean; userId?: string | number | null; image?: string | null } = {},
) => {
  const hasUserId = userId !== undefined && userId !== null && `${userId}` !== '';
  const lookup = useQuery(['doctorSlugForFactorImage', slug], () => validateDoctorSlug(slug!), {
    enabled: enabled && !!slug && !hasUserId,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 5 * 60 * 1000,
    retry: 2,
  });
  const lookedUpUserId = (lookup.data as DoctorSlugValidationResponse | undefined)?.user_id;
  const lookupPending = lookup.isInitialLoading;
  const avatar = pickDoctorAvatarUrl({
    userId: hasUserId ? userId : lookedUpUserId,
    image,
    userIdSettled: !lookupPending,
    cdnBaseUrl: publicRuntimeConfig?.CDN_BASE_URL,
  });
  return { avatar, isPending: !avatar && lookupPending };
};
