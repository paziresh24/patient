import { areaOf } from '@/common/apis/services/search/areaOf';
import { createBoundedCache } from './boundedCache';

/**
 * DR-43 internal linking: the doctor's profile links to the listing page of the neighbourhood her office is in
 * («پزشکان زنان، زایمان و نازایی سعادت‌آباد»), in the server HTML, so Google can reach /s/<city>/<specialty>/<area>/
 * from pages it already crawls.
 *
 * - The neighbourhood is decided by search-service (`area-of`) from the doctor's OWN listing membership (her search
 *   area_ids — the same source as the listing page), so the link never leads to a page she is not on; the office pin
 *   only breaks a tie. ONLY indexable pages (enough doctors) are named. No doctor id, thin, unknown or disabled → no link.
 * - Specialties: the doctor's group expertises (the listing pages' own level), the first 3 asked, at most 2 links.
 * - Cost: per-pod cache per (doctor, specialty) — 10 min, 2 min for none/failure — hard 400 ms wait, silent skip.
 * - A definite «no page» (200 `{ area: null }`, e.g. AREA_PAGES_ENABLED off or the area fell under 3 doctors, or 404) drops
 *   the link at the next refresh; only a failure (network, timeout, 5xx, or `{ area: null, retry: true }` = search-service
 *   could not look the doctor up right now) keeps the last good link for the stale window.
 */

const IGNORED_CENTER_ID = '5532'; // online-visit pseudo centre (city = ir)
const MAX_GROUPS_ASKED = 3;
const MAX_LINKS = 2;
export const DOCTOR_AREA_TIMEOUT_MS = 400;

export type DoctorAreaLink = { label: string; url: string };
type Target = { doctor: string; city: string; lat: number; lon: number; groups: { slug: string; name: string }[] };
type Fetcher = (params: { city: string; gexp: string; doctor: string; lat: number; lon: number; timeout?: number }) => Promise<any>;

const SLUG = /^[a-z0-9-]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cache = createBoundedCache<DoctorAreaLink | null>({
  ttlMs: 10 * 60 * 1000,
  failTtlMs: 2 * 60 * 1000,
  staleMs: 24 * 60 * 60 * 1000,
  emptyIsAnswer: true,
});

/**
 * search-service's own 404 (`{"message":"not found"}`, area pages switched off) is an answer, not a failure. Any other
 * error — a gateway 404 with another body, 5xx, timeout, network — stays a failure and keeps the stale link.
 */
const askArea = async (fetcher: Fetcher, params: Parameters<Fetcher>[0]) => {
  let data: any;
  try {
    data = await fetcher(params);
  } catch (error: any) {
    if (error?.response?.status === 404 && error.response.data?.message === 'not found') return { area: null };
    throw error;
  }
  // «unknown, try later» (engine failure / lookup budget on search-service): a failure, not a «no page»
  if (data?.retry === true) throw new Error('area-of: retry');
  return data;
};

export const __clearDoctorAreaCache = () => cache.clear();

export const pickAreaTargets = (props: any): Target | null => {
  const doctor = typeof props?.information?.id === 'string' ? props.information.id.toLowerCase() : '';
  if (!UUID.test(doctor)) return null;
  const center = (props?.centers ?? []).find(
    (c: any) => c?.city_en_slug && c.city_en_slug !== 'ir' && String(c?.id) !== IGNORED_CENTER_ID,
  );
  const lat = center?.location?.lat;
  const lon = center?.location?.lon;
  if (!center || typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (!SLUG.test(center.city_en_slug)) return null;
  const groups = ((props?.expertises?.group_expertises ?? []) as any[])
    .filter(g => typeof g?.en_slug === 'string' && SLUG.test(g.en_slug) && typeof g?.name === 'string' && g.name.trim())
    .slice(0, MAX_GROUPS_ASKED)
    .map(g => ({ slug: g.en_slug as string, name: String(g.name).trim() }));
  return groups.length ? { doctor, city: center.city_en_slug, lat, lon, groups } : null;
};

/** Accepts only the page that was asked for: `/s/<city>/<specialty>/<area>/`, nothing else. */
const toLink = (data: any, city: string, group: { slug: string; name: string }): DoctorAreaLink | null => {
  const area = data?.area;
  const slug = area?.slug;
  const name = typeof area?.name_fa === 'string' ? area.name_fa.trim() : '';
  if (typeof slug !== 'string' || !SLUG.test(slug) || !name) return null;
  if (area.href !== `/s/${city}/${group.slug}/${slug}/`) return null;
  return { label: `پزشکان ${group.name} ${name}`, url: area.href };
};

export const getDoctorAreaLinks = async (
  props: any,
  { fetcher = areaOf as Fetcher, timeoutMs = DOCTOR_AREA_TIMEOUT_MS }: { fetcher?: Fetcher; timeoutMs?: number } = {},
): Promise<DoctorAreaLink[]> => {
  try {
    const target = pickAreaTargets(props);
    if (!target) return [];
    const { doctor, city, lat, lon } = target;
    const found = await Promise.all(
      target.groups.map(group =>
        cache
          .get(
            `${doctor}|${city}|${group.slug}|${lat.toFixed(4)}|${lon.toFixed(4)}`,
            async () => toLink(await askArea(fetcher, { city, gexp: group.slug, doctor, lat, lon, timeout: 3000 }), city, group),
            timeoutMs,
          )
          .catch(() => null),
      ),
    );
    const seen = new Set<string>();
    const links: DoctorAreaLink[] = [];
    for (const link of found) {
      if (!link || seen.has(link.url) || links.length >= MAX_LINKS) continue;
      seen.add(link.url);
      links.push(link);
    }
    return links;
  } catch {
    return [];
  }
};
