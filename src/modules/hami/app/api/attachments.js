/**
 * Direct-to-S3 attachment upload: presign → PUT → uploaded_attachments metadata.
 */

import { getApiUrl } from "./client";
import { voiceFileName } from "../utils/voiceFileName";

export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB
export const MAX_FILES = 10;

const ERROR_MESSAGES = {
  TOO_MANY_FILES: "حداکثر ۱۰ فایل در هر درخواست مجاز است.",
  TOO_MANY_ATTACHMENTS: "حداکثر ۱۰ فایل در هر درخواست مجاز است.",
  FILE_TYPE_BLOCKED: "این نوع فایل برای آپلود مجاز نیست.",
  INVALID_SIZE: "اندازه فایل نامعتبر است.",
  FILE_TOO_LARGE: "حجم هر فایل حداکثر ۵۰ مگابایت است.",
  INVALID_FILENAME: "نام فایل نامعتبر است.",
  INVALID_UPLOADED_ATTACHMENTS: "اطلاعات ضمیمه نامعتبر است.",
  INVALID_KEY: "کلید فایل نامعتبر است.",
  OBJECT_NOT_FOUND: "فایل هنوز آپلود نشده است. دوباره تلاش کنید.",
  SIZE_MISMATCH: "اندازه فایل با محتوای آپلودشده مطابقت ندارد.",
};

export function mapAttachmentApiError(data, fallback = "آپلود فایل ناموفق بود.") {
  if (!data) return fallback;
  const code = data.code;
  if (code && ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
  return data.message || fallback;
}

export class UploadAbortedError extends Error {
  constructor(message = "آپلود لغو شد.") {
    super(message);
    this.name = "UploadAbortedError";
  }
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw new UploadAbortedError();
  }
}

/**
 * @param {File[]} files
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ uploads: Array<{ key: string, uploadUrl: string, headers: Record<string, string>, filename: string, contentType: string }> }>}
 */
export async function presignFiles(files, signal) {
  throwIfAborted(signal);
  if (!files?.length) {
    throw new Error("هیچ فایلی برای آپلود انتخاب نشده است.");
  }
  if (files.length > MAX_FILES) {
    throw new Error(ERROR_MESSAGES.TOO_MANY_FILES);
  }

  const res = await fetch(getApiUrl("/attachments/presign"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      files: files.map((f) => ({
        filename: f.name,
        contentType: f.type || "application/octet-stream",
        size: f.size,
      })),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(mapAttachmentApiError(data, "دریافت لینک آپلود ناموفق بود."));
  }

  const uploads = data.uploads;
  if (!Array.isArray(uploads) || uploads.length !== files.length) {
    throw new Error("پاسخ سرور برای آپلود فایل نامعتبر است.");
  }

  return { uploads, limits: data.limits };
}

/**
 * PUT raw file body to S3 presigned URL.
 * @param {string} uploadUrl
 * @param {Record<string, string>} headers
 * @param {File|Blob} file
 * @param {(percent: number) => void} [onProgress]
 * @param {AbortSignal} [signal]
 */
export function putFileToS3(uploadUrl, headers, file, onProgress, signal) {
  throwIfAborted(signal);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);

    const onAbort = () => {
      xhr.abort();
      reject(new UploadAbortedError());
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }

    const hdrs = headers || {};
    for (const [key, value] of Object.entries(hdrs)) {
      if (value != null && value !== "") {
        xhr.setRequestHeader(key, value);
      }
    }

    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const percent = Math.round((event.loaded / event.total) * 100);
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      signal?.removeEventListener("abort", onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`آپلود به S3 ناموفق بود (${xhr.status}).`));
      }
    };
    xhr.onerror = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new Error("خطا در اتصال هنگام آپلود فایل."));
    };
    xhr.onabort = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new UploadAbortedError());
    };
    xhr.send(file);
  });
}

/**
 * @typedef {{ key: string, filename: string, contentType: string, size: number }} UploadedAttachment
 */

/**
 * Presign and upload files to S3 sequentially with weighted overall progress.
 * لغو تک‌فایل: fileSignals[i] فقط همان فایل را کنار می‌گذارد و بقیه ادامه می‌دهند.
 * @param {File[]} files — final files (compressed voice/file ready for PUT)
 * @param {{ onOverallProgress?: (percent: number) => void, signal?: AbortSignal, fileSignals?: Array<AbortSignal|undefined>, onFileProgress?: (index: number, percent: number) => void }} [options]
 * @returns {Promise<UploadedAttachment[]>} — فایل‌های لغوشده در خروجی نیستند
 */
export async function uploadFilesToS3(files, options = {}) {
  const { onOverallProgress, signal, fileSignals, onFileProgress } = options;
  if (!files?.length) return [];

  throwIfAborted(signal);

  const isSkipped = (i) => !!fileSignals?.[i]?.aborted;
  const { uploads } = await presignFiles(files, signal);
  const sizeOf = (j) => (isSkipped(j) ? 0 : files[j].size || 0);
  const bytesBefore = new Array(files.length).fill(0);
  const metas = [];

  const report = () => {
    if (!onOverallProgress) return;
    let total = 0;
    let loaded = 0;
    for (let j = 0; j < files.length; j++) {
      total += sizeOf(j);
      if (!isSkipped(j)) loaded += bytesBefore[j];
    }
    onOverallProgress(Math.min(100, Math.round((loaded / (total || 1)) * 100)));
  };

  for (let i = 0; i < files.length; i++) {
    throwIfAborted(signal);
    if (isSkipped(i)) continue;
    const file = files[i];
    const u = uploads[i];
    const putHeaders = u.headers || { "Content-Type": u.contentType || file.type || "application/octet-stream" };

    // سیگنال این فایل = لغو کل ارسال یا لغو همین فایل
    let combined = signal;
    let fileCtrl = null;
    const fileSig = fileSignals?.[i];
    if (fileSig) {
      fileCtrl = new AbortController();
      const abortIt = () => fileCtrl.abort();
      signal?.addEventListener("abort", abortIt, { once: true });
      fileSig.addEventListener("abort", abortIt, { once: true });
      combined = fileCtrl.signal;
    }

    try {
      await putFileToS3(u.uploadUrl, putHeaders, file, (filePercent) => {
        bytesBefore[i] = Math.round((file.size * filePercent) / 100);
        onFileProgress?.(i, filePercent);
        report();
      }, combined);
    } catch (err) {
      // فقط همین فایل لغو شد؛ بقیه ادامه دارند
      if (fileSig?.aborted && !signal?.aborted) continue;
      throw err;
    }

    bytesBefore[i] = file.size || 0;
    onFileProgress?.(i, 100);
    metas.push({
      key: u.key,
      filename: u.filename || file.name,
      contentType: u.contentType || file.type || "application/octet-stream",
      size: file.size,
    });
  }

  if (onOverallProgress) onOverallProgress(100);
  return metas;
}

/**
 * Build File list from optional voice blob + attachment files.
 * @param {Blob|null|undefined} blobToSend
 * @param {File[]} [files]
 * @returns {File[]}
 */
export function buildFilesForUpload(blobToSend, files = []) {
  const out = [...files];
  if (blobToSend && blobToSend.size > 0) {
    out.unshift(
      new File([blobToSend], voiceFileName(blobToSend.type), {
        type: blobToSend.type || "audio/webm",
      })
    );
  }
  return out;
}
