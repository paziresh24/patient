/**
 * چیپ «پرونده» در ابزارهای گفتگوی پزشک، و پنجره‌ی دیدن پرونده.
 * بدون قابلیت روشن یا با هر خطای سرور، هیچ چیزی نمی‌سازد.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toPersianDigits } from "../../utils/persianDate";
import {
  HEALTH_RECORD_KINDS,
  fetchDoctorHealthRecord,
  requestHealthRecordAccess,
} from "../../api/healthRecord";
import { useHealthRecord } from "./useHealthRecord";
import { FolderIcon, RecordThumb } from "./HealthRecordBits";
import { formatRecordDate, formatShortDate, isMedicationActive } from "./formatRecordDate";
import { toJalali, JALALI_MONTHS } from "../../utils/jalali";
import MeasurementTrend from "./MeasurementTrend";
import { useHealthRecordGallery } from "./HealthRecordGallery";
import { showErrorToast, showSuccessToast } from "../../utils/notifications";
import { editVisitSummary, MEASUREMENT, restoreVisitSummary } from "../../api/healthRecordStandalone";
import "./healthRecord.css";
import "./healthRecordPage.css";
import "./doctorHealthRecord.css";
import { toUserMessage } from "../../utils/userMessage";

const NL = String.fromCharCode(10);
const lines = (v) => (Array.isArray(v) ? v.join(NL) : "");
const toList = (t) =>
  String(t || "")
    .split(NL)
    .map((x) => x.trim())
    .filter(Boolean);

/** پزشکِ همین گفتگو خلاصه‌ی ویزیت خودش را اصلاح می‌کند. متن اصلی در سرور می‌ماند. */
function DoctorSummaryEditor({ ticketId, entry, onSaved }) {
  const s = entry.summary || {};
  const plan = s.plan || {};
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    chief_complaint: s.chief_complaint || "",
    doctor_assessment: s.doctor_assessment || "",
    meds: lines(plan.meds_prescribed),
    advice: lines(plan.advice),
  });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const run = async (fn, done) => {
    if (busy) return;
    setBusy(true);
    try {
      const out = await fn();
      showSuccessToast(done);
      setOpen(false);
      onSaved?.(out);
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "انجام نشد."));
    } finally {
      setBusy(false);
    }
  };
  if (!open) {
    return (
      <div className="hrd-edit-links">
        <button type="button" className="hrd-link" onClick={() => setOpen(true)}>
          اصلاح خلاصه
        </button>
        {entry.editedByDoctor && (
          <button type="button" className="hrd-link hrd-link--quiet" disabled={busy} onClick={() => run(() => restoreVisitSummary(ticketId), "متن اصلی برگشت.")}>
            برگشت به متن اصلی
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="hrp-doc-edit">
      <label className="hrp-field">
        <span className="hrp-field__label">شکایت اصلی</span>
        <input className="hrp-input" value={form.chief_complaint} onChange={set("chief_complaint")} />
      </label>
      <label className="hrp-field">
        <span className="hrp-field__label">نظر پزشک</span>
        <textarea className="hrp-input hrp-textarea" rows={3} value={form.doctor_assessment} onChange={set("doctor_assessment")} />
      </label>
      <label className="hrp-field">
        <span className="hrp-field__label">داروها (هر خط یکی)</span>
        <textarea className="hrp-input hrp-textarea" rows={3} value={form.meds} onChange={set("meds")} />
      </label>
      <label className="hrp-field">
        <span className="hrp-field__label">توصیه‌ها (هر خط یکی)</span>
        <textarea className="hrp-input hrp-textarea" rows={3} value={form.advice} onChange={set("advice")} />
      </label>
      <div className="hrp-actions">
        <button
          type="button"
          className="hr-btn hr-btn--primary hr-btn--small"
          disabled={busy}
          onClick={() =>
            run(
              () =>
                editVisitSummary(ticketId, {
                  chief_complaint: form.chief_complaint,
                  doctor_assessment: form.doctor_assessment,
                  plan: { meds_prescribed: toList(form.meds), advice: toList(form.advice) },
                }),
              "خلاصه اصلاح شد."
            )
          }
        >
          ذخیره
        </button>
        <button type="button" className="hr-btn hr-btn--small" onClick={() => setOpen(false)}>
          انصراف
        </button>
      </div>
    </div>
  );
}

const LockIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

const Chevron = () => (
  <svg className="hrd-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <path d="m15 6-6 6 6 6" />
  </svg>
);

const RELATION = { child: "فرزند", parent: "پدر یا مادر", spouse: "همسر", other: "یکی از نزدیکان" };
const GENDER = { female: "زن", male: "مرد" };
const KIND_TITLE = { lab: "آزمایش", imaging: "تصویربرداری", prescription: "نسخه", body_photo: "عکس" };
const MEASURE_SHORT = { blood_pressure: "فشار", blood_sugar: "قند", weight: "وزن" };

const list = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x.trim() : x)).filter(Boolean) : []);
const byDate = (a, b) => new Date(b.record_date || 0) - new Date(a.record_date || 0);
const uniq = (arr) => arr.filter((x, i) => arr.indexOf(x) === i);
const fa = (v) => toPersianDigits(String(v ?? ""));
const doctor = (name) => (name ? `دکتر ${name}` : null);
const dot = (...parts) => parts.filter(Boolean).join(" · ");

/** «از ۱۲ مهر» برای امسال، «از مهر ۱۴۰۴» برای سال‌های قبل. */
function sinceText(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const { jy, jm } = toJalali(d);
  return jy === toJalali(new Date()).jy ? `از ${formatShortDate(value)}` : `از ${fa(`${JALALI_MONTHS[jm - 1]} ${jy}`)}`;
}

function medSource(source) {
  if (!source || source.type === "self") return "خود بیمار گفته";
  if (source.type === "doctor_rx") return source.doctor_name ? `نسخه‌ی دکتر ${source.doctor_name}` : "نسخه‌ی پزشک";
  return "از گفتگو";
}

/** متن جست‌وجو: حروف عربی و ارقام فارسی یکی می‌شوند، نیم‌فاصله و فاصله نادیده. */
function norm(t) {
  return String(t || "")
    .toLowerCase()
    .replace(/[ي]/g, "ی")
    .replace(/[ك]/g, "ک")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[‌\s]+/g, "");
}

/** همه‌ی متن‌های یک خلاصه، برای جست‌وجو. */
function deepText(v) {
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (Array.isArray(v)) return v.map(deepText).join(" ");
  if (typeof v === "object") return Object.values(v).map(deepText).join(" ");
  return "";
}

const visitTitle = (s) => {
  const cc = String(s.summary?.chief_complaint || "").trim();
  if (!cc) return "ویزیت";
  return cc.length > 42 ? `${cc.slice(0, 40)}…` : cc;
};

/** همه‌ی داده‌ی پنل، یک بار. */
function useRecord(view) {
  return useMemo(() => {
    const entries = [...(view.patientEntries || [])].sort(byDate);
    const visits = view.summaries.filter((s) => s.summary?.is_clinical !== false && !s.isTherapy);
    const sessions = view.sessions || [];
    const fromVisits = (pick) => visits.flatMap((s) => list(pick(s.summary || {})));
    const named = (kind) => entries.filter((e) => e.kind === kind && !e.member).map((e) => e.data?.name);
    const allergies = uniq(list([...named("allergy"), ...fromVisits((s) => s.relevant_history?.allergies)]));
    const conditions = uniq(list([...named("condition"), ...fromVisits((s) => s.relevant_history?.conditions)]));
    const meds = entries.filter((e) => e.kind === "medication");
    const activeMeds = meds.filter((m) => isMedicationActive(m.data));
    const pastMeds = meds.filter((m) => !isMedicationActive(m.data));
    const measurements = Object.keys(MEASUREMENT)
      .map((type) => {
        const all = entries.filter((e) => e.kind === "measurement" && e.data?.type === type);
        if (!all.length) return null;
        const series = all.map((e) => Number(type === "blood_pressure" ? e.data.systolic : e.data.value)).filter(Number.isFinite);
        return { type, all, last: all[0], series: series.slice(0, 8) };
      })
      .filter(Boolean);
    const kinds = HEALTH_RECORD_KINDS.filter((k) => view.folders[k]?.length);
    const fileCount = kinds.reduce((n, k) => n + view.folders[k].length, 0);
    const fromSessions = (pick) => uniq(sessions.flatMap((s) => list(pick(s.summary || {}))));
    // هدف‌ها و تکلیف‌ها: تازه‌ترین جلسه اول، بدون تکرار.
    const goals = fromSessions((s) => s.goals);
    const homework = sessions.length ? list(sessions[0].summary?.homework) : [];
    const pastHomework = fromSessions((s) => s.homework).filter((h) => !homework.includes(h));
    const prescribed = (view.prescriptions || []).filter((p) => !meds.some((m) => m.data?.name && String(p.drug).includes(m.data.name)));
    // نوبت‌های پذیرش۲۴: نوبتِ آنلاینی که به همین گفتگوها وصل است جدا نشان داده نمی‌شود.
    const chatTickets = new Set(visits.map((v) => Number(v.ticketId)));
    const bookings = entries.filter((e) => e.kind === "visit" && !(e.data?.ticket_id != null && chatTickets.has(Number(e.data.ticket_id))));
    const eRx = entries.filter((e) => e.kind === "prescription" && !e.data?.draft);
    return { entries, visits, bookings, eRx, sessions, goals, homework, pastHomework, prescribed, allergies, conditions, activeMeds, pastMeds, measurements, kinds, fileCount };
  }, [view]);
}

const measureValue = (type, d) => fa(type === "blood_pressure" ? `${d.systolic}/${d.diastolic}` : `${d.value}`);

/** نمودار خیلی کوچک. ورودی از تازه به قدیمی است. */
function Sparkline({ values }) {
  if (values.length < 2) return null;
  const W = 48;
  const H = 16;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pts = values
    .map((v, i) => `${(W - (i * W) / (values.length - 1)).toFixed(1)},${(H - 2 - ((v - min) * (H - 4)) / (max - min || 1)).toFixed(1)}`)
    .reverse();
  return (
    <svg className="hrd-spark" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
      <polyline points={pts.join(" ")} />
    </svg>
  );
}

function Row({ title, sub, onClick, aside }) {
  const inner = (
    <>
      <span className="hrd-row__main">
        <span className="hrd-row__title">{title}</span>
        {sub && <span className="hrd-row__sub">{sub}</span>}
      </span>
      {aside}
      {onClick && <Chevron />}
    </>
  );
  return (
    <li>
      {onClick ? (
        <button type="button" className="hrd-row" onClick={onClick}>
          {inner}
        </button>
      ) : (
        <div className="hrd-row">{inner}</div>
      )}
    </li>
  );
}

function Header({ patient, onClose, onBack, title, sub, sessionNumber = null }) {
  const p = patient || {};
  const facts = [
    p.age != null ? `${fa(p.age)} ساله` : null,
    GENDER[p.gender],
    RELATION[p.relation] || (p.relation && p.relation !== "self" ? p.relation_label : null),
    sessionNumber ? `جلسه‌ی ${fa(sessionNumber)}` : null,
  ];
  const name = onBack ? title : p.name || "پرونده‌ی سلامت";
  const line = onBack ? sub : dot(...facts);
  return (
    <header className="hrd-head">
      {onBack ? (
        <button type="button" className="hrd-icon-btn" onClick={onBack} aria-label="برگشت">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
      ) : (
        <span className="hrd-avatar" aria-hidden>
          {String(p.name || "؟").trim().charAt(0)}
        </span>
      )}
      <div className="hrd-head__main">
        <div className="hrd-head__name">{name}</div>
        {line && <div className="hrd-head__sub">{line}</div>}
      </div>
      {onClose && (
        <button type="button" className="hrd-icon-btn" onClick={onClose} aria-label="بستن">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      )}
    </header>
  );
}

function Lines({ items }) {
  return items.map((x, i) => <div key={i}>{fa(x)}</div>);
}

function Field({ label, tone, children }) {
  return (
    <div className={`hrd-field${tone ? ` hrd-field--${tone}` : ""}`}>
      <div className="hrd-field__label">{label}</div>
      <div className="hrd-field__body">{children}</div>
    </div>
  );
}

/** صفحه‌ی دوم: یک ویزیت. فقط ردیف‌هایی که چیزی دارند. */
function VisitView({ entry, ticketId, onChanged }) {
  const s = entry.summary || {};
  const symptoms = Array.isArray(s.symptoms) ? s.symptoms.filter(Boolean) : [];
  const present = symptoms.filter((x) => x.present).map((x) => (x.detail ? `${x.name} (${x.detail})` : x.name));
  const absent = symptoms.filter((x) => !x.present).map((x) => x.name);
  const complaint = [s.chief_complaint, ...present].filter(Boolean);
  const labs = (Array.isArray(s.lab_findings) ? s.lab_findings : []).filter((x) => x?.test);
  const plan = s.plan || {};
  const planLines = [
    ...list(plan.meds_prescribed),
    ...list(plan.tests).map((t) => `آزمایش ${t}`),
    ...list(plan.referrals).map((t) => `ارجاع به ${t}`),
    ...list(plan.advice),
    plan.follow_up ? `پیگیری: ${plan.follow_up}` : null,
  ].filter(Boolean);
  const redFlags = list(s.red_flags);
  const open = list(s.open_issues);
  const mine = ticketId != null && String(entry.ticketId) === String(ticketId);
  return (
    <div className="hrd-visit">
      {complaint.length > 0 && (
        <Field label="شکایت">
          <Lines items={uniq(complaint)} />
        </Field>
      )}
      {absent.length > 0 && <Field label="ندارد">{absent.join("، ")}</Field>}
      {labs.length > 0 && (
        <Field label="نتیجه‌ی آزمایش">
          <Lines items={labs.map((x) => [x.test, x.value, x.unit, x.flag ? `(${x.flag})` : null].filter(Boolean).join(" "))} />
        </Field>
      )}
      {s.doctor_assessment && <Field label="نظر پزشک">{fa(s.doctor_assessment)}</Field>}
      {planLines.length > 0 && (
        <Field label="برنامه">
          <Lines items={planLines} />
        </Field>
      )}
      {redFlags.length > 0 && (
        <Field label="اگر بدتر شد" tone="warn">
          <Lines items={redFlags} />
        </Field>
      )}
      {open.length > 0 && (
        <Field label="مسئله‌ی باز">
          <Lines items={open} />
        </Field>
      )}
      {entry.editedByDoctor && <div className="hrd-faint">اصلاح‌شده توسط پزشک</div>}
      {mine && <DoctorSummaryEditor ticketId={ticketId} entry={entry} onSaved={onChanged} />}
    </div>
  );
}

const bookingTitle = (d) => (d?.online ? "ویزیت آنلاین" : "نوبت حضوری");

function VisitsTab({ rec, onOpen }) {
  if (!rec.visits.length && !rec.bookings.length) return <div className="hrd-empty">ویزیتی ثبت نشده.</div>;
  const rows = [
    ...rec.visits.map((s) => ({ date: s.date, chat: s })),
    ...rec.bookings.map((b) => ({ date: b.record_date, booking: b })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));
  return (
    <ul className="hrd-list">
      {rows.map(({ chat: s, booking: b }) =>
        s ? (
          <Row key={s.id} title={visitTitle(s)} sub={dot(formatRecordDate(s.date), doctor(s.doctorName), s.memberLabel ? `درباره‌ی ${s.memberLabel}` : null)} onClick={() => onOpen(s)} />
        ) : (
          <Row
            key={`b${b.id}`}
            title={bookingTitle(b.data)}
            sub={dot(formatRecordDate(b.record_date), doctor(b.data?.doctor_name), b.data?.online ? null : b.data?.center_name, b.member ? `درباره‌ی ${b.member}` : null)}
          />
        )
      )}
    </ul>
  );
}

const rxItemLine = (i) => fa(dot([i.drug || "دارو", i.dose].filter(Boolean).join(" "), i.qty ? `${i.qty} عدد` : null, i.instructions));

function ERxList({ list }) {
  if (!list.length) return null;
  return (
    <>
      <div className="hrd-fold">نسخه‌های الکترونیک</div>
      <ul className="hrd-list">
        {list.map((p) => (
          <Row
            key={`rx${p.id}`}
            title={p.data?.doctor_name ? `نسخه‌ی الکترونیک دکتر ${p.data.doctor_name}` : "نسخه‌ی الکترونیک"}
            sub={
              <>
                {dot(formatRecordDate(p.record_date), p.member ? `درباره‌ی ${p.member}` : null)}
                <Lines items={(p.data?.items || []).map(rxItemLine)} />
              </>
            }
          />
        ))}
      </ul>
    </>
  );
}

const medTitle = (m) => fa(dot([m.data?.name, m.data?.dose].filter(Boolean).join(" "), m.data?.frequency));
const medSub = (m) => dot(sinceText(m.data?.start_date || m.record_date), medSource(m.source));

function MedsTab({ rec }) {
  const [showPast, setShowPast] = useState(false);
  if (!rec.activeMeds.length && !rec.pastMeds.length && !rec.eRx.length) return <div className="hrd-empty">دارویی ثبت نشده.</div>;
  return (
    <>
      <ERxList list={rec.eRx} />
      <ul className="hrd-list">
        {rec.activeMeds.map((m) => (
          <Row key={m.id} title={medTitle(m)} sub={medSub(m)} />
        ))}
      </ul>
      {rec.pastMeds.length > 0 && (
        <>
          <button type="button" className="hrd-fold" onClick={() => setShowPast((v) => !v)} aria-expanded={showPast}>
            مصرف‌شده ({fa(rec.pastMeds.length)})
          </button>
          {showPast && (
            <ul className="hrd-list hrd-list--past">
              {rec.pastMeds.map((m) => (
                <Row key={m.id} title={medTitle(m)} sub={medSub(m)} />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function MeasuresTab({ rec, onOpen }) {
  if (!rec.measurements.length) return <div className="hrd-empty">شاخصی ثبت نشده.</div>;
  return (
    <ul className="hrd-list">
      {rec.measurements.map((m) => (
        <Row
          key={m.type}
          title={MEASURE_SHORT[m.type]}
          sub={formatRecordDate(m.last.record_date)}
          onClick={() => onOpen(m.type)}
          aside={
            <span className="hrd-measure">
              <Sparkline values={m.series} />
              <b>{measureValue(m.type, m.last.data)}</b>
            </span>
          }
        />
      ))}
    </ul>
  );
}

function FilesTab({ view, rec, onOpenFile }) {
  if (!rec.kinds.length) return <div className="hrd-empty">تصویری ثبت نشده.</div>;
  return rec.kinds.map((kind) => (
    <section key={kind} className="hrd-files">
      <div className="hrd-files__title">{KIND_TITLE[kind]}</div>
      <div className="hrd-grid">
        {view.folders[kind].map((item) => (
          <button key={item.id} type="button" className="hrd-file" onClick={() => onOpenFile(kind, item)}>
            <span className="hrd-file__img">
              <RecordThumb item={{ ...item, kind }} />
              {item.mimetype === "application/pdf" && <span className="hrd-file__pdf">PDF</span>}
            </span>
            <span className="hrd-file__date">{formatRecordDate(item.recordDate)}</span>
          </button>
        ))}
      </div>
    </section>
  ));
}

/** فهرست جست‌وجو: ویزیت، دارو، شاخص، بیماری و فایل. */
function searchIndex(view, rec) {
  const out = [];
  for (const s of rec.visits) {
    out.push({ key: `v${s.id}`, title: visitTitle(s), sub: dot("ویزیت", formatRecordDate(s.date), doctor(s.doctorName)), text: `${deepText(s.summary)} ${s.doctorName || ""}`, go: { visit: s } });
  }
  for (const s of rec.sessions) {
    out.push({ key: `t${s.id}`, title: sessionTitle(s), sub: dot("جلسه", formatRecordDate(s.date), s.doctorName), text: `${deepText(s.summary)} ${s.doctorName || ""}`, go: { session: s } });
  }
  for (const m of [...rec.activeMeds, ...rec.pastMeds]) {
    out.push({ key: `m${m.id}`, title: medTitle(m), sub: dot("دارو", medSub(m)), text: deepText(m.data), go: { tab: "meds" } });
  }
  for (const m of rec.measurements) {
    out.push({ key: `s${m.type}`, title: dot(MEASURE_SHORT[m.type], measureValue(m.type, m.last.data)), sub: dot("شاخص", formatRecordDate(m.last.record_date)), text: `${MEASURE_SHORT[m.type]} ${MEASUREMENT[m.type].label}`, go: { measure: m.type } });
  }
  for (const c of rec.conditions) out.push({ key: `c${c}`, title: c, sub: "بیماری", text: c, go: null });
  for (const kind of rec.kinds) {
    for (const item of view.folders[kind]) {
      const date = formatRecordDate(item.recordDate);
      out.push({ key: `f${item.id}`, title: KIND_TITLE[kind], sub: dot("تصویر", date, doctor(item.doctorName)), text: `${KIND_TITLE[kind]} ${date} ${item.doctorName || ""} ${item.mimetype === "application/pdf" ? "pdf" : ""}`, go: { file: [kind, item] } });
    }
  }
  return out.map((x) => ({ ...x, n: norm(`${x.title} ${x.text}`) }));
}

/* ---------- نگاه روانشناس ---------- */

const RISK_TEXT = { none: "نشانه‌ای گزارش نشده", low: "کم", moderate: "متوسط", high: "زیاد" };

/** همیشه دیده می‌شود. فقط از بررسیِ ثبت‌شده در آخرین جلسه، نه حدس. */
function RiskLine({ risk }) {
  const text = risk ? dot(RISK_TEXT[risk.level] || null, risk.notes ? fa(risk.notes) : null, risk.date ? formatShortDate(risk.date) : null) : null;
  return (
    <div className="hrd-risk">
      <span className={`hrd-risk__pill${risk ? "" : " is-none"}`}>بررسی خطر</span>
      <span className="hrd-risk__text">{text || "بررسی خطر ثبت نشده"}</span>
    </div>
  );
}

const sessionTitle = (s) => {
  const t = list(s.summary?.topics)[0] || s.summary?.presenting_concern || "جلسه";
  return t.length > 42 ? `${t.slice(0, 40)}…` : t;
};

/** یک جلسه. «آنچه گفته شد» کوتاه است: چند موضوع و کاری که در جلسه شد. */
function SessionView({ entry }) {
  const s = entry.summary || {};
  const topic = list(s.topics)[0] || s.presenting_concern;
  const said = uniq([...list(s.topics), ...list(s.interventions)]).slice(0, 5);
  const risk = s.risk && s.risk.level && s.risk.level !== "unknown" ? s.risk : null;
  return (
    <div className="hrd-visit">
      {topic && <Field label="موضوع جلسه">{fa(topic)}</Field>}
      {s.mood_affect && <Field label="حال بیمار">{fa(s.mood_affect)}</Field>}
      {said.length > 0 && <Field label="آنچه گفته شد">{fa(said.join("، "))}</Field>}
      {list(s.homework).length > 0 && (
        <Field label="تمرین و تکلیف">
          <Lines items={list(s.homework)} />
        </Field>
      )}
      {s.next_step && <Field label="قدم بعدی">{fa(s.next_step)}</Field>}
      <Field label="بررسی خطر" tone={risk && risk.level !== "none" ? "warn" : undefined}>
        {risk ? fa(dot(RISK_TEXT[risk.level], risk.notes)) : "ثبت نشده"}
      </Field>
    </div>
  );
}

function SessionsTab({ rec, onOpen }) {
  if (!rec.sessions.length) return <div className="hrd-empty">جلسه‌ای ثبت نشده.</div>;
  return (
    <ul className="hrd-list">
      {rec.sessions.map((s) => (
        <Row key={s.id} title={sessionTitle(s)} sub={dot(formatRecordDate(s.date), s.doctorName)} onClick={() => onOpen(s)} />
      ))}
    </ul>
  );
}

function PlainList({ items, empty, past = [], pastLabel }) {
  const [showPast, setShowPast] = useState(false);
  if (!items.length && !past.length) return <div className="hrd-empty">{empty}</div>;
  return (
    <>
      <ul className="hrd-list">
        {items.map((x) => (
          <Row key={x} title={fa(x)} />
        ))}
      </ul>
      {past.length > 0 && (
        <>
          <button type="button" className="hrd-fold" onClick={() => setShowPast((v) => !v)} aria-expanded={showPast}>
            {pastLabel} ({fa(past.length)})
          </button>
          {showPast && (
            <ul className="hrd-list hrd-list--past">
              {past.map((x) => (
                <Row key={x} title={fa(x)} />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

/** داروها برای روانشناس: داروهای ثبت‌شده و نسخه‌ها، بی‌آنکه ویزیتش را نشان دهد. */
function PsychMedsTab({ rec }) {
  return (
    <>
      <MedsTab rec={rec} />
      {rec.prescribed.length > 0 && (
        <ul className="hrd-list">
          {rec.prescribed.map((p) => (
            <Row key={p.key} title={fa(p.drug)} sub={dot(formatRecordDate(p.date), "نسخه")} />
          ))}
        </ul>
      )}
    </>
  );
}

const PSYCH_TABS = [
  ["sessions", "جلسه‌ها"],
  ["goals", "هدف‌ها"],
  ["homework", "تکلیف‌ها"],
  ["meds", "داروها"],
];

const EyeOffIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M10.6 5.1A10 10 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-2.6 3.4M6.6 6.6C3.9 8.4 2.5 12 2.5 12s3.5 7 9.5 7a9.6 9.6 0 0 0 5.4-1.6" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
  </svg>
);

const TABS = [
  ["visits", "ویزیت‌ها"],
  ["meds", "داروها"],
  ["measures", "شاخص‌ها"],
  ["files", "تصویرها"],
];

export function DoctorHealthRecordPanel({ view, onClose, ticketId = null, onChanged, openVisitId = null, initialTab = null, initialQuery = "" }) {
  const rec = useRecord(view);
  const psych = view.viewerType === "psychologist";
  const gallery = useHealthRecordGallery();
  const [tab, setTab] = useState(initialTab || (psych ? "sessions" : "visits"));
  const [query, setQuery] = useState(initialQuery);
  const [screen, setScreen] = useState(() => {
    if (openVisitId == null) return null;
    const session = (view.sessions || []).find((s) => String(s.id) === String(openVisitId));
    if (session) return { session };
    const v = view.summaries.find((s) => String(s.id) === String(openVisitId));
    return v ? { visit: v } : null;
  });
  const index = useMemo(() => searchIndex(view, rec), [view, rec]);
  const q = norm(query);
  const results = q ? index.filter((x) => x.n.includes(q)) : null;

  const openFile = (kind, item) => {
    if (item.mimetype === "application/pdf") {
      if (item.url) window.open(item.url, "_blank", "noopener");
      return;
    }
    const images = view.folders[kind].filter((i) => i.mimetype !== "application/pdf");
    gallery.open(images, images.indexOf(item));
  };
  const go = (target) => {
    if (!target) return;
    if (target.file) {
      openFile(...target.file);
      return;
    }
    if (target.tab) {
      setTab(target.tab);
      setQuery("");
      return;
    }
    setScreen(target);
  };

  const counts = {
    visits: rec.visits.length,
    meds: rec.activeMeds.length + (psych ? rec.prescribed.length : 0),
    measures: rec.measurements.length,
    files: rec.fileCount,
    sessions: rec.sessions.length,
    goals: rec.goals.length,
    homework: rec.homework.length,
  };
  const empty = !rec.visits.length && !rec.fileCount && !rec.entries.length && !rec.sessions.length && !rec.prescribed.length;
  const tabs = psych ? PSYCH_TABS : TABS;

  if (screen?.session) {
    const s = screen.session;
    return (
      <div className="hrd" dir="rtl">
        <Header onBack={() => setScreen(null)} onClose={onClose} title={sessionTitle(s)} sub={dot(formatRecordDate(s.date), s.doctorName)} />
        <div className="hrd-scroll">
          <SessionView entry={s} />
        </div>
      </div>
    );
  }

  if (screen?.visit) {
    const s = screen.visit;
    return (
      <div className="hrd" dir="rtl">
        <Header onBack={() => setScreen(null)} onClose={onClose} title={visitTitle(s)} sub={dot(formatRecordDate(s.date), doctor(s.doctorName))} />
        <div className="hrd-scroll">
          <VisitView entry={s} ticketId={ticketId} onChanged={onChanged} />
        </div>
      </div>
    );
  }
  if (screen?.measure) {
    const m = rec.measurements.find((x) => x.type === screen.measure);
    return (
      <div className="hrd" dir="rtl">
        <Header onBack={() => setScreen(null)} onClose={onClose} title={MEASUREMENT[screen.measure].label} sub={MEASUREMENT[screen.measure].unit} />
        <div className="hrd-scroll">{m && <MeasurementTrend entries={m.all} />}</div>
      </div>
    );
  }

  return (
    <div className="hrd" dir="rtl">
      <Header patient={view.patient} onClose={onClose} sessionNumber={psych ? view.sessionNumber : null} />
      <div className="hrd-scroll">
        {empty ? (
          <div className="hrd-empty">پرونده‌ی این بیمار هنوز خالی است.</div>
        ) : (
          <>
            {(view.patientBrief || rec.allergies.length > 0 || psych || view.partial) && (
              <section className="hrd-brief">
                {view.patientBrief && (
                  <>
                    <div className="hrd-brief__label">خلاصه‌ی بیمار</div>
                    <p className="hrd-brief__text">{fa(view.patientBrief)}</p>
                  </>
                )}
                {view.partial && (
                  <div className="hrd-partial">
                    <EyeOffIcon />
                    بیمار بخشی از پرونده را نشان داده
                  </div>
                )}
                {psych && <RiskLine risk={view.risk} />}
                {psych && rec.conditions.length > 0 && <span className="hrd-facts">بیماری‌ها: {rec.conditions.join("، ")}</span>}
                {rec.allergies.length > 0 && <span className="hrd-allergy">حساسیت: {rec.allergies.join("، ")}</span>}
              </section>
            )}
            <label className="hrd-search">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={psych ? "جست‌وجو در پرونده: «اضطراب»، «خواب»، «تمرین تنفس»…" : "جست‌وجو در پرونده: «TSH»، «سونو»، «متفورمین»…"} aria-label="جست‌وجو در پرونده" />
            </label>
            {results ? (
              results.length ? (
                <ul className="hrd-list">
                  {results.map((x) => (
                    <Row key={x.key} title={x.title} sub={x.sub} onClick={x.go ? () => go(x.go) : undefined} />
                  ))}
                </ul>
              ) : (
                <div className="hrd-empty">چیزی پیدا نشد.</div>
              )
            ) : (
              <>
                <div className="hrd-tabs" role="tablist">
                  {tabs.map(([id, label]) => (
                    <button key={id} type="button" role="tab" aria-selected={tab === id} className={`hrd-tab${tab === id ? " is-on" : ""}`} onClick={() => setTab(id)}>
                      {label} <span className="hrd-tab__n">{fa(counts[id])}</span>
                    </button>
                  ))}
                </div>
                {tab === "visits" && <VisitsTab rec={rec} onOpen={(s) => setScreen({ visit: s })} />}
                {tab === "sessions" && <SessionsTab rec={rec} onOpen={(s) => setScreen({ session: s })} />}
                {tab === "goals" && <PlainList items={rec.goals} empty="هدفی ثبت نشده." />}
                {tab === "homework" && <PlainList items={rec.homework} past={rec.pastHomework} pastLabel="جلسه‌های قبل" empty="تکلیفی ثبت نشده." />}
                {tab === "meds" && (psych ? <PsychMedsTab rec={rec} /> : <MedsTab rec={rec} />)}
                {tab === "measures" && <MeasuresTab rec={rec} onOpen={(type) => setScreen({ measure: type })} />}
                {tab === "files" && <FilesTab view={view} rec={rec} onOpenFile={openFile} />}
              </>
            )}
            <p className="hrd-note">خودکار ساخته شده و ممکن است کامل نباشد</p>
          </>
        )}
      </div>
      {gallery.node}
    </div>
  );
}

/** ظاهر چیپ در هر وضعیت. جدا شده تا پیش‌نمایش همه‌ی حالت‌ها را نشان دهد. */
export function DoctorHealthRecordChipFace({ status, itemCount = 0, busy = false, onAsk, onOpen }) {
  if (status === "granted") {
    return (
      <button type="button" className="ticket-data-tags__chip hr-chip-doc hr-chip-doc--open" onClick={onOpen}>
        <FolderIcon kind="prescription" size={12} />
        <span>پرونده</span>
        <span className="hr-chip-doc__count">{toPersianDigits(String(itemCount))}</span>
      </button>
    );
  }
  if (status === "requested") {
    return (
      <span className="ticket-data-tags__chip hr-chip-doc hr-chip-doc--wait">
        <span className="hr-chip-doc__dot" aria-hidden />
        <span>در انتظار اجازه‌ی بیمار</span>
      </span>
    );
  }
  if (status === "denied") {
    return (
      <span className="ticket-data-tags__chip hr-chip-doc hr-chip-doc--denied">
        <LockIcon />
        <span>پرونده · بیمار اجازه نداد</span>
      </span>
    );
  }
  return (
    <button type="button" className="ticket-data-tags__chip hr-chip-doc hr-chip-doc--ask" onClick={onAsk} disabled={busy}>
      <LockIcon />
      <span>پرونده · درخواست از بیمار</span>
    </button>
  );
}

export default function DoctorHealthRecordChip({ ticketId }) {
  const { enabled } = useHealthRecord();
  const [view, setView] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!enabled || ticketId == null) return;
    setView(await fetchDoctorHealthRecord(ticketId));
  }, [enabled, ticketId]);

  useEffect(() => {
    setView(null);
    load();
  }, [load]);

  // تا بیمار جواب بدهد، گاهی دوباره بپرس.
  useEffect(() => {
    if (view?.status !== "requested") return undefined;
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [view?.status, load]);

  if (!enabled || !view) return null;

  const ask = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const out = await requestHealthRecordAccess(ticketId);
      setView((v) => ({ ...v, status: out?.status || "requested" }));
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "انجام نشد."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DoctorHealthRecordChipFace status={view.status} itemCount={view.itemCount} busy={busy} onAsk={ask} onOpen={() => setOpen(true)} />
      {open &&
        view.status === "granted" &&
        createPortal(
          <div className="hrd-overlay" onClick={() => setOpen(false)} role="presentation">
            <div className="hrd-sheet hr-panel-shell" role="dialog" aria-modal="true" aria-label="پرونده‌ی سلامت" onClick={(e) => e.stopPropagation()}>
              <DoctorHealthRecordPanel view={view} onClose={() => setOpen(false)} ticketId={ticketId} onChanged={load} />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
