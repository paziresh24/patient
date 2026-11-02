/**
 * پرونده‌ی سلامتِ مستقل (آزمایشی): صفحه‌ی /health-record، جدا از گفت‌وگوها.
 * بک‌اند وقتی قابلیت برای کاربر خاموش است ۴۰۴ می‌دهد.
 */

import { apiFetch, getApiUrl } from "./client";
import { uploadFilesToS3 } from "./attachments";

async function request(path, options = {}, fallbackMessage = "انجام نشد.") {
  const res = await apiFetch(path, options);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || String(body?.status ?? "").toUpperCase() === "ERROR") {
    const err = new Error(body?.message || fallbackMessage);
    err.status = res.status;
    err.code = body?.code ?? null;
    throw err;
  }
  return body?.data ?? {};
}

const json = (method, body) => ({ method, body: JSON.stringify(body ?? {}) });

export const ENTRY_KINDS = ["photo", "medication", "measurement", "condition", "vaccine", "note"];

export const ENTRY_TILE = {
  photo: { title: "تصویر آزمایش یا نسخه", hint: "عکس یا فایل PDF" },
  medication: { title: "دارو", hint: "با تاریخ شروع و تصویر نسخه" },
  measurement: { title: "ثبت شاخص", hint: "فشار، قند یا وزن" },
  condition: { title: "بیماری یا حساسیت", hint: "سابقه‌ی بیماری، حساسیت دارویی" },
  vaccine: { title: "واکسن", hint: "واکسنی که زده‌اید" },
  note: { title: "یادداشت", hint: "هر چیزی که می‌خواهید بماند" },
};

export const MEASUREMENT = {
  blood_pressure: { label: "فشار خون", unit: "میلی‌متر جیوه" },
  blood_sugar: { label: "قند خون", unit: "میلی‌گرم در دسی‌لیتر" },
  weight: { label: "وزن", unit: "کیلوگرم" },
};

export function absoluteApiUrl(path) {
  if (!path) return null;
  return /^(https?:|data:|blob:)/.test(path) ? path : getApiUrl(path);
}

export function fetchRecordHome() {
  return request("/health-record/me");
}

export function fetchSubjectRecord(subjectId) {
  return request(`/health-record/subjects/${subjectId}`);
}

export function addEntry(subjectId, payload) {
  return request(`/health-record/subjects/${subjectId}/entries`, json("POST", payload));
}

/** تصویر آزمایش یا نسخه: اول بارگذاری مستقیم، بعد ثبت در پرونده. دسته‌بندی بعداً خودکار انجام می‌شود. */
export async function addPhoto(subjectId, file, { recordDate, fileKind, isTest } = {}) {
  const [meta] = await uploadFilesToS3([file]);
  if (!meta) throw new Error("فایل بارگذاری نشد.");
  return addEntry(subjectId, {
    kind: "photo",
    file: meta,
    record_date: recordDate || undefined,
    file_kind: fileKind || undefined,
    is_test: isTest || undefined,
  });
}

export function removeEntry(entryId) {
  return request(`/health-record/entries/${entryId}`, { method: "DELETE" });
}

export function removeFile(itemId) {
  return request(`/health-record/items/${itemId}`, { method: "DELETE" });
}

export function decideClaim(claimId, decision) {
  return request(`/health-record/claims/${claimId}/decide`, json("POST", { decision }));
}

export function fetchClaimable() {
  return request("/health-record/claims/available");
}

export function requestClaim(subjectId) {
  return request("/health-record/claims", json("POST", { subject_id: subjectId }));
}

/* ---------- پزشک ---------- */

export function editVisitSummary(ticketId, patch) {
  return request(`/tickets/${ticketId}/health-record/summary`, json("PATCH", patch));
}

export function restoreVisitSummary(ticketId) {
  return request(`/tickets/${ticketId}/health-record/summary/edit`, { method: "DELETE" });
}

/** متن نشان منبع، برای هر ردیف پرونده. */
export function sourceBadge(source) {
  if (!source) return null;
  if (source.type === "self") return "وارد کرده‌ی خودم";
  if (source.type === "doctor_rx") return source.doctor_name ? `نسخه‌ی دکتر ${source.doctor_name}` : "نسخه‌ی پزشک";
  if (source.type === "e_rx") return null; // عنوان ردیف خودش «نسخه‌ی الکترونیک دکتر …» است
  if (source.type === "booking") return "نوبت پذیرش۲۴";
  return "از گفت‌وگو با پزشک";
}

export function fetchGrants() {
  return request("/health-record/grants");
}

export function revokeGrant(grantId) {
  return request(`/health-record/grants/${grantId}`, { method: "DELETE" });
}
