/**
 * دانلود فایل‌های صوتیِ گفت‌وگو (پیام صوتی، تماس امن، تماس صوتی).
 * ویژگی download روی نشانی دامنه‌ی دیگر نادیده گرفته می‌شود، پس فایل اول به Blob تبدیل
 * می‌شود و بعد با نشانی موقت ذخیره می‌شود.
 */

import { triggerBlobDownload } from "./fetchAttachmentBlob";
import { voiceFileExtension } from "./voiceFileName";

/* ---------- Blobی که پخش‌کننده قبلاً گرفته ---------- */

const MAX_CACHED = 6;
/** @type {Map<string, Blob>} */
const playedBlobs = new Map();

/** پخش‌کننده‌ی سراسری Blobِ هر فایل را این‌جا می‌گذارد تا دانلود دوباره گرفته نشود. */
export function rememberAudioBlob(url, blob) {
  if (!url || !(blob instanceof Blob)) return;
  playedBlobs.delete(url);
  playedBlobs.set(url, blob);
  while (playedBlobs.size > MAX_CACHED) {
    playedBlobs.delete(playedBlobs.keys().next().value);
  }
}

export function getRememberedAudioBlob(url) {
  return url ? playedBlobs.get(url) || null : null;
}

/* ---------- نام فایل ---------- */

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const toPersianDigits = (s) => String(s).replace(/\d/g, (c) => PERSIAN_DIGITS[Number(c)]);

/** «۱۴۰۵-۰۷-۲۰-۱۴-۳۰» به وقت تهران، یا رشته‌ی خالی. */
export function persianFileStamp(when) {
  const d = when ? new Date(when) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  try {
    const parts = {};
    for (const p of new Intl.DateTimeFormat("en-US-u-ca-persian", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(d)) {
      parts[p.type] = p.value;
    }
    const year = String(parts.year || "").replace(/\D/g, "");
    if (!year || !parts.month || !parts.day) return "";
    return toPersianDigits([year, parts.month, parts.day, parts.hour, parts.minute].join("-"));
  } catch {
    return "";
  }
}

const KNOWN_EXTENSIONS = ["webm", "ogg", "oga", "opus", "m4a", "mp3", "mp4", "aac", "wav", "flac", "amr", "3gp"];

function extensionFromUrl(url) {
  if (!url || typeof url !== "string" || url.startsWith("blob:")) return "";
  try {
    const last = new URL(url, "https://x.invalid").pathname.split("/").pop() || "";
    const ext = (last.split(".").length > 1 ? last.split(".").pop() : "").toLowerCase();
    return KNOWN_EXTENSIONS.includes(ext) ? ext : "";
  } catch {
    return "";
  }
}

/** پسوند واقعی: اول از نوع فایل، بعد از نشانی، و در آخر پیش‌فرض. */
export function audioExtension(contentType, ...urls) {
  const base = String(contentType || "").split(";")[0].trim().toLowerCase();
  if (base.startsWith("audio/") || base === "video/webm" || base === "video/mp4") {
    if (base === "video/webm") return "webm";
    if (base === "video/mp4") return "m4a";
    const ext = voiceFileExtension(base);
    if (ext !== "webm" || base === "audio/webm") return ext;
    if (base === "audio/opus") return "opus";
    if (base === "audio/flac") return "flac";
  }
  for (const u of urls) {
    const ext = extensionFromUrl(u);
    if (ext) return ext;
  }
  return "ogg";
}

const LABELS = {
  voice: "پیام-صوتی",
  safeCall: "تماس-امن",
  voiceCall: "تماس-صوتی",
  audio: "فایل-صوتی",
};

/** نوع فایل صوتیِ پیوست، از روی نامی که خود سامانه به آن داده. */
export function audioKindFromName(name) {
  const n = String(name || "").toLowerCase().split("/").pop();
  if (n.startsWith("secure-call-")) return "safeCall";
  if (n.startsWith("voice-message-") || n.startsWith("voice-")) return "voice";
  return "audio";
}

/** نامِ امن و معنادار، مثل «تماس-صوتی-۱۴۰۵-۰۷-۲۰-۱۴-۳۰.ogg». */
export function audioDownloadName(kind, when, ext) {
  const label = LABELS[kind] || LABELS.audio;
  const stamp = persianFileStamp(when) || persianFileStamp(Date.now());
  const safeExt = String(ext || "ogg").replace(/[^a-z0-9]/gi, "").toLowerCase() || "ogg";
  return `${label}-${stamp}.${safeExt}`;
}

/** Blob را با یک لینک موقت ذخیره می‌کند. نشانیِ موقت خودش آزاد می‌شود. */
export function saveAudioBlob(blob, filename) {
  triggerBlobDownload(blob, filename);
}
