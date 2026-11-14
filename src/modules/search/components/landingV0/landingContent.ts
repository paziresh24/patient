/**
 * DR-56 content. Copy written with Gemini 2.5 Pro and edited (ghane DR-56).
 * Symptom lists (v1.1, 2026-10-29): symptoms and diseases ordered by the devices that searched them on the web in the
 * 30 days to 2026-10-29 (Splunk `search_view` text, variants merged; online = turn_type=consult), so each «بیشتر»
 * reveals the next most searched. Every term was replayed on the live search and found doctors. Left out on purpose:
 * sexual and addiction terms (a public box), terms whose first result was the wrong kind of provider
 * (اندومتریوز → a midwife, زخم دیابت → a centre; online بیماری قارچی, پارکینسون), and the empty search box's own
 * defaults (گوش درد, زنان و زایمان, …). Every text is at least 3 characters: the gateway sends shorter text to the old engine.
 */

export const LANDING_CONFIG_VERSION = 'dr56-v2.3';

export type QuickActionIcon = 'phone' | 'smile' | 'calender' | 'hospital' | 'sparkle' | 'chat' | 'money' | 'office' | 'location' | 'doctor';

export interface QuickAction {
  id: string;
  label: string;
  icon: QuickActionIcon;
  /** Path under /s/<city>/ (empty = the city root). */
  path: string;
  params: Record<string, string>;
  /** Asks the browser for the visitor's location and adds `lat`/`lon` (the same as «اطراف من» in the city box). */
  geo?: boolean;
  /** Nationwide landings: an in-person visit needs a city, so the button opens the city sheet (`LANDING_CITIES`). */
  city?: boolean;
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

/**
 * Online visit first, psychology its own button (owner, 2026-10-28). «نزدیک من» = lat/lon on the city list (live: north
 * and south Tehran return different doctors). «ویزیت آنلاین» opens the online doctors themselves, soonest first, not the
 * online landing with its symptom and specialty lists (owner, 2026-10-30: «تمرکز کاربر از بین نرود»).
 */
export const presenceQuickActions: QuickAction[] = [
  // The online landing (owner, 2026-11-01), not the soonest-slot list (v1.6): that list leads with few-review profiles
  // (9, 45, 15 reviews in Tehran); the landing's first row is the popular doctors, and its lists are one-row strips now.
  { id: 'online_visit', label: 'ویزیت آنلاین', icon: 'phone', path: '', params: { turn_type: 'consult' } },
  { id: 'psychology', label: 'مشاوره روانشناسی', icon: 'smile', path: '', params: { text: PSYCHOLOGY_TEXT, turn_type: 'consult' } },
  { id: 'today', label: 'نوبت امروز', icon: 'calender', path: '', params: { sortBy: 'clinic_first_freeturn' } },
  // No `text` with this result_type: the gateway would send it to the old engine.
  { id: 'hospitals', label: 'بیمارستان و کلینیک‌ها', icon: 'hospital', path: '', params: { result_type: HOSPITALS_RESULT_TYPE } },
  { id: 'near_me', label: 'نزدیک من', icon: 'location', path: '', params: {}, geo: true },
];

/**
 * Our preview link, in-person city landing (owner 2026-11-13, «دکمه‌های بالا را بردارم و فقط کارتِ آبی بماند؟» — «بله»): only
 * the online visit, as the banner. The others repeated blocks further down (near me in the neighbourhoods, hospitals) or
 * were an in-person sort under a wrong name («نوبت امروز» = earliest free turn, not today). «پزشکان با بیمه» comes back
 * once the search has an insurance filter.
 */
export const previewPresenceQuickActions: QuickAction[] = [presenceQuickActions[0]];

/**
 * Online landings have no quick-action row (owner, 2026-11-06): «زودترین ویزیت» and «مقرون‌به‌صرفه» are in-person sorts
 * (an online visit has no waiting room to be soonest in), «نوبت حضوری» does not belong on an online page, and
 * «مشاوره روانشناسی» is the first tile of «تخصص‌های پرتقاضا» instead.
 */
export const consultQuickActions: QuickAction[] = [];

/**
 * The nationwide landings (v1.9, owner 2026-10-31). A visitor with no city has not said in person: the online visit,
 * which needs no city, comes first; in person asks for the city («نوبت حضوری» opens the city sheet), or the visitor's
 * own location on a phone («نزدیک من» works without a city: lat/lon on the all-Iran list). No hospitals: a list of
 * every hospital in Iran helps nobody choose one.
 */
export const generalQuickActions: QuickAction[] = [
  presenceQuickActions[0],
  presenceQuickActions[1],
  { id: 'presence', label: 'نوبت حضوری', icon: 'office', path: '', params: {}, city: true },
  presenceQuickActions.find(a => a.id === 'near_me') as QuickAction,
];
/** Online, all Iran: the online buttons; «نوبت حضوری» asks for the city instead of opening the all-Iran list. */
export const nationalConsultQuickActions: QuickAction[] = [];

/**
 * The city box of the general nationwide landing and the sheet of «نوبت حضوری»: the provincial capitals, largest
 * first (population, census 1395: a proxy until the visitors of each city are counted), then every other city of the
 * site's city table by name in «مشاهده همه». Slugs and names are the site's own (getbaseinfo, 2026-10-31).
 */
export const CITIES_TITLE = 'نوبت حضوری در کدام شهر؟';
export const CITIES_VISIBLE = 12;
export const LANDING_CITIES: { name: string; slug: string }[] = [
  ['تهران', 'tehran'],
  ['مشهد', 'mashhad'],
  ['اصفهان', 'isfahan'],
  ['کرج', 'karaj'],
  ['شیراز', 'shiraz'],
  ['تبریز', 'tabriz'],
  ['قم', 'qom'],
  ['اهواز', 'ahvaz'],
  ['کرمانشاه', 'kermanshah'],
  ['ارومیه', 'orumieh'],
  ['رشت', 'rasht'],
  ['زاهدان', 'zahedan'],
  ['همدان', 'hamedan'],
  ['کرمان', 'kerman'],
  ['یزد', 'yazd'],
  ['اردبیل', 'ardabil'],
  ['بندرعباس', 'bandar-abbas'],
  ['اراک', 'arak'],
  ['زنجان', 'zanjan'],
  ['سنندج', 'sanandaj'],
  ['قزوین', 'qazvin'],
  ['خرم آباد', 'khorramabad'],
  ['گرگان', 'gorgan'],
  ['ساری', 'sari'],
  ['بجنورد', 'bojnurd'],
  ['بوشهر', 'bushehr'],
  ['بیرجند', 'birjand'],
  ['ایلام', 'ilam'],
  ['شهرکرد', 'shahrekord'],
  ['سمنان', 'semnan'],
  ['یاسوج', 'yasuj'],
].map(([name, slug]) => ({ name, slug }));

export const SYMPTOM_TITLE = 'نمی‌دانید پیش کدام متخصص بروید؟';
/**
 * The symptom box is a two-row sideways strip of the most searched (owner, 2026-10-29: the chip walls put too much
 * text in view); «مشاهدهٔ همه» opens the whole list, still in search-volume order.
 */
export const SYMPTOM_STRIP = 24;

export const presenceSymptoms = [
  'دیسک کمر',
  'هموروئید',
  'معده درد',
  'درد قفسه سینه',
  'تیروئید',
  'سنگ کیسه صفرا',
  'آلرژی',
  'کبد چرب',
  'بیش فعالی',
  'سردرد',
  'فشار خون',
  'تنبلی چشم',
  'دیسک گردن',
  'التهاب پروستات',
  'میگرن',
  'پارگی مینیسک',
  'ناباروری',
  'آلزایمر',
  'فیبروم رحم',
  'ام اس',
  'تشنج',
  'عفونت ادراری',
  'سرگیجه',
  'آریتمی قلب',
  'یبوست',
  'شب ادراری',
  'پارکینسون',
  'دیابت',
  'سرطان معده',
  'بیماری قارچی',
  'اوتیسم',
  'کمردرد',
  'لرزش دست',
  'اضطراب',
  'بلوغ زودرس',
  'ریزش مو',
  'زخم بستر',
  'فتق',
  'بی خوابی',
  'افتادگی مثانه',
  'تومور مغزی',
  'پولیپ بینی',
  'عفونت پوست',
  'سرفه',
  'سکته مغزی',
  'عفونت گلو',
  'آسم',
  'تیک عصبی',
  'واریس',
  'سرماخوردگی',
  'کم خونی',
  'درد قاعدگی',
  'بی حسی دست و پا',
  'رفلاکس معده',
  'زردی نوزاد',
  'خون دماغ',
  'آفت دهان',
  'روماتیسم',
  'سیاتیک',
  'بیماری های خودایمنی',
  'سرطان ریه',
  'کهیر',
  'انحراف چشم',
  'تکرر ادرار',
  'زانو درد',
  'سرطان مری',
  'لکنت زبان',
  'سنگ کلیه',
  'بزرگی طحال',
  'زونا',
  'غلظت خون',
  'آکنه',
  'وسواس',
  'سکته چشمی',
  'خلط گلو',
  'سرطان تخمدان',
  'پسوریازیس',
  'سینوزیت',
  'تعریق زیاد',
  'کیست تخمدان',
  'نفخ معده',
  'نوزاد نارس',
  'یائسگی',
  'اگزما',
  'سرطان سینه',
  'آپنه خواب',
  'سرطان روده',
  'چاقی',
  'گواتر',
  'انگل',
  'لیکن پلان',
  'تنگی نفس',
  'گردن درد',
  'واریکوسل',
  'قوز قرنیه',
  'سوزش ادرار',
  'صافی کف پا',
  'کنترل خشم',
  'افسردگی',
  'اختلال پانیک',
  'خارش پوست',
  'وزوز گوش',
  'پوکی استخوان',
  'ویتیلیگو',
  'آرتروز',
  'خشکی چشم',
  'هپاتیت',
  'درد شانه',
];

export const consultSymptoms = [
  'تیروئید',
  'دیسک کمر',
  'هموروئید',
  'درد قاعدگی',
  'معده درد',
  'سنگ کیسه صفرا',
  'عفونت ادراری',
  'درد قفسه سینه',
  'ریزش مو',
  'سردرد',
  'بیش فعالی',
  'ناباروری',
  'کبد چرب',
  'اضطراب',
  'آلرژی',
  'فشار خون',
  'کیست تخمدان',
  'التهاب پروستات',
  'میگرن',
  'سرطان روده',
  'دیسک گردن',
  'تشنج',
  'چاقی',
  'تنبلی چشم',
  'دیابت',
  'آکنه',
  'پارگی مینیسک',
  'تومور مغزی',
  'فیبروم رحم',
  'انحراف چشم',
  'سرگیجه',
  'واریس',
  'افسردگی',
  'زخم بستر',
  'یبوست',
  'لکنت زبان',
  'اوتیسم',
  'کمردرد',
  'آلزایمر',
  'شب ادراری',
  'عفونت پوست',
  'وسواس',
  'ام اس',
  'سرماخوردگی',
  'لرزش دست',
  'بی خوابی',
  'سنگ کلیه',
  'بلوغ زودرس',
  'سرطان معده',
  'فتق',
  'تیک عصبی',
  'آریتمی قلب',
  'افتادگی مثانه',
  'سکته مغزی',
  'آسم',
  'عفونت گلو',
  'رفلاکس معده',
];

/**
 * The most wanted specialties (owner, 2026-10-29: the goal is the specialties people ask for, not the specialty
 * groups). Ordered by the devices that searched them on the web in the 30 days to 2026-10-29 (Splunk search_view
 * text, wordings of one specialty summed; online = turn_type=consult). Each text was replayed on the live search
 * (Mashhad, in-person and online) and the right specialty came first.
 * v1.4 (owner, 2026-10-29: «تخصص‌های پرتقاضا کم هست»): ten more, single wordings by devices in the same 30 days, each
 * replayed in Mashhad in person and Tehran online; six that brought another specialty first stayed out
 * («تغذیه کودکان», «گوش و حلق و بینی کودکان» and «آلرژی کودکان» gave paediatricians, «لاپاراسکوپی زنان» and «کیسه صفرا»
 * general surgeons, «اورولوژی کودکان» adult urologists).
 */
export const SPECIALTIES_TITLE = 'تخصص‌های پرتقاضا';
export const SPECIALTIES_VISIBLE = 16;
/**
 * `icon`: the curated specialty icon of home (public/specialties/<slug>.webp, specialtyIcon.ts) closest to it.
 * `slug`: the specialty's own listing page, /s/<city>/exp-<slug>/ (v1.7, 2026-10-30): the tile links there, not to a
 * `?text=` search, which canonicalises to the city root and passes no weight to the page that should rank for
 * «دکتر <specialty> <city>». Each slug is the site's own (the search API's sub_categories), and each page answered 200,
 * self-canonical, with that specialty in its H1, in Tehran and Yazd. No slug = no page of its own (a narrower or wider
 * wish than any one expertise: «ارتوپد شانه» has 18 Tehran doctors on its page, «روانشناس» is split over several), so
 * the tile stays a text search. `text` stays for the random specialty row, which searches it.
 * غدد کودکان, روانپزشک کودکان and جراح کولون و رکتوم stay on text: their pages are empty in many smaller cities (review
 * 2026-10-30: colorectal 16, child psychiatry 9, child endocrinology 3 of 28 cities).
 */
type Specialty = { label: string; text: string; icon: string; slug?: string };
const S = (label: string, text: string, icon: string, slug?: string): Specialty => ({
  label,
  text,
  icon: `/specialties/${icon}.webp`,
  ...(slug ? { slug } : {}),
});
export const presenceSpecialties: Specialty[] = [
  S('زنان و زایمان', 'متخصص زنان و زایمان', 'obstetrics-gynecology', 'obstetrics-gynecology'),
  S('ارتوپد', 'ارتوپد', 'orthopedics', 'orthopedics'),
  S('چشم‌پزشک', 'چشم پزشک', 'ophthalmology', 'ophthalmology'),
  S('غدد', 'متخصص غدد', 'endocrinology', 'endocrinology-and-metabolism'),
  S('غدد کودکان', 'دکتر غدد کودکان', 'endocrinology'),
  S('پوست و مو', 'متخصص پوست', 'dermatology', 'skin-diseases'),
  S('گوش و حلق و بینی', 'گوش و حلق و بینی', 'otorhinolaryngology', 'ent-head-and-neck-surgery'),
  S('گوارش و کبد', 'متخصص گوارش', 'gastroenterology', 'adult-digestive-and-liver'),
  S('قلب و عروق', 'متخصص قلب و عروق', 'cardiovascular', 'cardiovascular-diseases'),
  S('مغز و اعصاب', 'متخصص مغز و اعصاب', 'neurology', 'neurological-diseases'),
  S('روانپزشک', 'روانپزشک', 'psychiatry', 'psychiatry'),
  S('روانپزشک کودکان', 'دکتر روانپزشک کودکان', 'psychiatry'),
  S('کلیه و مجاری ادراری', 'اورولوژی', 'urology', 'kidney-and-genitourinary-surgery'),
  S('داخلی', 'متخصص داخلی', 'internal', 'internal-diseases'),
  S('دندانپزشک', 'دندانپزشک', 'dental-oral', 'dentistry'),
  S('جراح دندان عقل', 'دکتر جراح دندان عقل', 'dental-oral'),
  S('پوست کودکان', 'دکتر پوست کودکان', 'dermatology'),
  S('ارتوپد شانه', 'دکتر ارتوپد شانه و کتف', 'orthopedics'),
  S('ریه', 'متخصص ریه', 'pulmonology', 'lung-diseases'),
  S('کودکان', 'متخصص کودکان', 'pediatrics', 'pediatrics'),
  S('جراح عمومی', 'جراح عمومی', 'surgery', 'general-surgery'),
  S('جراح مغز و اعصاب', 'متخصص جراحی مغز و اعصاب', 'neurology', 'neurosurgery'),
  S('روانشناس', 'روانشناس', 'psychology'),
  S('گفتاردرمانی کودکان', 'دکتر گفتار درمانی کودکان', 'rehabilitation'),
  S('تغذیه', 'متخصص تغذیه', 'nutrition', 'nutrition-science'),
  S('روماتولوژی', 'روماتولوژی', 'internal', 'rheumatology'),
  S('عفونی', 'متخصص عفونی', 'infectious', 'infectious-and-tropical-diseases'),
  S('نفرولوژی', 'نفرولوژی', 'urology', 'nephrology'),
  S('ناباروری مردان', 'دکتر ناباروری در مردان', 'urology'),
  S('جراح پلاستیک', 'فوق تخصص جراحی پلاستیک، ترمیمی و سوختگی', 'beauty', 'plastic-reconstructive-and-burn-surgery'),
  S('جراح کولون و رکتوم', 'دکتر جراح کولون و رکتوم', 'surgery'),
];
const CONSULT_ORDER = [
  'روانشناس',
  'زنان و زایمان',
  'مغز و اعصاب',
  'ارتوپد',
  'گوش و حلق و بینی',
  'چشم‌پزشک',
  'کلیه و مجاری ادراری',
  'داخلی',
  'غدد',
  'پوست و مو',
  'قلب و عروق',
  'گوارش و کبد',
  'روانپزشک',
  'جراح دندان عقل',
  'غدد کودکان',
  'روانپزشک کودکان',
  'ناباروری مردان',
  'جراح عمومی',
  'دندانپزشک',
  'ریه',
  'کودکان',
  'روماتولوژی',
  'نفرولوژی',
  'تغذیه',
  'عفونی',
  'پوست کودکان',
  'ارتوپد شانه',
  'جراح مغز و اعصاب',
  'گفتاردرمانی کودکان',
  'جراح پلاستیک',
  'جراح کولون و رکتوم',
];
/** Online, psychology reads as the service it is (owner, 2026-11-06: first or second of «تخصص‌های پرتقاضا»). */
export const consultSpecialties: Specialty[] = CONSULT_ORDER.map(label => {
  const sp = presenceSpecialties.find(s => s.label === label) as Specialty;
  return label === 'روانشناس' ? { ...sp, label: 'مشاوره روانشناسی' } : sp;
});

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
  /** Which cards qualify, by the first listed specialty and the «منتخب پذیرش24» badge (landingPick.qualifies). */
  only?: 'recommended_gp' | 'gp' | 'psychologist' | 'recommended_psychologist';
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
    only: 'recommended_gp',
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
  {
    // The site's own «محبوب‌ترین» order (`clinic_doctor_popular`, one of the sorts the search response lists).
    // «زودترین ویزیت آنلاین» (soonest free slot) led with 1–3-review profiles: 148 visitors saw it, 3 opened a doctor,
    // none booked (2026-10-29..31). The soonest slots stay one tap away (quick action). Not `most_popular`: the API
    // ignores unknown sorts, and the default order is the same top 20 as the «محبوب» filter row below (review 11-01).
    id: 'online_top',
    title: 'پرطرفدارترین پزشکان آنلاین',
    path: '',
    params: { turn_type: 'consult', sortBy: 'clinic_doctor_popular' },
    diverse: true,
  },
  {
    id: 'online_psychologist',
    title: 'روانشناسان آنلاین',
    path: '',
    params: { text: PSYCHOLOGY_TEXT, turn_type: 'consult' },
    only: 'psychologist',
  },
  // The general-practitioner group page, not the text «پزشک عمومی»: with the landing's ref the online text search
  // returns general surgeons («جراحی عمومی», 793 in Tehran, 2026-11-01), and the GP filter then left the row empty.
  { id: 'online_gp', title: 'پزشکان عمومی آنلاین', path: 'general-practitioner', params: { turn_type: 'consult' }, only: 'gp' },
];

/**
 * «منتخب بیماران» (owner, 2026-11-06; it replaces the three quality rows «خوش‌برخورد», «محبوب», «کمترین معطلی», hidden
 * for now: three 40-card requests on every load). One doctor of each of the most wanted specialties, drawn at random
 * from that specialty's first three. Each specialty is one `limit=3` request, asked only when the row is about to be
 * seen, so the thousands who arrive at 8 on a Saturday morning share a few small cacheable answers.
 */
export const PATIENTS_PICK_TITLE = 'منتخب بیماران';
export const PICK_POOL = 3;
export const PICK_SPECIALTIES = 8;
export const patientsPickSpecialties = (online: boolean): Specialty[] =>
  (online ? consultSpecialties : presenceSpecialties)
    .filter(sp => (sp.slug || sp.text === PSYCHOLOGY_TEXT) && !(online && RANDOM_SKIP_ONLINE.includes(sp.label)))
    .filter(sp => online || sp.text !== PSYCHOLOGY_TEXT)
    .slice(0, PICK_SPECIALTIES);
/**
 * The online rows are the same in every city (live 2026-10-29: Tehran and Mashhad open with the same doctors), so
 * an online title never names the city.
 */
export const shelfTitle = (title: string, cityName: string, isConsult: boolean) =>
  (isConsult ? title.replace(/\s*(در\s+)?\{city\}/, '') : title.replace('{city}', cityName)).trim();
export const BOOKMARKS_TITLE = 'پزشکان نشان‌شده من';

export const YOUR_DOCTORS_TITLE = 'پزشکان شما';
export const HOSPITALS_TITLE = 'بیمارستان‌ها و کلینیک‌ها';
export const AREAS_TITLE = 'پزشک در محله شما';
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
export const NEAR_ME_DENIED = 'برای «نزدیک من»، اجازه دسترسی به موقعیت را در مرورگر بدهید.';
export const NEAR_ME_FAILED = 'موقعیت شما پیدا نشد؛ دوباره امتحان کنید.';
export const SEE_ALL = 'مشاهده همه';
/**
 * The trust line under the quick actions (owner, 2026-10-31), true claims only (Hamidi's trust-signal table: a real
 * number or a real platform rule, nothing else; a part whose number does not arrive is left out). Interim copy until
 * the owner picks the final one (he turned down «۱۵٬۱۳۹ پزشک و درمانگر با ویزیت آنلاین در پذیرش۲۴» as weak).
 * Online (city and all Iran): the platform-wide count of doctors with an online visit (the search API's `total` of
 * /ir?turn_type=consult), in whole thousands rounded down; no count, no line. The API's city totals widen small cities
 * to their province, so no city count is claimed.
 * In person and the general all-Iran landing: one nationwide figure of who is really active, a constant (no API).
 * No refund guarantee: the online visit's payment page shows none today. The only wording in the code,
 * «تضمین بازپرداخت مبلغ ویزیت در صورت نارضایتی» (.plasmic/plasmic/paziresh_24_booking/PlasmicBookingServiceList.tsx),
 * belongs to a booking box no page renders (2026-10-31), so it is not a claim the product makes.
 */
export const TRUST_ONLINE = 'مشاوره بدون رفت‌وآمد با بیش از {n} هزار پزشک و درمانگر';
/**
 * Clinic DB books, 2026-10-01..2026-10-31, bookings not cancelled: 25,202 distinct doctors and providers (deduplicated
 * across centres) and 497 hospitals and clinics (374 hospitals, 123 clinics) with at least one booking. Refresh monthly.
 */
// The full line («… پزشک و درمانگر و نزدیک به ۵۰۰ … فعال در پذیرش۲۴», 418px) was cut at 360 and 390px; this one is 306px
// and «نزدیک به ۵۰۰» still cut at 320px; the exact count is true and shorter (fits from 320px).
export const TRUST_ACTIVE = 'بیش از ۲۵ هزار پزشک و ۴۹۷ بیمارستان و کلینیک فعال';
/** The doctor card's booking button, in the patient's words (owner, 2026-10-29: «نوبت‌دهی» is the office's side). */
export const BOOKING_LABEL = 'دریافت نوبت';

/**
 * One row near the bottom with the doctors of a specialty drawn at random on every visit (owner, 2026-10-30: «فرصت
 * کشف و دیده شدن برای همه»), from the most wanted specialties; psychologists and GPs have rows of their own.
 */
export const RANDOM_SKIP = ['روانشناس'];
/**
 * Online, the random row never draws a surgeon (owner, 2026-10-31): an operation needs the clinic, so «پیشنهاد امروز:
 * جراح عمومی آنلاین» promises a visit that cannot help. By label, the specialties whose work is the operation itself.
 * Kept online: «ارتوپد شانه» (an orthopaedist, the first visit is a consultation), «دندانپزشک» (dentists do give online
 * consultations), «گفتاردرمانی کودکان» (speech therapy is done online). In person every specialty can be drawn.
 */
export const RANDOM_SKIP_ONLINE = ['جراح دندان عقل', 'جراح عمومی', 'جراح مغز و اعصاب', 'جراح پلاستیک', 'جراح کولون و رکتوم'];
// «پزشکان دندانپزشک» read badly for most labels (review 2026-10-30); a «today's pick» reads well for all of them
export const randomSpecialtyTitle = (label: string, cityName: string, isConsult: boolean) =>
  isConsult ? `پیشنهاد امروز: ${label} آنلاین` : `پیشنهاد امروز: ${label}${cityName ? ` در ${cityName}` : ''}`;

/**
 * Every block a landing offers, in page order; an event's `position` is the block's place here, so it does not
 * move with which rows have loaded (and `landing_view.blocks` lists what was offered, not what rendered).
 * `national`: the landings of all Iran (`general_ir`, `consult_ir`). Online, all Iran is the online landing of a city
 * without the city (its rows are the same in every city). General (no turn_type): no city to place a hospital, a
 * neighbourhood, a service or a «doctors of the city» row in, so the doctor rows are the online ones and the city box
 * asks for the city.
 */
export const landingBlocks = (isConsult: boolean, national = false) =>
  national && !isConsult
    ? [
        'quick_actions',
        'trust',
        'cities',
        'symptom',
        'specialties',
        'your_doctors',
        'online_top',
        'online_psychologist',
        'online_gp',
        'patients_pick',
        'random_specialty',
        'bookmarks',
        'doctor_signup',
      ]
    : [
        // online landings have no quick actions (owner, 2026-11-06)
        ...(isConsult ? [] : ['quick_actions']),
        // the trust line, right under the quick actions (owner, 2026-10-31): online the online count, in person the
        // nationwide figure of who is active
        'trust',
        'symptom',
        // «تخصص‌های پرتقاضا» right under the symptoms, now that it is one strip (owner, 2026-10-30), then, in person, the
        // three service boxes (owner, 2026-11-06), then the doctors
        'specialties',
        ...(isConsult ? [] : ['services_paraclinic', 'services_diagnostic', 'services_treatment']),
        'your_doctors',
        ...(isConsult ? ['online_top', 'online_psychologist', 'online_gp'] : ['recommended_gp', 'recommended_psychologist']),
        'patients_pick',
        ...(isConsult ? [] : ['hospitals', 'areas']),
        'random_specialty',
        'bookmarks',
        'categories',
        'doctor_signup',
      ];
export const blockPosition = (isConsult: boolean, blockId: string, national = false) =>
  landingBlocks(isConsult, national).indexOf(blockId) + 1;
