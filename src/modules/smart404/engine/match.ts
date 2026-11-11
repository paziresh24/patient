import { editDistance, tokens } from './normalize';

/** The fields of a search hit (`/seapi/v1/search/...` → `search.result[]`) this module reads. */
export interface SearchHit {
  id?: string;
  type?: 'doctor' | 'center' | string;
  title?: string;
  prefix?: string;
  url?: string;
  display_expertise?: string;
  centers?: Array<{ city_name?: string; province_name?: string }>;
  actions?: Array<{ title?: string; url?: string; top_title?: string }>;
  [key: string]: unknown;
}

const TITLE_WORDS = new Set(['دکتر', 'سید', 'سیده', 'پروفسور']);

const nameWords = (value: string) => tokens(value).filter(word => !TITLE_WORDS.has(word));

const sameWord = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && editDistance(a, b, 1) <= 1);

export type NameMatch = 'exact' | 'near' | 'none';

/**
 * How the name read from a broken slug matches a search hit's name.
 * exact: the same words (a typo of one letter in a long word allowed), in any order.
 * near: every slug word is in the hit, which has at most one more word («محمد احمدی» → «محمد احمدی راد»).
 */
export const matchName = (slugWords: string[], hitTitle: string): NameMatch => {
  const wanted = slugWords.filter(word => !TITLE_WORDS.has(word));
  const have = nameWords(hitTitle);
  if (wanted.length < 2 || !have.length) return 'none';
  const used = new Set<number>();
  for (const word of wanted) {
    const at = have.findIndex((candidate, i) => !used.has(i) && sameWord(word, candidate));
    if (at < 0) return 'none';
    used.add(at);
  }
  const extra = have.length - used.size;
  if (extra === 0) return 'exact';
  return extra === 1 ? 'near' : 'none';
};

/** Can this doctor be booked from the site (internet booking or online visit), not only by phone? */
export const isBookable = (hit: SearchHit): boolean =>
  (hit.actions ?? []).some(action => {
    const title = tokens(action?.title ?? '').join(' ');
    return title === 'نوبت دهی' || title === 'ویزیت آنلاین' || title === 'نوبت دهی اینترنتی';
  });

export const hitCity = (hit: SearchHit): string | undefined => hit.centers?.find(center => center?.city_name)?.city_name;

export const hitName = (hit: SearchHit): string => [hit.prefix, hit.title].filter(Boolean).join(' ').trim();

export const uniqueByUrl = (hits: SearchHit[]): SearchHit[] => {
  const seen = new Set<string>();
  return hits.filter(hit => {
    const key = hit.url ?? hit.id ?? '';
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};
