/**
 * DR-56 v0 content. Copy written with Gemini 2.5 Pro and edited (ghane DR-56); every symptom and
 * service below was replayed on the semantic route for Tehran on 2026-10-28 and brought the right
 * specialty first. Items already in the empty search box's default list (زنان و زایمان، سونوگرافی،
 * ارتوپد، داخلی، قلب و عروق، پوست، گوارش، گوش درد، زگیل) are left out of the symptom box on purpose.
 * Every text is at least 3 characters: the gateway sends shorter text to the old engine.
 */

export const LANDING_CONFIG_VERSION = 'dr56-v0.1';

export type QuickActionIcon = 'phone' | 'smile' | 'calender' | 'hospital' | 'sparkle' | 'chat' | 'money' | 'office';

export interface QuickAction {
  id: string;
  label: string;
  icon: QuickActionIcon;
  /** Path under /s/<city>/ (empty = the city root). */
  path: string;
  params: Record<string, string>;
}

const HOSPITALS_RESULT_TYPE = 'فقط کلینیک‌ها و بیمارستان‌ها';

/** Online visit first, psychology its own button (owner, 2026-10-28). «نزدیک من» waits for near-me. */
export const presenceQuickActions: QuickAction[] = [
  { id: 'online_visit', label: 'ویزیت آنلاین', icon: 'phone', path: '', params: { turn_type: 'consult' } },
  { id: 'psychology', label: 'مشاورهٔ روانشناسی', icon: 'smile', path: 'psychology/', params: { turn_type: 'consult' } },
  { id: 'today', label: 'نوبت امروز', icon: 'calender', path: '', params: { sortBy: 'clinic_first_freeturn' } },
  // No `text` with this result_type: the gateway would send it to the old engine.
  { id: 'hospitals', label: 'بیمارستان‌ها', icon: 'hospital', path: '', params: { result_type: HOSPITALS_RESULT_TYPE } },
];

export const consultQuickActions: QuickAction[] = [
  { id: 'online_now', label: 'آنلاین و آماده', icon: 'sparkle', path: '', params: { turn_type: 'consult', sortBy: 'clinic_first_freeturn' } },
  { id: 'psychology', label: 'مشاورهٔ روانشناسی', icon: 'smile', path: 'psychology/', params: { turn_type: 'consult' } },
  { id: 'text_consult', label: 'مشاورهٔ متنی', icon: 'chat', path: '', params: { turn_type: 'consult' } },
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
  { id: 'paraclinic', label: 'پاراکلینیک', items: ['سونوگرافی', 'ام آر آی', 'سی تی اسکن', 'رادیولوژی', 'ماموگرافی', 'تراکم استخوان', 'آزمایش خون'] },
  {
    id: 'diagnostic',
    label: 'تست تشخیصی',
    items: ['نوار قلب', 'اکو قلب', 'تست ورزش', 'نوار عصب', 'آندوسکوپی', 'کولونوسکوپی', 'شنوایی سنجی', 'بینایی سنجی'],
  },
  {
    id: 'treatment',
    label: 'خدمات درمانی',
    items: ['فیزیوتراپی', 'کاردرمانی', 'گفتاردرمانی', 'ایمپلنت دندان', 'عصب کشی دندان', 'جرم گیری دندان', 'ارتودنسی', 'لیزر موهای زائد', 'کاشت مو', 'بوتاکس', 'تزریق ژل', 'طب سوزنی', 'حجامت'],
  },
];

export const DOCTOR_SIGNUP = {
  title: 'پزشک یا مدیر مرکز درمانی هستید؟',
  text: 'با مدیریت نوبت‌های اینترنتی و معرفی شما به بیماران تازه، کنارتان هستیم.',
  button: 'همکاری با پذیرش۲۴',
  url: 'https://providers.paziresh24.com/',
};
