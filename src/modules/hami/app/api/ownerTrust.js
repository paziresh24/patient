import { getApiUrl, isApiSuccessResponse, normalizeApiUserMessage } from "./client";

function throwOwnerTrustApiError(res, data, fallbackMessage) {
  const message = normalizeApiUserMessage(data?.message) || fallbackMessage;
  const err = new Error(message);
  err.status = res?.status;
  err.code = data?.code;
  throw err;
}

async function parseOwnerTrustResponse(res, fallbackMessage) {
  const data = await res.json().catch(() => ({}));
  if (!isApiSuccessResponse(res, data)) {
    throwOwnerTrustApiError(res, data, fallbackMessage);
  }
  return data;
}

export async function fetchOwnerTrustReviewState(ticketId) {
  const res = await fetch(getApiUrl(`/tickets/${ticketId}/owner-trust-review`), {
    credentials: "include",
  });
  const data = await parseOwnerTrustResponse(res, "دریافت وضعیت بررسی ناموفق بود.");
  return data.data ?? null;
}

export async function submitOwnerTrustVote(ticketId, { option_id, comment }) {
  const res = await fetch(getApiUrl(`/tickets/${ticketId}/owner-trust-vote`), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ option_id, comment }),
  });
  const data = await parseOwnerTrustResponse(res, "ثبت رأی ناموفق بود.");
  return data.data ?? null;
}

export async function fetchMyOwnerTrustStatus() {
  const res = await fetch(getApiUrl("/owner-trust/my-status"), {
    credentials: "include",
  });
  const data = await parseOwnerTrustResponse(res, "دریافت وضعیت محدودیت ناموفق بود.");
  return data.data ?? null;
}

export async function fetchAdminOwnerTrustCases({ status, limit = 50, offset = 0 } = {}) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (status) params.set("status", status);
  const res = await fetch(getApiUrl(`/admin/owner-trust/cases?${params}`), {
    credentials: "include",
  });
  const data = await parseOwnerTrustResponse(res, "بارگذاری پرونده‌ها ناموفق بود.");
  return data.data ?? [];
}

export async function fetchAdminOwnerTrustCaseDetail(caseId) {
  const res = await fetch(getApiUrl(`/admin/owner-trust/cases/${caseId}`), {
    credentials: "include",
  });
  const data = await parseOwnerTrustResponse(res, "بارگذاری جزئیات پرونده ناموفق بود.");
  return data.data ?? null;
}

export async function adminOverrideOwnerTrustRestriction(ownerId, { action, reason }) {
  const res = await fetch(getApiUrl(`/admin/owner-trust/owners/${ownerId}/override`), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, reason }),
  });
  const data = await parseOwnerTrustResponse(res, "عملیات محدودیت ناموفق بود.");
  return data.data ?? null;
}

export async function adminRescoreOwnerTrustOwner(ownerId) {
  const res = await fetch(getApiUrl(`/admin/owner-trust/owners/${ownerId}/rescore`), {
    method: "POST",
    credentials: "include",
  });
  const data = await parseOwnerTrustResponse(res, "امتیازدهی مجدد ناموفق بود.");
  return data.data ?? null;
}

export async function fetchAdminOwnerTrustExclusions() {
  const res = await fetch(getApiUrl("/admin/owner-trust/exclusions"), {
    credentials: "include",
  });
  const data = await parseOwnerTrustResponse(res, "بارگذاری لیست استثناها ناموفق بود.");
  return data.data ?? [];
}

export async function addAdminOwnerTrustExclusion({ owner_id, reason, note }) {
  const res = await fetch(getApiUrl("/admin/owner-trust/exclusions"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ owner_id, reason, note }),
  });
  const data = await parseOwnerTrustResponse(res, "افزودن استثنا ناموفق بود.");
  return data.data ?? null;
}

export async function removeAdminOwnerTrustExclusion(ownerId) {
  const res = await fetch(getApiUrl(`/admin/owner-trust/exclusions/${ownerId}`), {
    method: "DELETE",
    credentials: "include",
  });
  const data = await parseOwnerTrustResponse(res, "حذف استثنا ناموفق بود.");
  return data.data ?? null;
}
