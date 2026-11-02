import { useState } from "react";
import { formatPersianDateSmart, toPersianDigits } from "../utils/persianDate";
import cn from "@/common/utils/classNames";
import ChatIcon from "@/common/components/icons/chat";
import ImageIcon from "../icons/ImageIcon";
import FileIcon from "../icons/FileIcon";
import CameraIcon from "../icons/CameraIcon";
import VideoIcon from "../icons/VideoIcon";
import VideoNoteIcon from "../icons/VideoNoteIcon";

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

const TILE_COLORS = {
  pdf: "bg-[#e5584f]",
  audio: "bg-[#f2a33a]",
  doc: "bg-[#4a9df5]",
  other: "bg-slate-400",
};

// Telegram (current Android): the choices sit in a floating white tab bar at the bottom of the sheet —
// an outline icon over a short label; the first one is lit like Telegram's selected «Gallery» tab
function AttachTab({ icon, label, onClick, active = false }) {
  return (
    <button
      type="button"
      role="menuitem"
      className={cn(
        "flex h-[58px] min-w-[60px] shrink-0 grow cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full border-0 px-2.5 [-webkit-tap-highlight-color:transparent] active:bg-black/[0.05]",
        active ? "bg-primary/10 text-primary" : "bg-transparent text-slate-700"
      )}
      onClick={onClick}
    >
      <span className="inline-flex h-[26px] w-[26px] items-center justify-center [&_svg]:h-[26px] [&_svg]:w-[26px]" aria-hidden>
        {icon}
      </span>
      <span className="whitespace-nowrap text-[12.5px] font-medium leading-4">{label}</span>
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
  // eslint-disable-next-line no-unused-vars
  onGalleryOriginal,
  onFiles,
  onCamera,
  onVideoCamera,
  onVideoNote,
  onQuickReply,
  onPickRecent,
}) {
  const [loadingKey, setLoadingKey] = useState(null);

  const buttons = [
    { id: "gallery", label: "گالری", icon: <ImageIcon />, action: onGallery },
    { id: "camera", label: "دوربین", icon: <CameraIcon />, action: onCamera },
    onVideoCamera && { id: "video", label: "فیلم", icon: <VideoIcon />, action: onVideoCamera },
    { id: "file", label: "فایل", icon: <FileIcon />, action: onFiles },
    onVideoNote && { id: "videonote", label: "پیام ویدیویی", icon: <VideoNoteIcon />, action: onVideoNote },
    onQuickReply && { id: "quick", label: "پاسخ سریع", icon: <ChatIcon />, action: onQuickReply },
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

  const recent = (recentFiles || []).slice(0, 6);

  return (
    <div className="flex flex-col pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] text-slate-900" role="menu">
      {recent.length > 0 && onPickRecent ? (
        <div className="pt-1">
          <div className="px-4 pb-1 text-[14px] font-semibold text-primary">فایل‌های اخیر</div>
          {recent.map((item) => {
            const ext = fileExtension(item.name);
            const kind = tileKind(ext, item.mimetype);
            const meta = [formatSize(item.size), relativeDate(item.createdAt)].filter(Boolean).join(" · ");
            return (
              <button
                key={item.key}
                type="button"
                role="menuitem"
                className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-4 py-2 text-start enabled:active:bg-slate-50 disabled:cursor-progress disabled:opacity-60"
                onClick={() => pickRecent(item)}
                disabled={!!loadingKey}
              >
                <span className={cn("inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold uppercase text-white", TILE_COLORS[kind])} aria-hidden>
                  {(ext || "file").slice(0, 4)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] text-slate-900">{stripSpoilerPrefix(item.name)}</span>
                  {meta ? <span className="text-[13px] text-slate-500">{loadingKey === item.key ? "در حال افزودن…" : meta}</span> : null}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="mx-2 mb-1 mt-2 flex gap-0.5 overflow-x-auto rounded-full bg-white p-1 shadow-[0_1px_6px_rgba(0,0,0,0.14)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {buttons.map((b, i) => (
          <AttachTab key={b.id} icon={b.icon} label={b.label} onClick={b.action} active={i === 0} />
        ))}
      </div>
    </div>
  );
}
