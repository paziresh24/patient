import { hitName, inCity, isBookable, matchName, type SearchHit, uniqueByUrl } from './match';
import { safeDecode, tokens } from './normalize';
import {
  buildSpecialtyIndex,
  type Category,
  cityFromText,
  type ParsedPath,
  parsePath,
  type Place,
  type Specialty,
  specialtyFromText,
} from './parse';

export type Scenario =
  | 'doctor_office'
  | 'doctor_moved'
  | 'doctor_homonyms'
  | 'doctor_gone_alternatives'
  | 'doctor_gone_no_local'
  | 'doctor_gone_unknown'
  | 'doctor_deleted'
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
  /** a short line under the title («بدون خروج از منزل») */
  note?: string;
  /** a soft sentence before the section, so other doctors read as an offer, not an ad («اگر بخواهید، …») */
  lead?: string;
  /** the specialty the section is about, as the site names it («پوست و مو») */
  topic?: string;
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
  /** the one line under the big «۴۰۴» mark («این صفحه پیدا نشد»، «این صفحه جابه‌جا شده است») */
  markLine: string;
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
  /** a removed doctor's own last data (`doctor_deleted`): the specialty and the city of their office */
  known?: { specialty: string; city?: string };
  /** what the server should answer for this address once it decides on the server (backend contract) */
  serverAdvice: { status: 301 | 404 | 410; location?: string };
}

/** a few cards, never a wall: the visitor wanted one doctor (Mohammad 2026-11-12: «تبلیغ … خشک و بده») */
const MAX_ALTERNATIVES = 3;
/** online visit comes first but stays short: two cards, then the same city */
/** online doctors: their photos make the site's «گفت‌وگو با پزشک» bar (at most 4, like the search page's) */
const MAX_ONLINE = 4;
const MAX_HOMONYMS = 5;

/** courtesy words in a doctor's slug, never part of the name */
const TITLE_WORDS = new Set(['دکتر', 'dr', 'سید', 'سیده', 'خانم', 'آقای']);

const NOT_FOUND = 'این صفحه پیدا نشد';
const MOVED = 'این صفحه جابه‌جا شده است';
/** a 404 says only that the page is gone, never why (a doctor without online booking keeps a page) */
const GONE_WHY = 'ممکن است نام این صفحه عوض شده یا صفحه برداشته شده باشد.';

const join = (...parts: Array<string | undefined | false>) => parts.filter(Boolean).join(' ');

export const displayName = (parsed: ParsedPath): string | undefined => {
  if (!parsed.nameTokens.length) return undefined;
  const name = parsed.nameTokens.join(' ');
  if (parsed.latin) return name;
  if (parsed.kind === 'center') return join(parsed.centerType, name);
  return `دکتر ${name}`;
};

/** «بنیامین رحیمی» from a hit without its «دکتر» prefix reads as anyone: a doctor's name always carries it */
const withTitle = (name: string): string => (!name || name.startsWith('دکتر') ? name : `دکتر ${name}`);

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

/**
 * What else may help someone whose doctor's page is gone: online visit of the same specialty first, then the same
 * specialty in the same city — the order of Mr. Ghane's alternatives sheet (ghane `docs/working-agreements.md` §9.1).
 * The search widens to other cities on its own when a small city has nobody, so only hits really in that city count.
 * No «province capital» or «other cities» rows: nothing on the site offers them (audit 2026-11-12).
 */
const alternatives = async (search: SearchFn, specialty: Specialty, city?: Place, cityFirst = false): Promise<Section[]> => {
  const [online, here] = await Promise.all([
    safeSearch(search, `ir/${specialty.slug}`, { turn_type: 'consult' }),
    safeSearch(search, `${city?.slug ?? 'ir'}/${specialty.slug}`),
  ]);
  const onlineDoctors = bookableFirst(online.result, MAX_ONLINE);
  // the city cards are the top of the city page the button opens: the same doctors in the same order, overlap or not
  const local = bookableFirst(city ? here.result.filter(hit => inCity(hit, city.name)) : here.result, MAX_ALTERNATIVES);
  const sections: Section[] = [];
  if (onlineDoctors.length)
    sections.push({
      id: 'online',
      title: join('ویزیت آنلاین', specialty.name),
      note: 'بدون خروج از منزل، آنلاین ویزیت شوید',
      topic: specialty.name,
      hits: onlineDoctors,
      more: { text: join('همه پزشکان آنلاین', specialty.name), href: `${routeOf(undefined, specialty)}?turn_type=consult` },
    });
  if (local.length)
    sections.push({
      id: 'alternatives',
      title: join('پزشکان', specialty.name, city && `در ${city.name}`),
      hits: local,
      more: { text: join('همه پزشکان', specialty.name, city?.name), href: routeOf(city, specialty) },
    });
  if (cityFirst) sections.reverse();
  if (sections.length) sections[0] = { ...sections[0], lead: `اگر بخواهید، پزشکان دیگری در ${specialty.name} هم هستند:` };
  return sections;
};

/**
 * Asks the site where a center page leads: `/center/<office slug>/` answers 301 to the doctor's own page. Returns that
 * path (`/dr/…/`), or undefined. Optional: without it, an office is matched by the doctor's name only.
 */
export type CenterProbe = (centerSlug: string) => Promise<string | undefined>;

/**
 * A removed doctor's own last data, when the site still has it: only for a page the profile service answers «User not
 * found» (the page was removed; a wrong link answers «Slug not found»). Mohammad 2026-11-12: «صفحه دکتر وجود نداره ولی ما
 * دیتاشو داشتیم … فقط همین که اسمش چیه و تخصصش چیه برات کافیه». The name comes from the link; this gives the specialty.
 */
export type LastKnown = (doctorSlug: string) => Promise<{ specialty?: string } | undefined>;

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
  lastKnown?: LastKnown,
): Promise<Resolution> => {
  const name = displayName(parsed);
  const { city, specialty } = parsed;
  const base = { parsed, name, actions: [] as Link[] };
  const plainName = parsed.nameTokens.join(' ');
  const requestedSlug = parsed.slug ?? parsed.segments[parsed.segments.length - 1] ?? '';
  // Any /dr/ link: the site itself may know the page. The profile's address card linked every office under /dr/ with the
  // office's own slug («مطب-دکتر-X»، but also «-بیمارستان--102»، «فلو-شیپ-…-دکتر-X»: 2026-11-12, 300 real 404s, all offices);
  // /center/<that slug>/ answers 301 to the doctor. Under /center/ the probe would only fetch the page that just said 404.
  const underCenter = /^(center|clinic|hospital|centers)$/i.test(parsed.segments[0] ?? '');
  const officeTarget =
    probeCenter && requestedSlug && !underCenter && !parsed.numeric
      ? await probeCenter(requestedSlug).catch(() => undefined)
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
    const doctorName = doctor ? withTitle(hitName(doctor)) : targetName ? `دکتر ${targetName}` : undefined;
    return {
      ...base,
      scenario: 'doctor_office',
      name: doctorName,
      markLine: MOVED,
      title: doctorName ? `آدرس مطب ${doctorName}` : 'آدرس این مطب',
      subtitle: 'آدرس، تلفن و نوبت این مطب در صفحه خود پزشک است.',
      sections: doctor ? [{ id: 'match', hits: [doctor] }] : [],
      actions: doctor ? [] : [{ text: doctorName ? `رفتن به صفحه ${doctorName}` : 'رفتن به صفحه پزشک', href: officeTarget }],
      serverAdvice: { status: 301, location: `/center/${requestedSlug}/` },
    };
  }

  // the name search, once: its doctors decide namesakes, its office of the same name tells a removed doctor's city
  // and, alongside it, whether the profile service still has this removed doctor's data
  const [byNameResult, known] = await Promise.all([
    parsed.nameTokens.length >= 2 ? safeSearch(search, 'ir', { text: plainName }) : Promise.resolve({ result: [] as SearchHit[] }),
    lastKnown && requestedSlug && !underCenter && !parsed.latin
      ? lastKnown(requestedSlug).catch(() => undefined)
      : Promise.resolve(undefined),
  ]);
  const byName = byNameResult.result;

  // a removed doctor whose own data the site still has: their specialty, in the city of their office.
  // A live doctor page of exactly that name and specialty wins: then the doctor is still here, asked below.
  const knownSpecialty = known?.specialty ? specialtyFromText(known.specialty, buildSpecialtyIndex(categories ?? [])) : undefined;
  const stillHere =
    !!knownSpecialty &&
    doctorsOnly(byName).some(
      hit =>
        matchName(parsed.nameTokens, hit.title) === 'exact' &&
        String(hit.display_expertise ?? '').includes(knownSpecialty.name.split(/[ ،,]/)[0]),
    );
  if (known?.specialty && knownSpecialty && !stillHere) {
    // their own office: «مطب دکتر <exactly this name>», never a longer name that contains it («علیرضا آقاجانی»)
    const office = byName.find(
      hit =>
        hit.type === 'center' &&
        typeof hit.title === 'string' &&
        /^مطب\s/.test(hit.title.trim()) &&
        matchName(parsed.nameTokens, hit.title.trim().replace(/^مطب\s+/, '')) === 'exact',
    );
    const officeCity = city ?? (typeof office?.display_address === 'string' ? cityFromText(office.display_address.replace(/^\|/, '')) : undefined);
    const sections = await alternatives(search, knownSpecialty, officeCity, true);
    return {
      ...base,
      scenario: 'doctor_deleted',
      markLine: NOT_FOUND,
      name,
      known: { specialty: known.specialty, city: officeCity?.name },
      title: `صفحه ${name ?? 'این پزشک'} برداشته شده است`,
      subtitle: join(name, `(${known.specialty})`, 'دیگر در پذیرش۲۴ صفحه ندارند.'),
      sections,
      actions: [],
      serverAdvice: { status: 410 },
    };
  }

  if (parsed.nameTokens.length >= 2) {
    // a hit without any specialty is not a doctor page a patient looks for (test and staff accounts carry none)
    const found = uniqueByUrl(doctorsOnly(byName)).filter(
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

    // one exact namesake: asked, never asserted. A number at the end of a slug belongs to a namesake, not to a renumbered
    // page (`update_user_slug`), and a real rename is redirected by the site itself (`old_routes`): no «moved», no 301.
    if (pick.length === 1 && status !== 410) {
      const doctor = pick[0];
      const doctorName = hitName(doctor) || name;
      return {
        ...base,
        scenario: 'doctor_moved',
        markLine: NOT_FOUND,
        name: doctorName,
        title: `دنبال ${doctorName} بودید؟`,
        subtitle: 'صفحه‌ای که باز کردید دیگر نیست. پزشکی با همین نام در پذیرش۲۴ هست؛ اگر همین پزشک را می‌خواستید، از صفحه‌اش ادامه دهید.',
        sections: [{ id: 'match', hits: [doctor] }],
        actions: [{ text: `پزشک دیگری با نام «${plainName}»`, href: searchLink(plainName) }],
        serverAdvice: { status: 404 },
      };
    }
    const namesakes = pick.length ? pick : exact.length ? exact : near;
    if (namesakes.length) {
      const list = namesakes.slice(0, MAX_HOMONYMS);
      return {
        ...base,
        scenario: 'doctor_homonyms',
        markLine: NOT_FOUND,
        title:
          namesakes === near
            ? 'منظورتان یکی از این پزشکان است؟'
            : namesakes.length > 1
            ? `کدام ${name} را می‌خواستید؟`
            : `دنبال ${hitName(list[0])} بودید؟`,
        // one exact namesake reaches here only for a deleted page (410) or another city than the address said: asked, never asserted
        subtitle:
          namesakes === near
            ? 'صفحه‌ای که باز کردید دیگر نیست. پزشکانی با نامی نزدیک به آن پیدا کردیم.'
            : namesakes.length > 1
            ? `صفحه‌ای که باز کردید دیگر نیست. ${
                namesakes.length > MAX_HOMONYMS ? 'چند' : namesakes.length.toLocaleString('fa-IR')
              } پزشک با این نام در پذیرش۲۴ هستند؛ از روی تخصص و شهر، پزشک خودتان را پیدا کنید.`
            : cityContradicts
            ? `صفحه‌ای که باز کردید دیگر نیست. پزشکی با همین نام در پذیرش۲۴ هست، اما در شهری غیر از ${city?.name}. اگر همین پزشک است، از صفحه‌اش ادامه دهید.`
            : 'صفحه‌ای که باز کردید دیگر نیست. پزشکی با همین نام در پذیرش۲۴ هست؛ اگر همین پزشک است، از صفحه‌اش ادامه دهید.',
        sections: [{ id: 'homonyms', hits: list }],
        actions: namesakes.length > MAX_HOMONYMS ? [{ text: 'همه پزشکان با این نام', href: searchLink(plainName) }] : [],
        serverAdvice: { status: 404 },
      };
    }
  }

  const gone = {
    markLine: NOT_FOUND,
    title: name ? `صفحه ${name} الان باز نمی‌شود` : 'صفحه این پزشک الان باز نمی‌شود',
    subtitle: GONE_WHY,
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
        scenario: sections.some(section => section.id === 'alternatives') ? 'doctor_gone_alternatives' : 'doctor_gone_no_local',
        sections,
        actions: nameAction,
      };
  }
  return {
    ...base,
    ...gone,
    scenario: 'doctor_gone_unknown',
    subtitle: join(GONE_WHY, plainName && 'نام ایشان را در همه شهرها جستجو کنید.'),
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
    // one center by that very name: asked, never «moved» (the site redirects a real rename itself)
    if (exact.length === 1)
      return {
        scenario: 'center_moved',
        parsed,
        markLine: NOT_FOUND,
        name: hitName(exact[0]),
        title: `دنبال ${hitName(exact[0])} بودید؟`,
        subtitle: 'صفحه‌ای که باز کردید دیگر نیست. مرکزی با همین نام در پذیرش۲۴ هست:',
        sections: [{ id: 'match', hits: [exact[0]] }],
        actions: [],
        serverAdvice: { status: 404 },
      };
  }
  const city = parsed.city;
  const centersOfCity: Link[] = city
    ? [
        {
          text: `بیمارستان‌ها و درمانگاه‌های ${city.name}`,
          href: `${routeOf(city, undefined)}?result_type=${encodeURIComponent('فقط کلینیک‌ها و بیمارستان‌ها')}`,
        },
      ]
    : [];
  // no strip of other centers: someone after one hospital is not helped by five others (audit 2026-11-12)
  return {
    scenario: 'center_gone',
    parsed,
    markLine: NOT_FOUND,
    name,
    title: name ? `صفحه ${name} الان باز نمی‌شود` : 'صفحه این مرکز درمانی الان باز نمی‌شود',
    subtitle: join(GONE_WHY, 'نام مرکز را جستجو کنید؛ اگر دنبال پزشکی از این مرکز هستید، نام خود پزشک را بنویسید.'),
    sections: [],
    searchText: plainName,
    chips: chipsFrom(categories, city),
    actions: [...centersOfCity, HOME],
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
      markLine: NOT_FOUND,
      // a typo or an old word: the closest real page is a guess, offered as one
      title: `دنبال «${label}» بودید؟`,
      subtitle: 'این صفحه جستجو پیدا نشد؛ نزدیک‌ترین صفحه به آن این است:',
      sections: doctors.length
        ? [{ id: 'fixed', title: join('پزشکان', label), hits: doctors }]
        : [],
      actions: [{ text: `رفتن به «${label}»`, href: route }],
      serverAdvice: exactGuess ? { status: 301, location: route } : { status: 404 },
    };
  }
  return {
    ...base,
    scenario: 'general',
    markLine: NOT_FOUND,
    title: city ? `دنبال کدام پزشک در ${city.name} بودید؟` : 'دنبال چه می‌گشتید؟',
    subtitle: 'این صفحه جستجو پیدا نشد. نام پزشک را بنویسید یا تخصص را انتخاب کنید.',
    sections: [],
    searchText: '',
    chips: chipsFrom(categories, city),
  };
};

/** What every missing page can always show: the search box and the specialty chips (search down, a throw, anything). */
export const fallbackResolution = (pathname: string): Resolution => ({
  scenario: 'general',
  parsed: parsePath(pathname),
  markLine: NOT_FOUND,
  title: 'دنبال چه می‌گشتید؟',
  subtitle: 'شاید این صفحه جابه‌جا شده یا اشتباه تایپ شده باشد. نام پزشک، تخصص یا مرکز درمانی را جستجو کنید.',
  sections: [],
  searchText: '',
  actions: [],
  serverAdvice: { status: 404 },
});

const resolve = async (
  pathname: string,
  search: SearchFn,
  status: number,
  probeCenter?: CenterProbe,
  lastKnown?: LastKnown,
): Promise<Resolution> => {
  const directory = await safeSearch(search, 'ir');
  const categories = directory.categories;
  const parsed = parsePath(pathname, buildSpecialtyIndex(categories ?? []));

  if (parsed.kind === 'doctor') return resolveDoctor(parsed, search, categories, status, probeCenter, lastKnown);
  if (parsed.kind === 'center') return resolveCenter(parsed, search, categories);
  if (parsed.kind === 'search') return resolveSearch(parsed, search, categories);
  if (parsed.kind === 'appointment')
    return {
      scenario: 'appointment',
      parsed,
      markLine: 'این صفحه نوبت باز نشد',
      title: 'نوبت‌تان را در «نوبت‌های من» ببینید',
      // only what holds for every booking: phone, secretary or kiosk bookings of some centers never reach «نوبت‌های من»
      subtitle: 'نوبت‌هایی که از پذیرش۲۴ گرفته‌اید در «نوبت‌های من» است؛ با همان شماره موبایلی که نوبت گرفتید وارد شوید.',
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
  options: { status?: number; probeCenter?: CenterProbe; lastKnown?: LastKnown } = {},
): Promise<Resolution> => {
  try {
    return await resolve(pathname, search, Number(options.status ?? 404), options.probeCenter, options.lastKnown);
  } catch {
    return fallbackResolution(pathname);
  }
};
