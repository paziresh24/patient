/**
 * اشتراک خودِ فایل‌های گفت‌وگو (صدا، تصویر، ویدیو، سند) با Web Share API.
 * هیچ لینک عمومی ساخته نمی‌شود: فایل همان Blobی است که برای پخش یا دانلود گرفته شده.
 * جایی که اشتراک فایل پشتیبانی نمی‌شود (بیشتر رایانه‌ها و WebViewِ اندروید) همان دانلود انجام می‌شود.
 */

import { triggerBlobDownload } from "./fetchAttachmentBlob";

/** نتیجه‌ی اشتراک: «shared» اشتراک شد، «cancelled» کاربر بست، «downloaded» به‌جایش دانلود شد. */
export const SHARE_RESULT = Object.freeze({
  SHARED: "shared",
  CANCELLED: "cancelled",
  DOWNLOADED: "downloaded",
});

function toFile(blob, filename) {
  if (typeof File !== "function") return null;
  try {
    return new File([blob], filename || "file", { type: blob.type || "application/octet-stream" });
  } catch {
    return null;
  }
}

/** آیا این مرورگر می‌تواند خودِ این فایل را به اشتراک بگذارد؟ */
export function canShareFile(file) {
  if (!file || typeof navigator === "undefined") return false;
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * فایل را با منوی اشتراکِ دستگاه می‌فرستد، وگرنه دانلودش می‌کند.
 * بستنِ منو توسط کاربر (AbortError) بی‌صدا است.
 * @returns {Promise<"shared"|"cancelled"|"downloaded">}
 */
export async function shareOrDownloadBlob(blob, filename, { title } = {}) {
  const file = toFile(blob, filename);
  if (file && canShareFile(file)) {
    try {
      await navigator.share({ files: [file], title: title || filename });
      return SHARE_RESULT.SHARED;
    } catch (err) {
      if (err?.name === "AbortError") return SHARE_RESULT.CANCELLED;
      // NotAllowedError و مانند آن: به دانلود برمی‌گردیم
    }
  }
  triggerBlobDownload(blob, filename);
  return SHARE_RESULT.DOWNLOADED;
}
