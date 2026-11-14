import { drProfileClient } from '../../client';
import { joinProfileNameParts } from '@/modules/profile/utils/resolveProfileDisplayName';

/**
 * The name on a doctor's public profile («بیتا قنبری»), for doctors whose user account has no name of its own.
 * Empty when the profile has none or cannot be read.
 */
export const getDoctorProfileName = async (slug: string): Promise<string> => {
  try {
    const { data } = await drProfileClient.get(`/api/full-profile/${encodeURIComponent(slug)}/`, { timeout: 8000 });
    const profile = data?.data ?? {};
    const shown = typeof profile.display_name === 'string' ? profile.display_name.trim() : '';
    return shown || joinProfileNameParts({ name: profile.name, family: profile.family });
  } catch {
    return '';
  }
};
