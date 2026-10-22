import { useState } from "react";
import { formatPersianDateSmart, toPersianDigits } from "../utils/persianDate";
import cn from "@/common/utils/classNames";
import ChevronIcon from "@/common/components/icons/chevron";
import ChatIcon from "@/common/components/icons/chat";
import ImageIcon from "../icons/ImageIcon";
import FileIcon from "../icons/FileIcon";
import CameraIcon from "../icons/CameraIcon";
import VideoIcon from "../icons/VideoIcon";

// برگه‌ی پیوست: ردیف‌های شیت سایت (چیپ آیکن رنگی + عنوان)، درون Modal سایت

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

const CHIP_COLORS = {
  green: "bg-emerald-50 text-emerald-600",
  yellow: "bg-amber-50 text-amber-600",
  blue: "bg-primary/10 text-primary",
  red: "bg-red-50 text-red-500",
};

function SheetRow({ color, icon, title, subtitle, onClick, trailing, disabled }) {
  return (
    <button
      type="button"
      className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-5 py-3 text-start text-inherit enabled:active:bg-slate-50 disabled:cursor-default"
      onClick={onClick}
      disabled={disabled}
    >
      <span className={cn("inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", CHIP_COLORS[color] || CHIP_COLORS.blue)} aria-hidden>
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[15px] font-medium text-slate-900">{title}</span>
        {subtitle ? <span className="mt-px text-[13px] text-slate-500">{subtitle}</span> : null}
      </span>
      {trailing}
    </button>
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
  // هیچ ردیفی از اول باز نیست؛ هر ردیف مستقیم کار خودش را می‌کند، جز دوربین
  const [tab, setTab] = useState(null);
  const [loadingKey, setLoadingKey] = useState(null);

  const rows = [
    { id: "gallery", label: "گالری", color: "green", icon: <ImageIcon className="h-5 w-5" />, action: onGallery },
    { id: "file", label: "فایل", color: "yellow", icon: <FileIcon className="h-5 w-5" />, action: onFiles },
    { id: "camera", label: "دوربین", color: "blue", icon: <CameraIcon className="h-5 w-5" /> },
    onVideoNote && { id: "videonote", label: "پیام ویدیویی", color: "red", icon: <VideoIcon className="h-5 w-5" />, action: onVideoNote },
    onQuickReply && { id: "quick", label: "پاسخ سریع", color: "blue", icon: <ChatIcon className="h-5 w-5" />, action: onQuickReply },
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
    <div className="flex flex-col divide-y divide-slate-100 pb-[env(safe-area-inset-bottom,0px)] text-slate-900" role="menu">
      {rows.map((t) => (
        <div key={t.id} className="flex flex-col divide-y divide-slate-100">
          <SheetRow
            color={t.color}
            icon={t.icon}
            title={t.label}
            onClick={() => (t.action ? t.action() : setTab(tab === t.id ? null : t.id))}
            trailing={t.action ? null : <ChevronIcon dir={tab === t.id ? "bottom" : "left"} className="h-3 w-3 text-slate-400" />}
          />
          {t.id === "camera" && tab === "camera" && (
            <div className="flex flex-col bg-slate-50 ps-6">
              <SheetRow color="blue" icon={<CameraIcon className="h-5 w-5" />} title="عکس" onClick={onCamera} />
              <SheetRow color="red" icon={<VideoIcon className="h-5 w-5" />} title="فیلم‌برداری" onClick={onVideoCamera} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
