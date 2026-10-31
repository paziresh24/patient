import { areaCanonicalUrl, AreaInfo, cleanListingPath } from './areaPages';

type Args = { asPath: string; area?: AreaInfo; apiCanonical?: string | null };

const ORIGIN = 'https://www.paziresh24.com';
/** `/s/<city>/exp-<specialty>/` — a single-specialty listing (city may be `ir`). */
const EXP_LISTING_PATH = /^\/s\/[a-z0-9-]+\/exp-[a-z0-9-]+\/$/;

/**
 * The canonical of a `/s/*` listing; undefined ⇒ the Seo component's fallback (the clean path, no query).
 *
 * The search API only sends `seo.canonical_link` where someone typed one into the CMS (Strapi
 * `search_landings_customize`) — today the all-Iran group consult landings, e.g. `/s/ir/dermatology/?turn_type=consult`.
 * Specialty (`exp-`) consult pages get null, so the fallback pointed them at the in-person page and no online-visit
 * specialty page could rank (owner decision 2026-10-31): they are their own canonical, with `turn_type=consult` and
 * nothing else, exactly like the group consult pages.
 */
export const listingCanonicalUrl = ({ asPath, area, apiCanonical }: Args): string | undefined => {
  if (area) return areaCanonicalUrl(asPath);
  if (apiCanonical) return apiCanonical;

  const path = cleanListingPath(asPath);
  const turnType = new URLSearchParams(asPath.split('#')[0].split('?')[1] ?? '').get('turn_type');
  if (turnType === 'consult' && EXP_LISTING_PATH.test(path)) return `${ORIGIN}${path}?turn_type=consult`;

  return undefined;
};
