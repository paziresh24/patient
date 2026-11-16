import { getImageUrl } from '@/common/utils/getImageUrl';
import { isPicUserImageUrl, picUserImageUrl } from '@/common/utils/picUserImageUrl';

/**
 * Which photo a doctor card shows on the factor / pending-payment / my-turn surfaces.
 *
 * Search and the profile show `pic.paziresh24.com/api/image/<user_id>` (the live photo). The profile API's
 * `/doctors/:slug/image` still answers with the LEGACY `/getImage/p24/...` file while its `saman-membership`
 * flag is off, and that is an old photo. So the legacy path must never win over the user_id photo, or the
 * card flips between two different pictures depending on what happens to be cached (back from search/profile
 * = legacy, after a reload = user_id).
 *
 *  1. user_id known                  → pic.paziresh24.com/api/image/<user_id>?p=thumb
 *  2. cached image is already a pic  → that URL (e.g. seeded from the search card) until the user_id arrives
 *  3. user_id lookup finished empty  → the API image (legacy), as the last resort
 *  4. otherwise                      → undefined (the caller shows its skeleton / initials, not a wrong photo)
 */
export const pickDoctorAvatarUrl = ({
  userId,
  image,
  userIdSettled,
  cdnBaseUrl = '',
}: {
  userId?: string | number | null;
  image?: string | null;
  userIdSettled: boolean;
  cdnBaseUrl?: string;
}): string | undefined => {
  if (userId !== undefined && userId !== null && `${userId}` !== '') return picUserImageUrl(userId);
  const cached = typeof image === 'string' ? image.trim() : '';
  if (cached && isPicUserImageUrl(cached)) return cached;
  if (userIdSettled && cached) return getImageUrl(cached, cdnBaseUrl) || undefined;
  return undefined;
};
