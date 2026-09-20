import { search as searchApi } from '@/common/apis/services/search/search';
import { createBoundedCache } from './boundedCache';

/**
 * All doctors of a centre as crawlable links, taken from the SAME search query the visible doctor list
 * uses (center + result_type, partner university) — so hidden, inactive and test accounts are filtered
 * exactly as in that list, and URLs are the canonical /dr/ URLs (slugProfile's `doctors` includes
 * old slugs that 301 and doctors the list hides).
 *
 * Cost: per-pod cache per centre — 30 min for results, 2 min for failures/empty — hard 400 ms wait,
 * silent skip; a timed-out load keeps running and fills the cache for the next request.
 */

export const CENTER_DOCTOR_LINKS_TIMEOUT_MS = 400;
const PAGE_LIMIT = 50; // seapi caps limit at 50
const MAX_PAGES = 6; // ≤300 doctors

export type CenterDoctorLink = { name: string; url: string; expertise?: string };
type Fetcher = (params: { route: string; query?: any; timeout?: number }) => Promise<any>;

const cache = createBoundedCache<CenterDoctorLink[]>({
  ttlMs: 30 * 60 * 1000,
  failTtlMs: 2 * 60 * 1000,
  staleMs: 24 * 60 * 60 * 1000, // keep serving the last good list while refreshing
});
export const __clearCenterDoctorLinksCache = () => cache.clear();

const safeDecode = (value: string) => {
  try {
    return decodeURI(value);
  } catch {
    return value;
  }
};

/**
 * Hospitals book services and clinics as "doctor" records: SEAPI marks them type=doctor /
 * record_type=doctor with a /dr/ URL (Razi 544, 2026-09-19: «لیزر موهای زائد…», «درمانگاه پوست…»,
 * «نوبت دهی اتاق عمل…»), so no field separates them. The title is the only signal: a service word in the
 * name itself (parenthetical notes such as «فاطمه نصیری(اتاق عمل)» are ignored — those are doctors).
 */
// Whole words only (Persian has no \b): «واحد» must not match the surname «واحدی».
const SERVICE_TITLE_PATTERN =
  /(?:^|[\s،,.\-])(?:درمانگاه|کلینیک|لیزر|موهای\s*زائد|نوبت|اتاق\s*عمل|واحد|تزریق|ویزیت|کرایو|الکترولیز|جوانسازی|بوتاکس|واریس|تومور|کارآموزی|کارورزی)(?![\u0600-\u06FF])/;

export const isServiceListing = (title: string): boolean => {
  const name = String(title ?? '')
    .replace(/\([^)]*\)?/g, ' ')
    .trim();
  return !name || SERVICE_TITLE_PATTERN.test(name);
};

// «دکتر فاطمه صابری(اتاق عمل)» → «فاطمه صابری»: no «دکتر» (not every row is a physician, and the
// wall of repeated prefixes read as spam); the bracket names the service booked, not the person.
const cleanDisplayName = (title: string) =>
  title
    .replace(/\([^)]*\)?/g, ' ')
    .replace(/^\s*دکتر\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Key for "same person": Arabic/Persian letter variants, آ/ا, ZWNJ and spaces unified. */
export const normalizePersonName = (title: string) =>
  cleanDisplayName(title)
    .replace(/ي/g, 'ی')
    .replace(/ى/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[آأإ]/g, 'ا')
    .replace(/[\u200c\u200e\u200f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const mapCenterDoctorLinks = (pages: any[]): CenterDoctorLink[] => {
  const seen = new Set<string>();
  // One entry per person: a doctor booked for two services has two /dr/ records; keep the first.
  const seenNames = new Set<string>();
  const out: CenterDoctorLink[] = [];
  for (const page of pages) {
    for (const item of page?.search?.result ?? []) {
      if (item?.type && item.type !== 'doctor') continue;
      if (typeof item?.url !== 'string' || !item.url.startsWith('/dr/')) continue;
      let url = safeDecode(item.url.split(/[?#]/)[0]);
      if (!url.endsWith('/')) url = `${url}/`;
      if (url === '/dr//' || seen.has(url)) continue;
      const displayName = String(item.title || item.display_name || '').trim();
      if (!displayName || isServiceListing(displayName)) continue;
      seen.add(url);
      const name = cleanDisplayName(displayName);
      const key = normalizePersonName(displayName);
      if (!name || seenNames.has(key)) continue;
      seenNames.add(key);
      const expertise = String(item.display_expertise ?? '').split(',')[0].trim();
      out.push({ name, url, ...(expertise && { expertise }) });
    }
  }
  return out;
};

export const getCenterDoctorLinks = async (
  centerId: string | number | undefined | null,
  {
    university,
    fetcher = searchApi as Fetcher,
    timeoutMs = CENTER_DOCTOR_LINKS_TIMEOUT_MS,
  }: { university?: string; fetcher?: Fetcher; timeoutMs?: number } = {},
): Promise<CenterDoctorLink[]> => {
  if (!centerId) return [];
  try {
    const query = {
      center: centerId,
      result_type: 'پزشکان+بیمارستانی', // same value as the client list in pages/center/[slug].tsx
      ...(university && { university }),
      limit: PAGE_LIMIT,
    };
    const links = await cache.get(
      `${centerId}:${university ?? ''}`,
      async () => {
        const first = await fetcher({ route: '', query: { ...query, page: 1 }, timeout: 3000 });
        const total = Number(first?.search?.total ?? 0);
        const limit = Number(first?.search?.pagination?.limit) || PAGE_LIMIT;
        const pages = Math.min(Math.ceil(total / limit), MAX_PAGES);
        const rest = await Promise.all(
          Array.from({ length: Math.max(pages - 1, 0) }, (_, i) =>
            fetcher({ route: '', query: { ...query, page: i + 2 }, timeout: 3000 }).catch(() => null),
          ),
        );
        return mapCenterDoctorLinks([first, ...rest]);
      },
      timeoutMs,
    );
    return links ?? [];
  } catch {
    return [];
  }
};
