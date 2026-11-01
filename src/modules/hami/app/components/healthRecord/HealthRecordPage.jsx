/**
 * پرونده‌ی سلامت من — صفحه‌ی مستقل (/health-record). هم تنها باز می‌شود و هم داخل پنل پذیرش۲۴
 * (www.paziresh24.com/_/health-record) در iframe. آدرس را scripts/iframe-parent-url.js به والد خبر می‌دهد.
 * بدون قابلیت روشن (پرچم + فهرست آزمایشی در سرور) فقط پیام «در دسترس نیست» نشان می‌دهد.
 * ظاهر: همان طرح صاف حامی (فهرست گفت‌وگوها) — ردیف‌های سفید با خط نازک، فیلترهای گرد.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { toPersianDigits } from "../../utils/persianDate";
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
import AppSheetModal from "../AppSheetModal";
import Button from "@/common/components/atom/button";
import { cn, HR, notifyError, notifySuccess } from "./hrUi";
import { toUserMessage } from "../../utils/userMessage";
import { usePageBack } from "../../utils/modals";
import { LoadFailed, RowsSkeleton } from "@/modules/doctorHome/components/profileSettings/chatSettingsUi";
import BackIcon from "@/common/components/icons/back";
import ChevronIcon from "@/common/components/icons/chevron";
import PlusIcon from "@/common/components/icons/plus";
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
const isPdf = (f) => f?.mimetype === "application/pdf" || /\.pdf(\?|$)/i.test(f?.url || "");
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
  return <span className={cn(HR.badge, HR.badgeKind[source.type])}>{text}</span>;
}

function Row({ icon, title, meta, extra, source, badges, onClick, trailing, onMenu, hiddenMark }) {
  const body = (
    <>
      {icon && <span className={cn(HR.avatar, HR.avatarKind[icon])}>{<EntryIcon kind={icon} />}</span>}
      <span className={HR.rowMain}>
        <span className={HR.rowTitle}>
          {title}
          {hiddenMark && <HiddenMark />}
        </span>
        {meta && <span className={HR.rowMeta}>{meta}</span>}
        {extra}
        {(source || badges) && (
          <span className={HR.badges}>
            {badges}
            <Badge source={source} />
          </span>
        )}
      </span>
    </>
  );
  return (
    <li className={HR.row}>
      {onClick ? (
        <button type="button" data-hit className={HR.rowHit} onClick={onClick}>
          {body}
        </button>
      ) : (
        <div className={HR.rowHit}>{body}</div>
      )}
      {trailing}
      {onMenu && <ItemMenuButton onClick={onMenu} />}
    </li>
  );
}

function Group({ title, children, action }) {
  return (
    <section className={HR.block}>
      {(title || action) && (
        <div className={HR.blockHead}>
          {title && <h2 className={HR.blockTitle}>{title}</h2>}
          {action}
        </div>
      )}
      <ul className={HR.group}>{children}</ul>
    </section>
  );
}

function Empty({ text }) {
  return <div className={HR.empty}>{text}</div>;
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
          sub: "از گفت‌وگو با پزشک",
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
    <a className={cn(HR.textBtn, HR.pdf)} href={href} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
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
  const goBack = usePageBack();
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
  const [confirm, setConfirm] = useState(null);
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
    setFailed(false);
    try {
      setRecord(await fetchSubjectRecord(id));
    } catch {
      setFailed(true);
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
    document.querySelector("[data-hrp-tabs] [aria-pressed='true']")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [section]);

  // پرونده‌ی بازشده روی صفحه می‌ماند؛ تازه نشدنش فقط یک خبر کوتاه است
  const reload = () =>
    fetchSubjectRecord(subjectId)
      .then(setRecord)
      .catch((err) => notifyError(toUserMessage(err?.message, "پرونده تازه نشد.")));
  const retryLoad = () => {
    setFailed(false);
    if (home) loadSubject(subjectId);
    else loadHome();
  };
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
      <div className={HR.page} dir="rtl">
        <Empty text="پرونده‌ی سلامت هنوز برای شما باز نشده است." />
      </div>
    );
  }

  const subject = home?.subjects?.find((s) => s.id === subjectId) || null;
  const files = (record?.files || []).map(normalizeFile);
  const shownFiles = fileKind === "all" ? files : files.filter((f) => f.kind === fileKind);
  const doneFiles = shownFiles.filter((x) => x.status === "done");

  const openConfirmModal = ({ title, children, labels, onConfirm }) =>
    setConfirm({ title, body: children, confirmLabel: labels?.confirm || "تأیید", cancelLabel: labels?.cancel || "انصراف", onConfirm });

  const confirmRemove = (title, fn) =>
    openConfirmModal({
      title,
      children: "از پرونده برداشته می‌شود.",
      labels: { confirm: "حذف", cancel: "انصراف" },
      onConfirm: async () => {
        try {
          await fn();
          reload();
        } catch (err) {
          notifyError(toUserMessage(err?.message, "انجام نشد."));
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
      onConfirm: async () => {
        try {
          await revokeItemShare(sh.id);
          setShares((list) => list.filter((x) => x.id !== sh.id));
          setMenuFor(null);
        } catch (err) {
          notifyError(toUserMessage(err?.message, "انجام نشد."));
        }
      },
    });

  const revoke = (g) =>
    openConfirmModal({
      title: "پس گرفتن اجازه",
      children: `${g.grantee_name ? `دکتر ${g.grantee_name}` : "این پزشک"} دیگر پرونده را نمی‌بیند.`,
      labels: { confirm: "پس گرفتن", cancel: "انصراف" },
      onConfirm: async () => {
        try {
          await revokeGrant(g.id);
          setGrants((list) => list.map((x) => (x.id === g.id ? { ...x, status: "revoked" } : x)));
        } catch (err) {
          notifyError(toUserMessage(err?.message, "انجام نشد."));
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
      notifySuccess("ذخیره شد.");
    } catch (err) {
      notifyError(toUserMessage(err?.message, "انجام نشد."));
    } finally {
      setScopeBusy(false);
    }
  };

  const confirmClaim = (c) =>
    openConfirmModal({
      title: "انتقال پرونده",
      children: `پرونده‌ی ${c.subject_name || "این عضو خانواده"} به حساب ${c.claimant_name || "او"} می‌رود و دیگر در حساب شما دیده نمی‌شود.`,
      labels: { confirm: "تأیید انتقال", cancel: "انصراف" },
      onConfirm: () => answerClaim(c, "approve"),
    });

  const answerClaim = async (c, decision) => {
    try {
      await decideClaim(c.id, decision);
      notifySuccess(decision === "approve" ? "پرونده به حساب خودش رفت." : "درخواست رد شد.");
      loadHome();
    } catch (err) {
      notifyError(toUserMessage(err?.message, "انجام نشد."));
    }
  };

  const askClaim = async (offer) => {
    try {
      await requestClaim(offer.subject_id);
      setClaimOffers((list) => list.filter((x) => x.subject_id !== offer.subject_id));
      notifySuccess("درخواست برای صاحب حساب فرستاده شد.");
    } catch (err) {
      notifyError(toUserMessage(err?.message, "انجام نشد."));
    }
  };

  /** PDF در برگه‌ی خودش باز می‌شود، چون گالری فقط عکس نشان می‌دهد. */
  const openFile = (f) => {
    if (isPdf(f)) {
      window.open(f.url, "_blank", "noopener");
      return;
    }
    const images = doneFiles.filter((x) => !isPdf(x));
    gallery.open(images, images.indexOf(f));
  };

  const openRx = (m) => {
    const url = absoluteApiUrl(m.data.file_url);
    if (!url) return;
    const mimetype = files.find((f) => f.id === m.data.file_id)?.mimetype;
    if (isPdf({ url, mimetype })) window.open(url, "_blank", "noopener");
    else gallery.open([{ id: `rx${m.id}`, url }], 0);
  };

  const medRow = (m) => {
    return (
      <Row
        key={`m${m.id}`}
        icon="medication"
        title={m.data.name}
        meta={[m.data.dose, m.data.frequency].filter(Boolean).map(fa).join(" · ") || null}
        extra={<span className={HR.rowMeta}>{medicationPeriod(m.data)}</span>}
        source={m.source}
        {...item(itemRef.entry(m.id), m.data.name, own(m))}
        trailing={
          m.data.file_url ? (
            <button type="button" className={HR.thumbBtn} onClick={() => openRx(m)} aria-label="دیدن تصویر نسخه">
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
    <div className={HR.page} dir="rtl">
      <header className={HR.top}>
        <div className={HR.inner}>
          <div className={HR.head}>
            {!embedded && (
              <button type="button" className={HR.iconBtn} onClick={goBack} aria-label="بازگشت">
                <BackIcon className="h-6 w-6" aria-hidden />
              </button>
            )}
            <h1 className={HR.title}>پرونده‌ی سلامت</h1>
          </div>

          {home?.subjects?.length > 1 && (
            <div className={cn(HR.chipsBase, HR.chipsTop)} role="tablist" aria-label="برای چه کسی">
              {home.subjects.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={s.id === subjectId}
                  className={cn(HR.chip, HR.chipPerson, s.id === subjectId && HR.chipOn)}
                  onClick={() => {
                    if (s.id === subjectId) return;
                    setRecord(null);
                    setSubjectId(s.id);
                    setSection("overview");
                  }}
                >
                  <span className={HR.miniAvatar} style={{ background: getAvatarColorForUser(s.id) }} aria-hidden>
                    {getAvatarInitials(s.name)}
                  </span>
                  {s.name}
                </button>
              ))}
            </div>
          )}

          <nav className={cn(HR.chipsBase, HR.chipsTop)} data-hrp-tabs aria-label="بخش‌ها">
            {SECTIONS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={section === key} className={cn(HR.chip, section === key && HR.chipOn)} onClick={() => setSection(key)}>
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className={HR.body}>
        {failed && !record && <LoadFailed onRetry={retryLoad} />}
        {!failed && home && !home.subjects?.length && <Empty text="هنوز پرونده‌ای برای شما ساخته نشده است." />}
        {!record && !failed && !(home && !home.subjects?.length) && <RowsSkeleton rows={4} />}

        {record && section === "overview" && (
          <>
            {(home?.claims_to_decide || []).map((c) => (
              <div key={c.id} className={HR.notice}>
                <div className={HR.rowTitle}>
                  {c.claimant_name || "یکی از اعضای خانواده"} می‌خواهد پرونده‌ی {c.subject_name || "خودش"} را به حساب خودش ببرد.
                </div>
                <div className={HR.rowMeta}>بعد از تأیید، این پرونده دیگر در حساب شما دیده نمی‌شود.</div>
                <div className={HR.actions}>
                  <Button size="sm" className="!text-sm" onClick={() => confirmClaim(c)}>
                    تأیید
                  </Button>
                  <Button size="sm" variant="text" className="!text-sm" onClick={() => answerClaim(c, "reject")}>
                    رد
                  </Button>
                </div>
              </div>
            ))}
            {claimOffers.map((o) => (
              <div key={o.subject_id} className={HR.notice}>
                <div className={HR.rowTitle}>پرونده‌ای به نام شما در حساب یکی از اعضای خانواده هست.</div>
                <div className={HR.actions}>
                  <Button size="sm" className="!text-sm" onClick={() => askClaim(o)}>
                    درخواست انتقال به حساب خودم
                  </Button>
                </div>
              </div>
            ))}

            <div className={HR.stats}>
              {[
                ["ویزیت", ov.visits, "visits"],
                ["تصویر", ov.files, "files"],
                ["داروی در حال مصرف", ov.active_medications, "medications"],
                ["بیماری و حساسیت", ov.conditions + ov.allergies, "conditions"],
              ].map(([label, n, target]) => (
                <button key={label} type="button" className={HR.stat} onClick={() => setSection(target)}>
                  <span className={HR.statN}>{fa(n)}</span>
                  <span className={HR.statLabel}>{label}</span>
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
              <section className={HR.block}>
                <div className={HR.blockHead}>
                  <h2 className={HR.blockTitle}>شاخص‌ها</h2>
                </div>
                <div className={HR.panel}>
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
                  <li key={g.id} className={HR.row}>
                    <div className={HR.rowHit}>
                      <span className={cn(HR.avatar, HR.avatarKind.person)} style={{ background: getAvatarColorForUser(g.id) }}>
                        {getAvatarInitials(g.grantee_name || "پ")}
                      </span>
                      <span className={HR.rowMain}>
                        <span className={HR.rowTitle}>{g.grantee_name ? `دکتر ${g.grantee_name}` : "پزشک"}</span>
                      </span>
                    </div>
                    <button type="button" className={cn(HR.textBtn, HR.textBtnFaint)} onClick={() => setScopeFor(g)}>
                      تنظیم دقیق‌تر
                    </button>
                    <button type="button" className={cn(HR.textBtn, HR.textBtnDanger)} onClick={() => revoke(g)}>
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
            {record.visits.length === 0 && <Empty text="هنوز ویزیتی نیست. نوبت‌های پذیرش۲۴ و خلاصه‌ی گفت‌وگو با پزشک این‌جا می‌آیند." />}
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
                    <li key={v.id} className={cn(HR.row, HR.rowStack)}>
                      <button type="button" data-hit className={HR.rowHit} onClick={() => setOpenVisit(open ? null : v.id)} aria-expanded={open}>
                        <span className={HR.avatar}>
                          <EntryIcon kind="visit" />
                        </span>
                        <span className={HR.rowMain}>
                          <span className={HR.rowTitle}>
                            {entry.summary.chief_complaint || "ویزیت"}
                            {v.ticket_id != null && hiddenAll.has(itemRef.visit(v.ticket_id)) && <HiddenMark />}
                          </span>
                          <span className={HR.rowMeta}>{[entry.doctorName ? `دکتر ${entry.doctorName}` : null, formatRecordDate(entry.date)].filter(Boolean).join(" · ")}</span>
                          <span className={HR.badges}>
                            <Badge source={v.source} />
                            {v.booking && <span className={cn(HR.badge, HR.badgeKind.booking)}>{bookingTitle(v.booking)}</span>}
                            {entry.editedByDoctor && <span className={cn(HR.badge, HR.badgeKind.edited)}>اصلاح‌شده توسط پزشک</span>}
                          </span>
                        </span>
                        <ChevronIcon dir={open ? "top" : "bottom"} className={cn(HR.caret, "h-3 w-3")} aria-hidden />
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
                        <div className={HR.rowDetail}>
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
            <div className={cn(HR.chipsBase, HR.chipsFilter)}>
              {["all", ...HEALTH_RECORD_KINDS, "other"].map((k) => (
                <button key={k} type="button" className={cn(HR.chip, fileKind === k && HR.chipOn)} onClick={() => setFileKind(k)}>
                  {k === "all" ? "همه" : k === "other" ? "سایر" : FOLDER_LABEL[k]}
                </button>
              ))}
            </div>
            {shownFiles.length === 0 ? (
              <Empty text="تصویری نیست." />
            ) : (
              <Group>
                {shownFiles.map((f) => (
                  <li key={f.id} className={HR.row}>
                    <button type="button" data-hit className={HR.rowHit} onClick={() => openFile(f)} disabled={f.status !== "done"}>
                      <span className={cn(HR.avatar, HR.avatarThumb)}>{f.status === "done" ? <RecordThumb item={f} /> : <EntryIcon kind="photo" />}</span>
                      <span className={HR.rowMain}>
                        <span className={HR.rowTitle}>
                          {f.status === "done" ? KIND_LABEL[f.kind] || "تصویر" : "در حال دسته‌بندی…"}
                          {hiddenAll.has(itemRef.file(f.id)) && <HiddenMark />}
                        </span>
                        <span className={HR.rowMeta}>{formatRecordDate(f.recordDate)}</span>
                        <span className={HR.badges}>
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
                    badges={p.draft ? <span className={cn(HR.badge, HR.badgeKind.draft)}>پیش‌نویس</span> : null}
                    extra={
                      <span className={HR.rxItems}>
                        {(p.items || []).map((i, k) => (
                          <span key={k} className={HR.rowMeta}>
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
                <div className={HR.panel}>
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
                <li className={cn(HR.row, HR.rowEmpty)}>بیماری‌ای ثبت نشده است.</li>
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
              {record.allergies.mine.length + record.allergies.from_chats.length === 0 && <li className={cn(HR.row, HR.rowEmpty)}>حساسیتی ثبت نشده است.</li>}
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
                    extra={<span className={HR.note}>{n.data.text}</span>}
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
        <button type="button" className={HR.fab} onClick={() => setAdding(true)}>
          <PlusIcon className="h-5 w-5" aria-hidden />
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
            notifyError(toUserMessage(err?.message, "انجام نشد."));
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
      <AppSheetModal
        open={confirm != null}
        onClose={() => setConfirm(null)}
        className={HR.sheet}
        header={
          <div className={HR.sheetHead}>
            <div className={HR.sheetTitle}>{confirm?.title}</div>
          </div>
        }
        footer={
          <div className={cn(HR.sheetFoot, "flex gap-2")}>
            <Button
              theme="error"
              className="flex-1"
              onClick={() => {
                const run = confirm?.onConfirm;
                setConfirm(null);
                run?.();
              }}
            >
              {confirm?.confirmLabel}
            </Button>
            <Button variant="secondary" className="flex-1" onClick={() => setConfirm(null)}>
              {confirm?.cancelLabel}
            </Button>
          </div>
        }
      >
        <p className="m-0 px-4 py-4 text-sm leading-[1.9] text-slate-700">{confirm?.body}</p>
      </AppSheetModal>
      {gallery.node}
    </div>
  );
}
