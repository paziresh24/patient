/**
 * پرونده‌ی سلامت من — صفحه‌ی مستقل (/health-record). هم تنها باز می‌شود و هم داخل پنل پذیرش۲۴
 * (www.paziresh24.com/_/health-record) در iframe. آدرس را scripts/iframe-parent-url.js به والد خبر می‌دهد.
 * بدون قابلیت روشن (پرچم + فهرست آزمایشی در سرور) فقط پیام «در دسترس نیست» نشان می‌دهد.
 * ظاهر: همان طرح صاف حامی (فهرست گفتگوها) — ردیف‌های سفید با خط نازک، فیلترهای گرد.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toPersianDigits } from "../../utils/persianDate";
import { showErrorToast, showSuccessToast } from "../../utils/notifications";
import { openConfirmModal } from "../../utils/modals";
import { FOLDER_LABEL, HEALTH_RECORD_KINDS, KIND_LABEL, moveHealthRecordItem, normalizeScope, setHealthRecordGrantScope } from "../../api/healthRecord";
import {
  absoluteApiUrl,
  decideClaim,
  fetchClaimable,
  fetchGrants,
  fetchRecordHome,
  fetchSubjectRecord,
  MEASUREMENT,
  removeEntry,
  removeFile,
  requestClaim,
  revokeGrant,
  sourceBadge,
} from "../../api/healthRecordStandalone";
import { getAvatarColorForUser, getAvatarInitials } from "../UserAvatar";
import { useHealthRecord } from "./useHealthRecord";
import { MoveToFolderSheet, RecordThumb } from "./HealthRecordBits";
import { EntryIcon } from "./HealthRecordIcons";
import { formatRecordDate, isMedicationActive, medicationPeriod } from "./formatRecordDate";
import { useHealthRecordGallery } from "./HealthRecordGallery";
import VisitSummary from "./VisitSummary";
import HealthRecordAddSheet from "./HealthRecordAddSheet";
import HealthRecordScopeSheet from "./HealthRecordScopeSheet";
import MeasurementTrend from "./MeasurementTrend";
import { HiddenMark, HideFromDoctorsSheet, ItemActionsSheet, ItemMenuButton, SendToDoctorSheet } from "./HealthRecordItemSheets";
import { fetchItemVisibility, fetchShares, itemRef, revokeShare as revokeItemShare } from "../../api/healthRecordShare";
import "./healthRecord.css";
import "./healthRecordPage.css";
import { toUserMessage } from "../../utils/userMessage";

const SECTIONS = [
  ["overview", "خلاصه"],
  ["visits", "ویزیت‌ها"],
  ["files", "تصویرها"],
  ["medications", "داروها"],
  ["measurements", "شاخص‌ها"],
  ["conditions", "بیماری و حساسیت"],
  ["vaccines", "واکسن‌ها"],
  ["notes", "یادداشت‌ها"],
];

const TIMELINE = {
  visit: ["ویزیت", "visit"],
  file: ["تصویر", "photo"],
  medication: ["دارو", "medication"],
  prescription: ["نسخه", "medication"],
  measurement: ["شاخص", "measurement"],
  condition: ["بیماری", "condition"],
  allergy: ["حساسیت", "condition"],
  vaccine: ["واکسن", "vaccine"],
  note: ["یادداشت", "note"],
};

const fa = (n) => toPersianDigits(String(n ?? ""));
const inIframe = () => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

function Badge({ source }) {
  const text = sourceBadge(source);
  if (!text) return null;
  return <span className={`hrp-badge hrp-badge--${source.type}`}>{text}</span>;
}

function Row({ icon, title, meta, extra, source, badges, onClick, trailing, onMenu, hiddenMark }) {
  const body = (
    <>
      {icon && <span className={`hrp-avatar hrp-avatar--${icon}`}>{<EntryIcon kind={icon} />}</span>}
      <span className="hrp-row__main">
        <span className="hrp-row__title">
          {title}
          {hiddenMark && <HiddenMark />}
        </span>
        {meta && <span className="hrp-row__meta">{meta}</span>}
        {extra}
        {(source || badges) && (
          <span className="hrp-badges">
            {badges}
            <Badge source={source} />
          </span>
        )}
      </span>
    </>
  );
  return (
    <li className="hrp-row">
      {onClick ? (
        <button type="button" className="hrp-row__hit" onClick={onClick}>
          {body}
        </button>
      ) : (
        <div className="hrp-row__hit">{body}</div>
      )}
      {trailing}
      {onMenu && <ItemMenuButton onClick={onMenu} />}
    </li>
  );
}

function Group({ title, children, action }) {
  return (
    <section className="hrp-block">
      {(title || action) && (
        <div className="hrp-block__head">
          {title && <h2 className="hrp-block__title">{title}</h2>}
          {action}
        </div>
      )}
      <ul className="hrp-group">{children}</ul>
    </section>
  );
}

function Empty({ text }) {
  return <div className="hrp-empty">{text}</div>;
}

function measurementText(d) {
  if (!d) return "";
  if (d.type === "blood_pressure") return `${fa(d.systolic)} روی ${fa(d.diastolic)}`;
  return `${fa(d.value)} ${MEASUREMENT[d.type]?.unit || ""}`;
}

function normalizeFile(f) {
  const url = absoluteApiUrl(f.download_url);
  return {
    ...f,
    recordDate: f.record_date,
    url,
    thumbnailUrl: f.thumbnail_url ? absoluteApiUrl(f.thumbnail_url) : url,
  };
}

const MEASURE_TYPE_ORDER = ["blood_pressure", "blood_sugar", "weight"];

/** همه‌ی موردهای پرونده، دسته‌بندی‌شده، برای «موارد مشخص را پنهان کن». */
function scopeItemsOf(record) {
  if (!record) return [];
  const entry = (e, title, sub) => ({
    ref: itemRef.entry(e.id),
    title,
    sub: sub || formatRecordDate(e.record_date),
  });
  const measures = record.measurements || [];
  const mGroup = [];
  for (const t of MEASURE_TYPE_ORDER) {
    const list = measures.filter((m) => m.data?.type === t).sort((a, b) => new Date(b.record_date) - new Date(a.record_date));
    if (!list.length) continue;
    mGroup.push({
      ref: itemRef.mtype(t),
      title: `${MEASUREMENT[t]?.label || "شاخص"}، همه‌ی اندازه‌ها`,
      sub: `${fa(list.length)} اندازه`,
    });
    for (const m of list) mGroup.push({ ...entry(m, measurementText(m.data)), child: true });
  }
  return [
    {
      key: "visits",
      label: "ویزیت‌ها",
      items: (record.visits || [])
        .filter((v) => v.ticket_id != null || v.entry_id != null)
        .map((v) =>
          v.ticket_id != null
            ? {
                ref: itemRef.visit(v.ticket_id),
                title: v.summary?.chief_complaint || "ویزیت",
                sub: [v.doctor_name ? `دکتر ${v.doctor_name}` : null, formatRecordDate(v.date)].filter(Boolean).join(" · "),
              }
            : { ref: itemRef.entry(v.entry_id), title: bookingTitle(v.booking), sub: bookingMeta(v.booking, v.date) }
        ),
    },
    {
      key: "files",
      label: "تصویرها",
      items: (record.files || [])
        .filter((f) => f.status === "done")
        .map((f) => ({
          ref: itemRef.file(f.id),
          title: KIND_LABEL[f.kind] || "تصویر",
          sub: formatRecordDate(f.record_date),
        })),
    },
    {
      key: "meds",
      label: "داروها",
      items: [
        ...(record.medications?.mine || []).map((m) => entry(m, m.data.name)),
        ...(record.prescriptions || []).filter((p) => !p.draft).map((p) => entry({ id: p.id, record_date: p.date }, rxTitle(p))),
        ...uniqueRx(record).map((p) => ({
          ref: itemRef.rx(p.ticket_id),
          title: `نسخه‌ی ${p.doctor ? `دکتر ${p.doctor}` : "پزشک"}`,
          sub: [p.drugs.join("، "), formatRecordDate(p.date)].filter(Boolean).join(" · "),
        })),
      ],
    },
    { key: "measurements", label: "شاخص‌ها", items: mGroup },
    {
      key: "conditions",
      label: "بیماری‌ها و حساسیت‌ها",
      items: [
        ...(record.conditions?.mine || []).map((c) => entry(c, c.data.name)),
        ...(record.allergies?.mine || []).map((a) => entry(a, `حساسیت به ${a.data.name}`)),
        ...uniqueNames([...(record.conditions?.from_chats || []), ...(record.allergies?.from_chats || [])]).map((c) => ({
          ref: itemRef.cond(c.name),
          title: c.name,
          sub: "از گفتگو با پزشک",
        })),
      ],
    },
    {
      key: "vaccines",
      label: "واکسن‌ها",
      items: (record.vaccines || []).map((v) => entry(v, v.data.name)),
    },
    {
      key: "notes",
      label: "یادداشت‌ها",
      items: (record.notes || []).map((n) => entry(n, String(n.data.text || "یادداشت").slice(0, 60))),
    },
  ];
}

/** نسخه‌های پزشک، یکی برای هر ویزیت. */
function uniqueRx(record) {
  const by = new Map();
  for (const p of record?.medications?.prescribed || []) {
    const t = p.ticket_id ?? p.source?.ticket_id;
    if (t == null) continue;
    const cur = by.get(t) || {
      ticket_id: t,
      date: p.date,
      doctor: p.source?.doctor_name || null,
      drugs: [],
    };
    cur.drugs.push(p.drug);
    by.set(t, cur);
  }
  return [...by.values()];
}

function uniqueNames(list) {
  const seen = new Set();
  return list.filter((c) => {
    const k = String(c.name || "").trim();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const bookingTitle = (b) => (b?.online ? "ویزیت آنلاین" : "نوبت حضوری");
const bookingMeta = (b, date) => [b?.doctor_name ? `دکتر ${b.doctor_name}` : null, b?.online ? null : b?.center_name, formatRecordDate(date)].filter(Boolean).join(" · ");
const rxTitle = (p) => (p.doctor_name ? `نسخه‌ی الکترونیک دکتر ${p.doctor_name}` : "نسخه‌ی الکترونیک");
const rxItemLine = (i) => fa([[i.drug || "دارو", i.dose].filter(Boolean).join(" "), i.qty ? `${i.qty} عدد` : null, i.instructions].filter(Boolean).join(" · "));

function PdfLink({ href, children = "نسخه (PDF)" }) {
  if (!href) return null;
  return (
    <a className="hrp-text-btn hrp-pdf" href={href} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
      {children}
    </a>
  );
}

function toVisitEntry(v) {
  return {
    id: v.id,
    ticketId: v.ticket_id,
    date: v.date,
    doctorName: v.doctor_name,
    summary: v.summary || {},
    editedByDoctor: Boolean(v.edited_by_doctor),
    source: v.source,
  };
}

export default function HealthRecordPage() {
  const { enabled } = useHealthRecord();
  const [home, setHome] = useState(null);
  const [subjectId, setSubjectId] = useState(null);
  const [record, setRecord] = useState(null);
  const [section, setSection] = useState("overview");
  const [adding, setAdding] = useState(false);
  const [openVisit, setOpenVisit] = useState(null);
  const [fileKind, setFileKind] = useState("all");
  const [grants, setGrants] = useState([]);
  const [scopeFor, setScopeFor] = useState(null);
  const [scopeBusy, setScopeBusy] = useState(false);
  const [claimOffers, setClaimOffers] = useState([]);
  const [shares, setShares] = useState([]);
  const [visibility, setVisibility] = useState({ all: [], by_grant: [] });
  const [menuFor, setMenuFor] = useState(null);
  const [sendFor, setSendFor] = useState(null);
  const [hideFor, setHideFor] = useState(null);
  const [moveFor, setMoveFor] = useState(null);
  const [failed, setFailed] = useState(false);
  const gallery = useHealthRecordGallery();
  const embedded = useMemo(() => inIframe(), []);

  const loadHome = useCallback(async () => {
    try {
      const data = await fetchRecordHome();
      setHome(data);
      setSubjectId((cur) => cur ?? data.subjects?.[0]?.id ?? null);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  const loadSubject = useCallback(async (id) => {
    if (!id) return;
    try {
      setRecord(await fetchSubjectRecord(id));
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "پرونده باز نشد."));
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    Promise.resolve().then(loadHome);
    fetchGrants()
      .then((g) => setGrants(Array.isArray(g) ? g : []))
      .catch(() => {});
    fetchClaimable()
      .then((c) => setClaimOffers(c?.available || []))
      .catch(() => {});
    fetchShares()
      .then((list) => setShares(Array.isArray(list) ? list : []))
      .catch(() => {});
    fetchItemVisibility()
      .then((v) => v && setVisibility({ all: v.all || [], by_grant: v.by_grant || [] }))
      .catch(() => {});
  }, [enabled, loadHome]);

  useEffect(() => {
    Promise.resolve(subjectId).then(loadSubject);
  }, [subjectId, loadSubject]);

  useEffect(() => {
    document.querySelector(".hrp-tabs .is-on")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [section]);

  const reload = () => loadSubject(subjectId);
  const reloadShares = () =>
    fetchShares()
      .then((list) => setShares(Array.isArray(list) ? list : []))
      .catch(() => {});
  const reloadVisibility = () =>
    fetchItemVisibility()
      .then((v) => v && setVisibility({ all: v.all || [], by_grant: v.by_grant || [] }))
      .catch(() => {});

  if (!enabled) {
    return (
      <div className="hrp" dir="rtl">
        <Empty text="پرونده‌ی سلامت هنوز برای شما باز نشده است." />
      </div>
    );
  }

  const subject = home?.subjects?.find((s) => s.id === subjectId) || null;
  const files = (record?.files || []).map(normalizeFile);
  const shownFiles = fileKind === "all" ? files : files.filter((f) => f.kind === fileKind);
  const doneFiles = shownFiles.filter((x) => x.status === "done");

  const confirmRemove = (title, fn) =>
    openConfirmModal({
      title,
      children: "از پرونده برداشته می‌شود.",
      labels: { confirm: "حذف", cancel: "انصراف" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await fn();
          reload();
        } catch (err) {
          showErrorToast(toUserMessage(err?.message, "انجام نشد."));
        }
      },
    });

  const removeOwnEntry = (e) => confirmRemove("حذف از پرونده", () => removeEntry(e.id));

  /** «⋮» روی هر مورد: فرستادن برای پزشک، پنهان از پزشک‌ها، دیگر نشان نده. */
  const hiddenAll = new Set(visibility.all);
  const item = (ref, title, extra = {}) => ({
    onMenu: () => setMenuFor({ ref, title, ...extra }),
    hiddenMark: hiddenAll.has(ref),
  });
  const own = (e) => ({ onDelete: () => removeOwnEntry(e) });
  const stopShare = (sh) =>
    openConfirmModal({
      title: "دیگر نشان نده",
      children: `${sh.grantee_name ? `دکتر ${sh.grantee_name}` : "پزشک"} دیگر این مورد را نمی‌بیند.`,
      labels: { confirm: "دیگر نشان نده", cancel: "انصراف" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await revokeItemShare(sh.id);
          setShares((list) => list.filter((x) => x.id !== sh.id));
          setMenuFor(null);
        } catch (err) {
          showErrorToast(toUserMessage(err?.message, "انجام نشد."));
        }
      },
    });

  const revoke = (g) =>
    openConfirmModal({
      title: "پس گرفتن اجازه",
      children: `${g.grantee_name ? `دکتر ${g.grantee_name}` : "این پزشک"} دیگر پرونده را نمی‌بیند.`,
      labels: { confirm: "پس گرفتن", cancel: "انصراف" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await revokeGrant(g.id);
          setGrants((list) => list.map((x) => (x.id === g.id ? { ...x, status: "revoked" } : x)));
        } catch (err) {
          showErrorToast(toUserMessage(err?.message, "انجام نشد."));
        }
      },
    });

  /** «چه چیزی را می‌بیند»: همان پنجره‌ی انتخاب کارت اجازه، برای تغییر بعدی. */
  const saveScope = async (scope) => {
    if (!scopeFor || scopeBusy) return;
    setScopeBusy(true);
    try {
      await setHealthRecordGrantScope(scopeFor.id, scope);
      setGrants((list) => list.map((x) => (x.id === scopeFor.id ? { ...x, scope } : x)));
      setScopeFor(null);
      showSuccessToast("ذخیره شد.");
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "انجام نشد."));
    } finally {
      setScopeBusy(false);
    }
  };

  const answerClaim = async (c, decision) => {
    try {
      await decideClaim(c.id, decision);
      showSuccessToast(decision === "approve" ? "پرونده به حساب خودش رفت." : "درخواست رد شد.");
      loadHome();
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "انجام نشد."));
    }
  };

  const askClaim = async (offer) => {
    try {
      await requestClaim(offer.subject_id);
      setClaimOffers((list) => list.filter((x) => x.subject_id !== offer.subject_id));
      showSuccessToast("درخواست برای صاحب حساب فرستاده شد.");
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "انجام نشد."));
    }
  };

  const openRx = (m) => {
    const url = absoluteApiUrl(m.data.file_url);
    if (url) gallery.open([{ id: `rx${m.id}`, url }], 0);
  };

  const medRow = (m) => {
    return (
      <Row
        key={`m${m.id}`}
        icon="medication"
        title={m.data.name}
        meta={[m.data.dose, m.data.frequency].filter(Boolean).map(fa).join(" · ") || null}
        extra={<span className="hrp-row__meta">{medicationPeriod(m.data)}</span>}
        source={m.source}
        {...item(itemRef.entry(m.id), m.data.name, own(m))}
        trailing={
          m.data.file_url ? (
            <button type="button" className="hrp-thumb-btn" onClick={() => openRx(m)} aria-label="دیدن تصویر نسخه">
              <RecordThumb
                item={{
                  url: absoluteApiUrl(m.data.file_url),
                  kind: "prescription",
                }}
              />
            </button>
          ) : null
        }
      />
    );
  };

  const ov = record?.overview;
  const activeGrants = grants.filter((g) => g.status === "granted");
  const meds = record?.medications?.mine || [];
  const activeMeds = meds.filter((m) => isMedicationActive(m.data));
  const pastMeds = meds.filter((m) => !isMedicationActive(m.data));

  return (
    <div className={`hrp${embedded ? " hrp--embedded" : ""}`} dir="rtl">
      <header className="hrp-top">
        <div className="hrp-top__inner">
          <div className="hrp-head">
            {!embedded && (
              <Link to="/chats" className="hrp-icon-btn" aria-label="بازگشت">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </Link>
            )}
            <h1 className="hrp-title">پرونده‌ی سلامت</h1>
          </div>

          {home?.subjects?.length > 1 && (
            <div className="hrp-chips hrp-family" role="tablist" aria-label="برای چه کسی">
              {home.subjects.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={s.id === subjectId}
                  className={`hrp-chip hrp-chip--person${s.id === subjectId ? " is-on" : ""}`}
                  onClick={() => {
                    if (s.id === subjectId) return;
                    setRecord(null);
                    setSubjectId(s.id);
                    setSection("overview");
                  }}
                >
                  <span className="hrp-mini-avatar" style={{ background: getAvatarColorForUser(s.id) }} aria-hidden>
                    {getAvatarInitials(s.name)}
                  </span>
                  {s.name}
                </button>
              ))}
            </div>
          )}

          <nav className="hrp-chips hrp-tabs" aria-label="بخش‌ها">
            {SECTIONS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={section === key} className={`hrp-chip${section === key ? " is-on" : ""}`} onClick={() => setSection(key)}>
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="hrp-body">
        {failed && <Empty text="پرونده باز نشد. کمی بعد دوباره امتحان کنید." />}
        {!record && !failed && <div className="hrp-empty">در حال باز کردن پرونده…</div>}

        {record && section === "overview" && (
          <>
            {(home?.claims_to_decide || []).map((c) => (
              <div key={c.id} className="hrp-notice">
                <div className="hrp-row__title">
                  {c.claimant_name || "یکی از اعضای خانواده"} می‌خواهد پرونده‌ی {c.subject_name || "خودش"} را به حساب خودش ببرد.
                </div>
                <div className="hrp-row__meta">بعد از تأیید، این پرونده دیگر در حساب شما دیده نمی‌شود.</div>
                <div className="hrp-actions">
                  <button type="button" className="hrp-primary hrp-primary--inline" onClick={() => answerClaim(c, "approve")}>
                    تأیید
                  </button>
                  <button type="button" className="hrp-text-btn" onClick={() => answerClaim(c, "reject")}>
                    رد
                  </button>
                </div>
              </div>
            ))}
            {claimOffers.map((o) => (
              <div key={o.subject_id} className="hrp-notice">
                <div className="hrp-row__title">پرونده‌ای به نام شما در حساب یکی از اعضای خانواده هست.</div>
                <div className="hrp-actions">
                  <button type="button" className="hrp-primary hrp-primary--inline" onClick={() => askClaim(o)}>
                    درخواست انتقال به حساب خودم
                  </button>
                </div>
              </div>
            ))}

            <div className="hrp-stats">
              {[
                ["ویزیت", ov.visits, "visits"],
                ["تصویر", ov.files, "files"],
                ["داروی در حال مصرف", ov.active_medications, "medications"],
                ["بیماری و حساسیت", ov.conditions + ov.allergies, "conditions"],
              ].map(([label, n, target]) => (
                <button key={label} type="button" className="hrp-stat" onClick={() => setSection(target)}>
                  <span className="hrp-stat__n">{fa(n)}</span>
                  <span className="hrp-stat__label">{label}</span>
                </button>
              ))}
            </div>

            {ov.last_visit && (
              <Group title="آخرین ویزیت">
                <Row
                  icon="visit"
                  title={ov.last_visit.chief_complaint || (ov.last_visit.booking ? bookingTitle(ov.last_visit.booking) : "ویزیت")}
                  meta={[ov.last_visit.doctor_name ? `دکتر ${ov.last_visit.doctor_name}` : null, formatRecordDate(ov.last_visit.date)].filter(Boolean).join(" · ")}
                  onClick={() => setSection("visits")}
                />
              </Group>
            )}

            {record.measurements.length > 0 && (
              <section className="hrp-block">
                <div className="hrp-block__head">
                  <h2 className="hrp-block__title">شاخص‌ها</h2>
                </div>
                <div className="hrp-panel">
                  <MeasurementTrend entries={record.measurements} compact />
                </div>
              </section>
            )}

            {record.timeline.length === 0 ? (
              <Empty text="پرونده هنوز خالی است. با دکمه‌ی «افزودن» اولین مورد را اضافه کنید. تصویرهایی هم که برای پزشک می‌فرستید خودشان این‌جا می‌آیند." />
            ) : (
              <Group title="تازه‌ها">
                {record.timeline.slice(0, 8).map((t) => {
                  const [label, icon] = TIMELINE[t.type] || ["مورد", "note"];
                  return <Row key={`${t.type}-${t.id}`} icon={icon} title={label} meta={formatRecordDate(t.date)} />;
                })}
              </Group>
            )}

            {subject?.is_self && activeGrants.length > 0 && (
              <Group title="پزشک‌هایی که پرونده را می‌بینند">
                {activeGrants.map((g) => (
                  <li key={g.id} className="hrp-row">
                    <div className="hrp-row__hit">
                      <span className="hrp-avatar hrp-avatar--person" style={{ background: getAvatarColorForUser(g.id) }}>
                        {getAvatarInitials(g.grantee_name || "پ")}
                      </span>
                      <span className="hrp-row__main">
                        <span className="hrp-row__title">{g.grantee_name ? `دکتر ${g.grantee_name}` : "پزشک"}</span>
                      </span>
                    </div>
                    <button type="button" className="hrp-text-btn hrp-text-btn--faint" onClick={() => setScopeFor(g)}>
                      تنظیم دقیق‌تر
                    </button>
                    <button type="button" className="hrp-text-btn hrp-text-btn--danger" onClick={() => revoke(g)}>
                      پس گرفتن
                    </button>
                  </li>
                ))}
              </Group>
            )}
          </>
        )}

        {record && section === "visits" && (
          <>
            {record.visits.length === 0 && <Empty text="هنوز ویزیتی نیست. نوبت‌های پذیرش۲۴ و خلاصه‌ی گفتگو با پزشک این‌جا می‌آیند." />}
            {record.visits.length > 0 && (
              <Group>
                {record.visits.map((v) => {
                  if (v.kind === "booking") {
                    return (
                      <Row
                        key={v.id}
                        icon="visit"
                        title={bookingTitle(v.booking)}
                        meta={bookingMeta(v.booking, v.date)}
                        source={v.source}
                        extra={<PdfLink href={v.booking?.prescription_pdf} />}
                        {...item(itemRef.entry(v.entry_id), bookingTitle(v.booking))}
                      />
                    );
                  }
                  const entry = toVisitEntry(v);
                  const open = openVisit === v.id;
                  return (
                    <li key={v.id} className="hrp-row hrp-row--stack">
                      <button type="button" className="hrp-row__hit" onClick={() => setOpenVisit(open ? null : v.id)} aria-expanded={open}>
                        <span className="hrp-avatar hrp-avatar--visit">
                          <EntryIcon kind="visit" />
                        </span>
                        <span className="hrp-row__main">
                          <span className="hrp-row__title">
                            {entry.summary.chief_complaint || "ویزیت"}
                            {v.ticket_id != null && hiddenAll.has(itemRef.visit(v.ticket_id)) && <HiddenMark />}
                          </span>
                          <span className="hrp-row__meta">{[entry.doctorName ? `دکتر ${entry.doctorName}` : null, formatRecordDate(entry.date)].filter(Boolean).join(" · ")}</span>
                          <span className="hrp-badges">
                            <Badge source={v.source} />
                            {v.booking && <span className="hrp-badge hrp-badge--booking">{bookingTitle(v.booking)}</span>}
                            {entry.editedByDoctor && <span className="hrp-badge hrp-badge--edited">اصلاح‌شده توسط پزشک</span>}
                          </span>
                        </span>
                        <svg
                          className={`hrp-caret${open ? " is-open" : ""}`}
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          aria-hidden
                        >
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>
                      {v.ticket_id != null && (
                        <ItemMenuButton
                          onClick={() =>
                            setMenuFor({
                              ref: itemRef.visit(v.ticket_id),
                              title: entry.summary.chief_complaint || "خلاصه‌ی ویزیت",
                            })
                          }
                        />
                      )}
                      {open && (
                        <div className="hrp-row__detail">
                          {v.booking?.prescription_pdf && <PdfLink href={v.booking.prescription_pdf} />}
                          <VisitSummary entry={entry} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </Group>
            )}
          </>
        )}

        {record && section === "files" && (
          <>
            <div className="hrp-chips hrp-chips--filter">
              {["all", ...HEALTH_RECORD_KINDS, "other"].map((k) => (
                <button key={k} type="button" className={`hrp-chip${fileKind === k ? " is-on" : ""}`} onClick={() => setFileKind(k)}>
                  {k === "all" ? "همه" : k === "other" ? "سایر" : FOLDER_LABEL[k]}
                </button>
              ))}
            </div>
            {shownFiles.length === 0 ? (
              <Empty text="تصویری نیست." />
            ) : (
              <Group>
                {shownFiles.map((f) => (
                  <li key={f.id} className="hrp-row">
                    <button type="button" className="hrp-row__hit" onClick={() => gallery.open(doneFiles, doneFiles.indexOf(f))} disabled={f.status !== "done"}>
                      <span className="hrp-avatar hrp-avatar--thumb">{f.status === "done" ? <RecordThumb item={f} /> : <EntryIcon kind="photo" />}</span>
                      <span className="hrp-row__main">
                        <span className="hrp-row__title">
                          {f.status === "done" ? KIND_LABEL[f.kind] || "تصویر" : "در حال دسته‌بندی…"}
                          {hiddenAll.has(itemRef.file(f.id)) && <HiddenMark />}
                        </span>
                        <span className="hrp-row__meta">{formatRecordDate(f.recordDate)}</span>
                        <span className="hrp-badges">
                          <Badge source={f.source} />
                        </span>
                      </span>
                    </button>
                    <ItemMenuButton
                      onClick={() =>
                        setMenuFor({
                          ref: itemRef.file(f.id),
                          title: KIND_LABEL[f.kind] || "تصویر",
                          shareable: f.status === "done",
                          onMove: f.status === "done" ? () => setMoveFor(f) : null,
                          onDelete: () => confirmRemove("حذف تصویر", () => removeFile(f.id)),
                        })
                      }
                    />
                  </li>
                ))}
              </Group>
            )}
          </>
        )}

        {record && section === "medications" && (
          <>
            {meds.length + record.medications.prescribed.length + (record.prescriptions || []).length === 0 && <Empty text="دارویی ثبت نشده است." />}
            {(record.prescriptions || []).length > 0 && (
              <Group title="نسخه‌های الکترونیک">
                {record.prescriptions.map((p) => (
                  <Row
                    key={`erx${p.id}`}
                    icon="medication"
                    title={rxTitle(p)}
                    meta={[formatRecordDate(p.date), p.insurer === "tamin" ? "تأمین اجتماعی" : p.insurer === "salamat" ? "سلامت" : null].filter(Boolean).join(" · ")}
                    source={p.source}
                    badges={p.draft ? <span className="hrp-badge hrp-badge--draft">پیش‌نویس</span> : null}
                    extra={
                      <span className="hrp-rx-items">
                        {(p.items || []).map((i, k) => (
                          <span key={k} className="hrp-row__meta">
                            {rxItemLine(i)}
                          </span>
                        ))}
                        <PdfLink href={p.pdf_url} />
                      </span>
                    }
                    {...(p.draft ? {} : item(itemRef.entry(p.id), rxTitle(p)))}
                  />
                ))}
              </Group>
            )}
            {activeMeds.length > 0 && <Group title="در حال مصرف">{activeMeds.map(medRow)}</Group>}
            {pastMeds.length > 0 && <Group title="مصرف‌شده">{pastMeds.map(medRow)}</Group>}
            {record.medications.prescribed.length > 0 && (
              <Group title="از نسخه‌ی پزشک">
                {record.medications.prescribed.map((p, i) => {
                  const t = p.ticket_id ?? p.source?.ticket_id;
                  return (
                    <Row
                      key={`p${i}`}
                      icon="medication"
                      title={p.drug}
                      meta={formatRecordDate(p.date)}
                      source={p.source}
                      {...(t != null ? item(itemRef.rx(t), `نسخه‌ی ${p.source?.doctor_name ? `دکتر ${p.source.doctor_name}` : "پزشک"}`) : {})}
                    />
                  );
                })}
              </Group>
            )}
          </>
        )}

        {record && section === "measurements" && (
          <>
            {record.measurements.length === 0 ? (
              <Empty text="هنوز شاخصی ثبت نشده. فشار، قند یا وزن را ثبت کنید تا روندش را ببینید." />
            ) : (
              <>
                <div className="hrp-panel">
                  <MeasurementTrend entries={record.measurements} />
                </div>
                <Group title="هر شاخص">
                  {MEASURE_TYPE_ORDER.filter((t) => record.measurements.some((m) => m.data?.type === t)).map((t) => {
                    const last = [...record.measurements].filter((m) => m.data?.type === t).sort((a, b) => new Date(b.record_date) - new Date(a.record_date))[0];
                    return (
                      <Row
                        key={`t-${t}`}
                        icon="measurement"
                        title={MEASUREMENT[t]?.label || "شاخص"}
                        meta={`آخرین: ${measurementText(last.data)} · ${formatRecordDate(last.record_date)}`}
                        {...item(itemRef.mtype(t), MEASUREMENT[t]?.label || "شاخص")}
                      />
                    );
                  })}
                </Group>
                <Group title="همه‌ی شاخص‌ها">
                  {[...record.measurements]
                    .sort((a, b) => new Date(b.record_date) - new Date(a.record_date))
                    .map((m) => (
                      <Row
                        key={m.id}
                        icon="measurement"
                        title={`${MEASUREMENT[m.data.type]?.label || "شاخص"}: ${measurementText(m.data)}`}
                        meta={formatRecordDate(m.record_date)}
                        source={m.source}
                        {...item(itemRef.entry(m.id), `${MEASUREMENT[m.data.type]?.label || "شاخص"}: ${measurementText(m.data)}`, own(m))}
                      />
                    ))}
                </Group>
              </>
            )}
          </>
        )}

        {record && section === "conditions" && (
          <>
            {record.conditions.mine.length + record.conditions.from_chats.length === 0 ? (
              <Group title="بیماری‌ها">
                <li className="hrp-row hrp-row--empty">بیماری‌ای ثبت نشده است.</li>
              </Group>
            ) : (
              <Group title="بیماری‌ها">
                {record.conditions.mine.map((c) => (
                  <Row
                    key={`c${c.id}`}
                    icon="condition"
                    title={c.data.name}
                    meta={c.data.status === "resolved" ? "خوب شده" : c.data.note || null}
                    source={c.source}
                    {...item(itemRef.entry(c.id), c.data.name, own(c))}
                  />
                ))}
                {record.conditions.from_chats.map((c, i) => (
                  <Row key={`cc${i}`} icon="condition" title={c.name} meta={formatRecordDate(c.date)} source={c.source} {...item(itemRef.cond(c.name), c.name)} />
                ))}
              </Group>
            )}
            <Group title="حساسیت‌ها">
              {record.allergies.mine.length + record.allergies.from_chats.length === 0 && <li className="hrp-row hrp-row--empty">حساسیتی ثبت نشده است.</li>}
              {record.allergies.mine.map((a) => (
                <Row
                  key={`a${a.id}`}
                  icon="condition"
                  title={a.data.name}
                  meta={a.data.note}
                  source={a.source}
                  {...item(itemRef.entry(a.id), `حساسیت به ${a.data.name}`, own(a))}
                />
              ))}
              {record.allergies.from_chats.map((a, i) => (
                <Row key={`ac${i}`} icon="condition" title={a.name} meta={formatRecordDate(a.date)} source={a.source} {...item(itemRef.cond(a.name), `حساسیت به ${a.name}`)} />
              ))}
            </Group>
          </>
        )}

        {record && section === "vaccines" && (
          <>
            {record.vaccines.length === 0 ? (
              <Empty text="واکسنی ثبت نشده است." />
            ) : (
              <Group>
                {record.vaccines.map((v) => (
                  <Row
                    key={v.id}
                    icon="vaccine"
                    title={v.data.name}
                    meta={[v.data.dose ? fa(v.data.dose) : null, formatRecordDate(v.record_date)].filter(Boolean).join(" · ")}
                    source={v.source}
                    {...item(itemRef.entry(v.id), `واکسن ${v.data.name}`, own(v))}
                  />
                ))}
              </Group>
            )}
          </>
        )}

        {record && section === "notes" && (
          <>
            {record.notes.length === 0 ? (
              <Empty text="یادداشتی نیست." />
            ) : (
              <Group>
                {record.notes.map((n) => (
                  <Row
                    key={n.id}
                    icon="note"
                    title={formatRecordDate(n.record_date)}
                    extra={<span className="hrp-note">{n.data.text}</span>}
                    source={n.source}
                    {...item(itemRef.entry(n.id), "یادداشت", own(n))}
                  />
                ))}
              </Group>
            )}
          </>
        )}
      </main>

      {record && (
        <button type="button" className="hrp-fab" onClick={() => setAdding(true)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
          <span>افزودن</span>
        </button>
      )}

      <HealthRecordAddSheet
        open={adding}
        subject={subject}
        onClose={() => setAdding(false)}
        onAdded={(kind) => {
          setAdding(false);
          reload();
          const target = {
            photo: "files",
            medication: "medications",
            measurement: "measurements",
            condition: "conditions",
            allergy: "conditions",
            vaccine: "vaccines",
            note: "notes",
          }[kind];
          if (target) setSection(target);
        }}
      />
      <HealthRecordScopeSheet
        open={scopeFor != null}
        doctorName={scopeFor?.grantee_name}
        scope={scopeFor ? normalizeScope(scopeFor.scope) : null}
        items={scopeItemsOf(record)}
        confirmLabel="ذخیره"
        busy={scopeBusy}
        onConfirm={saveScope}
        onClose={() => setScopeFor(null)}
      />
      <ItemActionsSheet
        open={menuFor != null}
        item={menuFor}
        shares={menuFor ? shares.filter((sh) => sh.item_ref === menuFor.ref) : []}
        onClose={() => setMenuFor(null)}
        onSend={
          menuFor?.shareable === false
            ? null
            : () => {
                setSendFor(menuFor);
                setMenuFor(null);
              }
        }
        onHide={() => {
          setHideFor(menuFor);
          setMenuFor(null);
        }}
        onRevokeShare={stopShare}
        onMove={
          menuFor?.onMove
            ? () => {
                menuFor.onMove();
                setMenuFor(null);
              }
            : null
        }
        onDelete={
          menuFor?.onDelete
            ? () => {
                menuFor.onDelete();
                setMenuFor(null);
              }
            : null
        }
      />
      <MoveToFolderSheet
        open={moveFor != null}
        item={moveFor}
        onClose={() => setMoveFor(null)}
        onPick={async (kind) => {
          try {
            await moveHealthRecordItem(moveFor.id, kind);
            setMoveFor(null);
            reload();
          } catch (err) {
            showErrorToast(toUserMessage(err?.message, "انجام نشد."));
          }
        }}
      />
      <SendToDoctorSheet
        open={sendFor != null}
        item={sendFor}
        onClose={() => setSendFor(null)}
        onSent={() => {
          setSendFor(null);
          reloadShares();
        }}
      />
      <HideFromDoctorsSheet
        open={hideFor != null}
        item={hideFor}
        grants={activeGrants}
        current={
          hideFor
            ? {
                all: hiddenAll.has(hideFor.ref),
                grantIds: visibility.by_grant.filter((g) => (g.item_refs || []).includes(hideFor.ref)).map((g) => g.grant_id),
              }
            : null
        }
        onClose={() => setHideFor(null)}
        onSaved={() => {
          setHideFor(null);
          reloadVisibility();
          fetchGrants()
            .then((g) => setGrants(Array.isArray(g) ? g : []))
            .catch(() => {});
        }}
      />
      {gallery.node}
    </div>
  );
}
