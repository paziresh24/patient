/**
 * «درخواست جدید» for doctors (department 4), native. The support site's doctor form asks only for a category and
 * a text; here the doctor can also point at the appointment or patient the request is about, picked from their own
 * bookings (the «مراجعین من» data: centers → allbooks per day), so support does not have to ask "which patient?".
 *
 * One page, three steps that read top to bottom:
 *   1. which patient (upcoming appointments / recent patients, searchable, or «مربوط به مراجع خاصی نیست»);
 *      once picked it folds into one summary row with «تغییر», so the list does not stay in the way;
 *   2. the subject (the department's categories, as on the support site);
 *   3. the text.
 * Filing is the support site's multipart POST /tickets; the doctor's name and medical code go in custom fields
 * 13 / 14 as there, and the chosen patient is written at the end of the text (support has no field for it).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, Check, CheckCircle2, Search, UserRound, Users, Video } from "lucide-react";
import classNames from "@/common/utils/classNames";
import { useUserInfoStore } from "@/modules/login/store/userInfo";
import { fetchAppointmentsForDay, getBookListCenters, getDoctorProfile } from "@/modules/doctorPanel/apis/myPatients";
import { apiFetch, getApiUrl } from "../api/client";
import { useNavigate } from "../router";
import { showErrorToast } from "../utils/notifications";

const DEPARTMENT = 4;
const SERVICE = 1;
const HIDDEN_CATEGORIES = [13, 22, 30];
const LAST_CATEGORIES = [21, 31];
const MIN_LENGTH = 5;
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
function useDoctorBookings(days) {
  const userId = useUserInfoStore((s) => s.info?.id);
  const [state, setState] = useState({ loading: true, error: false, groups: [] });
  const key = days.join(",");
  useEffect(() => {
    if (!userId) return undefined;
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
  }, [userId, key]); // eslint-disable-line react-hooks/exhaustive-deps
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

function StepTitle({ n, children, done }) {
  return (
    <h2 className="m-0 mb-2 flex items-center gap-2 px-1 text-[15px] font-semibold text-slate-900">
      <span
        className={classNames(
          "flex size-6 items-center justify-center rounded-full text-[12.5px] font-bold",
          done ? "bg-emerald-500 text-white" : "bg-primary/10 text-primary"
        )}
        aria-hidden
      >
        {done ? <Check size={14} strokeWidth={3} /> : n.toLocaleString("fa-IR")}
      </span>
      {children}
    </h2>
  );
}

function PatientPicker({ value, onChange }) {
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
  const { loading, error, groups } = useDoctorBookings(days);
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

function ChosenPatient({ value, onChange }) {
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

/** What support reads about the chosen patient, appended to the text. */
export function describePatient(b) {
  if (!b) return "";
  const parts = [`بیمار: ${nameOf(b)}`];
  if (b.from) parts.push(`نوبت: ${weekday.format(new Date(b.from * 1000))} ساعت ${clock.format(new Date(b.from * 1000))}`);
  if (b._center) parts.push(`مرکز: ${b._center}`);
  if (isOnline(b)) parts.push("ویزیت آنلاین");
  if (refOf(b)) parts.push(`کد پیگیری: ${refOf(b)}`);
  return parts.join(" · ");
}

export function sortDoctorCategories(categories) {
  return (categories || [])
    .filter((c) => Number(c.department_id) === DEPARTMENT && c.status && !HIDDEN_CATEGORIES.includes(c.id))
    .sort((a, b) => (LAST_CATEGORIES.includes(a.id) ? 1 : 0) - (LAST_CATEGORIES.includes(b.id) ? 1 : 0));
}

export default function DoctorNewRequest({ shell, PrimaryButton }) {
  const navigate = useNavigate();
  const [patient, setPatient] = useState(undefined); // undefined = not chosen yet, null = no patient
  const [picking, setPicking] = useState(true);
  const [categories, setCategories] = useState(null);
  const [category, setCategory] = useState(null);
  const [text, setText] = useState("");
  const [allowLogin, setAllowLogin] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  const profileRef = useRef(null);
  const sentRef = useRef(false);

  useEffect(() => {
    let alive = true;
    apiFetch("/systemDefaults?ticket_categories=1&departments=1&custom_fields=1&service_ids=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && setCategories(sortDoctorCategories(d?.data?.ticket_categories)))
      .catch(() => alive && setCategories([]));
    getDoctorProfile()
      .then((p) => {
        profileRef.current = p;
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const choosePatient = (b) => {
    setPatient(b);
    setPicking(false);
  };

  const submit = async () => {
    if (!category) return setError("موضوع درخواست را انتخاب کنید.");
    if (text.trim().length < MIN_LENGTH) return setError("لطفاً مشکل یا درخواست خود را کمی کامل‌تر بنویسید.");
    if (sentRef.current) return undefined;
    sentRef.current = true;
    setError("");
    setSending(true);
    const p = profileRef.current || {};
    const fd = new FormData();
    fd.append("title", patient ? `درخواست درباره بیمار ${nameOf(patient)}` : category.name);
    fd.append("content", patient ? `${text.trim()}\n\n${describePatient(patient)}` : text.trim());
    fd.append("to_department", String(DEPARTMENT));
    fd.append("ticket_category_id", String(category.id));
    fd.append("service_id", String(SERVICE));
    fd.append("importance", "2");
    fd.append("support_login_access", allowLogin ? "yes" : "no");
    const fullName = `${p.name || ""} ${p.family || ""}`.trim();
    const fields = [];
    if (fullName) fields.push({ id: 13, value: fullName });
    if (p.medical_code) fields.push({ id: 14, value: String(p.medical_code) });
    if (fields.length) fd.append("custom_fields", JSON.stringify(fields));
    try {
      const res = await fetch(getApiUrl("/tickets"), { method: "POST", credentials: "include", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.data?.id) throw new Error(json?.message || "ثبت درخواست انجام نشد. دوباره تلاش کنید.");
      setDone({
        id: json.data.id,
        message: json.message || "درخواست شما ثبت شد.",
        notice: json.after_hours_notice ? String(json.after_hours_notice).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() : "",
      });
    } catch (err) {
      sentRef.current = false;
      setError(err?.message || "ثبت درخواست انجام نشد. دوباره تلاش کنید.");
      showErrorToast("ثبت درخواست انجام نشد.");
    } finally {
      setSending(false);
    }
    return undefined;
  };

  if (done) {
    return shell(
      "درخواست جدید",
      <div className="mt-10 flex flex-col items-center gap-3 rounded-2xl bg-white px-5 py-8 text-center">
        <CheckCircle2 size={56} strokeWidth={1.5} className="text-emerald-500" aria-hidden />
        <h2 className="m-0 text-[17px] font-semibold text-slate-900">درخواست شما ثبت شد</h2>
        <p className="m-0 text-[14px] leading-7 text-slate-600">{done.message}</p>
        {done.notice && <p className="m-0 rounded-xl bg-amber-50 px-3 py-2 text-[13px] leading-6 text-amber-800">{done.notice}</p>}
      </div>,
      <PrimaryButton onClick={() => navigate(`/chats/${done.id}`, { replace: true })}>مشاهدهٔ درخواست</PrimaryButton>
    );
  }

  const patientDone = patient !== undefined && !picking;
  return shell(
    "درخواست جدید",
    <div className="flex flex-col gap-5">
      <section>
        <StepTitle n={1} done={patientDone}>
          درخواست درباره کدام بیمار است؟
        </StepTitle>
        {patientDone ? <ChosenPatient value={patient} onChange={() => setPicking(true)} /> : <PatientPicker value={patient} onChange={choosePatient} />}
      </section>

      <section>
        <StepTitle n={2} done={!!category}>
          موضوع درخواست
        </StepTitle>
        {categories === null ? (
          <div className="flex flex-wrap gap-2" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-9 w-28 animate-pulse rounded-full bg-white" />
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="موضوع درخواست">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={category?.id === c.id}
                onClick={() => setCategory(c)}
                className={classNames(
                  "cursor-pointer rounded-full border px-3.5 py-2 text-[13.5px] transition active:scale-[0.97]",
                  category?.id === c.id ? "border-primary bg-primary/10 font-medium text-primary" : "border-slate-200 bg-white text-slate-700"
                )}
              >
                {c.name}
              </button>
            ))}
            {categories.length === 0 && <p className="m-0 px-1 text-[13px] text-slate-500">موضوع‌ها دریافت نشد؛ صفحه را دوباره باز کنید.</p>}
          </div>
        )}
        {category?.description && <p className="m-0 mt-2 rounded-xl bg-white px-3 py-2 text-[13px] leading-6 text-slate-600">{category.description}</p>}
      </section>

      <section>
        <StepTitle n={3} done={text.trim().length >= MIN_LENGTH}>
          توضیح درخواست
        </StepTitle>
        <textarea
          rows={5}
          value={text}
          disabled={sending}
          onChange={(e) => setText(e.target.value)}
          aria-label="توضیح درخواست"
          placeholder="هر چه بیشتر توضیح بدهید، زودتر به نتیجه می‌رسیم."
          className="w-full resize-none rounded-2xl border border-slate-200 bg-white p-3.5 text-[15px] leading-7 text-slate-900 outline-none placeholder:text-slate-400 focus:border-primary"
        />
        <label className="mt-2 flex cursor-pointer items-start gap-2 px-1 text-[13px] leading-6 text-slate-600">
          <input type="checkbox" checked={allowLogin} onChange={(e) => setAllowLogin(e.target.checked)} className="mt-1 size-4 accent-[var(--color-primary,#3861fb)]" />
          به پشتیبانی اجازه می‌دهم در صورت نیاز وارد حساب کاربری من شود
        </label>
      </section>
      {error && <div role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</div>}
    </div>,
    <PrimaryButton onClick={submit} loading={sending}>
      ثبت درخواست
    </PrimaryButton>
  );
}
