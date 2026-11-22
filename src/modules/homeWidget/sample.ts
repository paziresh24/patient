/**
 * Sample data for designing the page before the server endpoint exists (and for /_/widgets/?sample=…).
 * The templates are the live rows of notifications' widget_templates (2026-11-19); `fill` mirrors
 * widgetTemplates.renderTemplate for one frame. In production the server sends `preview` already rendered.
 */
import { WidgetBlock, WidgetKindItem, WidgetSpec } from './types';

type Vars = Record<string, string | number | boolean | null | undefined>;

const INK = { light: '#1F2937', dark: '#F3F4F6' };
const MUTED = { light: '#6B7280', dark: '#9CA3AF' };
const BRAND = { light: '#3861FB', dark: '#AFC1FF' };
const CHIP_BG = { light: '#EEF2FF', dark: '#1C2440' };
const chip = (text: string, url: string, when?: string, unless?: string): WidgetBlock => ({
  type: 'chip', text, url, size: 12, color: BRAND, background: CHIP_BG, padding: [8, 2, 8, 2], when, unless,
});
const text = (t: string, size: number, c: typeof INK, extra: Partial<WidgetBlock> = {}): WidgetBlock => ({ type: 'text', text: t, size, color: c, ...extra });

export const TEMPLATES: Record<'doctor' | 'chats' | 'patient', WidgetSpec> = {
  doctor: {
    v: 1, url: '/apphome/', title: 'نوبت‌های امروز',
    views: {
      small: { type: 'column', children: [
        text('نوبت‌های امروز', 12, MUTED),
        text('{{today_count_fa}}', 26, INK, { bold: true, when: 'has_today' }),
        text('نوبتی نیست', 15, INK, { bold: true, when: 'no_today' }),
        { type: 'spacer', size: 4, when: 'has_unread' },
        chip('{{unread_fa}} پیام', '/_/chats/', 'has_unread'),
      ] },
      medium: { type: 'column', children: [
        text('امروز {{today_count_fa}} نوبت', 16, INK, { bold: true, when: 'has_today' }),
        text('امروز نوبتی ندارید', 16, INK, { bold: true, when: 'no_today' }),
        { type: 'spacer', size: 4, when: 'has_next' },
        text('بعدی: {{next_time}} — {{next_patient}}', 13, MUTED, { when: 'has_next', maxLines: 1 }),
        text('نوبت دیگری نمانده', 13, MUTED, { when: 'done_today' }),
        { type: 'spacer', size: 8, when: 'has_unread' },
        chip('{{unread_fa}} پیام تازه', '/_/chats/', 'has_unread'),
      ] },
    },
  },
  chats: {
    v: 1, url: '/_/chats/', title: 'گفتگوها',
    views: {
      small: { type: 'column', children: [
        text('گفتگوها', 12, MUTED),
        text('{{unread_fa}}', 26, INK, { bold: true, when: 'has_unread' }),
        text('پیام تازه‌ای نیست', 14, INK, { bold: true, when: 'no_unread' }),
      ] },
      medium: { type: 'column', children: [
        text('گفتگوها', 16, INK, { bold: true }),
        { type: 'spacer', size: 4 },
        text('{{unread_fa}} پیام خوانده‌نشده', 13, MUTED, { when: 'has_unread' }),
        text('پیام تازه‌ای نیست', 13, MUTED, { when: 'no_unread' }),
      ] },
    },
  },
  patient: {
    v: 1, url: '/patient/appointments/', title: 'نوبت بعدی',
    views: {
      small: { type: 'column', children: [
        text('نوبت بعدی', 12, MUTED),
        text('{{next_time}}', 14, INK, { bold: true, when: 'has_next', maxLines: 2 }),
        { type: 'timer', size: 14, color: BRAND, until: '{{next_at}}', when: 'next_soon' },
        text('نوبتی ندارید', 14, INK, { bold: true, unless: 'has_next' }),
        { type: 'spacer', size: 6, unless: 'has_next' },
        chip('جستجوی پزشک', '/s/', undefined, 'has_next'),
      ] },
      medium: { type: 'column', children: [
        text('{{next_doctor}}', 15, INK, { bold: true, when: 'has_next', maxLines: 1 }),
        { type: 'spacer', size: 2, when: 'has_next' },
        text('{{next_time}}', 13, MUTED, { when: 'has_next', maxLines: 1 }),
        text('{{next_center}}', 12, MUTED, { when: 'next_center', maxLines: 1 }),
        { type: 'spacer', size: 6, when: 'next_soon' },
        { type: 'timer', size: 14, color: BRAND, until: '{{next_at}}', when: 'next_soon' },
        text('نوبت فعالی ندارید', 15, INK, { bold: true, unless: 'has_next' }),
        { type: 'spacer', size: 8, unless: 'has_next' },
        chip('جستجوی پزشک', '/s/', undefined, 'has_next'),
      ] },
    },
  },
};

const PLACEHOLDER = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi;
const WHOLE = /^\{\{\s*([a-z0-9_]+)\s*\}\}$/i;
const truthy = (v: unknown) => !(v === undefined || v === null || v === false || v === 0 || v === '');

/** widgetTemplates.fill for one frame. */
export function fill<T>(value: T, vars: Vars): T {
  const shown = (b: Record<string, unknown>) =>
    (b.when === undefined || truthy(vars[b.when as string])) && (b.unless === undefined || !truthy(vars[b.unless as string]));
  const isBlock = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v) && ('when' in v || 'unless' in v);
  const go = (v: unknown): unknown => {
    if (typeof v === 'string') {
      const whole = WHOLE.exec(v);
      if (whole) return vars[whole[1]] ?? '';
      return v.replace(PLACEHOLDER, (_m, n: string) => (truthy(vars[n]) || vars[n] === 0 ? String(vars[n]) : ''));
    }
    if (Array.isArray(v)) return v.filter(i => !isBlock(i) || shown(i)).map(go);
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) {
        if (k === 'when' || k === 'unless' || (isBlock(x) && !shown(x))) continue;
        out[k] = go(x);
      }
      return out;
    }
    return v;
  };
  return go(value) as T;
}

const CENTERS = [
  { id: 'all', title: 'همهٔ مراکز' },
  { id: 'office', title: 'مطب ونک', description: 'تهران، ونک، خیابان ملاصدرا، پلاک ۱۲' },
  { id: 'clinic', title: 'کلینیک شبانه‌روزی', description: 'تهران، سعادت‌آباد، بلوار پاک‌نژاد، نبش خیابان سی‌وسوم، ساختمان پزشکان سپید، طبقهٔ چهارم، واحد ۱۲، روبه‌روی داروخانهٔ شبانه‌روزی' },
  { id: 'nomap', title: 'مطب قدیم' },
  { id: '5532', title: 'ویزیت آنلاین' },
];
const THEME = { id: 'theme', type: 'segment' as const, title: 'ظاهر', value: 'auto', options: [
  { id: 'light', title: 'روشن' }, { id: 'dark', title: 'تیره' }, { id: 'auto', title: 'خودکار' },
] };

/** `state`: «done» = the doctor's day is over (6 booked, none left), «next» = appointments still to come. */
export function sampleKinds(state: 'done' | 'next' = 'done', now = Date.now()): WidgetKindItem[] {
  const doctor: Vars = state === 'done'
    ? { has_today: true, today_count_fa: '۶', done_today: true, has_unread: false }
    : { has_today: true, today_count_fa: '۶', has_next: true, next_time: '۱۰:۳۰', next_patient: 'مریم', has_unread: true, unread_fa: '۳' };
  return [
    {
      id: 'main', title: 'نوبت‌های امروز', description: 'نوبت‌های امروز شما و نوبت بعدی',
      section: { id: 'doctor', title: 'ویجت‌های پزشک' }, order: 0,
      preview: fill(TEMPLATES.doctor, doctor),
      settings: [
        { id: 'center', type: 'select', title: 'مرکز', hint: 'نوبت‌های کدام مرکز دیده شود', value: 'all', options: CENTERS },
        { id: 'patient_name', type: 'switch', title: 'نام بیمار', hint: 'فقط اسم کوچک', value: true },
        THEME,
      ],
    },
    {
      id: 'chats', title: 'گفتگوها', description: 'پیام‌های تازهٔ بیماران',
      section: { id: 'general', title: 'همه' }, order: 100,
      about: 'تعداد پیام‌های خوانده‌نشده را نشان می‌دهد و با رسیدن هر پیام تازه، خودش به‌روز می‌شود.',
      preview: fill(TEMPLATES.chats, state === 'done' ? { no_unread: true } : { has_unread: true, unread_fa: '۳' }),
      settings: [THEME],
    },
    {
      id: 'patient', title: 'نوبت بعدی', description: 'وقتی خودتان نوبت دارید',
      section: { id: 'patient', title: 'ویجت‌های شما' }, order: 0,
      preview: fill(TEMPLATES.patient, { has_next: true, next_doctor: 'دکتر رضایی', next_time: 'شنبه ۹:۳۰', next_center: 'مطب', next_soon: false, next_at: now + 3600_000 }),
      settings: [THEME],
    },
  ];
}
