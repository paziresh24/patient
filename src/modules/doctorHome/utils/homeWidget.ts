/**
 * Home-screen widget of the Android app, built from data the site already shows. The app draws it from
 * the notifications service (PUT /me/widget); kinds other than "main" are offered when a widget is placed.
 * Blocks: the custom-notification block tree (column, row, text, chip, timer, spacer…).
 */
export type WidgetBlock = Record<string, unknown>;
export interface WidgetSpec {
  v: 1;
  title: string;
  url: string;
  views: { small?: WidgetBlock; medium?: WidgetBlock; large?: WidgetBlock };
  /** unix ms; past it the service shows `after` (the phone keeps it current without the site). */
  expires?: number;
  after?: WidgetSpec;
}

/** The service follows at most 3 `after`s. */
const CHAIN = 3;

/** Links each spec to the next one: [a, b, c] → a{after: b{after: c}}. */
const chain = (specs: WidgetSpec[]): WidgetSpec =>
  specs.slice(0, CHAIN + 1).reduceRight<WidgetSpec | undefined>((after, spec) => (after ? { ...spec, after } : spec), undefined)!;

const INK = { light: '#1F2937', dark: '#F3F4F6' };
const MUTED = { light: '#6B7280', dark: '#9CA3AF' };
const BRAND = { light: '#3861FB', dark: '#AFC1FF' };
const CHIP_BG = { light: '#EEF2FF', dark: '#1C2440' };

const fa = (n: number) => n.toLocaleString('fa-IR');
const text = (value: string, size: number, extra: WidgetBlock = {}): WidgetBlock => ({
  type: 'text',
  text: value,
  size,
  color: extra.bold ? INK : MUTED,
  ...extra,
});
const chip = (value: string, url?: string): WidgetBlock => ({
  type: 'chip',
  text: value,
  size: 12,
  color: BRAND,
  background: CHIP_BG,
  padding: [8, 2, 8, 2],
  ...(url ? { url } : {}),
});
const column = (...children: Array<WidgetBlock | null>): WidgetBlock => ({
  type: 'column',
  children: children.filter(Boolean),
});
const gap = (size = 6): WidgetBlock => ({ type: 'spacer', size });

export interface DoctorWidgetInput {
  todayCount: number | null;
  next?: { time: string; patient: string } | null;
  unreadChats: number;
}

const CHATS_URL = '/_/chats/';
const DOCTOR_HOME = '/apphome/';

export const doctorChatsChip = (unread: number) =>
  unread > 0 ? chip(`${fa(unread)} پیام تازه`, CHATS_URL) : null;

/** Doctor: today's appointments (count, next one) with unread chats as a chip. */
export const buildDoctorWidget = ({ todayCount, next, unreadChats }: DoctorWidgetInput): WidgetSpec => {
  // A zero is written out: «۰» alone reads as a dot.
  const headline =
    todayCount === null ? 'نوبت‌های امروز' : todayCount === 0 ? 'امروز نوبتی ندارید' : `امروز ${fa(todayCount)} نوبت`;
  const nextLine = next ? `بعدی: ${next.time} — ${next.patient}` : todayCount ? 'نوبت دیگری نمانده' : null;
  return {
    v: 1,
    title: 'نوبت‌های امروز',
    url: DOCTOR_HOME,
    views: {
      small: column(
        text('نوبت‌های امروز', 12),
        todayCount ? text(fa(todayCount), 26, { bold: true }) : text(todayCount === 0 ? 'نوبتی نیست' : '—', 15, { bold: true }),
        doctorChatsChip(unreadChats),
      ),
      medium: column(
        text(headline, 16, { bold: true }),
        nextLine ? gap(4) : null,
        nextLine ? text(nextLine, 13, { maxLines: 1 }) : null,
        unreadChats > 0 ? gap(8) : null,
        doctorChatsChip(unreadChats),
      ),
    },
  };
};

/** Doctor, second kind: unread chats only. */
export const buildChatsWidget = (unreadChats: number): WidgetSpec => ({
  v: 1,
  title: 'گفتگوها',
  url: CHATS_URL,
  views: {
    small: column(
      text('گفتگوها', 12),
      unreadChats > 0 ? text(fa(unreadChats), 26, { bold: true }) : text('پیام تازه‌ای نیست', 14, { bold: true }),
    ),
    medium: column(
      text('گفتگوها', 16, { bold: true }),
      gap(4),
      text(unreadChats > 0 ? `${fa(unreadChats)} پیام خوانده‌نشده` : 'پیام تازه‌ای ندارید', 13),
    ),
  },
});

export interface PatientBook {
  from?: number;
  book_time_string?: string;
  book_status?: string | number;
  delete?: number | string;
  doctor?: { name?: string; family?: string; display_name?: string } | null;
  doctor_info?: { name?: string; family?: string } | null;
  center?: { name?: string } | null;
}

const NOT_VISITED = 'not_visited';

/** The earliest appointment still ahead (not deleted, not visited), as on the app's home card. */
export const pickNextBook = (books: unknown, nowSec = Date.now() / 1000): PatientBook | null => {
  if (!Array.isArray(books)) return null;
  return (
    (books as PatientBook[])
      .filter(b => b && Number(b.delete) !== 1 && String(b.book_status ?? '') === NOT_VISITED && Number(b.from) > nowSec)
      .sort((a, b) => Number(a.from) - Number(b.from))[0] ?? null
  );
};

const doctorName = (b: PatientBook) => {
  const d = b.doctor ?? b.doctor_info ?? null;
  const display = (b.doctor?.display_name ?? '').trim();
  const full = `${d?.name ?? ''} ${d?.family ?? ''}`.trim();
  const name = display || full;
  return !name || name.startsWith('دکتر') ? name : `دکتر ${name}`;
};

const PATIENT_URL = '/patient/appointments/';
const DAY = 24 * 3600;

/** Patient: the next appointment (with a live countdown within a day), else a way to book one. */
export const buildPatientWidget = (next: PatientBook | null, nowSec = Date.now() / 1000): WidgetSpec => {
  if (!next) {
    return {
      v: 1,
      title: 'نوبت بعدی',
      url: '/s/',
      views: {
        small: column(text('نوبت بعدی', 12), text('نوبتی ندارید', 14, { bold: true })),
        medium: column(text('نوبت فعالی ندارید', 15, { bold: true }), gap(6), chip('جستجوی پزشک', '/s/')),
      },
    };
  }
  const name = doctorName(next);
  const when = (next.book_time_string ?? '').trim();
  const soon = Number(next.from) - nowSec < DAY;
  const timer = soon ? { type: 'timer', until: Number(next.from) * 1000, size: 14, color: BRAND } : null;
  return {
    v: 1,
    title: 'نوبت بعدی',
    url: PATIENT_URL,
    views: {
      small: column(text('نوبت بعدی', 12), text(when || name, 14, { bold: true, maxLines: 2 }), timer),
      medium: column(
        text(name || 'نوبت بعدی', 15, { bold: true, maxLines: 1 }),
        gap(2),
        text(when, 13, { maxLines: 1 }),
        next.center?.name ? text(next.center.name, 12, { maxLines: 1 }) : null,
        timer ? gap(6) : null,
        timer,
      ),
    },
  };
};

export interface DoctorDay {
  todayCount: number | null;
  /** today's appointments, sorted by time */
  items: Array<{ from: number; book_time_string: string; patient_name: string }>;
  unreadChats: number;
  /** unix ms of the next midnight in Tehran: the day's widget ends there */
  dayEnds: number;
}

/** Doctor's day as a chain: each next appointment gives way to the following one when its time comes. */
export const buildDoctorDay = ({ todayCount, items, unreadChats, dayEnds }: DoctorDay, nowSec = Date.now() / 1000): WidgetSpec => {
  const ahead = items.filter(b => Number(b.from) > nowSec).slice(0, CHAIN);
  const links = ahead.map(b => ({
    ...buildDoctorWidget({ todayCount, next: { time: b.book_time_string, patient: b.patient_name }, unreadChats }),
    expires: Math.min(Number(b.from) * 1000, dayEnds),
  }));
  links.push({ ...buildDoctorWidget({ todayCount, next: null, unreadChats }), expires: dayEnds });
  return chain(links);
};

const HOUR = 3600;

/** Patient's next appointments as a chain: an appointment stays an hour past its time, then the following one. */
export const buildPatientChain = (books: unknown, nowSec = Date.now() / 1000): WidgetSpec => {
  const ahead: PatientBook[] = [];
  let from = nowSec;
  for (let i = 0; i < CHAIN; i++) {
    const next = pickNextBook(books, from);
    if (!next) break;
    ahead.push(next);
    from = Number(next.from);
  }
  return chain([
    ...ahead.map(b => ({ ...buildPatientWidget(b, nowSec), expires: (Number(b.from) + HOUR) * 1000 })),
    buildPatientWidget(null),
  ]);
};

/** A stable fingerprint: the same spec is not sent again. */
export const widgetHash = (spec: WidgetSpec) => {
  const s = JSON.stringify(spec);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return String(h >>> 0);
};
