import { hitCity, hitName, isBookable, matchName, type SearchHit, uniqueByUrl } from './match';
import { normalizeText } from './normalize';
import { buildSpecialtyIndex, type Category, type ParsedPath, parsePath, type Place, provinceCapital, type Specialty } from './parse';

export type Scenario =
  | 'doctor_moved'
  | 'doctor_homonyms'
  | 'doctor_gone_alternatives'
  | 'doctor_gone_no_local'
  | 'doctor_gone_unknown'
  | 'center_moved'
  | 'center_gone'
  | 'search_fix'
  | 'appointment'
  | 'general';

export interface SearchResponse {
  result: SearchHit[];
  categories?: Category[];
}

/** One call to the site's own search API (`/seapi/v1/search/<route>?…`). */
export type SearchFn = (route: string, query?: Record<string, string>) => Promise<SearchResponse>;

export interface Section {
  id: string;
  title?: string;
  /** a short line under the title («بدون رفتن به مطب») */
  note?: string;
  hits: SearchHit[];
  more?: Link;
}

export interface Link {
  text: string;
  href: string;
}

export interface Resolution {
  scenario: Scenario;
  parsed: ParsedPath;
  /** «دکتر سهراب سپهری» or «بیمارستان …», as read from the address */
  name?: string;
  title: string;
  subtitle: string;
  sections: Section[];
  /** prefill of the search box; `undefined` = no search box */
  searchText?: string;
  /** «دنبالِ کدام تخصص بودید؟» chips */
  chips?: Link[];
  actions: Link[];
  /** what the server should answer for this address once it decides on the server (backend contract) */
  serverAdvice: { status: 301 | 404 | 410; location?: string };
}

const MAX_ALTERNATIVES = 3;
const MAX_HOMONYMS = 5;
const CHIP_COUNT = 8;

const join = (...parts: Array<string | undefined | false>) => parts.filter(Boolean).join(' ');

export const displayName = (parsed: ParsedPath): string | undefined => {
  if (!parsed.nameTokens.length) return undefined;
  const name = parsed.nameTokens.join(' ');
  if (parsed.latin) return name;
  if (parsed.kind === 'center') return join(parsed.centerType, name);
  return `دکتر ${name}`;
};

const searchLink = (text: string): string => `/s/?text=${encodeURIComponent(text)}`;
const routeOf = (city: Place | undefined, specialty: Specialty | undefined) =>
  `/s/${city?.slug ?? 'ir'}/${specialty ? `${specialty.slug}/` : ''}`;

const safeSearch = async (search: SearchFn, route: string, query?: Record<string, string>): Promise<SearchResponse> => {
  try {
    const response = await search(route, query);
    return { result: Array.isArray(response?.result) ? response.result : [], categories: response?.categories };
  } catch {
    return { result: [] };
  }
};

const doctorsOnly = (hits: SearchHit[]) => hits.filter(hit => hit.type === 'doctor');
const bookableFirst = (hits: SearchHit[], count: number) => {
  const doctors = uniqueByUrl(doctorsOnly(hits));
  const bookable = doctors.filter(isBookable);
  return (bookable.length ? bookable : doctors).slice(0, count);
};

const chipsFrom = (categories: Category[] | undefined, city?: Place): Link[] =>
  (categories ?? [])
    .filter(category => category.value !== 'corona-virus')
    .slice(0, CHIP_COUNT)
    .map(category => ({ text: category.title, href: routeOf(city, { name: category.title, slug: category.value }) }));

const HOME: Link = { text: 'صفحه اصلی', href: '/' };
const MY_APPOINTMENTS: Link = { text: 'نوبت‌های من', href: '/patient/appointments/' };
const ONLINE_VISIT: Link = { text: 'ویزیت آنلاین', href: '/s/?turn_type=consult' };

/**
 * Alternatives of a doctor that no longer has a page: the same specialty in the same city. The search widens to other
 * cities on its own when a small city has nobody, so only hits really in that city count as «here». Nobody here →
 * online visit (no travel) + in-person in the province capital (+ the search's own wider hits if the capital has none).
 */
const alternatives = async (search: SearchFn, specialty: Specialty, city?: Place): Promise<Section[]> => {
  const here = await safeSearch(search, `${city?.slug ?? 'ir'}/${specialty.slug}`);
  const inCity = city ? here.result.filter(hit => hitCity(hit) === city.name) : here.result;
  const hereDoctors = bookableFirst(inCity, MAX_ALTERNATIVES);
  if (hereDoctors.length) {
    return [
      {
        id: 'alternatives',
        title: join('پزشکان', specialty.name, city && `در ${city.name}`, 'با نوبت اینترنتی'),
        hits: hereDoctors,
        more: { text: join('همه پزشکان', specialty.name, city?.name), href: routeOf(city, specialty) },
      },
    ];
  }
  const sections: Section[] = [];
  const online = await safeSearch(search, `ir/${specialty.slug}`, { turn_type: 'consult' });
  const onlineDoctors = bookableFirst(online.result, 2);
  if (onlineDoctors.length)
    sections.push({
      id: 'online',
      title: join('ویزیت آنلاین', specialty.name),
      note: 'بدون رفتن به مطب، از هر شهری',
      hits: onlineDoctors,
      more: { text: join('همه پزشکان آنلاین', specialty.name), href: `${routeOf(undefined, specialty)}?turn_type=consult` },
    });
  const capital = city ? provinceCapital(city) : undefined;
  const capitalDoctors = capital
    ? bookableFirst(
        (await safeSearch(search, `${capital.slug}/${specialty.slug}`)).result.filter(hit => hitCity(hit) === capital.name),
        2,
      )
    : [];
  if (capital && capitalDoctors.length)
    sections.push({
      id: 'capital',
      title: join('نوبت حضوری در', capital.name),
      note: 'مرکز همین استان',
      hits: capitalDoctors,
      more: { text: join('همه پزشکان', specialty.name, capital.name), href: routeOf(capital, specialty) },
    });
  else if (city) {
    const elsewhere = bookableFirst(here.result, 2);
    if (elsewhere.length)
      sections.push({
        id: 'nearby',
        title: 'نوبت حضوری در شهرهای دیگر',
        hits: elsewhere,
        more: { text: join('همه پزشکان', specialty.name), href: routeOf(undefined, specialty) },
      });
  }
  return sections;
};

/** «دکتر-غلامرضا-امینی-7» and «/dr/دکتر-غلامرضا-امینی-0/» are one slug with another number: the same page renumbered. */
const slugBase = (slugOrUrl: string): string => {
  const last = slugOrUrl.split('?')[0].split('/').filter(Boolean).pop() ?? '';
  let decoded = last;
  try {
    decoded = decodeURIComponent(last);
  } catch {
    // keep as is
  }
  return normalizeText(decoded.replace(/[-_]/g, ' ')).replace(/( \d+)+$/, '');
};

const resolveDoctor = async (
  parsed: ParsedPath,
  search: SearchFn,
  categories: Category[] | undefined,
  status: number,
): Promise<Resolution> => {
  const name = displayName(parsed);
  const { city, specialty } = parsed;
  const base = { parsed, name, actions: [HOME, ONLINE_VISIT] };
  const plainName = parsed.nameTokens.join(' ');
  const requestedSlug = parsed.segments[parsed.segments.length - 1] ?? '';

  if (parsed.nameTokens.length >= 2) {
    // a hit without any specialty is not a doctor page a patient looks for (test and staff accounts carry none)
    const found = uniqueByUrl(doctorsOnly((await safeSearch(search, 'ir', { text: plainName })).result)).filter(
      hit => typeof hit.display_expertise === 'string' && hit.display_expertise.trim() !== '',
    );
    const exact = found.filter(hit => matchName(parsed.nameTokens, hit.title) === 'exact');
    const near = found.filter(hit => matchName(parsed.nameTokens, hit.title) === 'near');
    // the address said where or what: keep the namesakes that fit it
    const fits = (hit: SearchHit) =>
      (!city || hitCity(hit) === city.name) &&
      (!specialty || String(hit.display_expertise ?? '').includes(specialty.name.split(/[ ،,]/)[0]));
    const narrowed = exact.filter(fits);
    const pick = narrowed.length ? narrowed : exact;

    // «the same doctor» only for one exact namesake and never for a page the profile service says is deleted (410)
    if (pick.length === 1 && status !== 410) {
      const doctor = pick[0];
      const doctorName = hitName(doctor) || name;
      // only the number at the end changed: the same page renumbered — the one case a server redirect is safe
      const renumbered = !!doctor.url && slugBase(doctor.url) === slugBase(requestedSlug);
      return {
        ...base,
        scenario: 'doctor_moved',
        name: doctorName,
        title: renumbered ? `نشانی صفحه ${doctorName} عوض شده است` : `${doctorName} در پذیرش۲۴ فعال است`,
        subtitle: renumbered
          ? 'صفحه فعلی ایشان در پذیرش۲۴ این است؛ از همین‌جا نوبت بگیرید.'
          : 'صفحه‌ای که باز کردید پیدا نشد. اگر دنبال همین پزشک بودید، از صفحه فعلی ایشان نوبت بگیرید.',
        sections: [{ id: 'match', hits: [doctor] }],
        actions: [{ text: `پزشکان دیگر با نام «${plainName}»`, href: searchLink(plainName) }],
        serverAdvice: renumbered ? { status: 301, location: doctor.url } : { status: 404 },
      };
    }
    const namesakes = pick.length ? pick : near;
    if (namesakes.length) {
      const list = namesakes.slice(0, MAX_HOMONYMS);
      return {
        ...base,
        scenario: 'doctor_homonyms',
        title: pick.length > 1 ? `کدام ${name}؟` : `منظورتان ${hitName(list[0])} است؟`,
        // a single exact namesake reaches here only for a deleted page (410): asked, never asserted
        subtitle:
          pick.length > 1
            ? `این نشانی دیگر باز نمی‌شود. ${
                pick.length > MAX_HOMONYMS ? 'چند' : pick.length.toLocaleString('fa-IR')
              } پزشک با این نام در پذیرش۲۴ هستند؛ از روی تخصص و شهر، پزشک خودتان را انتخاب کنید.`
            : `این نشانی دیگر باز نمی‌شود. ${list.length > 1 ? 'پزشکانی' : 'پزشکی'} با نام نزدیک به آن در پذیرش۲۴ ${
                list.length > 1 ? 'هستند' : 'هست'
              }:`,
        sections: [{ id: 'homonyms', hits: list }],
        actions: namesakes.length > MAX_HOMONYMS ? [{ text: 'همه پزشکان با این نام', href: searchLink(plainName) }] : [],
        serverAdvice: { status: 404 },
      };
    }
  }

  const gone = {
    title: name ? `صفحه ${name} در دسترس نیست` : 'صفحه این پزشک در دسترس نیست',
    subtitle: 'ممکن است نشانی صفحه عوض شده باشد یا نوبت‌دهی اینترنتی این پزشک در پذیرش۲۴ فعال نباشد.',
    serverAdvice: { status: 404 as const },
  };
  const nameAction: Link[] =
    plainName && !parsed.latin ? [{ text: `جستجوی «${plainName}» در همه شهرها`, href: searchLink(plainName) }] : [];

  if (specialty) {
    const sections = await alternatives(search, specialty, city);
    if (sections.length)
      return {
        ...base,
        ...gone,
        scenario: sections[0].id === 'alternatives' ? 'doctor_gone_alternatives' : 'doctor_gone_no_local',
        subtitle:
          sections[0].id === 'alternatives'
            ? gone.subtitle
            : join(gone.subtitle, city && `در حال حاضر پزشک ${specialty.name} با نوبت اینترنتی در ${city.name} نداریم.`),
        sections,
        actions: nameAction,
      };
  }
  return {
    ...base,
    ...gone,
    scenario: 'doctor_gone_unknown',
    sections: [],
    searchText: plainName || undefined,
    chips: chipsFrom(categories, city),
    // the search box already holds the name: a second «جستجوی …» button would only repeat it
    actions: [HOME],
  };
};

const resolveCenter = async (parsed: ParsedPath, search: SearchFn, categories?: Category[]): Promise<Resolution> => {
  const name = displayName(parsed);
  const plainName = [parsed.centerType, ...parsed.nameTokens].filter(Boolean).join(' ');
  if (parsed.nameTokens.length) {
    const found = uniqueByUrl(
      (await safeSearch(search, parsed.city?.slug ?? 'ir', { text: plainName })).result.filter(hit => hit.type === 'center'),
    );
    const exact = found.filter(
      hit => matchName([...(parsed.centerType ? [parsed.centerType] : []), ...parsed.nameTokens], hit.title ?? '') === 'exact',
    );
    if (exact.length === 1)
      return {
        scenario: 'center_moved',
        parsed,
        name: hitName(exact[0]),
        title: `نشانی صفحه ${hitName(exact[0])} عوض شده است`,
        subtitle: 'صفحه فعلی این مرکز در پذیرش۲۴ این است:',
        sections: [{ id: 'match', hits: [exact[0]] }],
        actions: [],
        serverAdvice: { status: 301, location: exact[0].url },
      };
  }
  const city = parsed.city;
  // other centers only where the address named the city: random centers of other provinces help nobody
  const centers = city
    ? uniqueByUrl(
        (await safeSearch(search, city.slug, { result_type: 'فقط کلینیک‌ها و بیمارستان‌ها' })).result.filter(hit => hit.type === 'center'),
      ).slice(0, MAX_ALTERNATIVES)
    : [];
  return {
    scenario: 'center_gone',
    parsed,
    name,
    title: name ? `صفحه ${name} در دسترس نیست` : 'صفحه این مرکز درمانی در دسترس نیست',
    subtitle:
      'ممکن است نشانی عوض شده باشد یا نوبت‌دهی این مرکز در پذیرش۲۴ فعال نباشد. پزشکانی که آن‌جا کار می‌کردند ممکن است هنوز صفحه خودشان را داشته باشند؛ نامشان را جستجو کنید.',
    sections: centers.length
      ? [
          {
            id: 'centers',
            title: join('مراکز درمانی', city && `در ${city.name}`),
            hits: centers,
            more: {
              text: join('همه مراکز درمانی', city?.name),
              href: `${routeOf(city, undefined)}?result_type=${encodeURIComponent('فقط کلینیک‌ها و بیمارستان‌ها')}`,
            },
          },
        ]
      : [],
    searchText: '',
    chips: centers.length ? undefined : chipsFrom(categories, city),
    actions: [HOME],
    serverAdvice: { status: 404 },
  };
};

const resolveSearch = async (parsed: ParsedPath, search: SearchFn, categories?: Category[]): Promise<Resolution> => {
  const city = parsed.city ?? parsed.cityGuess;
  const specialty = parsed.specialty ?? parsed.specialtyGuess;
  const base = { parsed, actions: [HOME], serverAdvice: { status: 404 as const } };
  if (specialty) {
    const route = routeOf(city, specialty);
    const doctors = bookableFirst((await safeSearch(search, `${city?.slug ?? 'ir'}/${specialty.slug}`)).result, MAX_ALTERNATIVES);
    const label = join(specialty.name, city && `در ${city.name}`);
    const exactGuess = !!parsed.specialty && (!!parsed.city || !parsed.cityGuess);
    return {
      ...base,
      scenario: 'search_fix',
      title: 'این صفحه جستجو دیگر وجود ندارد',
      subtitle: `صفحه تازه «${label}» این است:`,
      sections: doctors.length
        ? [{ id: 'fixed', title: join('پزشکان', label), hits: doctors, more: { text: `همه پزشکان ${label}`, href: route } }]
        : [],
      actions: [{ text: `رفتن به «${label}»`, href: route }],
      serverAdvice: exactGuess ? { status: 301, location: route } : { status: 404 },
    };
  }
  return {
    ...base,
    scenario: 'general',
    title: city ? `دنبال کدام پزشک در ${city.name} بودید؟` : 'این صفحه پیدا نشد',
    subtitle: 'این صفحه جستجو دیگر وجود ندارد. تخصص را انتخاب کنید یا نام پزشک را جستجو کنید.',
    sections: [],
    searchText: '',
    chips: chipsFrom(categories, city),
  };
};

/** What every missing page can always show: the search box and the specialty chips (search down, a throw, anything). */
export const fallbackResolution = (pathname: string): Resolution => ({
  scenario: 'general',
  parsed: parsePath(pathname),
  title: 'این صفحه پیدا نشد',
  subtitle: 'شاید نشانی عوض شده یا اشتباه نوشته شده است. نام پزشک، تخصص یا مرکز درمانی را جستجو کنید.',
  sections: [],
  searchText: '',
  actions: [MY_APPOINTMENTS, ONLINE_VISIT],
  serverAdvice: { status: 404 },
});

const resolve = async (pathname: string, search: SearchFn, status: number): Promise<Resolution> => {
  const directory = await safeSearch(search, 'ir');
  const categories = directory.categories;
  const parsed = parsePath(pathname, buildSpecialtyIndex(categories ?? []));

  if (parsed.kind === 'doctor') return resolveDoctor(parsed, search, categories, status);
  if (parsed.kind === 'center') return resolveCenter(parsed, search, categories);
  if (parsed.kind === 'search') return resolveSearch(parsed, search, categories);
  if (parsed.kind === 'appointment')
    return {
      scenario: 'appointment',
      parsed,
      title: 'این لینک نوبت باز نشد',
      subtitle:
        'اگر نوبت گرفته‌اید، با همان شماره موبایلی که نوبت را با آن گرفتید وارد شوید؛ همه نوبت‌ها، ساعت و نشانی مطب در «نوبت‌های من» هست.',
      sections: [],
      actions: [MY_APPOINTMENTS, HOME],
      serverAdvice: { status: 404 },
    };
  return { ...fallbackResolution(pathname), parsed, chips: chipsFrom(categories) };
};

/**
 * Decide what a visitor who reached a missing page needs, from the address alone and the site's own search.
 * No formula of its own: alternatives come in the search's own order (its ranking is the search owner's).
 * Never throws: anything unexpected ends in the fallback (search box), never in a blank page.
 */
export const resolveMissingPage = async (pathname: string, search: SearchFn, options: { status?: number } = {}): Promise<Resolution> => {
  try {
    return await resolve(pathname, search, Number(options.status ?? 404));
  } catch {
    return fallbackResolution(pathname);
  }
};
