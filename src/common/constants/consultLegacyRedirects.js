// Old online-visit landings: `/consult/<slug>` (blog mega-menu, blog buttons, Google).
//
// A CDN rule (`*www.paziresh24.com/consult*`) used to send them to a legacy origin; it is gone, so
// the app has to redirect them itself. The slugs come in four kinds (measured 2026-11-06 on the
// blog menu, 77 slugs, against clinic.group_expertises / clinic.expertise and the live /s pages):
//   1. a group slug that still exists (`urology`)           -> /s/ir/urology/?turn_type=consult
//   2. `gexp<id>`, the old group id                          -> the group's current slug
//   3. an expertise slug, which the search route only knows with the `exp-` prefix
//   4. an old topic with no group or expertise of its own    -> the closest parent, or a text search
// Anything else falls through to the generic `/consult/:slug/` rule in next.config.js.
//
// Edit by adding a line; `consultLegacyRedirects.spec.js` checks the shape.

const SEARCH_BASE = '/s/ir';
const CONSULT_QUERY = '?turn_type=consult';

// clinic.group_expertises (`delete = 0`, with an `en_slug`), id -> slug. 2026-11-06.
const GROUP_SLUG_BY_ID = {
  2: 'anesthesia-and-intensive-care',
  3: 'orthopedics',
  4: 'oncology',
  5: 'laboratory-and-imaging',
  6: 'pulmonology',
  8: 'urology',
  9: 'health',
  10: 'geriatric-physician',
  11: 'general-practitioner',
  12: 'forensic-medicine',
  13: 'nutrition',
  14: 'dermatology',
  15: 'surgery',
  16: 'ophthalmology',
  17: 'checkups-and-preventive-healthcare',
  18: 'gastroenterology',
  19: 'dental-oral',
  20: 'radiology-radiotherapy',
  21: 'psychology',
  23: 'obstetrics-gynecology',
  24: 'genetics',
  25: 'emergency-medicine',
  26: 'palliative-care',
  27: 'infectious',
  28: 'endocrinology',
  29: 'cardiovascular',
  30: 'pediatrics',
  31: 'otorhinolaryngology',
  32: 'neurology',
  33: 'biomedical-engineering',
  34: 'biology',
  35: 'other',
  36: 'traditional-medicine',
  37: 'rehabilitation',
  38: 'internal',
  40: 'corona-virus',
  46: 'pharmacology',
  47: 'psychiatry',
  49: 'sexual-health',
  50: 'beauty',
  51: 'allergies',
  52: 'diabetes',
  53: 'imaging',
};

// Expertise slugs (clinic.expertise): the search route wants them as `exp-<slug>`.
// The blog also linked two of them with capital letters.
const EXPERTISE_SLUGS = [
  'midwifery',
  'speech-therapy',
  'speech-Therapy',
  'pediatric-orthopedics',
  'Pediatric-orthopedics',
];

// Old topics that no longer exist as a group or an expertise. Each goes to the closest parent that
// still has online doctors, or to a text search (`q-…`, the form the site header already uses).
const TOPIC_TARGET = {
  allergy: 'allergies',
  'allergies-respiratory-and-lung-disorders': 'pulmonology',
  'glands-diabetes': 'endocrinology',
  'pediatric-glands': 'q-غدد-کودکان',
  thyroid: 'q-تیروئید',
  'family-counselling': 'q-مشاوره-خانواده',
  marriage: 'q-ازدواج',
  addiction: 'q-روانپزشک-ترک-اعتیاد',
  'face-cosmetic-surgery': 'q-جراحی-زیبایی',
  'colon-cancer': 'oncology',
  'urinary-tract-infection': 'urology',
  parkinson: 'neurology',
  'gynecological-infections': 'obstetrics-gynecology',
  period: 'obstetrics-gynecology',
  'ovarian-cysts': 'obstetrics-gynecology',
  pregnancy: 'obstetrics-gynecology',
  stress: 'q-مشاور-استرس',
  'health-diet-and-nutrition': 'nutrition',
  diet: 'nutrition',
  medicalemergency: 'emergency-medicine',
  mazajshenasi: 'traditional-medicine',
};

const to = (slug) => `${SEARCH_BASE}/${encodeURIComponent(slug)}/${CONSULT_QUERY}`;
const ADD = (rules, from, slug, permanent) =>
  rules.push({ source: `/consult/${from}/`, destination: to(slug), permanent });

// Old /consult/ sections that were never specialties: the legacy nginx sent `vip` (and anything
// under it) to the home page; `educational`, `medicine` and `testresults` were proxied to backends
// that are gone (2026-11-10: timeout / 503 on the old origin). The generic rule would send them to an
// empty `/s/ir/<slug>/` listing (404), so they go to the general online-visit listing instead.
const RETIRED_SECTIONS = ['educational', 'medicine', 'testresults'];

/** Non-specialty /consult/ paths; they must come before the specialty rules and the generic one. */
function consultRetiredRedirects() {
  return [
    { source: '/consult/vip/', destination: '/', permanent: true },
    { source: '/consult/vip/:path*/', destination: '/', permanent: true },
    ...RETIRED_SECTIONS.map((from) => ({ source: `/consult/${from}/`, destination: '/s/?turn_type=consult', permanent: false })),
  ];
}

/** Specific legacy redirects, most specific first; the generic `/consult/:slug/` rule goes after these. */
function consultLegacyRedirects() {
  const rules = [];
  // Group ids and expertise slugs map one to one: permanent (308).
  Object.entries(GROUP_SLUG_BY_ID).forEach(([id, slug]) => ADD(rules, `gexp${id}`, slug, true));
  EXPERTISE_SLUGS.forEach((slug) => ADD(rules, slug, `exp-${slug.toLowerCase()}`, true));
  // Retired topics: the target is a content choice (approved by the owner 2026-11-06), so it stays
  // temporary (307) and browsers/CDN do not cache it if a target is changed later.
  Object.entries(TOPIC_TARGET).forEach(([from, slug]) => ADD(rules, from, slug, false));
  return rules;
}

module.exports = { consultLegacyRedirects, consultRetiredRedirects, RETIRED_SECTIONS, GROUP_SLUG_BY_ID, EXPERTISE_SLUGS, TOPIC_TARGET };
