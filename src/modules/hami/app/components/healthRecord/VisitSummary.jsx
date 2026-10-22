/** نمایش ساختاریافته‌ی خلاصه‌ی یک ویزیت برای پزشک. */

import { formatRecordDate } from "./formatRecordDate";
import { cn, HR } from "./hrUi";

const list = (v) => (Array.isArray(v) ? v.filter((x) => x != null && String(x).trim() !== "") : []);

function Section({ title, tone, children }) {
  return (
    <div className={tone === "warn" ? HR.sumWarn : tone === "insight" ? HR.sumInsight : undefined}>
      <div className={cn(HR.sumLabel, tone === "warn" && HR.sumWarnLabel, tone === "insight" && HR.sumInsightLabel)}>{title}</div>
      <div className={HR.sumBody}>{children}</div>
    </div>
  );
}

function Bullets({ items }) {
  return (
    <ul className={HR.sumList}>
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
}

export default function VisitSummary({ entry }) {
  const s = entry?.summary || {};
  const history = s.history || {};
  const historyText = [history.onset, history.duration, history.course].filter(Boolean).join("، ");
  const symptoms = Array.isArray(s.symptoms) ? s.symptoms : [];
  const present = symptoms.filter((x) => x?.present);
  const absent = symptoms.filter((x) => x && !x.present);
  const rh = s.relevant_history || {};
  const conditions = list(rh.conditions);
  const allergies = list(rh.allergies);
  const meds = list(rh.current_meds);
  const plan = s.plan || {};
  const planRows = [
    ["آزمایش", list(plan.tests)],
    ["دارو", list(plan.meds_prescribed)],
    ["ارجاع", list(plan.referrals)],
    ["توصیه", list(plan.advice)],
  ].filter(([, v]) => v.length);
  const redFlags = list(s.red_flags);
  const openIssues = list(s.open_issues);
  const insights = list(s.insights);
  const labs = (Array.isArray(s.lab_findings) ? s.lab_findings : []).filter((x) => x && x.test);
  const events = (Array.isArray(s.events) ? s.events : []).filter((x) => x && x.description);
  const subject = s.subject && s.subject !== "patient" ? s.subject_label || "یکی از نزدیکان" : null;

  return (
    <article className={HR.sum}>
      <header className={HR.sumHead}>
        <span>{entry.doctorName ? `دکتر ${entry.doctorName}` : "ویزیت"}</span>
        <span className={HR.muted}>{formatRecordDate(entry.date)}</span>
      </header>
      {entry.editedByDoctor && <span className={cn(HR.badge, HR.badgeKind.edited)}>اصلاح‌شده توسط پزشک</span>}
      {subject && <div className={HR.muted}>درباره‌ی: {subject}</div>}
      {s.chief_complaint && <Section title="شکایت اصلی">{s.chief_complaint}</Section>}
      {historyText && <Section title="شرح">{historyText}</Section>}
      {(present.length > 0 || absent.length > 0) && (
        <Section title="علائم">
          {present.length > 0 && (
            <Bullets items={present.map((x) => (x.detail ? `${x.name}: ${x.detail}` : x.name))} />
          )}
          {absent.length > 0 && (
            <div className={HR.muted}>ندارد: {absent.map((x) => x.name).join("، ")}</div>
          )}
        </Section>
      )}
      {labs.length > 0 && (
        <Section title="نتیجه‌ی آزمایش">
          <Bullets
            items={labs.map((x) => {
              const value = [x.value, x.unit].filter(Boolean).join(" ");
              return `${x.test}${value ? `: ${value}` : ""}${x.flag ? ` (${x.flag})` : ""}`;
            })}
          />
        </Section>
      )}
      {events.length > 0 && (
        <Section title="رویدادها">
          <Bullets items={events.map((x) => (x.date ? `${x.description} (${x.date})` : x.description))} />
        </Section>
      )}
      {(conditions.length > 0 || allergies.length > 0 || meds.length > 0) && (
        <Section title="سابقه و داروها">
          {conditions.length > 0 && <div>بیماری‌ها: {conditions.join("، ")}</div>}
          {allergies.length > 0 && <div>حساسیت: {allergies.join("، ")}</div>}
          {meds.length > 0 && <div>داروهای فعلی: {meds.join("، ")}</div>}
        </Section>
      )}
      {s.doctor_assessment && <Section title="نظر پزشک">{s.doctor_assessment}</Section>}
      {(planRows.length > 0 || plan.follow_up) && (
        <Section title="برنامه">
          {planRows.map(([k, v]) => (
            <div key={k}>
              {k}: {v.join("، ")}
            </div>
          ))}
          {plan.follow_up && <div>پیگیری: {plan.follow_up}</div>}
        </Section>
      )}
      {redFlags.length > 0 && (
        <Section title="علامت‌های خطر" tone="warn">
          <Bullets items={redFlags} />
        </Section>
      )}
      {openIssues.length > 0 && (
        <Section title="مسئله‌های باز">
          <Bullets items={openIssues} />
        </Section>
      )}
      {insights.length > 0 && (
        <Section title="نکته‌ها" tone="insight">
          <Bullets items={insights} />
        </Section>
      )}
    </article>
  );
}
