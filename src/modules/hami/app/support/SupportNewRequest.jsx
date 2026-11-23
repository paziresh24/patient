/**
 * «درخواست جدید» of the native support: the support site's simple forms (support-front SimpleTicketForm,
 * DoctorSimpleTicketForm, CenterSimpleTicketForm) in the messenger's own look. One page for every role:
 *
 *   - the role it is filed as, a small line on top the user can change (a doctor opens as «پزشک», a secretary acting for a
 *     doctor as «منشی پزشک», everyone else as the support site remembers them, a patient otherwise);
 *   - what the request is about: a patient's recent visits, a doctor's / secretary's patients («مراجعین من»), a centre's name;
 *   - a chat-like composer at the bottom: text, files, send.
 *
 * Nobody picks a category: the support engine reads the text (triage). For a patient a ready answer is offered first;
 * a doctor's request goes under the trained classifier's category. The context goes to the ticket sidebar as custom fields
 * (newRequestContext.js), the message stays the user's own text. After filing the request itself opens.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Check, ChevronDown, Lightbulb, Video, X } from "lucide-react";
import PaperclipIcon from "../icons/PaperclipIcon";
import Modal from "@/common/components/atom/modal";
import Switch from "@/common/components/atom/switch";
import classNames from "@/common/utils/classNames";
import { useDoctorDeviceCached } from "@/common/hooks/useDoctorDeviceCached";
import { hasDoctorIdentity } from "@/common/utils/doctorIdentity";
import { useUserInfoStore } from "@/modules/login/store/userInfo";
import { getDoctorProfile } from "@/modules/doctorPanel/apis/myPatients";
import { useSecretarySession } from "@/modules/doctorPanel/secretary/useSecretarySession";
import { getApiUrl, apiFetch } from "../api/client";
import { useNavigate, useSearchParams } from "../router";
import { showErrorToast, showSnackbar, showSuccessToast } from "../utils/notifications";
import { getSupportDepartment } from "./supportDepartment";
import { ChosenPatient, PatientPicker } from "./DoctorNewRequest";
import {
  CENTER_CATEGORY,
  DOCTOR_FALLBACK_CATEGORY,
  FIELD,
  PATIENT_FALLBACK_CATEGORY,
  ROLE_ORDER,
  ROLES,
  SERVICE,
  centerFields,
  doctorFields,
  loadCenterChoices,
  mergeFiles,
  pickDefaultRole,
} from "./newRequestContext";

const VISITS_URL = "https://api.paziresh24.com/V1/patient/visits?page=1&return_type=book";
const ONLINE_CENTER = "5532";
const DEFAULT_AVATAR = "https://cdn.paziresh24.com/getImage/p24/search-men/default.png";
const MIN_LENGTH = 5;
const VISIBLE_VISITS = 3;
const TRIAGE_TIMEOUT_MS = 4000;

const doctorName = (v) => `${v.doctor_info?.name || ""} ${v.doctor_info?.family || ""}`.trim() || "پزشک";

/** The engine never blocks filing: an error, no category or more than 4 s → the fallback, no answer. */
async function triage(body, fallback) {
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), TRIAGE_TIMEOUT_MS) : null;
  try {
    const res = await apiFetch("/tickets/triage", { method: "POST", body: JSON.stringify(body), signal: ctl?.signal });
    const json = await res.json();
    const d = json && json.data ? json.data : {};
    const c = Number(d.category_id);
    return { category: Number.isInteger(c) && c > 0 ? c : fallback, answer: d.answer || null };
  } catch {
    return { category: fallback, answer: null };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * The patient's visits of the last 30 days, newest first. A failed request is not «no visits»: it says so and can be
 * retried. Kept for the session per user, so another login on the same device never sees them.
 */
function useRecentVisits(enabled, userId) {
  const [state, setState] = useState({ visits: null, error: "" }); // visits null = loading
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const since = Math.floor(Date.now() / 1000) - 30 * 86400;
    const key = `support:visits:${userId || "anon"}`;
    const use = (arr) => alive && setState({ visits: arr.filter((v) => v.from >= since).sort((a, b) => b.from - a.from), error: "" });
    try {
      const cached = JSON.parse(window.sessionStorage.getItem(key) || "null");
      if (Array.isArray(cached) && cached.some((v) => v.from >= since)) {
        use(cached);
        return undefined;
      }
    } catch {
      /* fetch below */
    }
    setState({ visits: null, error: "" });
    (async () => {
      let status = "network";
      // the site's own cookie reaches the API directly; the support gateway (server side, same cookie) is the fallback
      for (const get of [() => fetch(VISITS_URL, { credentials: "include" }), () => apiFetch("/patient/visits")]) {
        try {
          const r = await get();
          if (r.ok) {
            const d = await r.json();
            const arr = Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : [];
            try {
              if (arr.length) window.sessionStorage.setItem(key, JSON.stringify(arr));
            } catch {
              /* private mode */
            }
            use(arr);
            return;
          }
          status = r.status;
        } catch {
          /* next route */
        }
      }
      if (alive) setState({ visits: [], error: String(status) });
    })();
    return () => {
      alive = false;
    };
  }, [enabled, userId, attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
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

const ROLE_HINTS = {
  patient: "درباره نوبت یا ویزیت خودم",
  doctor: "درباره مطب، نوبت‌دهی یا ویزیت آنلاینم",
  secretary: "برای پزشکی که منشی‌اش هستم",
  center: "از طرف درمانگاه یا مرکز درمانی",
};

/** The role, small: one muted line; tapping it opens a sheet with the four roles (the app's own bottom sheet). */
function RoleLine({ role, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="px-1">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[12px] text-slate-500"
      >
        درخواست به‌عنوان <span className="font-medium text-slate-700">{ROLES[role].label}</span>
        <ChevronDown size={14} aria-hidden />
      </button>
      <Modal isOpen={open} onClose={() => setOpen(false)} name="support-role" title="درخواست به‌عنوان">
        <div className="-mx-1 flex flex-col" role="radiogroup" aria-label="نقش">
          {ROLE_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={role === id}
              onClick={() => {
                setOpen(false);
                if (id !== role) onChange(id);
              }}
              className="flex w-full cursor-pointer items-center gap-3 rounded-xl border-0 bg-transparent px-2 py-3 text-start active:bg-slate-100"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className={classNames("text-[15px] text-slate-900", role === id && "font-semibold")}>{ROLES[id].label}</span>
                <span className="text-[12.5px] text-slate-500">{ROLE_HINTS[id]}</span>
              </span>
              {role === id && <Check size={20} strokeWidth={2.4} className="shrink-0 text-primary" aria-hidden />}
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}

function SectionTitle({ children }) {
  return <h2 className="m-0 mb-2 px-1 text-[15px] font-medium text-slate-900">{children}</h2>;
}

function OptionCard({ selected, disabled, onSelect, children, testId }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      data-testid={testId}
      className={classNames(
        "flex w-full cursor-pointer items-center gap-3 rounded-2xl border bg-white p-3 text-start transition",
        selected ? "border-primary bg-primary/[0.04] shadow-[0_0_0_1px_var(--tw-shadow-color)] shadow-primary" : "border-slate-200 active:bg-slate-50"
      )}
    >
      {children}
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

function VisitCard({ visit, selected, disabled, onSelect }) {
  const online = visit.center_id === ONLINE_CENTER;
  return (
    <OptionCard selected={selected} disabled={disabled} onSelect={onSelect}>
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
    </OptionCard>
  );
}

const NoneCard = ({ selected, disabled, onSelect, label }) => (
  <button
    type="button"
    role="radio"
    aria-checked={selected}
    disabled={disabled}
    onClick={onSelect}
    className={classNames(
      "w-full cursor-pointer rounded-2xl border bg-white px-4 py-3.5 text-start text-[14.5px] transition",
      selected ? "border-primary bg-primary/[0.04] font-medium text-primary" : "border-slate-200 text-slate-700 active:bg-slate-50"
    )}
  >
    {label}
  </button>
);

/** Patient: which visit (the three latest; «نمایش بیشتر» lists all with a doctor-name search). */
function VisitSection({ visitsState, visitId, setVisitId, disabled }) {
  const { visits, error, retry } = visitsState;
  const [showAll, setShowAll] = useState(false);
  const [q, setQ] = useState("");
  const needle = q.trim();
  const pool = showAll && needle ? (visits || []).filter((v) => doctorName(v).includes(needle)) : visits || [];
  const shown = showAll ? pool : pool.slice(0, VISIBLE_VISITS);
  const hidden = (visits || []).length - VISIBLE_VISITS;
  return (
    <section>
      <SectionTitle>مشکل شما مربوط به کدام نوبت است؟</SectionTitle>
      {visits === null ? (
        <div className="space-y-2" aria-busy="true" aria-label="در حال دریافت نوبت‌ها">
          {[0, 1].map((i) => (
            <div key={i} className="h-[68px] animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="انتخاب نوبت">
          {showAll && (
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="جستجوی نام پزشک…"
              aria-label="جستجوی نام پزشک"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[14px] outline-none focus:border-primary"
            />
          )}
          {showAll && needle && shown.length === 0 && <p className="m-0 px-1 text-[12.5px] text-slate-500">نوبتی با این نام پیدا نشد.</p>}
          {shown.map((v) => (
            <VisitCard
              key={v.ref_id}
              visit={v}
              selected={String(visitId) === String(v.ref_id)}
              disabled={disabled}
              onSelect={() => setVisitId(String(v.ref_id))}
            />
          ))}
          <NoneCard selected={visitId === ""} disabled={disabled} onSelect={() => setVisitId("")} label="مربوط به نوبت خاصی نیست" />
          {hidden > 0 && !showAll && (
            <button type="button" onClick={() => setShowAll(true)} className="cursor-pointer border-0 bg-transparent py-1 text-[13.5px] font-medium text-primary">
              نمایش بیشتر ({hidden.toLocaleString("fa-IR")} نوبت دیگر)
            </button>
          )}
          {visits.length === 0 && !error && <p className="m-0 px-1 text-[12.5px] text-slate-500">در ۳۰ روز گذشته نوبتی برای شما ثبت نشده است.</p>}
          {error && (
            <p role="alert" className="m-0 px-1 text-[12.5px] text-slate-500" data-testid="visits-error">
              نوبت‌ها دریافت نشد.{" "}
              <button type="button" onClick={retry} className="cursor-pointer border-0 bg-transparent p-0 font-medium text-primary">
                تلاش دوباره
              </button>
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/** Centre: the (required) centre name — one tap from the account's centres, or typed. */
function CenterSection({ centers, picked, setPicked, typed, setTyped, other, setOther, disabled }) {
  const showTyped = !centers?.length || other;
  return (
    <section>
      <SectionTitle>نام مرکز درمانی</SectionTitle>
      {centers === null ? (
        <div className="h-[68px] animate-pulse rounded-2xl bg-white" aria-busy="true" />
      ) : (
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="انتخاب مرکز">
          {!showTyped &&
            centers.map((c) => (
              <OptionCard key={c.id} selected={picked?.id === c.id} disabled={disabled} onSelect={() => setPicked(c)} testId="center-chip">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[15px] font-medium text-slate-900">{c.name}</span>
                  {(c.city || c.province) && <span className="truncate text-[12.5px] text-slate-500">{[c.city, c.province].filter(Boolean).join("، ")}</span>}
                </span>
              </OptionCard>
            ))}
          {!showTyped && (
            <NoneCard
              selected={false}
              disabled={disabled}
              onSelect={() => {
                setOther(true);
                setPicked(null);
              }}
              label="مرکز دیگر"
            />
          )}
          {showTyped && (
            <input
              type="text"
              value={typed}
              disabled={disabled}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="مثلاً: درمانگاه شبانه‌روزی …"
              aria-label="نام مرکز درمانی"
              data-testid="center-name-input"
              className="h-12 w-full rounded-2xl border border-slate-200 bg-white px-3.5 text-[15px] outline-none focus:border-primary"
            />
          )}
        </div>
      )}
    </section>
  );
}

/** The bottom bar: attached files, then [attach] [text] [send] — the support site's chat-like input. */
function Composer({ text, setText, files, setFiles, onPick, onSend, sending, fileNote, setFileNote }) {
  const fileRef = useRef(null);
  const onPaste = (e) => {
    const imgs = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith("image/"));
    if (imgs.length) onPick(imgs);
  };
  return (
    <div className="flex flex-col gap-2">
      {fileNote && (
        <div role="status" className="rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] leading-6 text-amber-800" data-testid="file-note">
          {fileNote}
        </div>
      )}
      {files.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {files.map((f, i) => (
            <span key={`${f.name}${i}`} data-testid="request-file" className="flex max-w-full items-center gap-1 rounded-full bg-slate-100 py-1 pe-1 ps-3 text-[12.5px] text-slate-700">
              <span className="truncate">{f.name}</span>
              <button
                type="button"
                aria-label="حذف فایل"
                onClick={() => {
                  setFileNote("");
                  setFiles((p) => p.filter((_, j) => j !== i));
                }}
                className="flex size-6 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-slate-500"
              >
                <X size={14} aria-hidden />
              </button>
            </span>
          ))}
        </div>
      )}
      {/* the chat's own composer (ReplyForm): a white pill, the send button inside it, the chat's paperclip */}
      <div className="relative flex w-full min-w-0 items-end gap-0 rounded-[25px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]" data-testid="request-composer">
        <div className="order-1 min-w-0 flex-1 overflow-hidden rounded-[25px]">
          <div className="flex min-h-[50px] min-w-0 flex-auto flex-row items-center gap-0.5 py-0.5 pe-0.5 ps-4">
            <div className="relative order-2 flex min-w-0 flex-auto items-center self-center">
              <textarea
                rows={1}
                value={text}
                disabled={sending}
                onPaste={onPaste}
                onChange={(e) => {
                  setText(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 192)}px`;
                }}
                aria-label="مشکل یا درخواستتان را بنویسید"
                placeholder="مشکل یا درخواستتان را بنویسید…"
                className="w-full min-h-[44px] min-w-0 max-h-[192px] flex-1 resize-none appearance-none overflow-y-auto rounded-none border-0 bg-transparent py-[11px] pe-1 ps-1 align-middle font-[inherit] text-base leading-[22px] text-slate-900 outline-none focus-visible:outline-none [-webkit-appearance:none] [-webkit-tap-highlight-color:transparent] [touch-action:manipulation] placeholder:text-base placeholder:leading-[22px] placeholder:text-[#9ba1a8] focus:border-transparent focus:shadow-none md:max-h-[236px] md:pe-1.5 md:ps-1.5"
              />
            </div>
            <div className="order-3 flex max-w-12 shrink-0 items-center self-center">
              <button
                type="button"
                aria-label="افزودن عکس یا فایل"
                disabled={sending}
                onClick={() => fileRef.current?.click()}
                className={classNames(
                  "flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-500 transition-colors enabled:active:bg-black/[0.06] disabled:cursor-not-allowed disabled:opacity-50",
                  files.length > 0 && "bg-primary/10 text-primary"
                )}
              >
                <PaperclipIcon className="h-6 w-6" aria-hidden />
              </button>
              <input
                ref={fileRef}
                type="file"
                multiple
                hidden
                data-testid="request-file-input"
                onChange={(e) => {
                  onPick(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
        </div>
        <div className="relative order-first flex shrink-0 items-end self-end">
          <button
            type="button"
            aria-label="ثبت درخواست"
            disabled={sending}
            onClick={onSend}
            className="relative m-[3px] flex size-11 shrink-0 select-none items-center justify-center rounded-full border-0 bg-primary text-white transition duration-200 enabled:active:scale-95 enabled:active:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {sending ? (
              <span className="size-5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />
            ) : (
              /* the chat's send arrow (ReplyForm) */
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 19V5" />
                <path d="M5 12l7-7 7 7" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function SupportNewRequest() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const user = useUserInfoStore((s) => s.info);
  const isLogin = useUserInfoStore((s) => s.isLogin);
  const deviceCached = useDoctorDeviceCached();
  const isDoctor = hasDoctorIdentity(user, deviceCached);
  const secretary = useSecretarySession(!!isLogin);
  const paramDepartment = Number(params.get("department")) || null;
  // a link that files a fixed kind of request (a centre's «call me»: ?category=25) keeps its category
  const paramCategory = Number(params.get("category")) || null;

  // the role: the user's choice, else what the account is (see pickDefaultRole)
  const [siteDepartment, setSiteDepartment] = useState(undefined);
  useEffect(() => {
    if (paramDepartment) return undefined;
    let alive = true;
    getSupportDepartment().then((d) => alive && setSiteDepartment(d || 3));
    return () => {
      alive = false;
    };
  }, [paramDepartment]);
  const [chosenRole, setChosenRole] = useState(null);
  const decided = !!paramDepartment || (secretary.ready && (!!secretary.acting || siteDepartment !== undefined));
  const role =
    chosenRole ||
    (decided ? pickDefaultRole({ paramDepartment, isSecretary: !!secretary.acting, isDoctor, siteDepartment }) : null);
  const department = role ? ROLES[role].department : null;

  const [text, setText] = useState(() => params.get("message") || "");
  const [files, setFiles] = useState([]);
  const [fileNote, setFileNote] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [offer, setOffer] = useState(null); // { category, answer }: a patient's ready answer, before filing
  const sentRef = useRef(false);

  // patient
  const visitsState = useRecentVisits(role === "patient", user?.id);
  const [visitId, setVisitId] = useState("");
  const chosenVisit = useMemo(() => (visitsState.visits || []).find((v) => String(v.ref_id) === String(visitId)), [visitsState.visits, visitId]);
  // doctor / secretary
  const [patient, setPatient] = useState(undefined); // undefined = not chosen yet, null = no patient
  const [picking, setPicking] = useState(true);
  const [share, setShare] = useState(true);
  const profileRef = useRef(null);
  // centre
  const [centers, setCenters] = useState(null);
  const [pickedCenter, setPickedCenter] = useState(null);
  const [typedCenter, setTypedCenter] = useState(() => params.get("center_name") || "");
  const [otherCenter, setOtherCenter] = useState(false);

  useEffect(() => {
    if (department !== 4 || profileRef.current) return;
    getDoctorProfile()
      .then((p) => {
        profileRef.current = p;
      })
      .catch(() => {});
  }, [department]);
  useEffect(() => {
    if (role !== "center" || centers !== null) return undefined;
    let alive = true;
    loadCenterChoices(user?.id).then((list) => {
      if (!alive) return;
      setCenters(list);
      if (list.length === 1) setPickedCenter(list[0]);
    });
    return () => {
      alive = false;
    };
  }, [role, centers, user?.id]);

  const back = () => navigate("/chats");
  const addFiles = (list) => {
    const r = mergeFiles(files, list);
    setFiles(r.files);
    setFileNote(r.note);
  };
  const centerName = !centers?.length || otherCenter ? typedCenter.trim() : pickedCenter?.name || "";

  const fileTicket = async (category) => {
    if (sentRef.current) return; // a double tap files one request
    sentRef.current = true;
    const fd = new FormData();
    const search = typeof window !== "undefined" ? window.location.search : "";
    let fields = [];
    if (role === "patient") {
      fd.append("title", chosenVisit ? `درخواست برای ویزیت با ${doctorName(chosenVisit)}` : "درخواست پشتیبانی");
      fd.append("support_login_access", "yes");
      if (visitId) fields = [{ id: FIELD.ref, value: visitId }];
    } else if (role === "center") {
      fd.append("title", "درخواست پشتیبانی مرکز درمانی");
      fd.append("support_login_access", "no");
      fields = centerFields({ search, centerName, center: !centers?.length || otherCenter ? null : pickedCenter });
    } else {
      fd.append("title", role === "secretary" ? "درخواست پشتیبانی منشی پزشک" : "درخواست پشتیبانی پزشک");
      fd.append("support_login_access", share ? "yes" : "no");
      fields = doctorFields({
        search,
        profile: profileRef.current,
        actingDoctorName: role === "secretary" ? secretary.acting?.name : "",
        picked: patient || null,
        share,
        userName: `${user?.name || ""} ${user?.family || ""}`.trim(),
      });
    }
    fd.append("content", text.trim());
    fd.append("to_department", String(department));
    fd.append("ticket_category_id", String(category));
    fd.append("service_id", String(SERVICE));
    fd.append("importance", "2");
    if (fields.length) fd.append("custom_fields", JSON.stringify(fields));
    files.forEach((f) => fd.append("attachments[]", f, f.name));
    try {
      const res = await fetch(getApiUrl("/tickets"), { method: "POST", credentials: "include", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.data?.id) throw new Error(json?.message || "ثبت درخواست انجام نشد. دوباره تلاش کنید.");
      // as the support site: the new request opens at once, the «sent» notice shows over it
      navigate(`/chats/${json.data.id}`, { replace: true });
      const notice = json.after_hours_notice ? String(json.after_hours_notice).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() : "";
      if (notice) showSnackbar(notice, { duration: 8000 });
      else showSuccessToast(json.message || "درخواست شما ثبت شد.");
    } catch (err) {
      sentRef.current = false;
      setError(err?.message || "ثبت درخواست انجام نشد. دوباره تلاش کنید.");
      showErrorToast("ثبت درخواست انجام نشد.");
    }
  };

  const submit = async () => {
    if (text.trim().length < MIN_LENGTH) {
      setError("لطفاً مشکلتان را بنویسید.");
      return;
    }
    if (role === "center" && !centerName) {
      setError("نام مرکز درمانی را وارد کنید.");
      return;
    }
    setError("");
    setSending(true);
    try {
      if (paramCategory) {
        await fileTicket(paramCategory);
      } else if (role === "patient") {
        const t = await triage(
          {
            text: text.trim(),
            visit: chosenVisit
              ? {
                  doctor: doctorName(chosenVisit),
                  time: chosenVisit.book_time_string || "",
                  online: chosenVisit.center_id === ONLINE_CENTER,
                  ref_id: String(chosenVisit.ref_id || ""),
                }
              : null,
          },
          PATIENT_FALLBACK_CATEGORY
        );
        if (t.answer) {
          setOffer(t);
          return;
        }
        await fileTicket(t.category);
      } else if (role === "center") {
        await fileTicket(CENTER_CATEGORY);
      } else {
        const t = await triage({ text: text.trim(), department: "doctor" }, DOCTOR_FALLBACK_CATEGORY);
        await fileTicket(t.category);
      }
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

  const changeRole = (id) => {
    setChosenRole(id);
    setError("");
    setVisitId("");
    setPatient(undefined);
    setPicking(true);
  };

  // composer: the bar floats on the page like the chat's (no white strip, no border)
  const shell = (title, body, footer, composer = false) => (
    <div className="flex h-full w-full flex-col bg-slate-100" dir="rtl">
      <AppBar title={title} onBack={back} />
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 pt-3">{body}</div>
      {footer && (
        <div
          className={classNames(
            "shrink-0",
            composer
              ? "bg-transparent px-2 pt-1 pb-[max(0.875rem,calc(env(safe-area-inset-bottom)+0.375rem))]"
              : "border-t border-slate-200 bg-white px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5"
          )}
        >
          {footer}
        </div>
      )}
    </div>
  );

  if (!role) {
    return shell(
      "درخواست جدید",
      <div className="space-y-3" aria-busy="true" aria-label="در حال آماده‌سازی">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-2xl bg-white" />
        ))}
      </div>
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
        <button
          type="button"
          disabled={sending}
          onClick={() => navigate("/chats", { replace: true })}
          className="flex h-12 w-full cursor-pointer items-center justify-center rounded-xl border-0 bg-primary text-[15px] font-medium text-white disabled:opacity-60"
        >
          مشکلم حل شد
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={stillUnsolved}
          className="flex h-12 w-full cursor-pointer items-center justify-center rounded-xl border-0 bg-slate-100 text-[15px] font-medium text-slate-800 disabled:opacity-60"
        >
          {sending ? "در حال ارسال…" : "حل نشد؛ ثبت درخواست"}
        </button>
      </div>
    );
  }

  const isDoctorRole = role === "doctor" || role === "secretary";
  const patientDone = patient !== undefined && !picking;
  return shell(
    "درخواست جدید",
    <div className="flex flex-col gap-4">
      <RoleLine role={role} onChange={changeRole} disabled={sending} />
      {role === "patient" && <VisitSection visitsState={visitsState} visitId={visitId} setVisitId={setVisitId} disabled={sending} />}
      {isDoctorRole && (
        <section>
          <SectionTitle>درخواست درباره کدام مراجع است؟</SectionTitle>
          {patientDone ? (
            <ChosenPatient value={patient} onChange={() => setPicking(true)} />
          ) : (
            <PatientPicker
              value={patient}
              ready={role === "doctor" || secretary.ready}
              onChange={(b) => {
                setPatient(b);
                setPicking(false);
              }}
            />
          )}
          {/* the consent as a settings row: the whole row toggles, the switch is the app's own */}
          <div
            role="button"
            tabIndex={0}
            aria-pressed={share}
            data-testid="request-share"
            onClick={() => !sending && setShare((v) => !v)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !sending && setShare((v) => !v)}
            className="mt-3 flex cursor-pointer items-center gap-3 rounded-2xl bg-white px-4 py-3"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[14px] font-medium text-slate-900">اجازهٔ بررسی حساب</span>
              <span className="text-[12px] leading-5 text-slate-500">اطلاعات حساب و دستگاه همراه درخواست می‌رود و پشتیبانی می‌تواند برای بررسی وارد حساب شما شود.</span>
            </span>
            <span onClick={(e) => e.stopPropagation()}>
              <Switch checked={share} disabled={sending} aria-label="اجازهٔ بررسی حساب" onChange={(e) => setShare(e.target.checked)} />
            </span>
          </div>
        </section>
      )}
      {role === "center" && (
        <CenterSection
          centers={centers}
          picked={pickedCenter}
          setPicked={setPickedCenter}
          typed={typedCenter}
          setTyped={setTypedCenter}
          other={otherCenter}
          setOther={setOtherCenter}
          disabled={sending}
        />
      )}
      {error && <div role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</div>}
    </div>,
    <Composer
      text={text}
      setText={setText}
      files={files}
      setFiles={setFiles}
      onPick={addFiles}
      onSend={submit}
      sending={sending}
      fileNote={fileNote}
      setFileNote={setFileNote}
    />,
    true
  );
}
