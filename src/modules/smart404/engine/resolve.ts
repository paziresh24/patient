import { hitName, inCity, isBookable, matchName, type SearchHit, uniqueByUrl } from './match';
import { normalizeText, safeDecode, tokens } from './normalize';
import { buildSpecialtyIndex, type Category, type ParsedPath, parsePath, type Place, provinceCapital, type Specialty } from './parse';

export type Scenario =
  | 'doctor_office'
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
  /** «دنبالِ کدام تخصص بودید؟»: every specialty group, in the site's own order (the page shows a strip and the rest in a sheet) */
  chips?: Link[];
  actions: Link[];
  /** what the server should answer for this address once it decides on the server (backend contract) */
  serverAdvice: { status: 301 | 404 | 410; location?: string };
}

/** alternatives come as a horizontal strip (one card in view, the rest a swipe away), as on the site's landings */
const MAX_ALTERNATIVES = 5;
const MAX_HOMONYMS = 5;

/** courtesy words in a doctor's slug, never part of the name */
const TITLE_WORDS = new Set(['دکتر', 'dr', 'سید', 'سیده', 'خانم', 'آقای']);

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
    .filter(category => typeof category?.title === 'string' && typeof category?.value === 'string' && category.value !== 'corona-virus')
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
  const local = city ? here.result.filter(hit => inCity(hit, city.name)) : here.result;
  const hereDoctors = bookableFirst(local, MAX_ALTERNATIVES);
  if (hereDoctors.length) {
    return [
      {
        id: 'alternatives',
        // «با نوبت اینترنتی» only when every card can really be booked from the site (not phone-only)
        title: join('پزشکان', specialty.name, city && `در ${city.name}`, hereDoctors.every(isBookable) && 'با نوبت اینترنتی'),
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
        (await safeSearch(search, `${capital.slug}/${specialty.slug}`)).result.filter(hit => inCity(hit, capital.name)),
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

/**
 * Asks the site where a center page leads: `/center/<office slug>/` answers 301 to the doctor's own page. Returns that
 * path (`/dr/…/`), or undefined. Optional: without it, an office is matched by the doctor's name only.
 */
export type CenterProbe = (centerSlug: string) => Promise<string | undefined>;

const samePath = (a: string, b: string) => {
  const clean = (value: string) => {
    let path = value.replace(/^https?:\/\/[^/]+/, '').split(/[?#]/)[0];
    try {
      path = decodeURIComponent(path);
    } catch {
      // keep as is
    }
    return path.replace(/\/+$/, '');
  };
  return clean(a) === clean(b);
};

const resolveDoctor = async (
  parsed: ParsedPath,
  search: SearchFn,
  categories: Category[] | undefined,
  status: number,
  probeCenter?: CenterProbe,
): Promise<Resolution> => {
  const name = displayName(parsed);
  const { city, specialty } = parsed;
  const base = { parsed, name, actions: [HOME, ONLINE_VISIT] };
  const plainName = parsed.nameTokens.join(' ');
  const requestedSlug = parsed.slug ?? parsed.segments[parsed.segments.length - 1] ?? '';
  // Any /dr/ link: the site itself may know the page. The profile's address card linked every office under /dr/ with the
  // office's own slug («مطب-دکتر-X»، but also «-بیمارستان--102»، «فلو-شیپ-…-دکتر-X»: 2026-11-12, 300 real 404s, all offices);
  // /center/<that slug>/ answers 301 to the doctor. Under /center/ the probe would only fetch the page that just said 404.
  const underCenter = /^(center|clinic|hospital|centers)$/i.test(parsed.segments[0] ?? '');
  let probeAnswered = false;
  const officeTarget =
    probeCenter && requestedSlug && !underCenter && !parsed.numeric
      ? await probeCenter(requestedSlug).then(
          target => ((probeAnswered = true), target),
          () => undefined,
        )
      : undefined;

  if (officeTarget) {
    // the doctor's name from the page the site named, not from the office slug («-بیمارستان--102» names nobody)
    // `/dr/<slug>/…`: the doctor's slug is the segment after /dr/; a latin slug names nobody we can show
    const targetSlug = officeTarget.split(/[?#]/)[0].split('/').filter(Boolean)[1] ?? '';
    const targetWords = tokens(safeDecode(targetSlug)).filter(word => !TITLE_WORDS.has(word) && !/^\d+$/.test(word));
    if (targetWords.some(word => /^[a-z]+$/.test(word))) targetWords.length = 0;
    const targetName = targetWords.join(' ');
    const hits = targetWords.length
      ? uniqueByUrl(doctorsOnly((await safeSearch(search, 'ir', { text: targetName })).result))
      : [];
    const doctor = hits.find(hit => !!hit.url && samePath(hit.url, officeTarget));
    const doctorName = (doctor && hitName(doctor)) || (targetName ? `دکتر ${targetName}` : undefined);
    return {
      ...base,
      scenario: 'doctor_office',
      name: doctorName,
      title: doctorName ? `نشانی مطب ${doctorName}` : 'نشانی این مطب',
      subtitle: 'این مطب صفحه جداگانه ندارد؛ نشانی، تلفن و نوبت آن در صفحه خود پزشک است.',
      sections: doctor ? [{ id: 'match', hits: [doctor] }] : [],
      actions: doctor ? [] : [{ text: doctorName ? `رفتن به صفحه ${doctorName}` : 'رفتن به صفحه پزشک', href: officeTarget }],
      serverAdvice: { status: 301, location: `/center/${requestedSlug}/` },
    };
  }

  if (parsed.nameTokens.length >= 2) {
    // a hit without any specialty is not a doctor page a patient looks for (test and staff accounts carry none)
    const found = uniqueByUrl(doctorsOnly((await safeSearch(search, 'ir', { text: plainName })).result)).filter(
      hit => typeof hit.display_expertise === 'string' && hit.display_expertise.trim() !== '',
    );
    const exact = found.filter(hit => matchName(parsed.nameTokens, hit.title) === 'exact');
    const near = found.filter(hit => matchName(parsed.nameTokens, hit.title) === 'near');
    // the address said where or what: keep the namesakes that fit it
    const fits = (hit: SearchHit) =>
      (!city || inCity(hit, city.name)) &&
      (!specialty || String(hit.display_expertise ?? '').includes(specialty.name.split(/[ ،,]/)[0]));
    const narrowed = exact.filter(fits);
    // the address named a city and no namesake is there: never «the same doctor» — asked among the namesakes instead
    const cityContradicts = !!city && !exact.some(hit => inCity(hit, city.name));
    const pick = narrowed.length ? narrowed : cityContradicts ? [] : exact;

    // an office slug the site could not be asked about (no probe, or it failed): the doctor's own page only when the
    // address named a city and exactly one namesake is there. The site saying «no doctor» is never overruled.
    if (parsed.office && !probeAnswered && !!city && narrowed.length === 1) {
      const doctor = pick[0];
      const doctorName = hitName(doctor) || name;
      return {
        ...base,
        scenario: 'doctor_office',
        name: doctorName,
        title: `نشانی مطب ${doctorName}`,
        subtitle: 'این مطب صفحه جداگانه ندارد؛ نشانی، تلفن و نوبت آن در صفحه خود پزشک است.',
        sections: [{ id: 'match', hits: [doctor] }],
        actions: [],
        // under /center/ the office page is this very page: advise the doctor's own page instead
        serverAdvice: underCenter && doctor.url ? { status: 301, location: doctor.url } : { status: 301, location: `/center/${requestedSlug}/` },
      };
    }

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
    const namesakes = pick.length ? pick : exact.length ? exact : near;
    if (namesakes.length) {
      const list = namesakes.slice(0, MAX_HOMONYMS);
      return {
        ...base,
        scenario: 'doctor_homonyms',
        title: namesakes.length > 1 ? `کدام ${name}؟` : `منظورتان ${hitName(list[0])} است؟`,
        // one exact namesake reaches here only for a deleted page (410) or another city than the address said: asked, never asserted
        subtitle:
          namesakes === near
            ? `این نشانی دیگر باز نمی‌شود. ${list.length > 1 ? 'پزشکانی' : 'پزشکی'} با نام نزدیک به آن در پذیرش۲۴ ${
                list.length > 1 ? 'هستند' : 'هست'
              }:`
            : namesakes.length > 1
            ? `این نشانی دیگر باز نمی‌شود. ${
                namesakes.length > MAX_HOMONYMS ? 'چند' : namesakes.length.toLocaleString('fa-IR')
              } پزشک با این نام در پذیرش۲۴ هستند؛ از روی تخصص و شهر، پزشک خودتان را انتخاب کنید.`
            : cityContradicts
            ? `این نشانی دیگر باز نمی‌شود. پزشکی با همین نام در پذیرش۲۴ هست، ولی نه در ${city?.name}:`
            : 'این نشانی دیگر باز نمی‌شود. پزشکی با همین نام در پذیرش۲۴ هست:',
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

const resolve = async (pathname: string, search: SearchFn, status: number, probeCenter?: CenterProbe): Promise<Resolution> => {
  const directory = await safeSearch(search, 'ir');
  const categories = directory.categories;
  const parsed = parsePath(pathname, buildSpecialtyIndex(categories ?? []));

  if (parsed.kind === 'doctor') return resolveDoctor(parsed, search, categories, status, probeCenter);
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
export const resolveMissingPage = async (
  pathname: string,
  search: SearchFn,
  options: { status?: number; probeCenter?: CenterProbe } = {},
): Promise<Resolution> => {
  try {
    return await resolve(pathname, search, Number(options.status ?? 404), options.probeCenter);
  } catch {
    return fallbackResolution(pathname);
  }
};
