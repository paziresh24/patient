/**
 * «دکتر … چه ببیند؟» — بیمار انتخاب می‌کند پزشک چه بخشی از پرونده را ببیند.
 * هم از کارت اجازه باز می‌شود (پیش از اجازه دادن) و هم از صفحه‌ی پرونده (بعداً، برای تغییر).
 * فیلتر واقعی در سرور است. این‌جا فقط انتخاب ساخته می‌شود.
 *
 * «موارد مشخص را پنهان کن»: فهرست دسته‌بندی‌شده با تیک و جست‌وجو. ویزیت‌ها در hidden_visit_ids
 * می‌روند (با نسخه‌ی قبلی سرور هم کار می‌کند)، بقیه در hidden_item_ids.
 */

import { useMemo, useState } from "react";
import AppSheetModal from "../AppSheetModal";
import { DEFAULT_SCOPE, normalizeScope } from "../../api/healthRecord";
import { formatRecordDate } from "./formatRecordDate";
import { toPersianDigits } from "../../utils/persianDate";
import Button from "@/common/components/atom/button";
import SiteSwitch from "@/common/components/atom/switch";
import { cn, HR } from "./hrUi";

const TOGGLES = [
  ["visits", "ویزیت‌ها", null],
  ["meds", "داروها", null],
  ["measurements", "شاخص‌ها", "فشار، قند، وزن"],
  ["files", "تصویرها", "آزمایش، نسخه و عکس"],
  ["therapy", "جلسه‌های روان‌درمانی", "فقط اگر خودتان بخواهید"],
];

function Switch({ label, sub, checked, onChange }) {
  return (
    <div className={HR.switchRow}>
      <span className={cn(HR.hrsSwitchText, "cursor-pointer")} onClick={() => onChange(!checked)}>
        <span>{label}</span>
        {sub && <span className={HR.hrsSub}>{sub}</span>}
      </span>
      <SiteSwitch role="switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </div>
  );
}

const visitRef = (ticketId) => `visit:${ticketId}`;

/** ref → آیا الان پنهان است؟ */
function hiddenSet(draft) {
  return new Set([...draft.hidden_item_ids, ...draft.hidden_visit_ids.map(visitRef)]);
}

/** مجموعه‌ی پنهان → scope (ویزیت‌ها جدا). */
function withHidden(draft, set) {
  const visits = [];
  const items = [];
  for (const ref of set) {
    const m = /^visit:(\d+)$/.exec(ref);
    if (m) visits.push(Number(m[1]));
    else items.push(ref);
  }
  return { ...draft, hidden_visit_ids: visits, hidden_item_ids: items };
}

/**
 * @param {{
 *   open, doctorName, scope, confirmLabel, busy, onConfirm(scope), onClose,
 *   items?: Array<{ key, label, items: Array<{ ref, title, sub?, child? }> }>,
 *   visits?: Array<{ticketId, title, date, doctorName}>  فقط وقتی items نیست (کارت اجازه در گفتگو)
 * }} props
 */
export default function HealthRecordScopeSheet({
  open,
  doctorName,
  scope,
  items = null,
  visits = [],
  confirmLabel = "اجازه می‌دهم",
  busy = false,
  onConfirm,
  onClose,
  initialPickVisits = false,
}) {
  const [draft, setDraft] = useState(() => normalizeScope(scope || DEFAULT_SCOPE));
  const [pick, setPick] = useState(initialPickVisits);
  const [q, setQ] = useState("");

  const groups = useMemo(() => {
    if (items) return items.filter((g) => g.items.length > 0);
    if (!visits.length) return [];
    return [
      {
        key: "visits",
        label: "ویزیت‌ها",
        items: visits.map((v) => ({
          ref: visitRef(v.ticketId),
          title: v.title || "ویزیت",
          sub: [formatRecordDate(v.date), v.doctorName ? `دکتر ${v.doctorName}` : null].filter(Boolean).join(" · "),
        })),
      },
    ];
  }, [items, visits]);

  // هر بار باز شدن از انتخاب ذخیره‌شده شروع می‌کند (تنظیم حالت هنگام رندر، نه در effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      const s = normalizeScope(scope || DEFAULT_SCOPE);
      setDraft(s);
      setQ("");
      setPick(initialPickVisits || s.hidden_visit_ids.length > 0 || s.hidden_item_ids.length > 0);
    }
  }

  const set = (k) => (v) => setDraft((d) => ({ ...d, [k]: v }));
  const hidden = hiddenSet(draft);
  const toggle = (ref) =>
    setDraft((d) => {
      const next = hiddenSet(d);
      if (next.has(ref)) next.delete(ref);
      else next.add(ref);
      return withHidden(d, next);
    });
  const who = doctorName ? `دکتر ${doctorName}` : "پزشک";
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const term = q.trim();
  const shownGroups = term
    ? groups.map((g) => ({ ...g, items: g.items.filter((i) => `${i.title} ${i.sub || ""}`.includes(term)) })).filter((g) => g.items.length)
    : groups;

  return (
    <AppSheetModal
      open={open}
      onClose={onClose}
      className={HR.sheet}
      header={
        <div className={HR.sheetHead}>
          <div className={HR.sheetTitle}>{who} چه ببیند؟</div>
          <button type="button" className={HR.iconBtn} onClick={onClose} aria-label="بستن">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
      }
      footer={
        <div className={HR.sheetFoot}>
          <Button block disabled={busy} onClick={() => onConfirm?.(draft)}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className={HR.hrs} dir="rtl">
        <div className={HR.hrsGroup}>
          {TOGGLES.map(([k, label, sub]) => (
            <Switch key={k} label={label} sub={sub} checked={Boolean(draft[k])} onChange={set(k)} />
          ))}
        </div>

        {total > 0 && (
          <div className={HR.hrsGroup}>
            <Switch
              label="موارد مشخص را پنهان کن"
              sub={hidden.size ? `${toPersianDigits(String(hidden.size))} مورد پنهان` : null}
              checked={pick}
              onChange={(v) => {
                setPick(v);
                if (!v) setDraft((d) => ({ ...d, hidden_visit_ids: [], hidden_item_ids: [] }));
              }}
            />
            {pick && (
              <>
                {total > 8 && (
                  <input className={cn(HR.input, HR.hrsSearch)} type="search" placeholder="جست‌وجو در پرونده" value={q} onChange={(e) => setQ(e.target.value)} />
                )}
                {shownGroups.length === 0 && <p className={HR.hrsNote}>چیزی پیدا نشد.</p>}
                {shownGroups.map((g) => (
                  <div key={g.key}>
                    <div className={HR.hrsCatTitle}>{g.label}</div>
                    <ul className={HR.hrsVisits}>
                      {g.items.map((i) => (
                        <li key={i.ref}>
                          <label className={cn(HR.hrsVisit, i.child && HR.hrsVisitChild)}>
                            <input className={HR.hrsCheck} type="checkbox" checked={hidden.has(i.ref)} onChange={() => toggle(i.ref)} />
                            <span className={HR.hrsVisitMain}>
                              <span className={HR.hrsVisitTitle}>{i.title}</span>
                              {i.sub && <span className={HR.hrsSub}>{i.sub}</span>}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
        <p className={HR.hrsNote}>هر وقت خواستید از صفحه‌ی پرونده عوضش کنید.</p>
      </div>
    </AppSheetModal>
  );
}
