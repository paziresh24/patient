import { getImageUrl } from '@/common/utils/getImageUrl';

/**
 * Placeholder for a centre (hospital / clinic / lab) without a photo.
 * A centre must never fall back to the doctor placeholders (search-men / search-women):
 * see doctorProfileImageUrl.ts, which is for doctors only.
 */
export const NO_CENTER_PROFILE_IMAGE = 'https://cdn.paziresh24.com/getImage/p24/search-hospitalclinic/noimage.png';

const isPlaceholder = (src: string) => /noimage/i.test(src);

/** Image shown in the centre header. Empty / any `noimage` URL → the hospital placeholder. */
export function displayedCenterProfileImageUrl(src: string | undefined | null, loadFailed = false): string {
  const trimmed = typeof src === 'string' ? src.trim() : '';
  if (loadFailed || !trimmed || isPlaceholder(trimmed)) return NO_CENTER_PROFILE_IMAGE;
  return trimmed;
}

/** Full URL for the centre header, Open Graph and JSON-LD (CDN prefix for relative API paths). */
export function resolveCenterProfileImageUrl(imagePath: string | undefined | null, cdnBaseUrl = ''): string {
  const url = getImageUrl(imagePath ?? undefined, cdnBaseUrl);
  return displayedCenterProfileImageUrl(url);
}
