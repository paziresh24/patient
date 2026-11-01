import moment from 'jalali-moment';
import type { AppointmentBook } from '../types';
import { bookDayTimestamp, dayStartTimestamp, jalaliMonths, jalaliWeekDaysFull, toPersianNumber } from './dates';

export type CalendarViewMode = 'day' | 'week' | 'month';

export const jalaliWeekDaysShort = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

/** index 0 = شنبه */
export const weekdayIndex = (ts: number): number => (moment(ts * 1000).day() + 1) % 7;

export const formatWeekdayLabel = (ts: number, style: 'short' | 'long' = 'short'): string =>
  (style === 'long' ? jalaliWeekDaysFull : jalaliWeekDaysShort)[weekdayIndex(ts)];

/** شنبه تا جمعه */
export function getWeekDayStarts(anchorTs: number): number[] {
  const m = moment(dayStartTimestamp(anchorTs) * 1000);
  const start = m.clone().subtract(weekdayIndex(anchorTs), 'days');
  return Array.from({ length: 7 }, (_, i) => Math.floor(start.clone().add(i, 'days').valueOf() / 1000));
}

export function getJalaliMonthDayStarts(year: number, month: number): number[] {
  const start = moment(`${year}/${month}/1`, 'jYYYY/jMM/jDD').startOf('day');
  const days = start.clone().endOf('jMonth').jDate();
  return Array.from({ length: days }, (_, i) => Math.floor(start.clone().add(i, 'days').valueOf() / 1000));
}

/** گرید ۶×۷ ماه — null برای خانه‌های خالی */
export function getMonthGridCells(year: number, month: number): Array<number | null> {
  const days = getJalaliMonthDayStarts(year, month);
  const leading = weekdayIndex(days[0]);
  const cells: Array<number | null> = [];
  for (let i = 0; i < leading; i += 1) cells.push(null);
  cells.push(...days);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** The month calendar always draws 6 week rows (nelson's 42 cells), the unused ones stay blank. */
export const getMonthGridCellsForAnchor = (anchorTs: number): Array<number | null> => {
  const m = moment(anchorTs * 1000);
  const cells = getMonthGridCells(m.jYear(), m.jMonth() + 1);
  while (cells.length < 42) cells.push(null);
  return cells.slice(0, 42);
};

/** Day-start timestamps loaded for the active day / week / month window. */
export function getCalendarViewDayStarts(anchorTs: number, view: CalendarViewMode): number[] {
  const anchor = dayStartTimestamp(anchorTs);
  if (view === 'day') return [anchor];
  if (view === 'week') return getWeekDayStarts(anchor);
  const m = moment(anchor * 1000);
  return getJalaliMonthDayStarts(m.jYear(), m.jMonth() + 1);
}

export function isCalendarDayInCurrentView(dayTs: number, anchorTs: number, view: CalendarViewMode): boolean {
  const day = dayStartTimestamp(dayTs);
  if (view === 'day') return day === dayStartTimestamp(anchorTs);
  return getCalendarViewDayStarts(anchorTs, view).includes(day);
}

export function formatCalendarPeriodLabel(anchorTs: number, mode: CalendarViewMode): string {
  const m = moment(anchorTs * 1000);
  if (mode === 'day') return `${toPersianNumber(m.jDate())} ${jalaliMonths[m.jMonth()]} ${toPersianNumber(m.jYear())}`;
  if (mode === 'week') {
    const week = getWeekDayStarts(anchorTs);
    const s = moment(week[0] * 1000);
    const e = moment(week[6] * 1000);
    if (s.jYear() === e.jYear() && s.jMonth() === e.jMonth()) {
      return `${toPersianNumber(s.jDate())} تا ${toPersianNumber(e.jDate())} ${jalaliMonths[s.jMonth()]} ${toPersianNumber(s.jYear())}`;
    }
    return `${toPersianNumber(s.jDate())} ${jalaliMonths[s.jMonth()]} تا ${toPersianNumber(e.jDate())} ${jalaliMonths[e.jMonth()]} ${toPersianNumber(e.jYear())}`;
  }
  return `${jalaliMonths[m.jMonth()]} ${toPersianNumber(m.jYear())}`;
}

export function shiftCalendarAnchor(anchorTs: number, mode: CalendarViewMode, delta: number): number {
  const m = moment(anchorTs * 1000);
  if (mode === 'day') return Math.floor(m.add(delta, 'days').startOf('day').valueOf() / 1000);
  if (mode === 'week') return Math.floor(m.add(delta * 7, 'days').startOf('day').valueOf() / 1000);
  return Math.floor(m.add(delta, 'jMonth').startOf('jMonth').valueOf() / 1000);
}

export const jalaliDayNumber = (ts: number): number => moment(ts * 1000).jDate();

export function bookTimeLabel(from?: number): string {
  if (!from) return '';
  const m = moment(from * 1000);
  return toPersianNumber(`${String(m.hours()).padStart(2, '0')}:${String(m.minutes()).padStart(2, '0')}`);
}

export const bookTimeRangeLabel = (from?: number, to?: number): string =>
  from ? `${bookTimeLabel(from)} – ${bookTimeLabel(to ?? from + 1800)}` : '';

export const booksForDay = (books: AppointmentBook[], dayTs: number): AppointmentBook[] =>
  books.filter(b => bookDayTimestamp(b) === dayTs);

// ---- day timeline layout (port of nelson calendarHelpers) ---------------------------------------------

export const TIMELINE_HOUR_START = 0;
export const TIMELINE_HOUR_END = 24;
export const TIMELINE_HOUR_HEIGHT = 72;
const MAX_VISIBLE_DURATION_SEC = 10800;

export function eventTopPx(from: number, hourStart = TIMELINE_HOUR_START, hourHeight = TIMELINE_HOUR_HEIGHT): number {
  const m = moment(from * 1000);
  const minutes = m.hours() * 60 + m.minutes() - hourStart * 60;
  return Math.max(0, (minutes / 60) * hourHeight);
}

export function eventHeightPx(from: number, to: number | undefined, hourHeight = TIMELINE_HOUR_HEIGHT, mode: 'day' | 'week' = 'day'): number {
  let durationSec = (to ?? from + 1800) - from;
  if (durationSec <= 0) durationSec = 1800;
  if (durationSec > MAX_VISIBLE_DURATION_SEC) durationSec = 1800;
  const raw = (durationSec / 3600) * hourHeight;
  return mode === 'week' ? Math.max(22, raw - 3) : Math.max(22, raw);
}

export function currentTimeTopPx(hourStart = TIMELINE_HOUR_START, hourEnd = TIMELINE_HOUR_END, hourHeight = TIMELINE_HOUR_HEIGHT): number | null {
  const m = moment();
  const h = m.hours();
  if (h < hourStart || h >= hourEnd) return null;
  return ((h * 60 + m.minutes() - hourStart * 60) / 60) * hourHeight;
}

export type CalendarEventLayout = {
  book: AppointmentBook;
  top: number;
  height: number;
  column: number;
  columnCount: number;
};

const layoutEnd = (from: number, to?: number): number => {
  const end = to ?? from + 1800;
  if (end <= from) return from + 1800;
  if (end - from > MAX_VISIBLE_DURATION_SEC) return from + 1800;
  return end;
};

/** Overlapping appointments share the width side by side (clusters → columns). */
export function layoutCalendarDayEvents(books: AppointmentBook[]): CalendarEventLayout[] {
  type Ev = CalendarEventLayout & { start: number; end: number };
  const events: Ev[] = books
    .filter(b => b.from)
    .map(book => ({
      book,
      start: book.from!,
      end: layoutEnd(book.from!, book.to),
      top: eventTopPx(book.from!),
      height: eventHeightPx(book.from!, book.to),
      column: 0,
      columnCount: 1,
    }))
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const clusters: Ev[][] = [];
  let cluster: Ev[] = [];
  let clusterEnd = 0;
  for (const ev of events) {
    if (cluster.length === 0 || ev.start < clusterEnd) {
      cluster.push(ev);
      clusterEnd = Math.max(clusterEnd, ev.end);
    } else {
      clusters.push(cluster);
      cluster = [ev];
      clusterEnd = ev.end;
    }
  }
  if (cluster.length) clusters.push(cluster);

  const result: CalendarEventLayout[] = [];
  for (const group of clusters) {
    const columnEnds: number[] = [];
    for (const ev of group) {
      let col = columnEnds.findIndex(end => end <= ev.start);
      if (col === -1) {
        col = columnEnds.length;
        columnEnds.push(ev.end);
      } else {
        columnEnds[col] = ev.end;
      }
      ev.column = col;
    }
    const columnCount = Math.max(1, columnEnds.length);
    for (const ev of group) result.push({ book: ev.book, top: ev.top, height: ev.height, column: ev.column, columnCount });
  }
  return result;
}

export type CalendarTimedRenderItem =
  | { kind: 'event'; layout: CalendarEventLayout }
  | { kind: 'overflow'; key: string; top: number; height: number; hiddenCount: number; hiddenBooks: AppointmentBook[] };

/** Week view: time-accurate positions, one column per day (no side-by-side split). */
export function layoutWeekCalendarEvents(books: AppointmentBook[]): CalendarEventLayout[] {
  return books
    .filter(b => b.from)
    .map(book => ({ book, top: eventTopPx(book.from!), height: eventHeightPx(book.from!, book.to, TIMELINE_HOUR_HEIGHT, 'week'), column: 0, columnCount: 1 }))
    .sort((a, b) => a.top - b.top || (a.book.from ?? 0) - (b.book.from ?? 0));
}

export type WeekPackOptions = { maxVisiblePerHour: number; compactEventHeightPx: number; eventGapPx: number; overflowHeightPx: number };

/**
 * Week view (nelson's Google-Calendar density): inside one clock hour show a few readable chips stacked at the hour
 * line and summarize the rest as «+N».
 */
export function buildWeekHourPackedRenderItems(
  layouts: CalendarEventLayout[],
  { maxVisiblePerHour, compactEventHeightPx, eventGapPx, overflowHeightPx }: WeekPackOptions,
  hourStart = TIMELINE_HOUR_START,
  hourHeight = TIMELINE_HOUR_HEIGHT,
): CalendarTimedRenderItem[] {
  const buckets = new Map<number, CalendarEventLayout[]>();
  for (const layout of layouts) {
    if (!layout.book.from) continue;
    const hour = hourStart + Math.floor(Math.max(0, layout.top) / hourHeight);
    const list = buckets.get(hour);
    if (list) list.push(layout);
    else buckets.set(hour, [layout]);
  }

  const items: CalendarTimedRenderItem[] = [];
  Array.from(buckets.keys())
    .sort((a, b) => a - b)
    .forEach(hour => {
      const bucket = [...(buckets.get(hour) ?? [])].sort((a, b) => (a.book.from ?? 0) - (b.book.from ?? 0));
      if (bucket.length <= maxVisiblePerHour) {
        bucket.forEach(layout => items.push({ kind: 'event', layout: { ...layout, column: 0, columnCount: 1 } }));
        return;
      }
      const packTop = Math.max(0, (hour - hourStart) * hourHeight);
      const visible = bucket.slice(0, maxVisiblePerHour);
      const hidden = bucket.slice(maxVisiblePerHour);
      const rowHeight = Math.max(
        20,
        Math.min(compactEventHeightPx, Math.floor((hourHeight - overflowHeightPx - (maxVisiblePerHour - 1) * eventGapPx) / maxVisiblePerHour)),
      );
      visible.forEach((layout, index) => {
        items.push({ kind: 'event', layout: { ...layout, top: packTop + index * (rowHeight + eventGapPx), height: rowHeight, column: 0, columnCount: 1 } });
      });
      items.push({
        kind: 'overflow',
        key: `overflow-hour-${hour}-${hidden.map(layout => layout.book.id).join('-')}`,
        top: packTop + visible.length * (rowHeight + eventGapPx),
        height: overflowHeightPx,
        hiddenCount: hidden.length,
        hiddenBooks: hidden.map(layout => layout.book),
      });
    });
  return items;
}

export const CALENDAR_BOOK_SLOT_MINUTES = 30;

/** Y inside the grid → snapped bookable time range */
export function calendarClickYToBookSlot(yPx: number): { fromTime: string; toTime: string } {
  const absoluteMinutes = TIMELINE_HOUR_START * 60 + (yPx / TIMELINE_HOUR_HEIGHT) * 60;
  const snapped = Math.round(absoluteMinutes / CALENDAR_BOOK_SLOT_MINUTES) * CALENDAR_BOOK_SLOT_MINUTES;
  const maxStart = TIMELINE_HOUR_END * 60 - CALENDAR_BOOK_SLOT_MINUTES;
  const clamped = Math.max(TIMELINE_HOUR_START * 60, Math.min(maxStart, snapped));
  const pad = (n: number) => String(n).padStart(2, '0');
  const toTotal = clamped + CALENDAR_BOOK_SLOT_MINUTES;
  return {
    fromTime: `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`,
    toTime: `${pad(Math.floor(toTotal / 60))}:${pad(toTotal % 60)}`,
  };
}
