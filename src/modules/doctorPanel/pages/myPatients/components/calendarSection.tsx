import classNames from '@/common/utils/classNames';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Eye, RotateCw, SearchX, Stethoscope, Video } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { t, tf } from '../messages';
import { useMyPatients } from '../myPatientsContext';
import type { AppointmentBook } from '../types';
import {
  bookTimeLabel,
  bookTimeRangeLabel,
  buildWeekHourPackedRenderItems,
  calendarClickYToBookSlot,
  currentTimeTopPx,
  eventHeightPx,
  eventTopPx,
  formatCalendarPeriodLabel,
  formatWeekdayLabel,
  getMonthGridCellsForAnchor,
  getWeekDayStarts,
  jalaliDayNumber,
  jalaliWeekDaysShort,
  layoutCalendarDayEvents,
  layoutWeekCalendarEvents,
  shiftCalendarAnchor,
  TIMELINE_HOUR_END,
  TIMELINE_HOUR_HEIGHT,
  TIMELINE_HOUR_START,
} from '../utils/calendar';
import type { CalendarViewMode } from '../utils/calendar';
import { bookDayTimestamp, formatClock, formatJalaliDayWithWeekday, getTodayStart, toPersianNumber } from '../utils/dates';
import { displayPatientNationalCode } from '../utils/mobile';
import { formatBookDisplayName } from '../utils/patient';
import { CALENDAR_STATUS_KEYS, isOnlineAppointmentBook, resolveCalendarStatusKey } from '../utils/status';
import type { CalendarStatusKey } from '../utils/status';
import type { CalendarStatusPalette } from '../utils/statusColors';
import { PanelTextButton } from '../../../components/ui';
import { EmptyCard } from './ui';

// nelson: gutter 44px + seven 88px day columns on a phone, one scroller for both axes (sticky header + gutter)
const GUTTER_PX = 44;
const DAY_COL_PX = 88;
const HOURS = Array.from({ length: TIMELINE_HOUR_END - TIMELINE_HOUR_START }, (_, i) => TIMELINE_HOUR_START + i);
const JUMP_VIEW_INSET_PX = 72;
const JUMP_EDGE_TOLERANCE_PX = 10;
const WEEK_EVENT_MIN_HEIGHT_PX = 22;
const DAY_EVENT_MIN_HEIGHT_PX = 24;
const WEEK_EDGE_PX = 5;
const DAY_EDGE_PX = 6;
const WEEK_PACK = { maxVisiblePerHour: 2, compactEventHeightPx: 22, eventGapPx: 2, overflowHeightPx: 18 };
const SCROLLER_STYLE: CSSProperties = { maxHeight: 'min(72vh, 640px)', minHeight: 320 };
const STICKY_GUTTER_STYLE: CSSProperties = { position: 'sticky', insetInlineStart: 0, zIndex: 6, backgroundColor: '#fff' };

type Palettes = Record<CalendarStatusKey, CalendarStatusPalette>;
type EmptySlot = { dayTimestamp: number; fromTime: string; toTime: string };

const stateLabel = (key: CalendarStatusKey) => t('calendarSidebar', `status_${key}` as 'status_waiting');

const ServiceIcon = ({ book, size, className }: { book: AppointmentBook; size: number; className?: string }) =>
  isOnlineAppointmentBook(book) ? (
    <Video size={size} strokeWidth={1.8} className={className} aria-hidden />
  ) : (
    <Stethoscope size={size} strokeWidth={1.8} className={className} aria-hidden />
  );

// ---- day / week timeline ---------------------------------------------------------------------------------

type JumpState = { count: number; show: boolean; dir: 'above' | 'below'; target: number };
const EMPTY_JUMP: JumpState = { count: 0, show: false, dir: 'below', target: 0 };

const Timeline = memo(function Timeline({
  view,
  anchor,
  books,
  loadingDays,
  failedDays,
  focusId,
  palettes,
  nowSec,
  holidayTitleByDay,
  onSelectDay,
  onRetryDay,
  onSelectBook,
  onSelectEmptySlot,
}: {
  view: 'day' | 'week';
  anchor: number;
  books: AppointmentBook[];
  loadingDays: ReadonlySet<number>;
  failedDays: ReadonlySet<number>;
  focusId: string | null;
  palettes: Palettes;
  nowSec: number;
  holidayTitleByDay: ReadonlyMap<number, string>;
  onSelectDay: (dayTs: number) => void;
  onRetryDay: (dayTs: number) => void;
  onSelectBook: (book: AppointmentBook) => void;
  onSelectEmptySlot?: (slot: EmptySlot) => void;
}) {
  const isWeek = view === 'week';
  const scrollRef = useRef<HTMLDivElement>(null);
  const didNowScroll = useRef(false);
  const lastFocusScrolled = useRef('');
  const [jump, setJump] = useState<JumpState>(EMPTY_JUMP);
  const today = getTodayStart();
  const days = useMemo(() => (isWeek ? getWeekDayStarts(anchor) : [anchor]), [isWeek, anchor]);
  const anyLoading = days.some(dayTs => loadingDays.has(dayTs));
  const nowTop = currentTimeTopPx();
  const showNowLine = days.includes(today) && nowTop != null && !loadingDays.has(today);
  const gridHeight = HOURS.length * TIMELINE_HOUR_HEIGHT;
  const trackWidth = GUTTER_PX + 7 * DAY_COL_PX;

  const layoutsByDay = useMemo(() => {
    const map = new Map<number, ReturnType<typeof buildWeekHourPackedRenderItems>>();
    if (isWeek) {
      days.forEach(dayTs =>
        map.set(dayTs, buildWeekHourPackedRenderItems(layoutWeekCalendarEvents(books.filter(b => bookDayTimestamp(b) === dayTs)), WEEK_PACK)),
      );
    }
    return map;
  }, [books, days, isWeek]);
  const dayLayouts = useMemo(
    () => (isWeek ? [] : layoutCalendarDayEvents(books.filter(b => bookDayTimestamp(b) === anchor))),
    [books, anchor, isWeek],
  );

  // selected day's timed appointments (the «N نوبت» jump chip leads back to them when none is on screen)
  const positions = useMemo(
    () =>
      books
        .filter(book => book.from && bookDayTimestamp(book) === anchor)
        .map(book => ({
          top: eventTopPx(book.from!),
          height: eventHeightPx(book.from!, book.to, TIMELINE_HOUR_HEIGHT, isWeek ? 'week' : 'day'),
        }))
        .sort((a, b) => a.top - b.top),
    [books, anchor, isWeek],
  );

  const headerOffset = useCallback(() => {
    if (!isWeek) return 0;
    const header = scrollRef.current?.querySelector('[data-week-header]');
    return header instanceof HTMLElement ? header.offsetHeight : 0;
  }, [isWeek]);

  const scrollColumnIntoView = useCallback(
    (dayTs: number, behavior: 'auto' | 'smooth') => {
      const scroller = scrollRef.current;
      const col = scroller?.querySelector(`[data-week-day-ts="${dayTs}"]`);
      if (!scroller || !(col instanceof HTMLElement)) return;
      const s = scroller.getBoundingClientRect();
      const c = col.getBoundingClientRect();
      scroller.scrollBy({ left: c.left + c.width / 2 - (s.left + s.width / 2), behavior });
    },
    [],
  );

  useEffect(() => {
    didNowScroll.current = false;
  }, [view, anchor]);

  // open on the current time when today is on screen (other days open at the top, like nelson)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !showNowLine || nowTop == null || didNowScroll.current) return;
    const target = Math.max(0, headerOffset() + nowTop - JUMP_VIEW_INSET_PX);
    if (Math.abs(el.scrollTop - target) > 40) el.scrollTop = target;
    didNowScroll.current = true;
  }, [showNowLine, nowTop, headerOffset, view, anchor]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const update = () => {
      const offset = headerOffset();
      const viewTop = el.scrollTop + JUMP_EDGE_TOLERANCE_PX;
      const viewBottom = el.scrollTop + el.clientHeight - JUMP_EDGE_TOLERANCE_PX;
      const count = positions.length;
      let visible = 0;
      positions.forEach(pos => {
        const absTop = offset + pos.top;
        if (absTop + pos.height >= viewTop && absTop <= viewBottom) visible += 1;
      });
      const mid = count > 0 ? positions[Math.ceil(count / 2) - 1] : null;
      const midAbsTop = mid ? offset + mid.top : null;
      setJump({
        count,
        show: count > 0 && visible === 0 && midAbsTop != null,
        dir: midAbsTop != null && midAbsTop < viewTop ? 'above' : 'below',
        target: midAbsTop != null ? Math.max(0, midAbsTop - JUMP_VIEW_INSET_PX) : 0,
      });
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      observer?.disconnect();
    };
  }, [positions, anyLoading, headerOffset]);

  // week: keep the selected day's column centred in the horizontal scroller
  useEffect(() => {
    if (!isWeek) return undefined;
    const target = days.includes(anchor) ? anchor : today;
    const id = window.requestAnimationFrame(() => scrollColumnIntoView(target, 'auto'));
    return () => window.cancelAnimationFrame(id);
  }, [isWeek, anchor, days, today, scrollColumnIntoView]);

  // search focus: bring the matched appointment into view (waits for the day to finish loading)
  useEffect(() => {
    if (!focusId) {
      lastFocusScrolled.current = '';
      return undefined;
    }
    if (lastFocusScrolled.current === focusId) return undefined;
    let cancelled = false;
    let attempts = 0;
    const run = () => {
      if (cancelled || lastFocusScrolled.current === focusId) return;
      const scroller = scrollRef.current;
      const el = scroller?.querySelector(`[data-gcal-id="${CSS.escape(focusId)}"]`);
      if (scroller && el instanceof HTMLElement) {
        const col = el.closest('[data-week-day-ts]');
        if (col instanceof HTMLElement && col.dataset.weekDayTs) scrollColumnIntoView(Number(col.dataset.weekDayTs), 'smooth');
        const next = scroller.scrollTop + (el.getBoundingClientRect().top - scroller.getBoundingClientRect().top) - JUMP_VIEW_INSET_PX;
        scroller.scrollTo({ top: Math.max(0, next), behavior: 'smooth' });
        lastFocusScrolled.current = focusId;
        return;
      }
      if (attempts < 12) {
        attempts += 1;
        window.requestAnimationFrame(run);
      }
    };
    const frame = window.requestAnimationFrame(run);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [focusId, books, anchor, view, loadingDays, scrollColumnIntoView]);

  const pickSlot = (dayTs: number, y: number) => {
    onSelectEmptySlot?.({ dayTimestamp: dayTs, ...calendarClickYToBookSlot(y) });
  };

  const renderGutter = () => (
    <div
      className="relative"
      style={{ height: gridHeight, ...(isWeek ? STICKY_GUTTER_STYLE : {}) }}
    >
      {HOURS.map(h => (
        <span
          key={h}
          aria-hidden
          className="absolute end-1 -translate-y-1/2 whitespace-nowrap text-[11px] tabular-nums text-[#8a8a8a]"
          style={{ top: (h - TIMELINE_HOUR_START) * TIMELINE_HOUR_HEIGHT }}
        >
          {toPersianNumber(`${String(h).padStart(2, '0')}:00`)}
        </span>
      ))}
    </div>
  );

  const renderSkeleton = (seed: number) =>
    [0, 1, 2, 3, 4].map(i => (
      <div
        key={i}
        aria-hidden
        data-skeleton
        className="absolute animate-pulse rounded-lg bg-gray-200"
        style={{ top: 40 + i * 52 + (seed % 4) * 10, height: 36 + (i % 2) * 8, insetInlineStart: 12, insetInlineEnd: 6 }}
      />
    ));

  const renderWeekEvents = (dayTs: number) =>
    (layoutsByDay.get(dayTs) ?? []).map((item, index) => {
      if (item.kind === 'overflow') {
        return (
          <button
            key={item.key}
            type="button"
            onClick={event => {
              event.stopPropagation();
              onSelectDay(dayTs);
            }}
            title={item.hiddenBooks.map(book => formatBookDisplayName(book)).join(' · ')}
            aria-label={tf('calendar', 'moreAppointments', { count: toPersianNumber(item.hiddenCount) })}
            className="absolute flex items-center justify-start rounded-[5px] border border-[#e2e8f0] bg-[#f1f3f4]/95 px-[5px] text-[11px] font-bold tabular-nums leading-4 text-[#5f6368] active:bg-[#e8eaed]"
            style={{ top: Math.round(item.top), height: Math.max(18, Math.round(item.height)), insetInlineStart: WEEK_EDGE_PX, insetInlineEnd: WEEK_EDGE_PX, zIndex: 4 + index }}
          >
            {tf('calendar', 'moreInSlot', { count: toPersianNumber(item.hiddenCount) })}
          </button>
        );
      }
      const { layout } = item;
      const { book } = layout;
      if (!book.from) return null;
      const id = String(book.id);
      const palette = palettes[resolveCalendarStatusKey(book, nowSec)];
      const name = formatBookDisplayName(book);
      const range = bookTimeRangeLabel(book.from, book.to);
      return (
        <button
          key={id}
          type="button"
          data-gcal-id={id}
          onClick={event => {
            event.stopPropagation();
            onSelectBook(book);
          }}
          title={`${name}${range ? ` · ${range}` : ''}`}
          className={classNames('absolute flex items-center overflow-hidden rounded-[5px] px-[5px] text-start leading-[1.2] active:opacity-80', focusId === id && 'ring-2 ring-primary')}
          style={{
            top: Math.round(layout.top),
            height: Math.max(WEEK_EVENT_MIN_HEIGHT_PX, Math.round(layout.height)),
            insetInlineStart: WEEK_EDGE_PX,
            insetInlineEnd: WEEK_EDGE_PX,
            zIndex: 3 + index,
            backgroundColor: palette.bg,
            color: palette.fg,
            borderInlineStart: `2px solid ${palette.border}`,
            boxShadow: '0 1px 1px rgba(15,23,42,0.05)',
          }}
        >
          <span className="flex w-full min-w-0 items-center gap-1 overflow-hidden text-[10px]">
            <span className="shrink-0 font-medium tabular-nums opacity-90">{bookTimeLabel(book.from)}</span>
            <span className="min-w-0 flex-1 truncate">{name}</span>
            <ServiceIcon book={book} size={10} className="shrink-0 opacity-80" />
          </span>
        </button>
      );
    });

  const renderDayEvents = () =>
    dayLayouts.map((layout, index) => {
      const { book } = layout;
      if (!book.from) return null;
      const id = String(book.id);
      const key = resolveCalendarStatusKey(book, nowSec);
      const palette = palettes[key];
      const name = formatBookDisplayName(book);
      const range = bookTimeRangeLabel(book.from, book.to);
      const online = isOnlineAppointmentBook(book);
      const single = layout.columnCount === 1;
      const slot = `((100% - ${DAY_EDGE_PX * 2}px) / ${layout.columnCount})`;
      return (
        <button
          key={id}
          type="button"
          data-gcal-id={id}
          onClick={event => {
            event.stopPropagation();
            onSelectBook(book);
          }}
          title={`${name}${range ? ` · ${range}` : ''}`}
          className={classNames('absolute flex items-center overflow-hidden rounded-lg text-start active:opacity-80', focusId === id && 'ring-2 ring-primary')}
          style={{
            top: Math.round(layout.top),
            height: Math.max(DAY_EVENT_MIN_HEIGHT_PX, Math.round(layout.height)),
            insetInlineStart: `calc(${DAY_EDGE_PX}px + ${layout.column} * ${slot})`,
            width: `calc(${slot} - 2px)`,
            zIndex: 3 + index,
            padding: '0 7px',
            backgroundColor: palette.bg,
            color: palette.fg,
            borderInlineStart: `2px solid ${palette.border}`,
            boxShadow: '0 1px 2px rgba(15,23,42,0.05)',
          }}
        >
          {/* one row: time · status dot · name · service icon · status badge (nelson's day-block grid) */}
          <span
            className="grid w-full min-w-0 items-center gap-x-1.5 overflow-hidden"
            style={{ gridTemplateColumns: single ? '2.35rem 5px minmax(0,1fr) 1.125rem 4.75rem' : '2.35rem 5px minmax(0,1fr)' }}
          >
            <span className="justify-self-start whitespace-nowrap text-[11px] font-medium tabular-nums opacity-90">{bookTimeLabel(book.from)}</span>
            <span aria-hidden className="h-[5px] w-[5px] rounded-full" style={{ backgroundColor: palette.border }} />
            <span className="min-w-0 truncate text-[12px] font-medium" title={name}>
              {name}
            </span>
            {single ? (
              <>
                <span
                  className="flex items-center justify-center text-[#64748b]"
                  title={online ? t('common', 'onlineVisit') : t('common', 'inPerson')}
                  aria-label={online ? t('common', 'onlineVisit') : t('common', 'inPerson')}
                >
                  <ServiceIcon book={book} size={13} />
                </span>
                <span
                  className="flex min-h-[18px] items-center justify-center truncate rounded-[5px] px-1 text-[10px] font-medium"
                  style={{ backgroundColor: `color-mix(in srgb, ${palette.border} 22%, #fff)`, color: palette.fg }}
                >
                  {stateLabel(key)}
                </span>
              </>
            ) : null}
          </span>
        </button>
      );
    });

  const renderColumn = (dayTs: number) => {
    const loading = loadingDays.has(dayTs);
    const isToday = dayTs === today;
    const selected = isWeek && dayTs === anchor;
    const slotPickable = Boolean(onSelectEmptySlot) && !loading;
    return (
      <div
        key={dayTs}
        data-week-day-ts={isWeek ? dayTs : undefined}
        role={slotPickable ? 'button' : undefined}
        tabIndex={slotPickable ? 0 : undefined}
        aria-label={slotPickable ? t('calendar', 'emptySlotAria') : undefined}
        aria-busy={loading || undefined}
        className={classNames(
          'relative z-[1] min-w-0',
          slotPickable && 'cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary/40',
          isWeek && 'border-s border-[#e8eaed]',
          selected ? 'bg-primary/[0.04]' : isToday && isWeek ? 'bg-primary/[0.02]' : null,
        )}
        style={{ height: gridHeight }}
        onClick={
          slotPickable
            ? event => {
                if ((event.target as HTMLElement).closest('[data-gcal-id], [data-skeleton]')) return;
                pickSlot(dayTs, event.clientY - event.currentTarget.getBoundingClientRect().top);
              }
            : undefined
        }
        onKeyDown={
          slotPickable
            ? event => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                pickSlot(dayTs, TIMELINE_HOUR_HEIGHT * 3);
              }
            : undefined
        }
      >
        {isToday && showNowLine && nowTop != null ? (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 z-[8] h-0.5 bg-primary" style={{ top: nowTop }}>
            {!isWeek ? (
              <span className="absolute start-0.5 top-1/2 -translate-y-1/2 rounded bg-primary px-1 text-[10px] leading-4 tabular-nums text-white">
                {toPersianNumber(formatClock(nowSec))}
              </span>
            ) : null}
            <span className="absolute -end-px top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-primary" />
          </div>
        ) : null}
        {loading ? renderSkeleton(dayTs) : isWeek ? renderWeekEvents(dayTs) : renderDayEvents()}
      </div>
    );
  };

  const gridTemplateColumns = isWeek ? `${GUTTER_PX}px repeat(7, ${DAY_COL_PX}px)` : `${GUTTER_PX}px minmax(0, 1fr)`;
  const lineColor = (major: boolean) => (isWeek ? (major ? 'rgba(60,64,67,0.18)' : 'rgba(60,64,67,0.12)') : major ? 'rgba(60,64,67,0.06)' : 'rgba(60,64,67,0.04)');
  const halfColor = isWeek ? 'rgba(60,64,67,0.07)' : 'rgba(60,64,67,0.035)';

  const timeGrid = (
    <div className={classNames('relative', !isWeek && 'mx-auto max-w-[816px]')} style={{ display: 'grid', gridTemplateColumns, height: gridHeight, width: isWeek ? trackWidth : undefined }}>
      {renderGutter()}
      {days.map(renderColumn)}
      <div aria-hidden className="pointer-events-none absolute bottom-0 top-0 z-0" style={{ insetInlineStart: GUTTER_PX, insetInlineEnd: 0 }}>
        {HOURS.map(h => (
          <div key={h} className="absolute inset-x-0" style={{ top: (h - TIMELINE_HOUR_START) * TIMELINE_HOUR_HEIGHT, borderTop: `1px solid ${lineColor(h % 2 === 0)}` }} />
        ))}
        {HOURS.slice(0, -1).map(h => (
          <div
            key={`${h}-half`}
            className="absolute inset-x-0"
            style={{ top: (h - TIMELINE_HOUR_START) * TIMELINE_HOUR_HEIGHT + TIMELINE_HOUR_HEIGHT / 2, borderTop: `1px ${isWeek ? 'solid' : 'dashed'} ${halfColor}` }}
          />
        ))}
      </div>
    </div>
  );

  // a failed day load is announced (nelson only marks it in the month grid)
  if (!isWeek && failedDays.has(anchor)) {
    return (
      <EmptyCard tone="danger" title={t('calendar', 'dayLoadFailedRetry')}>
        <PanelTextButton icon={RotateCw} onClick={() => onRetryDay(anchor)}>{t('calendar', 'dayLoadFailed')}</PanelTextButton>
      </EmptyCard>
    );
  }

  return (
    <div className="relative min-w-0">
      <div ref={scrollRef} className="overflow-auto overscroll-contain bg-white" style={SCROLLER_STYLE} role={isWeek ? 'grid' : undefined} aria-label={isWeek ? t('calendar', 'week') : undefined} aria-busy={anyLoading || undefined}>
        {isWeek ? (
          <div style={{ width: trackWidth, minWidth: '100%' }}>
            <div data-week-header className="sticky top-0 z-[7] border-b border-black/[0.05] bg-white" style={{ display: 'grid', gridTemplateColumns, width: trackWidth }}>
              <div aria-hidden className="bg-white" style={{ position: 'sticky', insetInlineStart: 0, zIndex: 8 }} />
              {days.map(dayTs => {
                const isToday = dayTs === today;
                const selected = dayTs === anchor;
                const holiday = holidayTitleByDay.has(dayTs);
                const failed = failedDays.has(dayTs);
                return (
                  <button
                    key={dayTs}
                    type="button"
                    title={holidayTitleByDay.get(dayTs) || undefined}
                    aria-label={formatJalaliDayWithWeekday(dayTs)}
                    onClick={() => {
                      onSelectDay(dayTs);
                      if (failed) onRetryDay(dayTs);
                    }}
                    className={classNames('min-w-0 border-s border-[#e8eaed] px-1 pb-2 pt-2.5 text-center transition-colors duration-150', selected && 'bg-primary/10')}
                  >
                    <span className={classNames('mb-1 block whitespace-nowrap text-[11px] leading-[1.3]', isToday ? 'font-bold text-primary' : holiday ? 'font-medium text-red-500' : 'font-medium text-[#70757a]')}>
                      {formatWeekdayLabel(dayTs, 'short')}
                    </span>
                    {failed ? (
                      <span className="mx-auto flex h-7 w-7 items-center justify-center text-red-500" title={t('calendar', 'dayLoadFailedRetry')}>
                        <RotateCw size={16} strokeWidth={1.8} aria-label={t('calendar', 'dayLoadFailed')} />
                      </span>
                    ) : (
                      <span
                        className={classNames(
                          'mx-auto block h-7 w-7 rounded-full text-[13px] leading-7 tabular-nums',
                          isToday
                            ? 'bg-primary font-semibold text-white'
                            : selected
                            ? 'bg-white font-semibold text-primary ring-[1.5px] ring-inset ring-primary/35'
                            : holiday
                            ? 'font-medium text-red-500'
                            : 'font-medium text-[#222]',
                        )}
                      >
                        {toPersianNumber(jalaliDayNumber(dayTs))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {timeGrid}
          </div>
        ) : (
          timeGrid
        )}
      </div>

      {jump.show ? (
        <button
          type="button"
          onClick={() => scrollRef.current?.scrollTo({ top: jump.target, behavior: 'smooth' })}
          aria-label={tf('calendar', 'jumpDayMiddleAria', { count: toPersianNumber(jump.count) })}
          className={classNames(
            'absolute left-1/2 z-[14] inline-flex min-h-[36px] -translate-x-1/2 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-black/10 bg-white/95 px-3.5 text-[12px] font-medium text-[#222] shadow-lg backdrop-blur',
            jump.dir === 'above' ? (isWeek ? 'top-[58px]' : 'top-2.5') : 'bottom-2.5',
          )}
        >
          {jump.dir === 'above' ? <ChevronUp size={14} strokeWidth={2} className="shrink-0 text-primary" aria-hidden /> : <ChevronDown size={14} strokeWidth={2} className="shrink-0 text-primary" aria-hidden />}
          {tf('calendar', 'jumpDayMiddle', { count: toPersianNumber(jump.count) })}
        </button>
      ) : null}
    </div>
  );
});

// ---- day sheet (month grid day) -------------------------------------------------------------------------

/** One appointment of the day sheet: time + type badge | name, national code, cell | «جزئیات». */
export const DaySheetRow = memo(function DaySheetRow({ book, onSelect }: { book: AppointmentBook; onSelect: (book: AppointmentBook) => void }) {
  const online = isOnlineAppointmentBook(book);
  const nationalCode = displayPatientNationalCode(book.national_code);
  return (
    <div data-gcal-id={String(book.id)} className="flex items-stretch gap-2 border-t border-black/[0.06] first:border-t-0">
      <button type="button" onClick={() => onSelect(book)} className="flex min-h-[56px] min-w-0 flex-1 items-start gap-3 px-4 py-3 text-start active:bg-gray-50">
        <span className="flex w-14 shrink-0 flex-col items-start gap-1">
          <span className="text-[14px] font-bold tabular-nums text-[#222]">{bookTimeLabel(book.from)}</span>
          <span className={classNames('rounded px-1.5 py-0.5 text-[10px] font-bold leading-[1.3]', online ? 'bg-primary/10 text-primary' : 'bg-emerald-50 text-emerald-700')}>
            {online ? t('common', 'online') : t('common', 'inPerson')}
          </span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
          <span className="w-full truncate text-[15px] font-medium text-[#222]">{formatBookDisplayName(book)}</span>
          {nationalCode ? (
            <span className="text-[12.5px] text-[#767c86]">
              {t('patient', 'labelNationalCode')}: <bdi dir="ltr">{toPersianNumber(nationalCode)}</bdi>
            </span>
          ) : null}
          {book.cell ? (
            <span className="text-[12.5px] text-[#767c86]">
              <bdi dir="ltr">{toPersianNumber(String(book.cell))}</bdi>
            </span>
          ) : null}
        </span>
      </button>
      <button
        type="button"
        onClick={() => onSelect(book)}
        className="my-auto me-3 inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-black/10 px-3 py-1.5 text-[12px] font-medium text-[#222] active:bg-gray-50"
      >
        <Eye size={16} strokeWidth={1.8} aria-hidden />
        {t('table', 'details')}
      </button>
    </div>
  );
});

// ---- month grid ----------------------------------------------------------------------------------------------

const MONTH_PREVIEW_MAX = 2;

const MonthGrid = memo(function MonthGrid({
  anchor,
  books,
  loadingDays,
  failedDays,
  holidayTitleByDay,
  palettes,
  nowSec,
  focusId,
  onOpenDay,
  onPreviewDay,
  onRetryDay,
  onSelectBook,
}: {
  anchor: number;
  books: AppointmentBook[];
  loadingDays: ReadonlySet<number>;
  failedDays: ReadonlySet<number>;
  holidayTitleByDay: ReadonlyMap<number, string>;
  palettes: Palettes;
  nowSec: number;
  focusId: string | null;
  onOpenDay: (dayTs: number) => void;
  /** opens the day sheet without selecting the day (search focus on a hidden appointment) */
  onPreviewDay: (dayTs: number) => void;
  onRetryDay: (dayTs: number) => void;
  onSelectBook: (book: AppointmentBook) => void;
}) {
  const today = getTodayStart();
  const rootRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef('');
  const cells = useMemo(() => getMonthGridCellsForAnchor(anchor), [anchor]);
  const byDay = useMemo(() => {
    const map = new Map<number, AppointmentBook[]>();
    books.forEach(book => {
      const day = bookDayTimestamp(book);
      const list = map.get(day);
      if (list) list.push(book);
      else map.set(day, [book]);
    });
    map.forEach(list => list.sort((a, b) => (a.from ?? 0) - (b.from ?? 0)));
    return map;
  }, [books]);
  const monthTotal = useMemo(() => cells.reduce<number>((sum, dayTs) => sum + (dayTs == null ? 0 : byDay.get(dayTs)?.length ?? 0), 0), [cells, byDay]);

  // search focus: a match hidden behind the «+N» chip opens its day sheet, a visible one is scrolled to
  useEffect(() => {
    if (!focusId) {
      lastFocus.current = '';
      return;
    }
    if (lastFocus.current === focusId) return;
    const match = books.find(book => String(book.id) === focusId);
    if (!match) return;
    lastFocus.current = focusId;
    const dayTs = bookDayTimestamp(match);
    const visible = (byDay.get(dayTs) ?? []).slice(0, MONTH_PREVIEW_MAX).some(book => String(book.id) === focusId);
    if (!visible) {
      onPreviewDay(dayTs);
      return;
    }
    window.requestAnimationFrame(() => {
      const el = rootRef.current?.querySelector(`[data-gcal-id="${CSS.escape(focusId)}"]`);
      if (el instanceof HTMLElement) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }, [focusId, books, byDay, onPreviewDay]);

  return (
    <div ref={rootRef} className="px-2 pb-3 pt-1">
      <div className="grid grid-cols-7 border-s border-t border-[#e8eaed]" role="grid" aria-label={t('calendar', 'monthGridAria')}>
        {jalaliWeekDaysShort.map(label => (
          <div key={label} role="columnheader" className="border-b border-e border-[#e8eaed] px-1 pb-2 pt-2.5 text-center text-[11px] font-semibold text-[#70757a]">
            {label}
          </div>
        ))}
        {cells.map((dayTs, index) => {
          if (dayTs === null) return <div key={`e${index}`} aria-hidden className="min-h-[108px] border-b border-e border-[#e8eaed] bg-gray-50/70" />;
          const dayBooks = byDay.get(dayTs) ?? [];
          const total = dayBooks.length;
          const loading = loadingDays.has(dayTs);
          const failed = failedDays.has(dayTs);
          const holiday = holidayTitleByDay.has(dayTs);
          const isToday = dayTs === today;
          const preview = dayBooks.slice(0, MONTH_PREVIEW_MAX);
          const overflow = Math.max(0, total - MONTH_PREVIEW_MAX);
          const hasFocus = focusId != null && dayBooks.some(book => String(book.id) === focusId);
          const activate = () => (failed ? onRetryDay(dayTs) : onOpenDay(dayTs));
          return (
            <div
              key={dayTs}
              role="gridcell"
              tabIndex={0}
              onClick={activate}
              onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                activate();
              }}
              title={holidayTitleByDay.get(dayTs) || undefined}
              aria-label={
                failed
                  ? `${formatJalaliDayWithWeekday(dayTs)}، ${t('calendar', 'dayLoadFailed')}`
                  : tf('calendar', 'dayAria', {
                      day: formatJalaliDayWithWeekday(dayTs),
                      count: total > 0 ? tf('calendar', 'dayCountSuffix', { count: toPersianNumber(total) }) : '',
                    })
              }
              className={classNames(
                'flex min-h-[108px] min-w-0 cursor-pointer flex-col items-stretch border-b border-e border-[#e8eaed] px-1.5 pb-2 pt-1.5 text-start active:bg-black/[0.04]',
                failed ? 'bg-red-50/60' : isToday ? 'bg-primary/5' : 'bg-white',
                hasFocus && 'ring-2 ring-inset ring-primary',
              )}
            >
              <div className="mb-1 flex items-center justify-start">
                <span
                  className={classNames(
                    'h-[26px] w-[26px] shrink-0 rounded-full text-center text-[12px] font-semibold leading-[26px] tabular-nums',
                    isToday ? 'bg-primary text-white' : holiday ? 'font-medium text-red-500' : 'text-[#3c4043]',
                  )}
                >
                  {toPersianNumber(jalaliDayNumber(dayTs))}
                </span>
              </div>

              {loading ? (
                <div aria-hidden className="mt-1 flex flex-col gap-1.5">
                  <span className="block h-3 w-full animate-pulse rounded bg-gray-200" />
                  <span className="block h-2.5 w-[70%] animate-pulse rounded bg-gray-200" />
                </div>
              ) : failed ? (
                <div className="mb-0.5 flex min-h-0 min-w-0 flex-1 flex-col gap-[3px] overflow-hidden">
                  <button
                    type="button"
                    onClick={event => {
                      event.stopPropagation();
                      onRetryDay(dayTs);
                    }}
                    title={t('calendar', 'dayLoadFailedRetry')}
                    aria-label={t('calendar', 'dayLoadFailedRetry')}
                    className="inline-flex min-h-[28px] max-w-full items-center gap-1 rounded-lg bg-red-500/10 px-1.5 py-1 text-[10px] font-medium leading-[1.2] text-red-500"
                  >
                    <RotateCw size={14} strokeWidth={1.8} className="shrink-0" aria-hidden />
                    <span className="truncate">{t('calendar', 'dayLoadFailed')}</span>
                  </button>
                </div>
              ) : (
                <div className="mb-0.5 flex min-h-0 min-w-0 flex-1 flex-col gap-[3px] overflow-hidden">
                  {total > 0 ? (
                    <>
                      {preview.map(book => {
                        const palette = palettes[resolveCalendarStatusKey(book, nowSec)];
                        const name = formatBookDisplayName(book);
                        const time = bookTimeLabel(book.from);
                        const id = String(book.id);
                        return (
                          <button
                            key={id}
                            type="button"
                            data-gcal-id={id}
                            title={`${name}${time ? ` · ${time}` : ''}`}
                            onClick={event => {
                              event.stopPropagation();
                              onSelectBook(book);
                            }}
                            className={classNames('block min-h-[17px] w-full min-w-0 rounded px-1 py-px text-start leading-[1.15]', focusId === id && 'ring-2 ring-inset ring-primary')}
                            style={{ backgroundColor: palette.bg, color: palette.fg, borderInlineStart: `2px solid ${palette.border}` }}
                          >
                            <span className="flex w-full min-w-0 items-center gap-1 overflow-hidden text-[9.5px]">
                              <span className="shrink-0 font-medium tabular-nums opacity-90">{time}</span>
                              <span className="min-w-0 flex-1 truncate">{name}</span>
                              <ServiceIcon book={book} size={10} className="shrink-0 opacity-80" />
                            </span>
                          </button>
                        );
                      })}
                      {overflow > 0 ? (
                        <button
                          type="button"
                          onClick={event => {
                            event.stopPropagation();
                            onOpenDay(dayTs);
                          }}
                          aria-label={tf('calendar', 'moreAppointments', { count: toPersianNumber(overflow) })}
                          className="flex min-h-[16px] w-full items-center justify-start rounded bg-[#f1f3f4] px-1 py-px text-start text-[9.5px] font-medium tabular-nums text-[#5f6368] active:bg-[#e8eaed]"
                        >
                          {tf('calendar', 'moreInSlot', { count: toPersianNumber(overflow) })}
                        </button>
                      ) : null}
                    </>
                  ) : (
                    <span className="pt-0.5 text-[10px] text-[#94a3b8] opacity-60">{t('calendar', 'freeDay')}</span>
                  )}
                </div>
              )}

              {!loading && !failed && total > 0 ? (
                <div className="mt-auto truncate border-t border-[#eef1f4] pt-1.5 text-start text-[11px] font-semibold leading-[1.2] text-[#64748b]">
                  {tf('calendar', 'dayCount', { count: toPersianNumber(total) })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 border-t border-black/[0.06] px-3 pb-1 pt-2.5" aria-label={t('calendar', 'legendAria')}>
        {CALENDAR_STATUS_KEYS.map(key => (
          <span key={key} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#70757a]">
            <span aria-hidden className="h-[11px] w-[11px] shrink-0 rounded-[4px]" style={{ backgroundColor: palettes[key].border }} />
            {stateLabel(key)}
          </span>
        ))}
        {monthTotal > 0 ? <span className="text-[11px] font-semibold text-[#5f6368]">{tf('calendar', 'monthTotal', { count: toPersianNumber(monthTotal) })}</span> : null}
      </div>
    </div>
  );
});

// ---- section ---------------------------------------------------------------------------------------------------

const VIEW_LABELS: Array<{ id: CalendarViewMode; label: string }> = [
  { id: 'day', label: t('calendar', 'day') },
  { id: 'week', label: t('calendar', 'week') },
  { id: 'month', label: t('calendar', 'month') },
];

/**
 * Calendar mode (nelson's AppointmentsCalendar): ONE card = loading bar + toolbar (today, prev, next, period title |
 * day/week/month switch) + the day timeline / week grid / month grid. A search or status filter with no match replaces
 * the whole card (toolbar included) with the empty state, like nelson.
 */
export const CalendarSection = ({
  appointments,
  focusId,
  palettes,
  nowSec,
  emptyHint,
  onClearSearch,
}: {
  /** after search + status filter */
  appointments: AppointmentBook[];
  focusId: string | null;
  palettes: Palettes;
  nowSec: number;
  emptyHint: 'search' | 'status' | null;
  onClearSearch: () => void;
}) => {
  const {
    calendarView,
    setCalendarView,
    calendarAnchor,
    setCalendarAnchor,
    calendarLoadingDays,
    calendarFailedDays,
    retryCalendarDay,
    handleCalendarSelectDay,
    holidayTitleByDay,
    handleOpenPatient,
    pickCalendarSlot,
    canAddBookFromCalendar,
    openScreen,
  } = useMyPatients();

  const today = getTodayStart();
  const anyLoading = calendarLoadingDays.size > 0;
  const periodIsHoliday = calendarView === 'day' && holidayTitleByDay.has(calendarAnchor);
  const periodHolidayTitle = periodIsHoliday ? holidayTitleByDay.get(calendarAnchor) || undefined : undefined;
  const periodLabel = formatCalendarPeriodLabel(calendarAnchor, calendarView);

  // month: tap a day -> select it and open its sheet (nelson's drawer)
  const openMonthDay = useCallback(
    (dayTs: number) => {
      handleCalendarSelectDay(dayTs);
      openScreen('calendarDay', dayTs);
    },
    [handleCalendarSelectDay, openScreen],
  );
  const previewMonthDay = useCallback((dayTs: number) => openScreen('calendarDay', dayTs), [openScreen]);

  if (emptyHint) {
    return emptyHint === 'search' ? (
      <EmptyCard icon={SearchX} title={t('listSearch', 'empty')} hint={t('listSearch', 'emptyHint')}>
        <PanelTextButton onClick={onClearSearch}>{t('listSearch', 'clearCta')}</PanelTextButton>
      </EmptyCard>
    ) : (
      <EmptyCard title={t('listFilter', 'empty')} hint={t('listFilter', 'emptyHint')} />
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl bg-white" aria-busy={anyLoading}>
      {anyLoading ? <div role="progressbar" aria-label={t('calendar', 'loading')} className="h-[3px] animate-pulse bg-primary/50" /> : null}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 border-b border-black/[0.05] px-3 py-3">
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={() => handleCalendarSelectDay(today)}
            className="h-10 shrink-0 rounded-xl border border-black/10 px-3 text-[13.5px] font-medium text-[#222] active:bg-gray-50"
          >
            {t('common', 'today')}
          </button>
          <button
            type="button"
            aria-label={t('common', 'prev')}
            onClick={() => setCalendarAnchor(shiftCalendarAnchor(calendarAnchor, calendarView, -1))}
            className="flex h-10 w-9 shrink-0 items-center justify-center rounded-full text-primary active:bg-black/[0.06]"
          >
            <ChevronRight size={20} strokeWidth={1.8} aria-hidden />
          </button>
          <button
            type="button"
            aria-label={t('common', 'next')}
            onClick={() => setCalendarAnchor(shiftCalendarAnchor(calendarAnchor, calendarView, 1))}
            className="flex h-10 w-9 shrink-0 items-center justify-center rounded-full text-primary active:bg-black/[0.06]"
          >
            <ChevronLeft size={20} strokeWidth={1.8} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => openScreen('date')}
            aria-label={periodHolidayTitle ? `${periodLabel} — ${periodHolidayTitle}` : t('calendar', 'openPeriodPicker')}
            title={periodIsHoliday ? periodHolidayTitle : undefined}
            className="flex min-w-0 flex-col items-start justify-center rounded-xl px-1 py-0.5 text-start active:bg-black/[0.04]"
          >
            <span className="truncate text-[14px] font-medium text-[#222]">{periodLabel}</span>
            {periodHolidayTitle ? <span className="truncate text-[12px] text-red-500">{periodHolidayTitle}</span> : null}
          </button>
        </div>
        <div className="grid shrink-0 grid-cols-3 gap-0.5 rounded-xl bg-gray-100 p-1" role="tablist">
          {VIEW_LABELS.map(view => (
            <button
              key={view.id}
              type="button"
              role="tab"
              aria-selected={calendarView === view.id}
              onClick={() => setCalendarView(view.id)}
              className={classNames(
                'h-8 min-w-[46px] rounded-lg px-2 text-[13px] font-medium transition-colors',
                calendarView === view.id ? 'bg-white text-primary shadow-sm' : 'text-[#222]',
              )}
            >
              {view.label}
            </button>
          ))}
        </div>
      </div>

      {calendarView === 'month' ? (
        <MonthGrid
          anchor={calendarAnchor}
          books={appointments}
          loadingDays={calendarLoadingDays}
          failedDays={calendarFailedDays}
          holidayTitleByDay={holidayTitleByDay}
          palettes={palettes}
          nowSec={nowSec}
          focusId={focusId}
          onOpenDay={openMonthDay}
          onPreviewDay={previewMonthDay}
          onRetryDay={retryCalendarDay}
          onSelectBook={handleOpenPatient}
        />
      ) : (
        <Timeline
          view={calendarView}
          anchor={calendarAnchor}
          books={appointments}
          loadingDays={calendarLoadingDays}
          failedDays={calendarFailedDays}
          focusId={focusId}
          palettes={palettes}
          nowSec={nowSec}
          holidayTitleByDay={holidayTitleByDay}
          onSelectDay={handleCalendarSelectDay}
          onRetryDay={retryCalendarDay}
          onSelectBook={handleOpenPatient}
          onSelectEmptySlot={canAddBookFromCalendar ? pickCalendarSlot : undefined}
        />
      )}
    </section>
  );
};
