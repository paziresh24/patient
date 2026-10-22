import { useState } from "react";
import { formatPersianDateSmart, toPersianDigits } from "../utils/persianDate";
import "./AttachmentSheet.css";

// برگه‌ی پیوست به سبک تلگرام: نوار پایینی با زبانه‌ها و محتوای هر زبانه

const ICON_PROPS = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

const GalleryIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="3" y="3" width="18" height="18" rx="3" />
    <circle cx="8.5" cy="8.5" r="1.75" />
    <path d="M21 15l-5-5L5 21" />
  </svg>
);
const FileIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
    <polyline points="13 2 13 9 20 9" />
  </svg>
);
const CameraIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
    <circle cx="12" cy="13" r="4" />
  </svg>
);
const VideoCamIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="2" y="6" width="14" height="12" rx="2" />
    <path d="M16 10l6-3v10l-6-3z" />
  </svg>
);
const VideoNoteIcon = () => (
  <svg {...ICON_PROPS}>
    <circle cx="12" cy="12" r="9" />
    <path d="M10 9l5 3-5 3z" />
  </svg>
);
const QuickReplyIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M13 2L4 14h7l-1 8 9-12h-7z" />
  </svg>
);
const FolderIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </svg>
);
const HdIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="M7 9v6M7 12h3M10 9v6M14 9v6h1.5a2.5 2.5 0 0 0 0-5H14" />
  </svg>
);

export function stripSpoilerPrefix(name) {
  return String(name || "").replace(/^SPOILER_/, "");
}

function fileExtension(name) {
  const clean = stripSpoilerPrefix(name);
  const idx = clean.lastIndexOf(".");
  return idx > 0 ? clean.slice(idx + 1).toLowerCase() : "";
}

// رنگ کاشی بر اساس نوع فایل
function tileKind(ext, mimetype) {
  const mime = String(mimetype || "").toLowerCase();
  if (ext === "pdf" || mime === "application/pdf") return "pdf";
  if (mime.startsWith("audio/") || ["mp3", "wav", "ogg", "m4a", "aac", "flac"].includes(ext)) return "audio";
  if (["doc", "docx", "rtf", "odt"].includes(ext) || mime.includes("word")) return "doc";
  return "other";
}

function formatSize(bytes) {
  const n = Number(bytes) || 0;
  if (!n) return "";
  if (n < 1024) return toPersianDigits(`${n} بایت`);
  if (n < 1024 * 1024) return toPersianDigits(`${(n / 1024).toFixed(0)} کیلوبایت`);
  return toPersianDigits(`${(n / (1024 * 1024)).toFixed(1)} مگابایت`);
}

function relativeDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(new Date()) - startOf(date)) / 86400000);
  if (days <= 0) return "امروز";
  if (days === 1) return "دیروز";
  if (days < 7) return toPersianDigits(`${days} روز پیش`);
  return formatPersianDateSmart(date);
}

function SheetRow({ icon, color, title, subtitle, onClick, trailing, disabled }) {
  return (
    <button type="button" className="tg-attach__row" onClick={onClick} disabled={disabled}>
      {icon}
      <span className="tg-attach__row-text">
        <span className="tg-attach__row-title">{title}</span>
        {subtitle ? <span className="tg-attach__row-sub">{subtitle}</span> : null}
      </span>
      {trailing}
    </button>
  );
}

function RoundIcon({ color, children }) {
  return (
    <span className={`tg-attach__round tg-attach__round--${color}`} aria-hidden>
      {children}
    </span>
  );
}

/**
 * recentFiles: [{ key, name, size, mimetype, createdAt, attachment }]
 * onPickRecent(item) باید Promise برگرداند.
 */
export default function AttachmentSheet({
  recentFiles = [],
  onGallery,
  onGalleryOriginal,
  onFiles,
  onCamera,
  onVideoCamera,
  onVideoNote,
  onQuickReply,
  onPickRecent,
}) {
  // هیچ زبانه‌ای از اول انتخاب نیست؛ هر دکمه مستقیم کار خودش را می‌کند، جز دوربین
  const [tab, setTab] = useState(null);
  const [loadingKey, setLoadingKey] = useState(null);

  const tabs = [
    { id: "gallery", label: "گالری", icon: <GalleryIcon />, action: onGallery },
    { id: "file", label: "فایل", icon: <FileIcon />, action: onFiles },
    { id: "camera", label: "دوربین", icon: <CameraIcon /> },
    onVideoNote && { id: "videonote", label: "ویدیویی", icon: <VideoNoteIcon />, action: onVideoNote },
    onQuickReply && { id: "quick", label: "پاسخ سریع", icon: <QuickReplyIcon />, action: onQuickReply },
  ].filter(Boolean);

  const pickRecent = async (item) => {
    if (loadingKey) return;
    setLoadingKey(item.key);
    try {
      await onPickRecent?.(item);
    } finally {
      setLoadingKey(null);
    }
  };

  return (
    <div className={`tg-attach${tab ? "" : " tg-attach--bare"}`}>
      <div className="tg-attach__handle" aria-hidden />
      {tab && <div className="tg-attach__content">
        {tab === "camera" && (
          <div className="tg-attach__card">
            <SheetRow
              icon={<RoundIcon color="blue"><CameraIcon /></RoundIcon>}
              title="عکس"
              onClick={onCamera}
            />
            <SheetRow
              icon={<RoundIcon color="red"><VideoCamIcon /></RoundIcon>}
              title="فیلم‌برداری"
              onClick={onVideoCamera}
            />
          </div>
        )}
      </div>}
      <nav className="tg-attach__nav" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`tg-attach__tab${tab === t.id ? " is-active" : ""}`}
            onClick={() => (t.action ? t.action() : setTab(t.id))}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
