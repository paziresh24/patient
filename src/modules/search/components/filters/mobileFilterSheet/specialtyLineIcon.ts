import { getSpecialtyIcon } from '@/modules/search/functions/specialtyIcon';

/**
 * Outline icon of a specialty for the top chip: a single outline set (see /public/images/specialty-line/LICENSE.txt), one SVG file per specialty in
 * /public/images/specialty-line. It is drawn as a CSS mask (see <FilterIcon/>), so it takes the chip's text colour and only the
 * file of the chosen specialty is ever downloaded. The specialty list itself keeps the curated pictures.
 * Same slugs as the curated pictures, so the two never disagree about which specialties exist.
 */
export const getSpecialtyLineIcon = (url?: string): string | undefined => {
  const picture = getSpecialtyIcon(url);
  return picture ? picture.replace('/specialties/', '/images/specialty-line/').replace(/\.webp$/, '.svg') : undefined;
};
