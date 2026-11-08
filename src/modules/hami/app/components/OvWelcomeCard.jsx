import { useEffect, useState } from "react";
import { toPersianDigits } from "../utils/persianDate";
import classNames from "@/common/utils/classNames";
import {
  relativeDayLabel,
  jalaliDayMonth,
  formatClockParts,
  formatClockPlain,
  splitLocalIso,
  filterFutureSchedule,
  findHighlightedRow,
  groupScheduleRows,
} from "../utils/ovWelcomeCard";

/**
 * کارت خوش‌آمد ویزیت آنلاین (tip_card، طرح v5 اردانی: ساختار v4 با رنگ‌بندی پیام‌های پذیرش۲۴) — جایگزین متن ساده‌ی نوار tip
 * وقتی ticket.tip_card معتبر است (version 1 / type ov_welcome). هر ۶۰ ثانیه بازحساب می‌شود
 * تا برچسب‌های امروز/فردا، ردیف‌های گذشته و ساعت پایین کارت همیشه درست بمانند.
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

  const filtered = filterFutureSchedule(card.schedule, now, card.visit?.at);
  const highlighted = findHighlightedRow(filtered, now);
  const rows = groupScheduleRows(filtered, now);
  const showPlaceholder = !card.has_workhours || !highlighted;
  // بی‌ساعت کاری (has_workhours=false): فقط متن جایگزین، بدون ردیف و بدون یادداشت
  const hideNote = !card.has_workhours;
  const timeLabel = now.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="flex flex-col gap-1.5 text-[13px] leading-[1.6] text-[#3f3f79]">
      <div className="text-[14px] font-bold">{card.title}</div>

      {visitLine && <div className="font-normal text-[#5b6290]">{visitLine}</div>}

      <div className="mt-2.5 text-[11px] font-semibold text-[#3861fb]">
        {`ساعت‌های پاسخ‌گویی درمانگر، تا ${toPersianDigits(card.response_window?.days ?? "")} روز`}
      </div>

      {showPlaceholder ? (
        <div className="font-bold text-[#5b6290]">
          {`درمانگر تا ${toPersianDigits(card.response_window?.days ?? "")} روز پاسخ‌گوی شماست.`}
        </div>
      ) : (
        <div className="flex flex-col">
          {rows.map((row, rowIndex) => {
            const isLast = rowIndex === rows.length - 1;
            if (row.type === "more") {
              return (
                <Row key={`more-${rowIndex}`} state="default" isLast={isLast}>
                  <div className={DAY}>{`و ${toPersianDigits(row.count)} روز دیگر`}</div>
                </Row>
              );
            }
            if (row.type === "group") {
              return <GroupRow key={`group-${rowIndex}`} row={row} isLast={isLast} />;
            }
            const isHighlightedDay = highlighted && highlighted.dayIndex === rowIndex;
            return (
              <DayRow
                key={`day-${rowIndex}`}
                day={row.day}
                now={now}
                isLast={isLast}
                highlightSlotIndex={isHighlightedDay ? highlighted.slotIndex : -1}
                isNow={isHighlightedDay ? highlighted.isNow : false}
              />
            );
          })}
        </div>
      )}

      <div className="mt-1 flex flex-col gap-1">
        {hideNote ? null : <div className="text-[#5b6290]">{card.note}</div>}
        {card.secure_call_note ? <div className="text-[12px] text-[#5b6290]">{card.secure_call_note}</div> : null}
        <div className="self-start text-[10px] text-[#9aa0c3]">{toPersianDigits(timeLabel)}</div>
      </div>
    </div>
  );
}

const DAY = "col-start-1 row-start-1 text-[13px] font-semibold";
const LEAVE_TEXT = "col-start-2 row-span-2 row-start-1 text-[#5b6290] opacity-75";
const SUPPORTS_SUBGRID = "supports-[grid-template-columns:subgrid]";
// شیفت‌های یک روز یک شبکهٔ مشترک‌اند (subgrid) تا ستون‌ها زیر هم بیفتند، حتی کنار ردیف برجستهٔ ۲۰px
const SLOTS = `col-start-2 row-span-2 row-start-1 flex flex-col gap-[3px] ${SUPPORTS_SUBGRID}:grid ${SUPPORTS_SUBGRID}:content-start ${SUPPORTS_SUBGRID}:gap-x-1 ${SUPPORTS_SUBGRID}:gap-y-[3px] ${SUPPORTS_SUBGRID}:[grid-template-columns:repeat(5,max-content)]`;

// دایرهٔ جلوی هر روز: الان = سبز توپر با هاله، بعدی = آبی، بقیه = توخالی آبی کم‌رنگ، مرخصی = کم‌رنگ‌تر
const DOT = {
  now: "bg-green-500 shadow-[0_0_0_4px_rgba(34,197,94,0.16)]",
  next: "border-2 border-solid border-[#3861fb] bg-transparent",
  default: "border-[1.5px] border-solid border-[rgba(56,97,251,0.45)] bg-transparent",
  leave: "border-[1.5px] border-solid border-slate-400/40 bg-transparent",
};

/** ردیف با خط عمودی نازک کنار ردیف‌ها و دایره جلوی هر روز (طرح v4/v5): نام روز یک ستون، ساعت‌ها کنارش */
function Row({ state, isLast, children }) {
  return (
    <div className="flex items-stretch gap-2.5">
      <div className="flex w-[9px] shrink-0 flex-col items-center">
        <span className={classNames("mt-[5px] box-border block size-2 shrink-0 rounded-full", DOT[state])} />
        {!isLast && <span className="mt-0.5 block w-px flex-1 bg-[rgba(56,97,251,0.22)]" />}
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-[112px_1fr] grid-rows-[auto_1fr] items-baseline gap-x-3 pb-2.5">{children}</div>
    </div>
  );
}

function DayRow({ day, now, isLast, highlightSlotIndex, isNow }) {
  const label = relativeDayLabel(day.date, day.weekday, now);
  const isHighlighted = highlightSlotIndex >= 0;
  const state = isHighlighted ? (isNow ? "now" : "next") : day.on_leave ? "leave" : "default";
  return (
    <Row state={state} isLast={isLast}>
      <div className={DAY}>{label}</div>
      {isHighlighted && (
        <div
          className={classNames(
            "col-start-1 row-start-2 mt-[3px] self-start justify-self-start whitespace-nowrap rounded-full px-2 py-px text-[11px]",
            isNow ? "bg-[#dcfce7] text-[#15803d]" : "bg-[rgba(56,97,251,0.1)] text-[#3861fb]"
          )}
        >
          {isNow ? "الان ساعت پاسخ‌گویی" : "پاسخ‌گویی بعدی"}
        </div>
      )}
      {day.on_leave ? (
        <div className={LEAVE_TEXT}>در مرخصی</div>
      ) : (
        <div className={SLOTS}>
          {(day.slots || []).map((slot, slotIndex) => (
            <SlotLine key={slotIndex} slot={slot} highlighted={slotIndex === highlightSlotIndex} />
          ))}
        </div>
      )}
    </Row>
  );
}

function GroupRow({ row, isLast }) {
  const fromLabel = row.fromDay.weekday || row.fromDay.date;
  const toLabel = row.toDay.weekday || row.toDay.date;
  const rangeLabel = fromLabel === toLabel ? fromLabel : `${fromLabel} – ${toLabel}`;
  return (
    <Row state={row.fromDay.on_leave ? "leave" : "default"} isLast={isLast}>
      <div className={DAY}>{rangeLabel}</div>
      {row.fromDay.on_leave ? (
        <div className={LEAVE_TEXT}>در مرخصی</div>
      ) : (
        <div className={SLOTS}>
          {(row.fromDay.slots || []).map((slot, slotIndex) => (
            <SlotLine key={slotIndex} slot={slot} highlighted={false} />
          ))}
        </div>
      )}
    </Row>
  );
}

/** ستون‌ها هم‌تراز: شروع | برچسب (صبح/ظهر/بامداد) | «تا» | پایان | برچسب؛ عرض هر ستون به اندازهٔ متنش */
function SlotLine({ slot, highlighted }) {
  const from = formatClockParts(slot.from);
  const to = formatClockParts(slot.to);
  const time = highlighted ? "whitespace-nowrap text-[20px] font-semibold text-[#2a2a6b]" : "whitespace-nowrap text-[14px] font-medium";
  const muted = "text-[11px] font-normal text-[#8a8fb5]";
  return (
    <div
      className={`grid grid-cols-[repeat(5,max-content)] items-baseline gap-x-1 ${SUPPORTS_SUBGRID}:col-span-full ${SUPPORTS_SUBGRID}:grid-cols-subgrid`}
    >
      <span className={time}>{from.time}</span>
      <span className={muted}>{from.label}</span>
      <span className={muted}>تا</span>
      <span className={time}>{to.time}</span>
      <span className={muted}>{to.label}</span>
    </div>
  );
}
