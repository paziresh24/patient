/**
 * «دکتر … چه ببیند؟» — بیمار انتخاب می‌کند پزشک چه بخشی از پرونده را ببیند.
 * هم از کارت اجازه باز می‌شود (پیش از اجازه دادن) و هم از صفحه‌ی پرونده (بعداً، برای تغییر).
 * فیلتر واقعی در سرور است. این‌جا فقط انتخاب ساخته می‌شود.
 *
 * «موارد مشخص را پنهان کن»: فهرست دسته‌بندی‌شده با تیک و جستجو. ویزیت‌ها در hidden_visit_ids
 * می‌روند (با نسخه‌ی قبلی سرور هم کار می‌کند)، بقیه در hidden_item_ids.
 */

import { useMemo, useState } from "react";
import AppSheetModal from "../AppSheetModal";
import { DEFAULT_SCOPE, normalizeScope } from "../../api/healthRecord";
import { formatRecordDate } from "./formatRecordDate";
import { toPersianDigits } from "../../utils/persianDate";
import { SettingsInput, SettingsRow, SettingsSection } from "@/common/components/settings/settingsList";
import { RowSwitch } from "@/modules/doctorHome/components/profileSettings/chatSettingsUi";
import ViolationModalActions from "../ViolationModalActions";
import ViolationModalHeader from "../ViolationModalHeader";
const TOGGLES = [
  ["visits", "ویزیت‌ها", null],
  ["meds", "داروها", null],
  ["measurements", "شاخص‌ها", "فشار، قند، وزن"],
  ["files", "تصویرها", "آزمایش، نسخه و عکس"],
  ["therapy", "جلسه‌های روان‌درمانی", "فقط اگر خودتان بخواهید"],
];

function Toggle({ label, sub, checked, onChange }) {
  return <SettingsRow title={label} subtitle={sub} onClick={() => onChange(!checked)} end={<RowSwitch checked={checked} label={label} onChange={onChange} />} />;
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
 *   visits?: Array<{ticketId, title, date, doctorName}>  فقط وقتی items نیست (کارت اجازه در گفت‌وگو)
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
      grouped
      header={<ViolationModalHeader title={`${who} چه ببیند؟`} onClose={onClose} />}
      footer={<ViolationModalActions danger={false} submitLabel={confirmLabel} submitting={busy} onSubmit={() => onConfirm?.(draft)} />}
    >
      <div className="flex flex-col gap-3 pb-1" dir="rtl">
        <SettingsSection footer={total > 0 ? undefined : "هر وقت خواستید از صفحه‌ی پرونده عوضش کنید."}>
          {TOGGLES.map(([k, label, sub]) => (
            <Toggle key={k} label={label} sub={sub} checked={Boolean(draft[k])} onChange={set(k)} />
          ))}
        </SettingsSection>

        {total > 0 && (
          <SettingsSection footer="هر وقت خواستید از صفحه‌ی پرونده عوضش کنید.">
            <Toggle
              label="موارد مشخص را پنهان کن"
              sub={hidden.size ? `${toPersianDigits(String(hidden.size))} مورد پنهان` : null}
              checked={pick}
              onChange={(v) => {
                setPick(v);
                if (!v) setDraft((d) => ({ ...d, hidden_visit_ids: [], hidden_item_ids: [] }));
              }}
            />
            {pick && total > 8 && (
              <SettingsInput type="search" aria-label="جستجو در پرونده" placeholder="جستجو در پرونده" value={q} onValueChange={setQ} />
            )}
          </SettingsSection>
        )}

        {total > 0 && pick && shownGroups.length === 0 && (
          <SettingsSection>
            <p className="m-0 px-[18px] py-4 text-center text-[14px] leading-6 text-[#767c86]">چیزی پیدا نشد.</p>
          </SettingsSection>
        )}
        {total > 0 &&
          pick &&
          shownGroups.map((g) => (
            <SettingsSection key={g.key} title={g.label}>
              {g.items.map((i) => (
                <SettingsRow
                  key={i.ref}
                  title={i.child ? <span className="ps-4">{i.title}</span> : i.title}
                  subtitle={i.sub}
                  onClick={() => toggle(i.ref)}
                  end={<RowSwitch checked={hidden.has(i.ref)} label={i.title} onChange={() => toggle(i.ref)} />}
                />
              ))}
            </SettingsSection>
          ))}
      </div>
    </AppSheetModal>
  );
}
