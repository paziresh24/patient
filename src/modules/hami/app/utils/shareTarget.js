import { ENV } from "../env";
import { showErrorToast } from "./notifications";

export const SHARE_TARGET_CHANGED_EVENT = "hami-share-target-changed";
export const SHARE_TARGET_APPLY_EVENT = "hami-share-target-apply";

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_FILES = 10;

/** @type {{ text: string, files: File[], fileCount: number, hasText: boolean } | null} */
let pendingShare = null;

function notifyShareTargetChanged() {
  window.dispatchEvent(new CustomEvent(SHARE_TARGET_CHANGED_EVENT));
}

export function getPendingShare() {
  return pendingShare;
}

export function clearPendingShare() {
  if (!pendingShare) return;
  pendingShare = null;
  notifyShareTargetChanged();
}

export function setPendingShare(payload) {
  if (!payload || (!payload.text && !(payload.files?.length > 0))) {
    clearPendingShare();
    return;
  }
  pendingShare = {
    text: payload.text || "",
    files: payload.files || [],
    fileCount: payload.files?.length || 0,
    hasText: Boolean(payload.text?.trim()),
  };
  notifyShareTargetChanged();
}

function isFilenameBlocked(filename) {
  const blocked = [
    "exe", "dll", "bat", "cmd", "com", "scr", "msi", "ps1", "vbs", "js", "sh", "apk",
  ];
  const ext = String(filename || "").split(".").pop()?.toLowerCase();
  return ext ? blocked.includes(ext) : false;
}

export function validateSharedFiles(files) {
  const valid = [];
  for (const file of files || []) {
    if (isFilenameBlocked(file.name)) {
      showErrorToast("این نوع فایل برای آپلود مجاز نیست.");
      continue;
    }
    if (file.size > MAX_FILE_SIZE) {
      showErrorToast("حجم فایل بیش از حد مجاز است.");
      continue;
    }
    if (valid.length >= MAX_FILES) {
      showErrorToast(`حداکثر تعداد فایل‌ها ${MAX_FILES} است.`);
      break;
    }
    valid.push(file);
  }
  return valid;
}

export function getShareTargetSummary(share = pendingShare) {
  if (!share) return "";
  const parts = [];
  if (share.fileCount > 0) {
    parts.push(
      share.fileCount === 1
        ? "۱ فایل"
        : `${share.fileCount.toLocaleString("fa-IR")} فایل`
    );
  }
  if (share.hasText) parts.push("متن");
  return parts.join(" و ");
}

export function dispatchShareTargetApply(ticketId, payload) {
  window.dispatchEvent(
    new CustomEvent(SHARE_TARGET_APPLY_EVENT, {
      detail: {
        ticketId: String(ticketId),
        text: payload?.text || "",
        files: payload?.files || [],
      },
    })
  );
}

function buildShareTextFromPwaPayload(payload) {
  const parts = [];
  if (payload?.title?.trim()) parts.push(payload.title.trim());
  if (payload?.text?.trim()) parts.push(payload.text.trim());
  if (payload?.url?.trim()) parts.push(payload.url.trim());
  return parts.join("\n").trim();
}

export async function handlePwaSharePayload(payload) {
  const text = buildShareTextFromPwaPayload(payload);
  const rawFiles = Array.isArray(payload?.files) ? payload.files : [];
  const files = validateSharedFiles(rawFiles.filter((file) => file instanceof File));

  if (!text && files.length === 0) {
    showErrorToast("محتوای اشتراک‌گذاری‌شده قابل استفاده نبود.");
    return null;
  }

  const result = { text, files };
  setPendingShare(result);
  return result;
}

export function notifyShareTargetClientReady() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.controller?.postMessage({ type: "clientReady" });
}

export function initPwaShareTargetListener(onReceived) {
  if (!ENV.PROD || !("serviceWorker" in navigator)) {
    return () => {};
  }
  const handleMessage = async (event) => {
    if (event.data?.type !== "share") return;
    const payload = await handlePwaSharePayload(event.data.payload);
    if (payload) onReceived?.(payload);
  };

  navigator.serviceWorker.addEventListener("message", handleMessage);

  const notifyReady = () => notifyShareTargetClientReady();
  notifyReady();
  navigator.serviceWorker.addEventListener("controllerchange", notifyReady);
  window.addEventListener("focus", notifyReady);

  return () => {
    navigator.serviceWorker.removeEventListener("message", handleMessage);
    navigator.serviceWorker.removeEventListener("controllerchange", notifyReady);
    window.removeEventListener("focus", notifyReady);
  };
}
