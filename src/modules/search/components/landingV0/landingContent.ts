/**
 * DR-56 v0 content. Copy written with Gemini 2.5 Pro and edited (ghane DR-56); every symptom and
 * service below was replayed on the semantic route for Tehran on 2026-10-28 and brought the right
 * specialty first. Items already in the empty search box's default list (زنان و زایمان، سونوگرافی،
 * ارتوپد، داخلی، قلب و عروق، پوست، گوارش، گوش درد، زگیل) are left out of the symptom box on purpose.
 * Every text is at least 3 characters: the gateway sends shorter text to the old engine.
 */

export const LANDING_CONFIG_VERSION = 'dr56-v1.1';

export type QuickActionIcon = 'phone' | 'smile' | 'calender' | 'hospital' | 'sparkle' | 'chat' | 'money' | 'office' | 'location';

export interface QuickAction {
  id: string;
  label: string;
  icon: QuickActionIcon;
  /** Path under /s/<city>/ (empty = the city root). */
  path: string;
  params: Record<string, string>;
  /** Asks the browser for the visitor's location and adds `lat`/`lon` (the same as «اطراف من» in the city box). */
  geo?: boolean;
}

const HOSPITALS_RESULT_TYPE = 'فقط کلینیک‌ها و بیمارستان‌ها';
/**
 * Specialties, symptoms and services go by `text` (owner, 2026-10-28: every search of the landing is a text
 * search, the semantic route). Live 2026-10-29: «روانشناس» and «پزشک عمومی» stay in the city and carry the
 * «منتخب» badge like the specialty routes did.
 */
const PSYCHOLOGY_TEXT = 'روانشناس';
const GP_TEXT = 'پزشک عمومی';
/** Part of the «منتخب پذیرش24» badge (the API spells 24 in Latin digits). */
export const RECOMMENDED_BADGE_TEXT = 'منتخب';

/** Online visit first, psychology its own button (owner, 2026-10-28). «نزدیک من» = lat/lon on the city list (live: north and south Tehran return different doctors). */
export const presenceQuickActions: QuickAction[] = [
  { id: 'online_visit', label: 'ویزیت آنلاین', icon: 'phone', path: '', params: { turn_type: 'consult' } },
  { id: 'psychology', label: 'مشاورهٔ روانشناسی', icon: 'smile', path: '', params: { text: PSYCHOLOGY_TEXT, turn_type: 'consult' } },
  { id: 'today', label: 'نوبت امروز', icon: 'calender', path: '', params: { sortBy: 'clinic_first_freeturn' } },
  // No `text` with this result_type: the gateway would send it to the old engine.
  { id: 'hospitals', label: 'بیمارستان‌ها', icon: 'hospital', path: '', params: { result_type: HOSPITALS_RESULT_TYPE } },
  { id: 'near_me', label: 'نزدیک من', icon: 'location', path: '', params: {}, geo: true },
];

export const consultQuickActions: QuickAction[] = [
  {
    id: 'online_now',
    label: 'آنلاین و آماده',
    icon: 'sparkle',
    path: '',
    params: { turn_type: 'consult', sortBy: 'clinic_first_freeturn' },
  },
  { id: 'psychology', label: 'مشاورهٔ روانشناسی', icon: 'smile', path: '', params: { text: PSYCHOLOGY_TEXT, turn_type: 'consult' } },
  { id: 'cheapest', label: 'هزینهٔ کمتر', icon: 'money', path: '', params: { turn_type: 'consult', sortBy: 'clinic_doctor_price' } },
  { id: 'presence', label: 'نوبت حضوری', icon: 'office', path: '', params: {} },
];

export const SYMPTOM_TITLE = 'نمی‌دانید پیش کدام متخصص بروید؟';
/** Chips shown first, and how many more each «بیشتر» adds (the lists are ordered by search volume). */
export const SYMPTOM_VISIBLE = 9;
export const SYMPTOM_STEP = 9;

export const presenceSymptoms = [
  'سرگیجه',
  'تپش قلب',
  'کمردرد',
  'زانو درد',
  'تاری دید',
  'وزوز گوش',
  'ریزش مو',
  'آکنه',
  'خارش پوست',
  'میگرن',
  'بی خوابی',
  'اضطراب',
  'افسردگی',
  'درد قفسه سینه',
  'فشار خون',
  'تیروئید',
  'دیابت',
  'کم خونی',
  'سرفه',
  'یبوست',
  'واریس',
  'بواسیر',
  'سنگ کلیه',
  'درد قاعدگی',
  'ناباروری',
  'آلرژی',
  'لکنت زبان',
  'اوتیسم',
  'اختلال بیش فعالی',
];

export const consultSymptoms = [
  'اضطراب',
  'افسردگی',
  'بی خوابی',
  'ریزش مو',
  'آکنه',
  'تیروئید',
  'دیابت',
  'فشار خون',
  'کم خونی',
  'یبوست',
  'درد قاعدگی',
  'ناباروری',
  'لکنت زبان',
  'اوتیسم',
  'اختلال بیش فعالی',
  'مشاوره خانواده',
  'مشاوره کودک',
];

/** Three boxes of their own (owner, 2026-10-29: tabs hid two of the three groups). */
export const serviceGroups: { id: 'paraclinic' | 'diagnostic' | 'treatment'; label: string; items: string[] }[] = [
  {
    id: 'paraclinic',
    label: 'تصویربرداری و پاراکلینیک',
    items: ['سونوگرافی', 'ام آر آی', 'سی تی اسکن', 'رادیولوژی', 'ماموگرافی', 'تراکم استخوان'],
  },
  {
    id: 'diagnostic',
    label: 'تست‌های تشخیصی',
    items: ['نوار قلب', 'اکو قلب', 'تست ورزش', 'نوار عصب', 'آندوسکوپی', 'کولونوسکوپی', 'شنوایی سنجی', 'بینایی سنجی'],
  },
  {
    id: 'treatment',
    label: 'خدمات درمانی',
    items: [
      'فیزیوتراپی',
      'کاردرمانی',
      'گفتاردرمانی',
      'ایمپلنت دندان',
      'عصب کشی دندان',
      'جرم گیری دندان',
      'ارتودنسی دندان',
      'لیزر موهای زائد',
      'کاشت مو',
      'بوتاکس',
      'تزریق ژل',
      'طب سوزنی',
      'حجامت',
    ],
  },
];

export const DOCTOR_SIGNUP = {
  title: 'پزشک یا مدیر مرکز درمانی هستید؟',
  text: 'با مدیریت نوبت‌های اینترنتی و معرفی شما به بیماران تازه، کنارتان هستیم.',
  button: 'همکاری با پذیرش۲۴',
  url: 'https://providers.paziresh24.com/',
};

export { HOSPITALS_RESULT_TYPE };

/**
 * Doctor rows (v1–v3 of the plan, built 2026-10-28). Each is one no-text search on today's API; the rows
 * share one «already shown» list so a doctor appears once on the page, and the quality rows keep one
 * doctor per specialty (live: good_behave, popular and least-wait all open with the same three GPs).
 */
export interface DoctorShelf {
  id: string;
  title: string;
  /** Path under /s/<city>/ for the request and «همه». */
  path: string;
  params: Record<string, string>;
  /** Which cards qualify: `recommended` = badge «منتخب پذیرش24»; `psychologist` = psychology titles only. */
  only?: 'recommended' | 'psychologist' | 'recommended_psychologist';
  /** One doctor per specialty (rows over the whole city). */
  diverse?: boolean;
  /** Title when fewer than three cards are «منتخب» (small cities): the plain row, `{city}` = city name. */
  fallbackTitle?: string;
  /** Badges the row's own title already says (a «منتخب» row does not repeat «منتخب» on every card). */
  hideBadges?: string[];
}

export const presenceShelves: DoctorShelf[] = [
  {
    id: 'recommended_gp',
    title: 'پزشکان عمومی منتخب {city}',
    path: '',
    params: { text: GP_TEXT },
    only: 'recommended',
    fallbackTitle: 'پزشکان عمومی {city}',
    hideBadges: [RECOMMENDED_BADGE_TEXT],
  },
  {
    id: 'recommended_psychologist',
    title: 'روانشناسان منتخب {city}',
    path: '',
    params: { text: PSYCHOLOGY_TEXT },
    only: 'recommended_psychologist',
    fallbackTitle: 'روانشناسان {city}',
    hideBadges: [RECOMMENDED_BADGE_TEXT],
  },
];

export const consultShelves: DoctorShelf[] = [
  { id: 'online_now', title: 'آنلاین و آماده', path: '', params: { turn_type: 'consult', sortBy: 'clinic_first_freeturn' }, diverse: true },
  {
    id: 'online_psychologist',
    title: 'روانشناسان آنلاین',
    path: '',
    params: { text: PSYCHOLOGY_TEXT, turn_type: 'consult' },
    only: 'psychologist',
  },
  { id: 'online_gp', title: 'پزشکان عمومی آنلاین', path: '', params: { text: GP_TEXT, turn_type: 'consult' } },
];

/** One row with three tabs: same request shape, one toggle each. */
export const QUALITY_TITLE = 'به انتخاب بیماران';
export const qualityTabs = [
  { id: 'good_behave', label: 'خوش‌برخورد', param: 'good_behave_doctor', badge: 'خوش برخورد' },
  { id: 'popular', label: 'محبوب', param: 'popular_doctor', badge: 'محبوب' },
  { id: 'least_wait', label: 'کمترین معطلی', param: 'less_waiting_time_doctor', badge: 'کمترین معطلی' },
];

export const YOUR_DOCTORS_TITLE = 'پزشکان شما';
export const HOSPITALS_TITLE = 'بیمارستان‌ها و کلینیک‌ها';
export const AREAS_TITLE = 'پزشک در محلهٔ شما';
export const AREAS_SUBTITLE = 'محله‌تان را انتخاب کنید تا ببینید کدام متخصص‌ها آن‌جا مطب دارند.';
/** The city's largest specialties: the first few give the neighbourhood list, all of them the modal of one area. */
export const AREA_SPECIALTIES = 8;
export const AREA_SOURCES = 3;
export const AREA_CHIPS = 12;
export const CATEGORIES_TITLE = 'گروه‌های تخصصی';
export const CATEGORIES_VISIBLE = 12;
export const SHELF_SIZE = 8;
/** Read as many centres as this and keep the most visited real hospitals and clinics (the API mixes in offices). */
export const HOSPITALS_POOL = 40;
export const HOSPITALS_SHOWN = 8;
export const NEAR_ME_WAIT = 'در حال یافتن موقعیت…';
export const NEAR_ME_DENIED = 'برای «نزدیک من»، اجازهٔ دسترسی به موقعیت را در مرورگر بدهید.';
export const NEAR_ME_FAILED = 'موقعیت شما پیدا نشد؛ دوباره امتحان کنید.';
export const SEE_ALL = 'مشاهدهٔ همه';
/** Platform-wide: the API's city totals widen small cities to their province, so no city count is claimed. */
export const TRUST_ONLINE = '{n} پزشک و درمانگر با ویزیت آنلاین در پذیرش۲۴';

/**
 * Every block a landing offers, in page order; an event's `position` is the block's place here, so it does not
 * move with which rows have loaded (and `landing_view.blocks` lists what was offered, not what rendered).
 */
export const landingBlocks = (isConsult: boolean) => [
  'quick_actions',
  'symptom',
  ...(isConsult ? [] : ['services_paraclinic', 'services_diagnostic', 'services_treatment']),
  'your_doctors',
  ...(isConsult ? ['online_now', 'online_psychologist', 'online_gp'] : ['recommended_gp', 'recommended_psychologist']),
  'quality',
  ...(isConsult ? [] : ['hospitals', 'areas']),
  'categories',
  'trust',
  'doctor_signup',
];
export const blockPosition = (isConsult: boolean, blockId: string) => landingBlocks(isConsult).indexOf(blockId) + 1;
