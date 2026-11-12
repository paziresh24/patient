import { CITIES, GROUPS, PROVINCES } from './baseInfo';
import { editDistance, normalizeText, tokens } from './normalize';

export type PathKind = 'doctor' | 'center' | 'search' | 'appointment' | 'other';

export interface Place {
  name: string;
  slug: string;
  provinceId?: number;
}

export interface Specialty {
  name: string;
  /** Search route segment: a group (`cardiovascular`) or a specialty (`exp-rheumatology`). */
  slug: string;
}

/** A search category as the search API returns it (`categories[]` of `/seapi/v1/search/ir`). */
export interface Category {
  title: string;
  value: string;
  sub?: ReadonlyArray<readonly [string, string]>;
}

export interface ParsedPath {
  kind: PathKind;
  /** decoded path segments, without empty ones */
  segments: string[];
  /** the doctor or center name read from the slug, without titles («دکتر»، «سید» stay out) */
  nameTokens: string[];
  /** «مطب»، «بیمارستان» … when the center slug starts with one */
  centerType?: string;
  city?: Place;
  specialty?: Specialty;
  /** /s/ paths: the closest real route when a segment is a typo or an old name */
  cityGuess?: Place;
  specialtyGuess?: Specialty;
  /** slug written in latin letters (old or hand-typed links) */
  latin: boolean;
  /** slug is only a number (`/dr/109482`) */
  numeric: boolean;
  /**
   * The slug of a doctor's office (a center of type «مطب»): «مطب-دکتر-X»، «محل-کار-دکتر-X»، «متخصص-…-دکتر-X»، «مطب-X-در-تهران».
   * The profile's address card linked these under /dr/ (they live under /center/): 96% of the profile 404s on 2026-11-11.
   */
  office?: boolean;
  /** the segment that named the doctor or center (`/dr/<slug>/reviews/` → `<slug>`), as decoded */
  slug?: string;
}

const TITLES = new Set(['دکتر', 'dr', 'doctor', 'سید', 'سیده', 'پروفسور', 'prof', 'professor', 'استاد', 'خانم', 'آقای']);
/** words that end the name part of a slug and are never a name */
const MARKERS = new Set(['متخصص', 'فوق', 'تخصص', 'پزشک', 'دکترای', 'کارشناس', 'ارشد', 'فلوشیپ', 'در', 'specialist']);
const CENTER_TYPES = ['پلی کلینیک', 'بیمارستان', 'کلینیک', 'درمانگاه', 'مطب', 'مرکز', 'آزمایشگاه', 'داروخانه'];
// the site's own booking pages only (`/ap/`, `/turn/`, `/track/` … never existed: audit 2026-11-12)
const APPOINTMENT_ROOTS = new Set(['receipt', 'factor', 'invoice']);
const DOCTOR_ROOTS = new Set(['dr', 'doctor', 'doctors']);
const CENTER_ROOTS = new Set(['center', 'clinic', 'hospital', 'centers']);

/**
 * Words a person writes for a specialty that are not the category's own title. Each maps to a group route.
 * Category titles and sub-category titles from the search API are added at runtime (buildSpecialtyIndex).
 */
const KEYWORDS: ReadonlyArray<readonly [string, string]> = [
  ['قلب', 'cardiovascular'],
  ['قلب و عروق', 'cardiovascular'],
  ['پوست', 'dermatology'],
  ['پوست و مو', 'dermatology'],
  ['مغز', 'neurology'],
  ['اعصاب', 'neurology'],
  ['مغز و اعصاب', 'neurology'],
  ['نورولوژی', 'neurology'],
  ['اطفال', 'pediatrics'],
  ['کودکان', 'pediatrics'],
  ['نوزادان', 'pediatrics'],
  ['زنان', 'obstetrics-gynecology'],
  ['زنان و زایمان', 'obstetrics-gynecology'],
  ['نازایی', 'obstetrics-gynecology'],
  ['ناباروری', 'obstetrics-gynecology'],
  ['چشم', 'ophthalmology'],
  ['چشم پزشکی', 'ophthalmology'],
  ['چشمپزشک', 'ophthalmology'],
  ['ارتوپد', 'orthopedics'],
  ['ارتوپدی', 'orthopedics'],
  ['استخوان', 'orthopedics'],
  ['دندانپزشک', 'dental-oral'],
  ['دندانپزشکی', 'dental-oral'],
  ['دندان', 'dental-oral'],
  ['روانشناس', 'psychology'],
  ['روان شناس', 'psychology'],
  ['روانشناسی', 'psychology'],
  ['روانپزشک', 'psychiatry'],
  ['روان پزشک', 'psychiatry'],
  ['روانپزشکی', 'psychiatry'],
  ['گوش و حلق و بینی', 'otorhinolaryngology'],
  ['گوش حلق و بینی', 'otorhinolaryngology'],
  ['گوش حلق بینی', 'otorhinolaryngology'],
  ['گوارش', 'gastroenterology'],
  ['معده', 'gastroenterology'],
  ['کلیه', 'urology'],
  ['اورولوژی', 'urology'],
  ['ارولوژی', 'urology'],
  ['غدد', 'endocrinology'],
  ['ریه', 'pulmonology'],
  ['داخلی', 'internal'],
  ['تغذیه', 'nutrition'],
  ['جراح', 'surgery'],
  ['جراحی', 'surgery'],
  ['عفونی', 'infectious'],
  ['رادیولوژی', 'imaging'],
  ['سونوگرافی', 'imaging'],
  ['فیزیوتراپی', 'rehabilitation'],
  ['زیبایی', 'beauty'],
  ['heart', 'cardiovascular'],
  ['cardio', 'cardiovascular'],
  ['cardiology', 'cardiovascular'],
  ['skin', 'dermatology'],
  ['derma', 'dermatology'],
  ['neuro', 'neurology'],
  ['brain', 'neurology'],
  ['eye', 'ophthalmology'],
  ['dentist', 'dental-oral'],
  ['dental', 'dental-oral'],
  ['child', 'pediatrics'],
  ['kids', 'pediatrics'],
  ['pediatric', 'pediatrics'],
  ['gynecology', 'obstetrics-gynecology'],
  ['psychologist', 'psychology'],
  ['psychiatrist', 'psychiatry'],
  ['ent', 'otorhinolaryngology'],
];

export interface SpecialtyIndex {
  /** normalised phrase → specialty, longest phrases first */
  phrases: Array<[string[], Specialty]>;
  bySlug: Map<string, Specialty>;
}

const groupName = (slug: string) => GROUPS.find(([, s]) => s === slug)?.[0];

export const buildSpecialtyIndex = (categories: ReadonlyArray<Category> = []): SpecialtyIndex => {
  const bySlug = new Map<string, Specialty>();
  const phrases = new Map<string, Specialty>();
  const add = (phrase: string, specialty: Specialty) => {
    const key = normalizeText(phrase);
    if (key && !phrases.has(key)) phrases.set(key, specialty);
  };
  for (const [name, slug] of GROUPS) bySlug.set(slug, { name, slug });
  for (const category of categories) {
    if (typeof category?.title !== 'string' || typeof category?.value !== 'string' || category.value === 'corona-virus') continue;
    const group = { name: category.title, slug: category.value };
    bySlug.set(group.slug, group);
    add(category.title, group);
    for (const [title, value] of Array.isArray(category.sub) ? category.sub : []) {
      if (typeof title !== 'string' || typeof value !== 'string') continue;
      const sub = { name: title, slug: value };
      bySlug.set(value, sub);
      add(title, sub);
    }
  }
  for (const [name, slug] of GROUPS) add(name, { name, slug });
  for (const [word, slug] of KEYWORDS) {
    const group = bySlug.get(slug) ?? { name: groupName(slug) ?? word, slug };
    add(word, group);
  }
  const list = Array.from(phrases.entries())
    .map(([key, specialty]) => [key.split(' '), specialty] as [string[], Specialty])
    .sort((a, b) => b[0].length - a[0].length);
  return { phrases: list, bySlug };
};

const DEFAULT_INDEX = buildSpecialtyIndex();

const CITY_PHRASES: Array<[string[], Place]> = CITIES.map(
  ([name, slug, provinceId]) => [tokens(name), { name, slug, provinceId }] as [string[], Place],
).sort((a, b) => b[0].length - a[0].length);
const CITY_BY_SLUG = new Map<string, Place>(CITIES.map(([name, slug, provinceId]) => [slug, { name, slug, provinceId }]));

export const cityBySlug = (slug: string): Place | undefined => CITY_BY_SLUG.get(slug);

/** The provincial capital of a city (`undefined` for a capital itself or an unknown province). */
export const provinceCapital = (city: Place): Place | undefined => {
  const capitalSlug = PROVINCES.find(([id]) => id === city.provinceId)?.[2];
  if (!capitalSlug || capitalSlug === city.slug) return undefined;
  return CITY_BY_SLUG.get(capitalSlug);
};

const matchAt = (list: string[], at: number, phrase: string[]) => phrase.length > 0 && phrase.every((word, i) => list[at + i] === word);

const findPhrase = <T>(list: string[], at: number, table: Array<[string[], T]>): [number, T] | undefined => {
  for (const [phrase, value] of table) if (matchAt(list, at, phrase)) return [phrase.length, value];
  return undefined;
};

/** The specialty a free text names («متخصص پوست» → پوست و مو), by the same phrases the slug reader uses. */
export const specialtyFromText = (text: string, index: SpecialtyIndex = DEFAULT_INDEX): Specialty | undefined => {
  const words = tokens(text);
  for (let i = 0; i < words.length; i++) {
    const found = findPhrase(words, i, index.phrases);
    if (found) return found[1];
  }
  return undefined;
};

/** The first known city a free text starts with («تهران . الهیه . خیابان فرشته» → تهران). */
export const cityFromText = (text: string): Place | undefined => {
  const words = tokens(text).slice(0, 4);
  for (let i = 0; i < words.length; i++) {
    const found = findPhrase(words, i, CITY_PHRASES);
    if (found && !(found[0] === 1 && AMBIGUOUS_CITIES.has(words[i]))) return found[1];
  }
  return undefined;
};

/** latin city slugs are hyphenated (`bandar-abbas`); try 1–3 joined tokens */
const findLatinCity = (list: string[], at: number): [number, Place] | undefined => {
  for (let n = 3; n >= 1; n--) {
    const place = CITY_BY_SLUG.get(list.slice(at, at + n).join('-'));
    if (place && at + n <= list.length) return [n, place];
  }
  return undefined;
};

/**
 * City names that are also everyday words or given names («نور»، «بهار»، «مهر»، «کوثر»…, checked against the 498 cities
 * on 2026-11-11). They count as a city only after a marker («متخصص قلب نور»), never as the last word of a name.
 */
const AMBIGUOUS_CITIES = new Set([
  'نور',
  'بهار',
  'مهر',
  'شهریار',
  'فردوس',
  'ایوان',
  'کوثر',
  'میانه',
  'قدس',
  'نجف',
  'دنا',
  'دیر',
  'کن',
  'نیر',
  'ری',
]);

/** Name tokens have to come first; a city or specialty word only counts after at least two name tokens. */
const MIN_NAME_TOKENS = 2;

const MAX_SLUG_LENGTH = 200;
const MAX_SLUG_WORDS = 12;

/** A segment whose percent-encoding is broken carries nothing readable: empty, not its escape codes as a «name». */
const decodeSegment = (part: string): string => {
  try {
    return decodeURIComponent(part).trim();
  } catch {
    return '';
  }
};

/**
 * The doctor's name inside an office slug, and the city after «در» when there is one. Seen in the profile 404s of 2026-11-11
 * (Splunk `profile_error`, 1 961 users a day): «مطب-دکتر-بنیامین-رحیمی»، «محل-کار-دکتر-آرش-خوش-قلب»، «متخصص-پزشکی-دکتر-مریم-غروی»،
 * «دکترا-پزشکی-عمومی-دکتر-فاطمه-اشتری»، «مطب-دکتر-ناصر-علیزاده-حقیقی-در-تهران»، «مطب-احمد-صمدی-نسب».
 */
const officeOf = (list: string[]): { name: string[]; city?: Place } | undefined => {
  const byOffice = matchAt(list, 0, ['مطب']) ? 1 : matchAt(list, 0, ['محل', 'کار']) ? 2 : 0;
  const doctorAt = list.indexOf('دکتر');
  const byTitle = doctorAt > 0 && (MARKERS.has(list[0]) || list[0] === 'دکترا');
  if (!byOffice && !byTitle) return undefined;
  // «متخصص-بیماریهای-مغز-و-اعصاب-دکتر-امیر-بهادرزاده»: the name is whatever follows «دکتر», however far it is
  let rest = list.slice(doctorAt >= 0 ? doctorAt + 1 : byOffice).filter(word => !TITLES.has(word) && !/^\d+$/.test(word));
  // the name ends at «در» or a specialty marker («مطب-دکتر-مریم-غروی-متخصص-زنان-در-تهران»); a city may close what is left
  const cutAt = rest.findIndex((word, i) => i >= 1 && MARKERS.has(word));
  const tail = cutAt >= 0 ? rest.slice(cutAt) : [];
  if (cutAt >= 0) rest = rest.slice(0, cutAt);
  const cityAtEnd = (words: string[], from: number): number => {
    for (let k = from; k < words.length; k++) {
      const place = findPhrase(words, k, CITY_PHRASES);
      if (place && k + place[0] === words.length && !(place[0] === 1 && AMBIGUOUS_CITIES.has(words[k]))) return k;
    }
    return -1;
  };
  let city: Place | undefined;
  const inTail = cityAtEnd(tail, 0);
  if (inTail >= 0) city = findPhrase(tail, inTail, CITY_PHRASES)?.[1];
  else {
    // «مطب-دکتر-مریم-غروی-تهران»: a city right after a two-word name
    const inName = cityAtEnd(rest, MIN_NAME_TOKENS);
    if (inName >= 0) {
      city = findPhrase(rest, inName, CITY_PHRASES)?.[1];
      rest = rest.slice(0, inName);
    }
  }
  if (rest.length < 2 || rest.length > 5) return undefined;
  return { name: rest, city };
};


const parseEntitySlug = (raw: string, index: SpecialtyIndex) => {
  // at most a dozen words: a name, a specialty and a city never need more (a 20 000-word path must not become a query)
  const all = tokens(raw.slice(0, MAX_SLUG_LENGTH).replace(/[-_+]/g, ' ')).slice(0, MAX_SLUG_WORDS);
  const list = [...all];
  while (list.length && /^\d+$/.test(list[list.length - 1])) list.pop();
  const numeric = all.length > 0 && list.length === 0;
  const latin = list.length > 0 && list.every(word => /^[a-z0-9]+$/.test(word));
  // a Persian slug with latin leftovers («…-تهران-old», «…-x»): the latin words are noise
  if (!latin) for (let i = list.length - 1; i >= 0; i--) if (/^[a-z]+$/.test(list[i])) list.splice(i, 1);

  const office = latin ? undefined : officeOf(list);
  if (office) return { nameTokens: office.name, city: office.city, specialty: undefined, centerType: 'مطب', latin, numeric, office: true };

  let centerType: string | undefined;
  for (const type of CENTER_TYPES) {
    const phrase = tokens(type);
    if (matchAt(list, 0, phrase)) {
      centerType = type;
      list.splice(0, phrase.length);
      break;
    }
  }
  // «مطب دکتر …» is a doctor's office: the rest is a doctor's name. Any other center keeps its whole name
  // («کلینیک تخصصی و فوق تخصصی …»، «بیمارستان قلب …»): only a city at the very end is read off it.
  const centerName = !!centerType && centerType !== 'مطب';
  const name: string[] = [];
  let city: Place | undefined;
  let specialty: Specialty | undefined;
  let i = 0;
  let nameDone = false;
  while (i < list.length) {
    const word = list[i];
    if (!nameDone && TITLES.has(word)) {
      i++;
      continue;
    }
    const canTag = name.length >= MIN_NAME_TOKENS || nameDone;
    if (canTag) {
      // a specialty only after «متخصص»/«فوق تخصص»…: real names hold specialty words («آرش خوش قلب»، 2026-11-11)
      const spec = centerName || !nameDone ? undefined : findPhrase(list, i, index.phrases);
      if (spec) {
        specialty = specialty ?? spec[1];
        nameDone = true;
        i += spec[0];
        continue;
      }
      const place = latin ? findLatinCity(list, i) : findPhrase(list, i, CITY_PHRASES);
      // a city word right after a name is often part of the name («بهار»، «نور»): only after a marker or at the end
      if (place && (nameDone || (i + place[0] === list.length && !AMBIGUOUS_CITIES.has(place[1].name)))) {
        city = city ?? place[1];
        nameDone = true;
        i += place[0];
        continue;
      }
    }
    if (!centerName && (MARKERS.has(word) || word === 'و')) {
      if (name.length) nameDone = true;
      i++;
      continue;
    }
    if (!nameDone && !/^\d+$/.test(word)) name.push(word);
    i++;
  }
  return { nameTokens: name, city, specialty, centerType, latin, numeric };
};

const closest = <T>(word: string, entries: Iterable<[string, T]>, max = 2): T | undefined => {
  let best: T | undefined;
  let bestDistance = max + 1;
  for (const [key, value] of Array.from(entries)) {
    const distance = editDistance(word, key, max);
    if (distance < bestDistance) {
      best = value;
      bestDistance = distance;
    }
  }
  return best;
};

/** `/s/<city>/<specialty>/…` with a segment that no longer exists: what is still readable, and the closest real route. */
const parseSearchSegments = (segments: string[], index: SpecialtyIndex) => {
  let city: Place | undefined;
  let specialty: Specialty | undefined;
  let cityGuess: Place | undefined;
  let specialtyGuess: Specialty | undefined;
  for (const segment of segments) {
    const slug = normalizeText(segment).replace(/ /g, '-');
    if (!city && CITY_BY_SLUG.has(slug)) {
      city = CITY_BY_SLUG.get(slug);
      continue;
    }
    if (!specialty && index.bySlug.has(slug)) {
      specialty = index.bySlug.get(slug);
      continue;
    }
    const words = tokens(segment.replace(/[-_]/g, ' '));
    const faCity = findPhrase(words, 0, CITY_PHRASES);
    if (!city && faCity && faCity[0] === words.length) {
      city = faCity[1];
      continue;
    }
    // a word inside the segment that names a specialty («heart-doctors-old», «متخصص-قلب»)
    for (let i = 0; i < words.length && !specialty && !specialtyGuess; i++) {
      const found = findPhrase(words, i, index.phrases);
      if (found) specialtyGuess = found[1];
    }
    if (!city && !cityGuess) cityGuess = closest(slug, CITY_BY_SLUG.entries());
    if (!specialty && !specialtyGuess) specialtyGuess = closest(slug, index.bySlug.entries());
  }
  return { city, specialty, cityGuess, specialtyGuess };
};

export const parsePath = (pathname: string, index: SpecialtyIndex = DEFAULT_INDEX): ParsedPath => {
  const segments = (pathname.slice(0, 1024).split(/[?#]/)[0] ?? '').split('/').slice(0, 8).map(decodeSegment).filter(Boolean);
  const root = (segments[0] ?? '').toLowerCase();
  const base = { segments, nameTokens: [] as string[], latin: false, numeric: false };

  if (DOCTOR_ROOTS.has(root) || (segments.length === 1 && /^(دکتر|dr)[-_ ]/i.test(segments[0]))) {
    const slug = DOCTOR_ROOTS.has(root) ? segments[1] ?? '' : segments[0];
    return { ...base, kind: 'doctor', slug, ...parseEntitySlug(slug, index) };
  }
  if (CENTER_ROOTS.has(root)) {
    const parsed = parseEntitySlug(segments[1] ?? '', index);
    // «مطب دکتر …»: the office of one doctor — look the doctor up
    const kind = parsed.centerType === 'مطب' || parsed.office ? 'doctor' : 'center';
    return { ...base, kind, slug: segments[1] ?? '', ...parsed };
  }
  if (root === 's') return { ...base, kind: 'search', ...parseSearchSegments(segments.slice(1), index) };
  if (APPOINTMENT_ROOTS.has(root) || (root === 'patient' && /appointment|turn/i.test(segments[1] ?? '')))
    return { ...base, kind: 'appointment' };
  return { ...base, kind: 'other' };
};
