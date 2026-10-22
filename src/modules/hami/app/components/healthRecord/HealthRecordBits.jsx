/**
 * تکه‌های کوچک پرونده‌ی سلامت که داخل گفتگو می‌نشینند: خط زیر پیوست، و پنجره‌ی جابه‌جایی.
 */

import { FOLDER_LABEL, HEALTH_RECORD_KINDS, KIND_LABEL } from "../../api/healthRecord";
import { useState } from "react";
import AppSheetModal from "../AppSheetModal";
import "./healthRecord.css";

export function HealthRecordFileLine({ item, onOpen }) {
  if (!item) return null;
  return (
    <div className="hr-file-line">
      <span>در پرونده: {KIND_LABEL[item.kind] || "پرونده"}</span>
      <span aria-hidden> · </span>
      <button type="button" className="hr-file-line__open" onClick={onOpen}>
        دیدن
      </button>
    </div>
  );
}

/**
 * تصویر کوچک یک مورد پرونده. اگر تصویر کوچک روی فضای ذخیره نبود (۴۰۴)، خود فایل امتحان می‌شود و
 * اگر آن هم نبود، آیکون پوشه. هیچ‌وقت عکس شکسته نشان داده نمی‌شود.
 */
export function RecordThumb({ item, fallback = true }) {
  const [step, setStep] = useState(0);
  const sources = [item?.thumbnailUrl, item?.url].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);
  const src = sources[step];
  if (!src || item?.mimetype === "application/pdf") return fallback ? <FolderIcon kind={item?.kind} /> : null;
  return <img src={src} alt="" loading="lazy" onError={() => setStep((n) => n + 1)} />;
}

export function FolderIcon({ kind, size = 18 }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  if (kind === "lab")
    return (
      <svg {...common}>
        <path d="M9 3h6M10 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L14 9V3" />
        <path d="M7.5 14h9" />
      </svg>
    );
  if (kind === "imaging")
    return (
      <svg {...common}>
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <path d="M12 7v10M8 9h8M8 12h8M9 15h6" />
      </svg>
    );
  if (kind === "prescription")
    return (
      <svg {...common}>
        <path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
        <path d="M9 8h6M9 12h6M9 16h3" />
      </svg>
    );
  return (
    <svg {...common}>
      <rect x="3" y="5" width="18" height="15" rx="3" />
      <circle cx="12" cy="12.5" r="3.5" />
      <path d="M8 5l1.5-2h5L16 5" />
    </svg>
  );
}

export function MoveToFolderSheet({ open, item, onPick, onClose }) {
  return (
    <AppSheetModal
      open={open}
      onClose={onClose}
      className="hr-move-sheet"
      header={<div className="hr-sheet__title">جابه‌جا در پرونده</div>}
    >
      <div className="hr-move-sheet__list">
        {HEALTH_RECORD_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            className={`hr-move-sheet__item${item?.kind === kind ? " is-current" : ""}`}
            onClick={() => onPick(kind)}
            disabled={item?.kind === kind}
          >
            <FolderIcon kind={kind} />
            <span>{FOLDER_LABEL[kind]}</span>
          </button>
        ))}
      </div>
    </AppSheetModal>
  );
}
