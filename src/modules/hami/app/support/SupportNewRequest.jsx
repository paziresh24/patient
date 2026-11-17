/**
 * «درخواست جدید» of the native support: the patient's short form (what support.paziresh24.com calls the
 * simple form, department 3): which visit it is about, and a free text. The user never picks a category:
 * before filing, the support engine reads the text (triage); if a ready answer fully solves it the user
 * sees it first, otherwise the request is filed under the category the engine chose.
 *
 * Doctors (department 4) get their own native form (DoctorNewRequest: which patient, subject, text). Centers (5)
 * still have the long classic form of the support site and are sent there.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CalendarDays, CheckCircle2, Lightbulb, Video } from "lucide-react";
import classNames from "@/common/utils/classNames";
import { getApiUrl, apiFetch } from "../api/client";
import { useNavigate, useSearchParams } from "../router";
import { showErrorToast } from "../utils/notifications";
import { SUPPORT_DEFAULT_DEPARTMENT } from "./mode";
import { getSupportDepartment } from "./supportDepartment";
import DoctorNewRequest from "./DoctorNewRequest";

const FALLBACK_CATEGORY = 44; // «درخواست دیگری دارم»: when the engine is unsure
const SERVICE = 1;
const VISITS_URL = "https://api.paziresh24.com/V1/patient/visits?page=1&return_type=book";
const ONLINE_CENTER = "5532";
const DEFAULT_AVATAR = "https://cdn.paziresh24.com/getImage/p24/search-men/default.png";
const MIN_LENGTH = 5;
const SUPPORT_SITE_NEW = "https://support.paziresh24.com/chats/new";

const doctorName = (v) => `${v.doctor_info?.name || ""} ${v.doctor_info?.family || ""}`.trim() || "پزشک";

/** The engine never blocks filing: any failure → the fallback category, no answer. */
async function triage(text, visit) {
  try {
    const res = await apiFetch("/tickets/triage", { method: "POST", body: JSON.stringify({ text, visit }) });
    const json = await res.json();
    const d = json && json.data ? json.data : {};
    return { category: Number(d.category_id) || FALLBACK_CATEGORY, answer: d.answer || null };
  } catch {
    return { category: FALLBACK_CATEGORY, answer: null };
  }
}

function useRecentVisits() {
  const [visits, setVisits] = useState(null); // null = loading
  useEffect(() => {
    let alive = true;
    const since = Math.floor(Date.now() / 1000) - 30 * 86400;
    fetch(VISITS_URL, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (!alive) return;
        const arr = Array.isArray(d) ? d : [];
        setVisits(arr.filter((v) => v.from >= since).sort((a, b) => b.from - a.from));
      })
      .catch(() => alive && setVisits([]));
    return () => {
      alive = false;
    };
  }, []);
  return visits;
}

function AppBar({ title, onBack }) {
  return (
    <div className="flex h-14 shrink-0 items-center bg-white px-2">
      <button
        type="button"
        onClick={onBack}
        aria-label="بازگشت"
        className="flex h-12 w-12 items-center justify-center rounded-full border-0 bg-transparent text-slate-800 active:bg-black/[0.06]"
      >
        <ArrowRight size={22} strokeWidth={1.8} aria-hidden />
      </button>
      <h1 className="m-0 ps-1 text-[17px] font-medium text-slate-900">{title}</h1>
    </div>
  );
}

function VisitCard({ visit, selected, disabled, onSelect }) {
  const online = visit.center_id === ONLINE_CENTER;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={classNames(
        "flex w-full items-center gap-3 rounded-2xl border bg-white p-3 text-start transition",
        selected ? "border-primary bg-primary/[0.04] shadow-[0_0_0_1px_var(--tw-shadow-color)] shadow-primary" : "border-slate-200 active:bg-slate-50"
      )}
    >
      <img
        className="size-11 shrink-0 rounded-full bg-slate-100 object-cover"
        src={visit.doctor_info?.image || DEFAULT_AVATAR}
        alt=""
        onError={(e) => {
          e.currentTarget.src = DEFAULT_AVATAR;
        }}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-medium text-slate-900">{doctorName(visit)}</span>
        <span className="flex items-center gap-1.5 text-[12.5px] text-slate-500">
          {online ? <Video size={14} aria-hidden /> : <CalendarDays size={14} aria-hidden />}
          <span className="truncate">
            {visit.book_time_string || "زمان نامشخص"}
            {online ? " · ویزیت آنلاین" : ""}
          </span>
        </span>
      </span>
      <span
        aria-hidden
        className={classNames(
          "flex size-5 shrink-0 items-center justify-center rounded-full border",
          selected ? "border-primary bg-primary text-white" : "border-slate-300 bg-white"
        )}
      >
        {selected && <span className="size-2 rounded-full bg-white" />}
      </span>
    </button>
  );
}

function PrimaryButton({ children, loading, ...props }) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || loading}
      className={classNames(
        "flex h-12 w-full cursor-pointer items-center justify-center rounded-xl border-0 text-[15px] font-medium transition active:opacity-90 disabled:cursor-default disabled:opacity-60",
        props.secondary ? "bg-slate-100 text-slate-800" : "bg-primary text-white"
      )}
    >
      {loading ? "در حال ارسال…" : children}
    </button>
  );
}

export default function SupportNewRequest() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // the role decides the form: from the link (?department=) or, as the support site does, Hami's department selector
  const paramDepartment = Number(params.get("department")) || null;
  const [department, setDepartment] = useState(paramDepartment);
  useEffect(() => {
    if (paramDepartment) return undefined;
    let alive = true;
    getSupportDepartment().then((d) => alive && setDepartment(d || SUPPORT_DEFAULT_DEPARTMENT));
    return () => {
      alive = false;
    };
  }, [paramDepartment]);
  const visits = useRecentVisits();
  const [visitId, setVisitId] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [offer, setOffer] = useState(null); // { category, answer }
  const [done, setDone] = useState(null); // { id, message, notice }
  const sentRef = useRef(false);

  // centers: the long classic form is still the support site's
  useEffect(() => {
    if (department === 5) window.location.replace(`${SUPPORT_SITE_NEW}?department=${department}`);
  }, [department]);

  const chosen = useMemo(() => (visits || []).find((v) => String(v.ref_id) === String(visitId)), [visits, visitId]);
  const back = () => navigate("/chats");

  const fileTicket = async (category) => {
    if (sentRef.current) return; // a double tap files one request
    sentRef.current = true;
    const fd = new FormData();
    fd.append("title", chosen ? `درخواست برای ویزیت با ${doctorName(chosen)}` : "درخواست پشتیبانی");
    fd.append("content", text.trim());
    fd.append("to_department", String(department));
    fd.append("ticket_category_id", String(category));
    fd.append("service_id", String(SERVICE));
    fd.append("importance", "2");
    fd.append("support_login_access", "yes");
    if (visitId) fd.append("custom_fields", JSON.stringify([{ id: 12, value: visitId }]));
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
    }
  };

  const submit = async () => {
    if (text.trim().length < MIN_LENGTH) {
      setError("لطفاً مشکل یا درخواست خود را کمی کامل‌تر بنویسید.");
      return;
    }
    setError("");
    setSending(true);
    try {
      const t = await triage(
        text.trim(),
        chosen
          ? {
              doctor: doctorName(chosen),
              time: chosen.book_time_string || "",
              online: chosen.center_id === ONLINE_CENTER,
              ref_id: String(chosen.ref_id || ""),
            }
          : null
      );
      if (t.answer) {
        setOffer(t);
        return;
      }
      await fileTicket(t.category);
    } finally {
      setSending(false);
    }
  };

  const stillUnsolved = async () => {
    setSending(true);
    setError("");
    try {
      await fileTicket(offer.category);
    } finally {
      setSending(false);
    }
  };

  const shell = (title, body, footer) => (
    <div className="flex h-full w-full flex-col bg-slate-100" dir="rtl">
      <AppBar title={title} onBack={back} />
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 pt-3">{body}</div>
      {footer && (
        <div className="shrink-0 border-t border-slate-200 bg-white px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">{footer}</div>
      )}
    </div>
  );

  if (department == null || department === 5) {
    return shell(
      "درخواست جدید",
      <div className="space-y-3" aria-busy="true" aria-label="در حال آماده‌سازی">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-2xl bg-white" />
        ))}
      </div>
    );
  }
  if (department === 4) return <DoctorNewRequest shell={shell} PrimaryButton={PrimaryButton} />;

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

  if (offer) {
    return shell(
      "پیشنهاد پاسخ",
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 text-[15px] font-medium text-slate-900">
          <Lightbulb size={20} className="text-amber-500" aria-hidden />
          شاید این پاسخ کمک کند
        </div>
        <div className="whitespace-pre-wrap rounded-2xl bg-white p-4 text-[14.5px] leading-8 text-slate-800">{offer.answer}</div>
        {error && <div role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</div>}
      </div>,
      <div className="flex flex-col gap-2">
        <PrimaryButton onClick={() => navigate("/chats", { replace: true })} disabled={sending}>
          مشکلم حل شد
        </PrimaryButton>
        <PrimaryButton secondary onClick={stillUnsolved} loading={sending}>
          حل نشد؛ ثبت درخواست
        </PrimaryButton>
      </div>
    );
  }

  return shell(
    "درخواست جدید",
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="m-0 mb-2 px-1 text-[15px] font-medium text-slate-900">مشکل شما مربوط به کدام نوبت است؟</h2>
        {visits === null ? (
          <div className="space-y-2" aria-busy="true" aria-label="در حال دریافت نوبت‌ها">
            {[0, 1].map((i) => (
              <div key={i} className="h-[68px] animate-pulse rounded-2xl bg-white" />
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-2" role="radiogroup" aria-label="انتخاب نوبت">
            {visits.map((v) => (
              <VisitCard
                key={v.ref_id}
                visit={v}
                selected={String(visitId) === String(v.ref_id)}
                disabled={sending}
                onSelect={() => setVisitId(String(v.ref_id))}
              />
            ))}
            <button
              type="button"
              role="radio"
              aria-checked={visitId === ""}
              disabled={sending}
              onClick={() => setVisitId("")}
              className={classNames(
                "w-full rounded-2xl border bg-white px-4 py-3.5 text-start text-[14.5px] transition",
                visitId === "" ? "border-primary bg-primary/[0.04] font-medium text-primary" : "border-slate-200 text-slate-700 active:bg-slate-50"
              )}
            >
              مربوط به نوبت خاصی نیست
            </button>
            {visits.length === 0 && <p className="m-0 px-1 text-[12.5px] text-slate-500">در ۳۰ روز گذشته نوبتی برای شما ثبت نشده است.</p>}
          </div>
        )}
      </div>

      <div>
        <label htmlFor="support-new-text" className="m-0 mb-2 block px-1 text-[15px] font-medium text-slate-900">
          مشکل یا درخواستتان را بنویسید
        </label>
        <textarea
          id="support-new-text"
          rows={6}
          value={text}
          disabled={sending}
          onChange={(e) => setText(e.target.value)}
          placeholder="هر چه بیشتر توضیح بدهید، زودتر به نتیجه می‌رسیم."
          className="w-full resize-none rounded-2xl border border-slate-200 bg-white p-3.5 text-[15px] leading-7 text-slate-900 outline-none placeholder:text-slate-400 focus:border-primary"
        />
      </div>
      {error && <div role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</div>}
    </div>,
    <PrimaryButton onClick={submit} loading={sending}>
      ثبت درخواست
    </PrimaryButton>
  );
}
