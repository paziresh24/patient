import { digitsEnToFa } from '@persian-tools/persian-tools';
import type { OpeningQueueTicket, OpeningQueueWindow } from '@/common/apis/services/booking/openingQueue';
import { CENTERS } from '@/common/types/centers';
import { tehranGregorianDateKey } from '@/modules/profile/utils/formatOnlineVisitApproxTime';

/**
 * Opening queue (the queue service's doctor list, GET /doctors): what the time step shows for an in-person center while the
 * queue service says its opening is on (see common/apis/services/booking/openingQueue.ts).
 *
 *   before      entry not open yet: the patient is picked, the button waits for the opening
 *   open        entry open: one tap enters the picked patient
 *   closed      entry closed and this account did not enter: turns left over open the usual way at result_at
 *   waiting     entered: the result comes at result_at, on this page
 *   booked      the turn is booked for the locked patient
 *   not_booked  final: this entry ends without a turn (the turns of this opening are all taken)
 *
 * Nothing here knows a place, a count of turns or of people: the service never sends them.
 */
export type OpeningQueuePhase = 'loading' | 'before' | 'open' | 'closed' | 'waiting' | 'booked' | 'not_booked';

export const openingQueuePhase = ({
  window,
  ticket,
  closedByService,
  now,
}: {
  window?: OpeningQueueWindow | null;
  ticket?: OpeningQueueTicket | null;
  /** the service refused an entry as closed (its clock wins over this device's) */
  closedByService?: boolean;
  now: number;
}): OpeningQueuePhase => {
  if (ticket) return ticket.state;
  if (closedByService) return 'closed';
  if (!window) return 'loading';
  const opensAt = Date.parse(window.opens_at);
  const closesAt = Date.parse(window.closes_at);
  if (!Number.isFinite(opensAt) || !Number.isFinite(closesAt)) return 'loading';
  if (now < opensAt) return 'before';
  if (now < closesAt) return 'open';
  return 'closed';
};

/**
 * The first result read is spread over this many ms after result_at. The order was fixed at entry, so asking a
 * few seconds later costs the patient nothing and the reads do not all land on one second.
 */
export const RESULT_SPREAD_MS = 6_000;
/** Next read when the result is not ready yet (or the read failed). */
export const RESULT_RETRY_MS = 5_000;

/**
 * How long after result_at a patient who comes back (closed tab, crashed browser, Back, another device) still
 * gets the answer of their own entry on this page, instead of the normal time step with nothing to explain it.
 */
export const RESULT_RECALL_MS = 60 * 60_000;

/**
 * The opening is over (window.active false) and its result is recent: this account's ticket is asked once more.
 * Without a ticket the normal time step takes over, exactly as it does for a center that has no queue.
 */
export const resultStillRecallable = (window: OpeningQueueWindow | null | undefined, now: number) => {
  if (!window || window.active) return false;
  const resultAt = Date.parse(window.result_at);
  return Number.isFinite(resultAt) && now >= resultAt && now - resultAt <= RESULT_RECALL_MS;
};

/** Stable per ticket (no Math.random): a reload asks at the same moment as before. */
const spreadOf = (ticketId: string) => {
  let hash = 0;
  for (let i = 0; i < ticketId.length; i += 1) hash = (hash * 31 + ticketId.charCodeAt(i)) >>> 0;
  return hash % RESULT_SPREAD_MS;
};

export const resultAskAt = (ticket: Pick<OpeningQueueTicket, 'ticket_id' | 'result_at'>) => {
  const resultAt = Date.parse(ticket.result_at);
  return (Number.isFinite(resultAt) ? resultAt : 0) + spreadOf(ticket.ticket_id);
};

/**
 * When a page without a ticket asks whether the opening is over, after result_at. Everyone who came late waits on
 * «closed» and then takes the normal time step (getFreeTurn): asked at the same second, they were one more wave at
 * 8:02:01. Spread like the results, stable per browser (its terminal id), a second after result_at at the earliest.
 */
export const queueHandoverAt = (resultAt: number, browserKey: string) =>
  (Number.isFinite(resultAt) ? resultAt : 0) + 1_000 + spreadOf(browserKey);

/**
 * How long the page waits before it reads the queue's clock again: until just after that clock's next whole
 * second. Every device then counts down in step, and entry opens on the second for all of them, not up to a
 * second late for some (the order of entry is the order of turns).
 */
export const TICK_SLACK_MS = 20;
export const untilNextSecond = (now: number) => 1000 - (((now % 1000) + 1000) % 1000) + TICK_SLACK_MS;

const clockFormat = new Intl.DateTimeFormat('fa-IR', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Tehran' });
const dayFormat = new Intl.DateTimeFormat('fa-IR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Tehran' });
const weekdayFormat = new Intl.DateTimeFormat('fa-IR', { weekday: 'long', timeZone: 'Asia/Tehran' });

/** «۸:۰۲» in Tehran time. */
export const tehranClock = (at: number | string) => clockFormat.format(new Date(at));

/** The way a time is said in a sentence: «۸» for a whole hour («ساعت ۸»), «۸:۳۰» otherwise. */
export const tehranClockShort = (at: number | string) => tehranClock(at).replace(/:۰۰$/, '');

/** «شنبه» in Tehran time. */
export const tehranWeekday = (at: number | string) => weekdayFormat.format(new Date(at));

/** «شنبه ۲۳ آبان، ساعت ۱۰:۴۰» in Tehran time. */
export const tehranDayAndClock = (at: number | string) => `${dayFormat.format(new Date(at))}، ساعت ${tehranClock(at)}`;

/** «شنبه ۳۰ آبان، ساعت ۸» in Tehran time: a day and the time as it is said. */
export const tehranDayAndClockShort = (at: number | string) => `${dayFormat.format(new Date(at))}، ساعت ${tehranClockShort(at)}`;

const DAY_MS = 24 * 60 * 60_000;
/** Days since the epoch of the Tehran calendar date: two of them subtract to whole days, whatever the hour. */
const tehranDayNumber = (at: number) => Date.parse(`${tehranGregorianDateKey(at)}T00:00:00Z`) / DAY_MS;

/**
 * The day a wait ends, as it is said on the day the wait starts («تا … صبر کنید»): «فردا», the weekday within the
 * week, «شنبهٔ هفتهٔ بعد» for the same weekday a week on (a bare «شنبه» said on a Saturday is read both ways), the
 * day with its date further out. null when that day is today or past: the sentence then names no day.
 */
export const tehranWaitDay = (at: number, now: number): string | null => {
  if (!Number.isFinite(at) || !Number.isFinite(now)) return null;
  const days = tehranDayNumber(at) - tehranDayNumber(now);
  if (days < 1) return null;
  if (days === 1) return 'فردا';
  if (days < 7) return tehranWeekday(at);
  if (days === 7) return `${tehranWeekday(at)}ٔ هفتهٔ بعد`;
  return dayFormat.format(new Date(at));
};

/** «۰۱:۲۳» until the opening (whole seconds, never below zero). */
export const formatUntil = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const pad = (value: number) => `${value}`.padStart(2, '0');
  return digitsEnToFa(`${pad(Math.floor(total / 60))}:${pad(total % 60)}`);
};

/** «۴۷ ثانیه» / «۲ دقیقه و ۵ ثانیه» left (whole seconds, never below zero). */
export const formatLeft = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (!minutes) return `${digitsEnToFa(seconds)} ثانیه`;
  return seconds ? `${digitsEnToFa(minutes)} دقیقه و ${digitsEnToFa(seconds)} ثانیه` : `${digitsEnToFa(minutes)} دقیقه`;
};

/** How long entry stays open, as it is said: «یک دقیقه» for 60 s, otherwise «۲ دقیقه» / «۱ دقیقه و ۳۰ ثانیه». */
export const formatEntryLength = (ms: number) => (ms === 60_000 ? 'یک دقیقه' : formatLeft(ms));

/** How much of the way from `from` to `to` has passed at `now`, 0 to 1. */
export const progressBetween = (now: number, from: number, to: number) => {
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return now >= to ? 1 : 0;
  return Math.min(1, Math.max(0, (now - from) / (to - from)));
};

/**
 * The fill of the opening's timeline (its three marks: entry opens, entry closes, result): 0 until entry opens,
 * half when it closes, full at the result. Only the three times of the window, never a place in the queue.
 */
export const openingProgress = (window: Pick<OpeningQueueWindow, 'opens_at' | 'closes_at' | 'result_at'>, now: number) => {
  const closesAt = Date.parse(window.closes_at);
  return (progressBetween(now, Date.parse(window.opens_at), closesAt) + progressBetween(now, closesAt, Date.parse(window.result_at))) / 2;
};

/** Fields of hooks/booking.ts that the page sets per booking, never from the person. */
const BOOKING_FIELDS = [
  'first_name',
  'last_name',
  'father_name',
  'birth_date',
  'gender',
  'cell',
  'selected_user_id',
  'is_foreigner',
  'national_code',
  'cell_country_prefix',
  'is_webview',
];
const NOT_SENT = new Set([
  'name',
  'family',
  'id',
  'messengerType',
  'is_doctor',
  'country_code_id',
  'username',
  'provider',
  'image',
  'profile',
]);

/**
 * The booking form of a person, exactly as modules/booking/hooks/booking.ts sends it with «ثبت نوبت» (the in-person
 * path of views/index.tsx: insurance -1 means none), so the queue service books the turn the way the page would:
 * the named fields, then every other plain field of the person (insurance and the like) under its own name.
 */
export const queueBookingForm = (user: Record<string, any>, { isWebView }: { isWebView: boolean }): Record<string, string | number> => {
  const named: Record<string, any> = {
    is_webview: isWebView ? 1 : 0,
    first_name: user.name,
    last_name: user.family,
    father_name: user.father_name,
    birth_date: user.birth_date,
    gender: user.gender,
    // the account's own cell comes without its 0 (booking.ts adds it); a patient from the list may carry it already
    cell: user.cell ? (String(user.cell).startsWith('0') ? String(user.cell) : `0${user.cell}`) : user.cell,
    selected_user_id: user.id,
    // as booking.ts: only when set, and as it came: «true» for the account, «0»/«1» for a patient from the list
    // (a «0» there is a string, so it is sent, and it means not foreign)
    is_foreigner: user.is_foreigner ? (typeof user.is_foreigner === 'boolean' ? 'true' : user.is_foreigner) : undefined,
    national_code: user.national_code,
    ...(!user.cell && { cell_country_prefix: 1 }),
  };
  const form: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(named)) {
    if (value !== undefined && value !== null && value !== '') form[key] = value;
  }
  for (const [key, value] of Object.entries(user)) {
    if (BOOKING_FIELDS.includes(key) || NOT_SENT.has(key) || value === undefined || value === null || value === '') continue;
    if (key === 'insurance_id' && Number(value) === -1) continue;
    if (typeof value === 'string' || typeof value === 'number') form[key] = value;
    if (typeof value === 'boolean') form[key] = String(value);
  }
  return form;
};

/**
 * The queue service turns this person away (422 national_code) the moment the button is pressed: not foreign and no
 * ten-digit national code in the form above. The page says it while the patient is picked, before entry opens (a tester
 * learnt it only from a toast at 8:00, in the one minute entry stays open). The same rule as the service's cleanForm.
 */
export const queueNeedsNationalCode = (user: Record<string, any> | undefined | null) => {
  if (!user?.id) return false;
  const form = queueBookingForm(user, { isWebView: false });
  const foreign = ['1', 'true'].includes(String(form.is_foreigner ?? '').toLowerCase());
  return !foreign && !/^\d{10}$/.test(String(form.national_code ?? ''));
};

/**
 * How far a day is, next to its date («سه‌شنبه ۲۶ آبان» alone sent a tester counting days): «امروز», «فردا», «۳ روز
 * دیگر». null for a past day.
 */
export const tehranDaysAway = (at: number, now: number): string | null => {
  if (!Number.isFinite(at) || !Number.isFinite(now)) return null;
  const days = tehranDayNumber(at) - tehranDayNumber(now);
  if (days < 0) return null;
  if (days === 0) return 'امروز';
  if (days === 1) return 'فردا';
  return `${digitsEnToFa(days)} روز دیگر`;
};

/** How early before its opening an in-person center can be chosen, so the patient is picked before entry opens. */
export const QUEUE_EARLY_CHOICE_MS = 60 * 60_000;

/**
 * Center step, queue flag on: an in-person center whose opening (freeturns_info.available_time) is less than an
 * hour away is clickable already. The time step then asks the queue service; a center without a queue gets the
 * same «not open yet» answer as today.
 */
export const letOpeningCentersInEarly = <
  T extends {
    id?: string;
    isAvailable?: boolean;
    isDisable?: boolean;
    freeturn?: unknown;
    freeturns_info?: { available_time?: unknown }[];
  },
>(
  centers: T[],
  nowMs: number,
): T[] =>
  centers.map(center => {
    const opensAt = center.freeturns_info?.[0]?.available_time;
    if (center.isAvailable !== false || center.isDisable || String(center.id) === CENTERS.CONSULT || typeof opensAt !== 'number')
      return center;
    const left = opensAt * 1000 - nowMs;
    // no «اولین نوبت خالی» on the card: the queue decides which turn, a time here would be a promise
    return left > 0 && left <= QUEUE_EARLY_CHOICE_MS ? { ...center, isAvailable: true, freeturn: undefined } : center;
  });
