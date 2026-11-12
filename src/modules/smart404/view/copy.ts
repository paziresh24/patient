import type { Resolution, Section } from '../engine/resolve';

/**
 * What the smart 404 page says per scenario and where each of its ways on leads (pure; no React).
 *
 * One page, one order (Mohammad 2026-11-12, after A and B: «یه طرح درست درمون … از همه لحاظ عالی و درست»):
 *   1. what happened — the 404 mark, one title that names who or what, at most one line;
 *   2. the answer — the doctor found, the namesakes, or the doctors of the same specialty, as the search's own cards;
 *   3. online visit of that specialty — the search page's own «گفت‌وگو با پزشک» bar;
 *   4. the search box, for anything else.
 * Every destination is linked once. A button sits in the first block only where no list follows it.
 */

export interface PageCopy {
  /** the small words beside «۴۰۴» */
  label: string;
  title: string;
  /** the specialty of a removed doctor, as a pill under the name */
  pill?: string;
  line?: string;
}

export interface WayOn {
  text: string;
  href: string;
}

/** «دکتر X» as the page should say it (the hit's own name when we have the doctor, else the name read from the address) */
export const doctorName = (resolution: Resolution): string => {
  const name = (resolution.name ?? '').trim();
  // a latin or empty slug names nobody we can show: never «صفحه  پیدا نشد»
  if (!name || /^[a-z0-9 ]+$/i.test(name)) return resolution.parsed.kind === 'center' ? 'این مرکز' : 'این پزشک';
  return name.startsWith('دکتر') || resolution.parsed.kind === 'center' ? name : `دکتر ${name}`;
};

const MAYBE = 'ممکن است لینک اشتباه باشد یا صفحه برداشته شده باشد.';

/** Title and one line per scenario. Only what the page knows: a namesake is asked about, never «moved». */
export const copyOf = (resolution: Resolution): PageCopy => {
  const name = doctorName(resolution);
  const { scenario, sections } = resolution;
  const near = sections.some(section => section.id === 'homonyms') && resolution.title.startsWith('منظورتان');
  const notFound = 'صفحه پیدا نشد';
  switch (scenario) {
    case 'doctor_office':
      return { label: 'لینک قدیمی مطب', title: `آدرس مطب ${name}`, line: 'آدرس، تلفن و نوبت این مطب در صفحه خود پزشک است.' };
    case 'doctor_moved':
      return { label: notFound, title: `${name} را می‌خواستید؟`, line: 'این صفحه دیگر نیست، ولی پزشکی با همین نام در پذیرش۲۴ هست.' };
    case 'doctor_homonyms': {
      const hits = sections.find(section => section.id === 'homonyms')?.hits ?? [];
      // one namesake reaches here only for a removed page (410) or another city than the address said: the engine's own
      // question and its reason («…اما در شهری غیر از تهران»), never «چند پزشک»
      if (hits.length === 1 && !near) return { label: notFound, title: resolution.title, line: resolution.subtitle.replace(/^صفحه‌ای که باز کردید دیگر نیست\. /, 'این صفحه دیگر نیست. ') };
      const who = name === 'این پزشک' ? 'پزشک' : name;
      return near
        ? { label: notFound, title: 'منظورتان یکی از این پزشکان است؟', line: 'پزشکی با دقیقاً این نام پیدا نشد؛ این پزشکان نامِ نزدیک دارند.' }
        : { label: notFound, title: `کدام ${who}؟`, line: 'چند پزشک با این نام در پذیرش۲۴ هستند؛ شهر و تخصص هر کدام روی کارتش است.' };
    }
    case 'doctor_gone_alternatives':
    case 'doctor_gone_no_local':
      return { label: notFound, title: `صفحه ${name} پیدا نشد`, line: MAYBE };
    case 'doctor_deleted':
      return { label: 'صفحه برداشته شده', title: `صفحه ${name} برداشته شده است`, pill: resolution.known?.specialty };
    case 'doctor_gone_unknown':
      return { label: notFound, title: `صفحه ${name} پیدا نشد`, line: `${MAYBE} نام پزشک را جستجو کنید.` };
    case 'center_moved':
      return { label: notFound, title: `${name} را می‌خواستید؟`, line: 'این صفحه دیگر نیست، ولی مرکزی با همین نام در پذیرش۲۴ هست.' };
    case 'center_gone':
      return { label: notFound, title: 'صفحه این مرکز پیدا نشد', line: `${MAYBE} نام مرکز را جستجو کنید.` };
    case 'search_fix':
      return { label: notFound, title: resolution.title, line: 'صفحه‌ای که باز کردید نیست؛ نزدیک‌ترین صفحه به آن این است.' };
    case 'appointment':
      return { label: 'لینک نوبت', title: 'این لینک نوبت باز نشد', line: 'نوبت‌هایی که از پذیرش۲۴ گرفته‌اید در «نوبت‌های من» است.' };
    default:
      return { label: notFound, title: 'این صفحه پیدا نشد', line: 'ممکن است آدرس اشتباه باشد یا صفحه جابه‌جا شده باشد.' };
  }
};

const sectionOf = (resolution: Resolution, id: string): Section | undefined => resolution.sections.find(section => section.id === id);

/** the list that answers the scenario (the doctor found, the namesakes, the same specialty, the nearest search) */
export const answerOf = (resolution: Resolution): { section: Section; heading?: string; all?: WayOn; max: number } | undefined => {
  const match = sectionOf(resolution, 'match');
  if (match?.hits.length) return { section: match, max: 1 };
  const homonyms = sectionOf(resolution, 'homonyms');
  if (homonyms?.hits.length === 1) return { section: homonyms, max: 1 };
  if (homonyms?.hits.length) {
    const text = resolution.parsed.nameTokens.join(' ');
    return {
      section: homonyms,
      heading: resolution.title.startsWith('منظورتان') ? 'پزشکان با نام نزدیک' : 'پزشکان با این نام',
      all: homonyms.hits.length > 3 && text ? { text: `همه پزشکان با نام «${text}»`, href: `/s/?text=${encodeURIComponent(text)}` } : undefined,
      max: 3,
    };
  }
  const local = sectionOf(resolution, 'alternatives');
  if (local?.hits.length) return { section: local, heading: local.title, all: local.more && { text: `همه ${local.title}`, href: local.more.href }, max: 3 };
  const fixed = sectionOf(resolution, 'fixed');
  const go = resolution.actions[0];
  if (fixed?.hits.length) return { section: fixed, all: go && { text: fixed.title ? `همه ${fixed.title}` : go.text, href: go.href }, max: 2 };
  return undefined;
};

/** online visit of the same specialty, drawn as the search page's own bar (never on a page about something else) */
export const onlineOf = (resolution: Resolution): (Section & { more: WayOn; topic: string }) | undefined => {
  const online = sectionOf(resolution, 'online');
  return online?.hits.length && online.more && online.topic ? (online as Section & { more: WayOn; topic: string }) : undefined;
};

/** the buttons of the first block: only where no list follows (else the list's own «همه …» is the way on) */
export const buttonsOf = (resolution: Resolution): { primary?: WayOn; secondary?: WayOn } => {
  const { scenario, actions, sections } = resolution;
  if (scenario === 'appointment') return { primary: { text: 'نوبت‌های من', href: '/patient/appointments/' } };
  // the site named the office's doctor but the search did not bring the card: its page is the one way on
  if (scenario === 'doctor_office' && !sections.length && actions[0]) return { primary: actions[0] };
  if (scenario === 'center_gone') return { secondary: actions.find(link => link.href.includes('result_type')) };
  if (scenario === 'search_fix' && !answerOf(resolution) && actions[0]) return { primary: actions[0] };
  if (scenario === 'general') return { secondary: { text: 'صفحه اصلی پذیرش۲۴', href: '/' } };
  return {};
};

/** the search box sits in the first block when searching is the answer; elsewhere it closes the page */
export const searchIsTheAnswer = (resolution: Resolution): boolean =>
  ['doctor_gone_unknown', 'center_gone', 'general'].includes(resolution.scenario) && !answerOf(resolution) && !onlineOf(resolution);

/** what the search box holds: the name read from the address where it names someone, else nothing */
export const searchTextOf = (resolution: Resolution): string =>
  resolution.searchText ?? (resolution.parsed.latin ? '' : resolution.parsed.nameTokens.join(' '));

/** the one link under a single namesake: «not this one? other doctors of this name» */
export const otherNamesakesOf = (resolution: Resolution): WayOn | undefined => {
  if (resolution.scenario !== 'doctor_moved' && resolution.scenario !== 'center_moved') return undefined;
  return resolution.actions[0];
};
