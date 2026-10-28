/**
 * DR-56 v0 content. Copy written with Gemini 2.5 Pro and edited (ghane DR-56); every symptom and
 * service below was replayed on the semantic route for Tehran on 2026-10-28 and brought the right
 * specialty first. Items already in the empty search box's default list (زنان و زایمان، سونوگرافی،
 * ارتوپد، داخلی، قلب و عروق، پوست، گوارش، گوش درد، زگیل) are left out of the symptom box on purpose.
 * Every text is at least 3 characters: the gateway sends shorter text to the old engine.
 */

export const LANDING_CONFIG_VERSION = 'dr56-v1.0';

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

/** Online visit first, psychology its own button (owner, 2026-10-28). «نزدیک من» = lat/lon on the city list (live: north and south Tehran return different doctors). */
export const presenceQuickActions: QuickAction[] = [
  { id: 'online_visit', label: 'ویزیت آنلاین', icon: 'phone', path: '', params: { turn_type: 'consult' } },
  { id: 'psychology', label: 'مشاورهٔ روانشناسی', icon: 'smile', path: 'psychology/', params: { turn_type: 'consult' } },
  { id: 'today', label: 'نوبت امروز', icon: 'calender', path: '', params: { sortBy: 'clinic_first_freeturn' } },
  // No `text` with this result_type: the gateway would send it to the old engine.
  { id: 'hospitals', label: 'بیمارستان‌ها', icon: 'hospital', path: '', params: { result_type: HOSPITALS_RESULT_TYPE } },
  { id: 'near_me', label: 'نزدیک من', icon: 'location', path: '', params: {}, geo: true },
];

export const consultQuickActions: QuickAction[] = [
  { id: 'online_now', label: 'آنلاین و آماده', icon: 'sparkle', path: '', params: { turn_type: 'consult', sortBy: 'clinic_first_freeturn' } },
  { id: 'psychology', label: 'مشاورهٔ روانشناسی', icon: 'smile', path: 'psychology/', params: { turn_type: 'consult' } },
  { id: 'cheapest', label: 'هزینهٔ کمتر', icon: 'money', path: '', params: { turn_type: 'consult', sortBy: 'clinic_doctor_price' } },
  { id: 'presence', label: 'نوبت حضوری', icon: 'office', path: '', params: {} },
];

export const SYMPTOM_TITLE = 'نمی‌دانید پیش کدام متخصص بروید؟';
/** Chips shown before «بیشتر». */
export const SYMPTOM_VISIBLE = 9;

export const presenceSymptoms = [
  'سرگیجه', 'تپش قلب', 'کمردرد', 'زانو درد', 'تاری دید', 'وزوز گوش', 'ریزش مو', 'آکنه', 'خارش پوست',
  'میگرن', 'بی خوابی', 'اضطراب', 'افسردگی', 'درد قفسه سینه', 'فشار خون', 'تیروئید', 'دیابت', 'کم خونی',
  'سرفه', 'یبوست', 'واریس', 'بواسیر', 'سنگ کلیه', 'درد قاعدگی', 'ناباروری', 'آلرژی', 'لکنت زبان',
  'اوتیسم', 'اختلال بیش فعالی',
];

export const consultSymptoms = [
  'اضطراب', 'افسردگی', 'بی خوابی', 'ریزش مو', 'آکنه', 'تیروئید', 'دیابت', 'فشار خون', 'کم خونی',
  'یبوست', 'درد قاعدگی', 'ناباروری', 'لکنت زبان', 'اوتیسم', 'اختلال بیش فعالی', 'مشاوره خانواده', 'مشاوره کودک',
];

export const SERVICES_TITLE = 'خدمات پزشکی و درمانی';
export const SERVICES_SUBTITLE = 'آزمایشگاه، تصویربرداری، تست‌های تشخیصی و درمان‌ها';

export const serviceTabs: { id: 'paraclinic' | 'diagnostic' | 'treatment'; label: string; items: string[] }[] = [
  { id: 'paraclinic', label: 'پاراکلینیک', items: ['سونوگرافی', 'ام آر آی', 'سی تی اسکن', 'رادیولوژی', 'ماموگرافی', 'تراکم استخوان'] },
  {
    id: 'diagnostic',
    label: 'تست تشخیصی',
    items: ['نوار قلب', 'اکو قلب', 'تست ورزش', 'نوار عصب', 'آندوسکوپی', 'کولونوسکوپی', 'شنوایی سنجی', 'بینایی سنجی'],
  },
  {
    id: 'treatment',
    label: 'خدمات درمانی',
    items: ['فیزیوتراپی', 'کاردرمانی', 'گفتاردرمانی', 'ایمپلنت دندان', 'عصب کشی دندان', 'جرم گیری دندان', 'ارتودنسی دندان', 'لیزر موهای زائد', 'کاشت مو', 'بوتاکس', 'تزریق ژل', 'طب سوزنی', 'حجامت'],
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
}

export const presenceShelves: DoctorShelf[] = [
  { id: 'recommended_gp', title: 'پزشکان عمومی منتخب پذیرش۲۴', path: 'general-practitioner/', params: {}, only: 'recommended', fallbackTitle: 'پزشکان عمومی {city}' },
  {
    id: 'recommended_psychologist',
    title: 'روانشناسان منتخب پذیرش۲۴',
    path: 'psychology/',
    params: {},
    only: 'recommended_psychologist',
    fallbackTitle: 'روانشناسان {city}',
  },
];

export const consultShelves: DoctorShelf[] = [
  { id: 'online_now', title: 'آنلاین و آماده', path: '', params: { turn_type: 'consult', sortBy: 'clinic_first_freeturn' }, diverse: true },
  { id: 'online_psychologist', title: 'روانشناسان آنلاین', path: 'psychology/', params: { turn_type: 'consult' }, only: 'psychologist' },
  { id: 'online_gp', title: 'پزشک عمومی آنلاین', path: 'general-practitioner/', params: { turn_type: 'consult' } },
];

/** One row with three tabs: same request shape, one toggle each. */
export const QUALITY_TITLE = 'به انتخاب بیماران';
export const qualityTabs = [
  { id: 'good_behave', label: 'خوش‌برخورد', param: 'good_behave_doctor' },
  { id: 'popular', label: 'محبوب', param: 'popular_doctor' },
  { id: 'least_wait', label: 'کمترین معطلی', param: 'less_waiting_time_doctor' },
];

export const YOUR_DOCTORS_TITLE = 'پزشکان شما';
export const HOSPITALS_TITLE = 'بیمارستان‌ها و کلینیک‌ها';
export const AREAS_TITLE = 'پزشک در محلهٔ شما';
export const AREAS_SUBTITLE = 'تخصص را انتخاب کنید تا محله‌هایی که پزشکش را دارند ببینید.';
/** How many specialty chips the neighbourhood row offers (the city's own list, largest first). */
export const AREA_SPECIALTIES = 8;
export const SHELF_SIZE = 8;
/** Platform-wide: the API's city totals widen small cities to their province, so no city count is claimed. */
export const TRUST_ONLINE = '{n} پزشک و درمانگر با ویزیت آنلاین در پذیرش۲۴';

/**
 * Every block a landing offers, in page order; an event's `position` is the block's place here, so it does not
 * move with which rows have loaded (and `landing_view.blocks` lists what was offered, not what rendered).
 */
export const landingBlocks = (isConsult: boolean) => [
  'quick_actions',
  'symptom',
  ...(isConsult ? [] : ['services']),
  'your_doctors',
  ...(isConsult ? ['online_now', 'online_psychologist', 'online_gp'] : ['recommended_gp', 'recommended_psychologist']),
  'quality',
  ...(isConsult ? [] : ['hospitals', 'areas']),
  'trust',
  'doctor_signup',
];
export const blockPosition = (isConsult: boolean, blockId: string) => landingBlocks(isConsult).indexOf(blockId) + 1;
