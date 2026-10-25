import { useEffect, useState } from "react";
import { toPersianDigits } from "../utils/persianDate";
import {
  relativeDayLabel,
  jalaliDayMonth,
  formatClockLabeled,
  formatClockPlain,
  splitLocalIso,
  filterFutureSchedule,
  findHighlightedRow,
  groupScheduleRows,
} from "../utils/ovWelcomeCard";

/**
 * کارت خوش‌آمد ویزیت آنلاین (tip_card، طرح v3 نیک/اردانی) — جایگزین متن ساده‌ی نوار tip
 * وقتی ticket.tip_card معتبر است (version 1 / type ov_welcome). هر ۶۰ ثانیه بازحساب می‌شود
 * تا برچسب‌های امروز/فردا و ردیف‌های گذشته همیشه درست بمانند.
 */
export default function OvWelcomeCard({ card }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  if (!card) return null;

  const visitParts = card.visit ? splitLocalIso(card.visit.at) : null;
  const visitLine =
    visitParts && card.visit.jalali_date
      ? `نوبت شما ${relativeDayLabel(visitParts.date, null, now)}، ${jalaliDayMonth(card.visit.jalali_date)}، ساعت ${formatClockPlain(visitParts.time)}`
      : null;

  const filtered = filterFutureSchedule(card.schedule, now);
  const highlighted = findHighlightedRow(filtered, now);
  const rows = groupScheduleRows(filtered, now);
  const showPlaceholder = !card.has_workhours || !highlighted;

  return (
    <div className="ov-welcome-card">
      <div className="ov-welcome-card__title">{card.title}</div>

      {visitLine && <div className="ov-welcome-card__visit">{visitLine}</div>}

      <div className="ov-welcome-card__section-title">
        {`ساعت‌های پاسخ‌گویی درمانگر · تا ${toPersianDigits(card.response_window?.days ?? "")} روز`}
      </div>

      {showPlaceholder ? (
        <div className="ov-welcome-card__placeholder">
          {`درمانگر تا ${toPersianDigits(card.response_window?.days ?? "")} روز پاسخ‌گوی شماست.`}
        </div>
      ) : (
        <div className="ov-welcome-card__rows">
          {rows.map((row, rowIndex) => {
            if (row.type === "more") {
              return (
                <div key={`more-${rowIndex}`} className="ov-welcome-card__row ov-welcome-card__row--more">
                  {`و ${toPersianDigits(row.count)} روز دیگر`}
                </div>
              );
            }
            if (row.type === "group") {
              return (
                <GroupRow key={`group-${rowIndex}`} row={row} now={now} />
              );
            }
            const isHighlightedDay = highlighted && highlighted.dayIndex === rowIndex;
            return (
              <DayRow
                key={`day-${rowIndex}`}
                day={row.day}
                now={now}
                highlightSlotIndex={isHighlightedDay ? highlighted.slotIndex : -1}
                isNow={isHighlightedDay ? highlighted.isNow : false}
              />
            );
          })}
        </div>
      )}

      <div className="ov-welcome-card__note">{card.note}</div>

      <div className="ov-welcome-card__guide">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h14 M13 18l6 -6 M13 6l6 6" />
        </svg>
        <span>{card.guide}</span>
      </div>

      {card.secure_call_note ? (
        <div className="ov-welcome-card__secure-call-note">{card.secure_call_note}</div>
      ) : null}
    </div>
  );
}

function DayRow({ day, now, highlightSlotIndex, isNow }) {
  const label = relativeDayLabel(day.date, day.weekday, now);
  if (day.on_leave) {
    return (
      <div className="ov-welcome-card__row ov-welcome-card__row--leave">
        <span className="ov-welcome-card__row-day">{label}</span>
        <span className="ov-welcome-card__row-slot">در مرخصی</span>
      </div>
    );
  }
  return (
    <div className="ov-welcome-card__row">
      <span className="ov-welcome-card__row-day">{label}</span>
      <span className="ov-welcome-card__row-slots">
        {(day.slots || []).map((slot, slotIndex) => (
          <SlotLine
            key={slotIndex}
            slot={slot}
            highlighted={slotIndex === highlightSlotIndex}
            isNow={slotIndex === highlightSlotIndex && isNow}
          />
        ))}
      </span>
    </div>
  );
}

function GroupRow({ row }) {
  const fromLabel = row.fromDay.weekday || row.fromDay.date;
  const toLabel = row.toDay.weekday || row.toDay.date;
  const rangeLabel = fromLabel === toLabel ? fromLabel : `${fromLabel} – ${toLabel}`;
  if (row.fromDay.on_leave) {
    return (
      <div className="ov-welcome-card__row ov-welcome-card__row--leave">
        <span className="ov-welcome-card__row-day">{rangeLabel}</span>
        <span className="ov-welcome-card__row-slot">در مرخصی</span>
      </div>
    );
  }
  return (
    <div className="ov-welcome-card__row">
      <span className="ov-welcome-card__row-day">{rangeLabel}</span>
      <span className="ov-welcome-card__row-slots">
        {(row.fromDay.slots || []).map((slot, slotIndex) => (
          <SlotLine key={slotIndex} slot={slot} highlighted={false} isNow={false} />
        ))}
      </span>
    </div>
  );
}

function SlotLine({ slot, highlighted, isNow }) {
  return (
    <span className={`ov-welcome-card__slot${highlighted ? " ov-welcome-card__slot--highlighted" : ""}`}>
      {isNow && <span className="ov-welcome-card__now-dot" aria-hidden="true" />}
      {`${formatClockLabeled(slot.from)} تا ${formatClockLabeled(slot.to)}`}
      {highlighted && (
        <span className="ov-welcome-card__slot-label">
          {isNow ? "الان ساعت پاسخ‌گویی" : "پاسخ‌گویی بعدی"}
        </span>
      )}
    </span>
  );
}
