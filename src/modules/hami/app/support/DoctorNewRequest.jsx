/**
 * The doctor's (and secretary's) patient picker of the native «درخواست جدید»: the appointment or patient the request is
 * about, picked from the account's own bookings (the «مراجعین من» data: centers → allbooks per day). A secretary acting
 * for a doctor gets that doctor's patients: the panel's gateway client is routed through the secretary gateway.
 * Upcoming appointments / recent patients, searchable; once picked it folds into one summary row with «تغییر».
 */
import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Check, Search, UserRound, Users, Video } from "lucide-react";
import classNames from "@/common/utils/classNames";
import { useUserInfoStore } from "@/modules/login/store/userInfo";
import { fetchAppointmentsForDay, getBookListCenters } from "@/modules/doctorPanel/apis/myPatients";

const DAY = 24 * 60 * 60 * 1000;
const UPCOMING_DAYS = 3; // today and the next two days
const RECENT_DAYS = 7; // today and the six days before

const startOfDay = (ts) => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const weekday = new Intl.DateTimeFormat("fa-IR", { weekday: "long", day: "numeric", month: "long" });
const clock = new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" });

function dayLabel(dayTs, today) {
  const diff = Math.round((dayTs - today) / DAY);
  if (diff === 0) return "امروز";
  if (diff === 1) return "فردا";
  if (diff === -1) return "دیروز";
  return weekday.format(new Date(dayTs));
}

const refOf = (b) => b?.ref_id ?? b?.refId ?? b?.RefID ?? b?.RefId ?? "";
const nameOf = (b) => String(b?.display_name || `${b?.name || ""} ${b?.family || ""}`).trim() || "بیمار";
const isOnline = (b) => b?.type === "online" || String(b?.center_id) === "5532";

/** Bookings of the given days (all centers), newest day first within the window's order. */
function useDoctorBookings(days, ready) {
  const userId = useUserInfoStore((s) => s.info?.id);
  const [state, setState] = useState({ loading: true, error: false, groups: [] });
  const key = days.join(",");
  useEffect(() => {
    if (!userId || !ready) return undefined;
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: false }));
    (async () => {
      try {
        const centers = await getBookListCenters(userId, false);
        const centerName = new Map(centers.map((c) => [String(c.id), c.name]));
        const lists = await Promise.all(days.map((d) => fetchAppointmentsForDay(centers, "all", Math.floor(d / 1000), false).catch(() => [])));
        if (!alive) return;
        setState({
          loading: false,
          error: false,
          groups: days
            .map((d, i) => ({ day: d, items: lists[i].map((b) => ({ ...b, _center: centerName.get(String(b.center_id)) || b.center?.name || "" })) }))
            .filter((g) => g.items.length),
        });
      } catch {
        if (alive) setState({ loading: false, error: true, groups: [] });
      }
    })();
    return () => {
      alive = false;
    };
  }, [userId, key, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

function PatientRow({ booking, selected, onSelect }) {
  const name = nameOf(booking);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={classNames(
        "flex w-full items-center gap-3 border-0 bg-transparent px-3 py-2.5 text-start transition active:bg-slate-50",
        selected && "bg-primary/[0.05]"
      )}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[15px] font-semibold text-slate-600" aria-hidden>
        {name.slice(0, 1)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-medium text-slate-900">{name}</span>
        <span className="flex items-center gap-1.5 truncate text-[12.5px] text-slate-500">
          {isOnline(booking) && <Video size={13} className="shrink-0 text-primary" aria-hidden />}
          {booking.from ? clock.format(new Date(booking.from * 1000)) : ""}
          {booking._center ? ` · ${booking._center}` : ""}
        </span>
      </span>
      <span
        aria-hidden
        className={classNames(
          "flex size-5 shrink-0 items-center justify-center rounded-full border",
          selected ? "border-primary bg-primary text-white" : "border-slate-300 bg-white"
        )}
      >
        {selected && <Check size={13} strokeWidth={3} />}
      </span>
    </button>
  );
}

export function PatientPicker({ value, onChange, ready = true }) {
  const today = startOfDay(Date.now());
  const [tab, setTab] = useState("upcoming");
  const [query, setQuery] = useState("");
  const days = useMemo(
    () =>
      tab === "upcoming"
        ? Array.from({ length: UPCOMING_DAYS }, (_, i) => today + i * DAY)
        : Array.from({ length: RECENT_DAYS }, (_, i) => today - i * DAY),
    [tab, today]
  );
  const { loading, error, groups } = useDoctorBookings(days, ready);
  const q = query.trim();
  const shown = useMemo(
    () =>
      groups
        .map((g) => ({
          ...g,
          items: q
            ? g.items.filter((b) => [nameOf(b), b.national_code, b.cell, refOf(b)].some((v) => v && String(v).includes(q)))
            : g.items,
        }))
        .filter((g) => g.items.length),
    [groups, q]
  );

  return (
    <div className="overflow-hidden rounded-2xl bg-white">
      <div className="flex gap-1 p-1.5" role="tablist">
        {[
          { id: "upcoming", label: "نوبت‌های پیش‌رو", icon: <CalendarClock size={16} aria-hidden /> },
          { id: "recent", label: "مراجعین اخیر", icon: <Users size={16} aria-hidden /> },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={classNames(
              "flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-0 text-[14px] transition",
              tab === t.id ? "bg-primary/10 font-semibold text-primary" : "bg-transparent text-slate-600"
            )}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>
      <div className="px-3 pb-2">
        <div className="flex h-10 items-center gap-2 rounded-xl bg-slate-100 px-3">
          <Search size={17} className="shrink-0 text-slate-400" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="نام، کد ملی یا موبایل بیمار"
            aria-label="جستجوی بیمار"
            className="h-full min-w-0 flex-1 border-0 bg-transparent text-[14px] text-slate-900 outline-none placeholder:text-slate-400"
          />
        </div>
      </div>
      <div className="max-h-[46vh] overflow-y-auto" role="radiogroup" aria-label="انتخاب بیمار">
        {loading ? (
          <div className="space-y-2 px-3 pb-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : error ? (
          <p className="m-0 px-4 pb-4 text-[13px] text-slate-500">فهرست نوبت‌ها دریافت نشد. می‌توانید بدون انتخاب بیمار ادامه دهید.</p>
        ) : shown.length === 0 ? (
          <p className="m-0 px-4 pb-4 text-[13px] text-slate-500">
            {q ? "بیماری با این مشخصات پیدا نشد." : tab === "upcoming" ? "در سه روز آینده نوبتی ندارید." : "در هفت روز گذشته مراجعی نداشته‌اید."}
          </p>
        ) : (
          shown.map((g) => (
            <div key={g.day}>
              <div className="sticky top-0 z-[1] bg-white/95 px-4 py-1.5 text-[12.5px] font-semibold text-slate-500">{dayLabel(g.day, today)}</div>
              {g.items.map((b) => (
                <PatientRow key={`${b.id}-${refOf(b)}`} booking={b} selected={value && value.id === b.id} onSelect={() => onChange(b)} />
              ))}
            </div>
          ))
        )}
      </div>
      <button
        type="button"
        role="radio"
        aria-checked={value === null}
        onClick={() => onChange(null)}
        className="flex w-full cursor-pointer items-center gap-3 border-0 border-t border-slate-100 bg-transparent px-3 py-3 text-start text-[14.5px] text-slate-700 active:bg-slate-50"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500" aria-hidden>
          <UserRound size={19} />
        </span>
        مربوط به بیمار خاصی نیست
      </button>
    </div>
  );
}

export function ChosenPatient({ value, onChange }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white px-3 py-2.5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[15px] font-semibold text-primary" aria-hidden>
        {value ? nameOf(value).slice(0, 1) : <UserRound size={19} />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-medium text-slate-900">{value ? nameOf(value) : "مربوط به بیمار خاصی نیست"}</span>
        {value && (
          <span className="truncate text-[12.5px] text-slate-500">
            {value.from ? `${dayLabel(startOfDay(value.from * 1000), startOfDay(Date.now()))} ${clock.format(new Date(value.from * 1000))}` : ""}
            {value._center ? ` · ${value._center}` : ""}
          </span>
        )}
      </span>
      <button type="button" onClick={onChange} className="shrink-0 cursor-pointer rounded-full border-0 bg-slate-100 px-3 py-1.5 text-[13px] font-medium text-primary">
        تغییر
      </button>
    </div>
  );
}

