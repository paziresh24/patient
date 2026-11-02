/** پنجره‌ی «افزودن به پرونده»: فهرست کارها، و برای هر کدام یک فرم کوتاه. */

import { useEffect, useRef, useState } from "react";
import AppSheetModal from "../AppSheetModal";
import { todayIso } from "../../utils/jalali";
import { addEntry, addPhoto, ENTRY_KINDS, ENTRY_TILE, MEASUREMENT } from "../../api/healthRecordStandalone";
import { FOLDER_LABEL, HEALTH_RECORD_KINDS } from "../../api/healthRecord";
import { EntryIcon } from "./HealthRecordIcons";
import JalaliDateInput from "./JalaliDateInput";
import { toUserMessage } from "../../utils/userMessage";
import { useBrowserBackToClose } from "../../hooks/useBrowserBackToClose";
import Button from "@/common/components/atom/button";
import Switch from "@/common/components/atom/switch";
import { cn, HR, notifyError, notifySuccess } from "./hrUi";
import CloseIcon from "@/common/components/icons/close";
import BackIcon from "@/common/components/icons/back";
const toLatin = (s) => String(s ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

function Field({ label, children, as = "label" }) {
  const Tag = as;
  return (
    <Tag className={HR.field}>
      <span className={HR.fieldLabel}>{label}</span>
      {children}
    </Tag>
  );
}

function FilePick({ file, onPick, label }) {
  const ref = useRef(null);
  return (
    <>
      <input ref={ref} type="file" accept="image/*,application/pdf" hidden onChange={(e) => onPick(e.target.files?.[0] || null)} />
      <button type="button" className={cn(HR.pick, file && HR.pickHas)} onClick={() => ref.current?.click()}>
        <EntryIcon kind="photo" size={20} />
        <span className={HR.pickText}>{file ? file.name : label}</span>
        {file && <span className={HR.pickChange}>عوض کردن</span>}
      </button>
    </>
  );
}

export default function HealthRecordAddSheet({ open, subject, onClose, onAdded }) {
  const [kind, setKind] = useState(null);
  const [form, setForm] = useState({});
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  // Back در یک فرم به فهرست کارها برمی‌گردد، نه بیرون از پنجره
  useBrowserBackToClose(open && !!kind, () => setKind(null), "hr-add-form");

  useEffect(() => {
    if (!open) {
      setKind(null);
      setForm({});
      setFile(null);
    }
  }, [open]);

  const pick = (k) => {
    setKind(k);
    setFile(null);
    setForm({ date: todayIso(), start: todayIso(), stillTaking: true });
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const setVal = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const payload = () => {
    if (kind === "measurement") {
      const type = form.type || "blood_pressure";
      const data =
        type === "blood_pressure"
          ? { type, systolic: toLatin(form.systolic), diastolic: toLatin(form.diastolic) }
          : { type, value: toLatin(form.value) };
      return { kind, data, record_date: form.date };
    }
    if (kind === "condition") return { kind: form.allergy ? "allergy" : "condition", data: { name: form.name, note: form.note } };
    if (kind === "vaccine") return { kind, data: { name: form.name, dose: form.dose }, record_date: form.date };
    if (kind === "note") return { kind, data: { text: form.text } };
    return null;
  };

  const saveMedication = async () => {
    if (!form.name?.trim()) throw new Error("نام دارو را بنویسید.");
    if (!form.start) throw new Error("از چه روزی مصرف را شروع کردید؟");
    const end = form.stillTaking ? null : form.end || null;
    if (!form.stillTaking && !end) throw new Error("تا چه روزی مصرف کردید؟");
    if (end && end < form.start) throw new Error("پایان مصرف نمی‌تواند پیش از شروعش باشد.");
    let fileId = null;
    if (file) {
      const item = await addPhoto(subject.id, file, { fileKind: "prescription", recordDate: form.start });
      fileId = item?.id ?? null;
    }
    await addEntry(subject.id, {
      kind: "medication",
      data: { name: form.name, dose: form.dose, frequency: form.frequency, start_date: form.start, end_date: end, file_id: fileId },
    });
  };

  const save = async () => {
    if (!subject || busy) return;
    setBusy(true);
    try {
      if (kind === "photo") {
        if (!file) throw new Error("یک تصویر یا فایل انتخاب کنید.");
        await addPhoto(subject.id, file, { fileKind: form.fileKind || undefined, recordDate: form.date });
        notifySuccess("تصویر اضافه شد. دسته‌بندی‌اش چند دقیقه طول می‌کشد.");
        onAdded?.("photo");
      } else if (kind === "medication") {
        await saveMedication();
        notifySuccess("دارو به پرونده اضافه شد.");
        onAdded?.("medication");
      } else {
        const p = payload();
        await addEntry(subject.id, p);
        notifySuccess("به پرونده اضافه شد.");
        onAdded?.(p.kind);
      }
    } catch (err) {
      notifyError(toUserMessage(err?.message, "انجام نشد."));
    } finally {
      setBusy(false);
    }
  };

  const title = kind ? ENTRY_TILE[kind].title : `افزودن به پرونده‌ی ${subject?.is_self ? "خودم" : subject?.name || ""}`;
  const mType = form.type || "blood_pressure";

  return (
    <AppSheetModal
      open={open}
      onClose={onClose}
      className={HR.sheet}
      header={
        <div className={HR.sheetHead}>
          {kind ? (
            <button type="button" className={HR.iconBtn} onClick={() => setKind(null)} aria-label="بازگشت">
              <BackIcon className="h-6 w-6" aria-hidden />
            </button>
          ) : null}
          <div className={HR.sheetTitle}>{title}</div>
          <button type="button" className={HR.iconBtn} onClick={onClose} aria-label="بستن">
            <CloseIcon className="h-5 w-5" aria-hidden />
          </button>
        </div>
      }
      footer={
        kind ? (
          <div className={HR.sheetFoot}>
            <Button block onClick={save} disabled={busy}>
              {busy ? "در حال ثبت…" : "ثبت"}
            </Button>
          </div>
        ) : null
      }
    >
      {!kind && (
        <ul className={HR.groupSheet}>
          {ENTRY_KINDS.map((k) => (
            <li key={k} className={HR.groupSheetItem}>
              <button type="button" className={HR.rowButton} onClick={() => pick(k)}>
                <span className={cn(HR.avatar, HR.avatarKind[k])}>
                  <EntryIcon kind={k} />
                </span>
                <span className={HR.rowMain}>
                  <span className={HR.rowTitle}>{ENTRY_TILE[k].title}</span>
                  <span className={HR.rowMeta}>{ENTRY_TILE[k].hint}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {kind === "photo" && (
        <div className={HR.form}>
          <FilePick file={file} onPick={setFile} label="انتخاب تصویر یا فایل PDF" />
          <Field label="نوع تصویر">
            <select className={HR.input} value={form.fileKind || ""} onChange={set("fileKind")}>
              <option value="">خودش تشخیص بدهد</option>
              {HEALTH_RECORD_KINDS.map((k) => (
                <option key={k} value={k}>
                  {FOLDER_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="تاریخ" as="div">
            <JalaliDateInput label="تاریخ" value={form.date} onChange={setVal("date")} />
          </Field>
        </div>
      )}

      {kind === "medication" && (
        <div className={HR.form}>
          <Field label="نام دارو">
            <input className={HR.input} value={form.name || ""} onChange={set("name")} autoFocus />
          </Field>
          <div className={HR.pair}>
            <Field label="مقدار">
              <input className={HR.input} value={form.dose || ""} onChange={set("dose")} placeholder="۵۰۰ میلی‌گرم" />
            </Field>
            <Field label="چند بار">
              <input className={HR.input} value={form.frequency || ""} onChange={set("frequency")} placeholder="روزی دو بار" />
            </Field>
          </div>
          <Field label="از کِی" as="div">
            <JalaliDateInput label="شروع مصرف" value={form.start} onChange={setVal("start")} />
          </Field>
          <div className={HR.switchRow}>
            <span className="cursor-pointer" onClick={() => setForm((f) => ({ ...f, stillTaking: !f.stillTaking }))}>
              هنوز مصرف می‌کنم
            </span>
            <Switch role="switch" aria-label="هنوز مصرف می‌کنم" checked={Boolean(form.stillTaking)} onChange={set("stillTaking")} />
          </div>
          {!form.stillTaking && (
            <Field label="تا کِی" as="div">
              <JalaliDateInput label="پایان مصرف" value={form.end || form.start} onChange={setVal("end")} />
            </Field>
          )}
          <Field label="تصویر نسخه (اختیاری)" as="div">
            <FilePick file={file} onPick={setFile} label="افزودن تصویر یا PDF نسخه" />
          </Field>
        </div>
      )}

      {kind === "measurement" && (
        <div className={HR.form}>
          <div className={cn(HR.chipsBase, HR.chipsFree)}>
            {Object.entries(MEASUREMENT).map(([k, m]) => (
              <button key={k} type="button" className={cn(HR.chip, mType === k && HR.chipOn)} onClick={() => setForm((f) => ({ ...f, type: k }))}>
                {m.label}
              </button>
            ))}
          </div>
          {mType === "blood_pressure" ? (
            <div className={HR.pair}>
              <Field label="بالا">
                <input className={HR.input} inputMode="numeric" value={form.systolic || ""} onChange={set("systolic")} placeholder="۱۲۰" />
              </Field>
              <Field label="پایین">
                <input className={HR.input} inputMode="numeric" value={form.diastolic || ""} onChange={set("diastolic")} placeholder="۸۰" />
              </Field>
            </div>
          ) : (
            <Field label={`${MEASUREMENT[mType].label} (${MEASUREMENT[mType].unit})`}>
              <input className={HR.input} inputMode="decimal" value={form.value || ""} onChange={set("value")} />
            </Field>
          )}
          <Field label="تاریخ" as="div">
            <JalaliDateInput label="تاریخ" value={form.date} onChange={setVal("date")} />
          </Field>
        </div>
      )}

      {kind === "condition" && (
        <div className={HR.form}>
          <div className={cn(HR.chipsBase, HR.chipsFree)}>
            <button type="button" className={cn(HR.chip, !form.allergy && HR.chipOn)} onClick={() => setForm((f) => ({ ...f, allergy: false }))}>
              بیماری
            </button>
            <button type="button" className={cn(HR.chip, form.allergy && HR.chipOn)} onClick={() => setForm((f) => ({ ...f, allergy: true }))}>
              حساسیت
            </button>
          </div>
          <Field label={form.allergy ? "به چه چیزی حساسیت دارید" : "نام بیماری"}>
            <input className={HR.input} value={form.name || ""} onChange={set("name")} />
          </Field>
          <Field label="توضیح (اختیاری)">
            <input className={HR.input} value={form.note || ""} onChange={set("note")} />
          </Field>
        </div>
      )}

      {kind === "vaccine" && (
        <div className={HR.form}>
          <Field label="نام واکسن">
            <input className={HR.input} value={form.name || ""} onChange={set("name")} />
          </Field>
          <Field label="نوبت (اختیاری)">
            <input className={HR.input} value={form.dose || ""} onChange={set("dose")} placeholder="نوبت دوم" />
          </Field>
          <Field label="تاریخ" as="div">
            <JalaliDateInput label="تاریخ" value={form.date} onChange={setVal("date")} />
          </Field>
        </div>
      )}

      {kind === "note" && (
        <div className={HR.form}>
          <Field label="یادداشت">
            <textarea className={cn(HR.input, HR.textarea)} rows={5} value={form.text || ""} onChange={set("text")} />
          </Field>
        </div>
      )}
    </AppSheetModal>
  );
}
