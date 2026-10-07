import { CENTERS } from '@/common/types/centers';

/** Only this doctor — clinic freeturn-error sheet support contact. */
export const MMDP24_CLINIC_SUPPORT_SLUG = 'دکتر-عبدالمجید-طاهری-0';
export const MMDP24_BALE_URL = 'https://ble.ir/MMDP24';

export function normalizeBookingSlug(slug: string | undefined | null): string {
  const raw = slug ?? '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** True only for دکتر-عبدالمجید-طاهری-0 on a non-consult (clinic) center. */
export function shouldShowMmdpClinicSupport(
  slug: string | undefined | null,
  centerId: string | number | undefined | null,
): boolean {
  if (centerId == null || centerId === '') return false;
  if (String(centerId) === CENTERS.CONSULT) return false;
  return normalizeBookingSlug(slug) === MMDP24_CLINIC_SUPPORT_SLUG;
}
