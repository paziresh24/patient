/**
 * تماس صوتی داخل گفت‌وگو — همه‌ی درخواست‌های بک‌اند همین‌جاست.
 * پاسخ موفق: {status:'OK', data} — خطا: {status:'ERROR', code, message, reason?, nextAvailableAt?}
 */

import { afterTicketLoad } from "../utils/ticketLoadGate";
import { apiFetch, getApiUrl } from "./client";
import { toPersianDigits } from "../utils/persianDate";
import { getCacheSync, setCache } from "../utils/appDataCache";

async function request(path, options = {}, fallbackMessage = "انجام نشد.") {
  const res = await apiFetch(path, options);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || String(body?.status ?? "").toUpperCase() === "ERROR") {
    const err = new Error(body?.message || fallbackMessage);
    err.status = res.status;
    err.code = body?.code ?? null;
    err.reason = body?.reason ?? null;
    err.nextAvailableAt = body?.nextAvailableAt ?? null;
    throw err;
  }
  return body?.data ?? {};
}

/* ---------- شیء تماس ---------- */

export function normalizeCall(raw) {
  if (!raw || typeof raw !== "object" || raw.id == null) return null;
  return {
    ...raw,
    id: raw.id,
    ticketId: raw.ticket_id ?? null,
    status: raw.status ?? null,
    callerUserId: raw.caller_user_id ?? null,
    calleeUserId: raw.callee_user_id ?? null,
    callerRole: raw.caller_role ?? null,
    kind: raw.kind === "video" ? "video" : "voice",
    callerName: raw.caller_name || null,
    calleeName: raw.callee_name || null,
    durationSec: raw.duration_sec ?? null,
    endReason: raw.end_reason ?? null,
    recordingStatus: raw.recording_status ?? null,
    hasRecording: !!raw.has_recording,
    systemMessageId: raw.system_message_id ?? null,
    ringingExpiresAt: raw.ringing_expires_at ?? null,
    // نسبی است، پس ساعتِ اشتباهِ دستگاه زمانِ زنگ را خراب نمی‌کند
    ringingExpiresInMs: typeof raw.ringing_expires_in_ms === "number" ? raw.ringing_expires_in_ms : null,
    nativeRing: !!raw.native_ring,
    receivedAt: Date.now(),
  };
}

/* ---------- اجازه‌ی تماس ---------- */

/** دلیل‌هایی که یعنی این قابلیت اصلاً برای این گفت‌وگو نیست، پس دکمه پنهان می‌شود */
const HIDDEN_REASONS = new Set([
  "disabled",
  "livekit_not_configured",
  "recording_not_configured",
  "app_eligibility_not_configured",
  "doctor_not_allowlisted",
  "not_online_visit",
  "not_participant",
]);

const REASON_TEXT = {
  ticket_closed: "این گفت‌وگو بسته شده است",
  no_doctor: "هنوز پزشکی برای این گفت‌وگو نیست",
  patient_cannot_call: "پزشک تماس از طرف بیمار را بسته است",
  no_booking: "برای تماس، نوبت ویزیت آنلاین لازم است",
  panel_unavailable: "الان امکان تماس نیست، کمی بعد امتحان کنید",
  app_eligibility_unavailable: "الان امکان تماس نیست، کمی بعد امتحان کنید",
  on_vacation: "پزشک امروز در مرخصی است",
  call_in_progress: "یک تماس دیگر در جریان است",
  caller_app_update_required: "برای تماس، اپ پذیرش۲۴ را به‌روزرسانی کنید",
  caller_app_not_installed: "برای تماس، اپ پذیرش۲۴ را نصب کنید",
  recipient_app_update_required: "طرف مقابل باید اپ پذیرش۲۴ را به‌روزرسانی کند",
  recipient_app_not_installed: "طرف مقابل اپ پذیرش۲۴ ندارد",
};

function formatHour(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return toPersianDigits(mm === "00" ? String(d.getHours()) : `${hh}:${mm}`);
}

/** متن کوتاه فارسی برای دلیلِ مجاز نبودن */
export function voiceCallReasonText(reason, nextAvailableAt) {
  if (reason === "outside_working_hours") {
    const hour = nextAvailableAt ? formatHour(nextAvailableAt) : null;
    return hour ? `پزشک از ساعت ${hour} پاسخ‌گوست` : "الان خارج از ساعت کاری پزشک است";
  }
  return REASON_TEXT[reason] || "الان امکان تماس نیست";
}

/**
 * آیا در این گفت‌وگو می‌شود تماس گرفت؟
 * null یعنی دکمه اصلاً نشان داده نشود (سرویس نیست یا قابلیت برای این گفت‌وگو نیست).
 */
const eligibilityCacheKey = (ticketId) => `vc_eligibility:${ticketId}`;

/**
 * The last answer for this chat, kept on the device: the header's call button and the call
 * bubbles' «call again» show at once instead of after the request (the server checks again when
 * a call actually starts). undefined = never asked on this device.
 */
export function readCachedVoiceCallEligibility(ticketId) {
  if (!ticketId) return undefined;
  const hit = getCacheSync(eligibilityCacheKey(ticketId), { allowStale: true });
  if (!hit || !("data" in hit)) return undefined;
  const e = hit.data;
  return e ? { ...e, reasonText: e.allowed ? "" : voiceCallReasonText(e.reason, e.nextAvailableAt) } : null;
}

export async function getVoiceCallEligibility(ticketId) {
  try {
    await afterTicketLoad(ticketId);
    const data = await request(`/tickets/${ticketId}/voice-call/eligibility`);
    let result = null;
    if (typeof data?.allowed === "boolean" && !(!data.allowed && HIDDEN_REASONS.has(data.reason))) {
      result = {
        allowed: data.allowed,
        reason: data.reason || null,
        nextAvailableAt: data.nextAvailableAt ?? null,
        patientCanCall: data.patientCanCall ?? null,
        role: data.role ?? null,
        reasonText: data.allowed ? "" : voiceCallReasonText(data.reason, data.nextAvailableAt),
      };
    }
    setCache(eligibilityCacheKey(ticketId), result && { ...result, reasonText: undefined }).catch(() => {});
    return result;
  } catch {
    return null;
  }
}

/* ---------- چرخه‌ی تماس ---------- */

/** خطای شروع تماس را به متن کوتاه تبدیل می‌کند */
function callErrorText(err, fallback) {
  if (err?.code === "NOT_ALLOWED" && err.reason) {
    return voiceCallReasonText(err.reason, err.nextAvailableAt);
  }
  if (err?.code === "INVALID_STATE") return "این تماس دیگر در جریان نیست";
  if (err?.code === "RECORDING_FAILED") return "ضبط تماس شروع نشد، تماس برقرار نشد";
  if (err?.code === "FORBIDDEN" || err?.code === "NOT_FOUND") return fallback;
  return err?.message || fallback;
}

async function withFriendlyError(promise, fallback) {
  try {
    return await promise;
  } catch (err) {
    const e = new Error(callErrorText(err, fallback));
    e.code = err?.code ?? null;
    throw e;
  }
}

/** @param {"voice" | "video"} [kind] */
export async function startVoiceCall(ticketId, kind = "voice") {
  const data = await withFriendlyError(
    request(`/tickets/${ticketId}/voice-calls`, {
      method: "POST",
      body: JSON.stringify({ consent: true, kind: kind === "video" ? "video" : "voice" }),
    }),
    "تماس برقرار نشد."
  );
  return normalizeCall(data.call ?? data);
}

export async function acceptVoiceCall(callId) {
  const data = await withFriendlyError(
    request(`/voice-calls/${callId}/accept`, {
      method: "POST",
      body: JSON.stringify({ consent: true }),
    }),
    "پاسخ به تماس انجام نشد."
  );
  return normalizeCall(data.call ?? data);
}

/** @param {"consent_declined" | undefined} reason */
export async function rejectVoiceCall(callId, reason) {
  return request(`/voice-calls/${callId}/reject`, {
    method: "POST",
    body: JSON.stringify(reason ? { reason } : {}),
  });
}

/** دوبار فرستادن بی‌خطر است */
export async function endVoiceCall(callId) {
  return request(`/voice-calls/${callId}/end`, { method: "POST" });
}

/** پایان تماس وقتی صفحه بسته می‌شود. keepalive یعنی درخواست بعد از بسته شدن صفحه هم می‌رود */
export function endVoiceCallOnUnload(callId) {
  try {
    fetch(getApiUrl(`/voice-calls/${callId}/end`), {
      method: "POST",
      credentials: "include",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => {});
  } catch {
    // ignore
  }
}

/** وضعیتِ فعلیِ یک تماس از سرور */
export async function getVoiceCall(callId) {
  const data = await request(`/voice-calls/${callId}`);
  return normalizeCall(data.call ?? data);
}

/** تماسِ زنده‌ی کاربر (در حال زنگ یا برقرار)، برای زبانه‌ای که تازه باز شده. null یعنی هیچ */
export async function getActiveVoiceCall() {
  try {
    const data = await request("/voice-calls/active");
    return normalizeCall(data?.call);
  } catch {
    return null;
  }
}

/** @param {string} [device] شناسه‌ی همین زبانه، تا دو زبانه هرگز یک هویت نداشته باشند */
export async function getVoiceCallToken(callId, device) {
  const q = device ? `?device=${encodeURIComponent(device)}` : "";
  const data = await withFriendlyError(
    request(`/voice-calls/${callId}/token${q}`),
    "اتصال تماس انجام نشد."
  );
  if (!data?.url || !data?.token) throw new Error("اتصال تماس انجام نشد.");
  return { url: data.url, token: data.token, room: data.room ?? null, identity: data.identity ?? null };
}

/**
 * آدرس پخش فایل ضبط. فایل از خود بک‌اند پخش می‌شود (با همان کوکی ورود)،
 * چون فضای ذخیره‌ی فایل از بیرون در دسترس نیست.
 */
export async function getVoiceCallRecordingUrl(callId) {
  const res = await apiFetch(`/voice-calls/${callId}/recording`);
  const body = await res.json().catch(() => ({}));
  if (res.status === 410 || body?.code === "RECORDING_GONE") {
    throw new Error("فایل این تماس دیگر نگه‌داری نمی‌شود");
  }
  if (res.status === 409 || body?.code === "RECORDING_NOT_READY") {
    throw new Error("فایل هنوز آماده نیست");
  }
  const path = body?.data?.path;
  const url = path ? getApiUrl(path) : body?.data?.url;
  if (!res.ok || !url) throw new Error("پخش صدا انجام نشد.");
  return { url, contentType: body.data.content_type ?? null };
}

/**
 * خود فایل ضبط، با کوکی ورود. پخش‌کننده‌ی پیام صوتی فایل را با fetch ساده می‌گیرد و کوکی
 * نمی‌فرستد، پس فایل همین‌جا گرفته می‌شود و نشانی blob به پخش‌کننده داده می‌شود.
 * @returns {Promise<string>} blob: URL — صدا زننده باید revoke کند
 */
export async function fetchVoiceCallRecordingBlobUrl(callId) {
  return URL.createObjectURL(await fetchVoiceCallRecordingBlob(callId));
}

/**
 * خود فایل ضبط به‌صورت Blob، با کوکی ورود. با download: true همان فایل با ?download=1
 * گرفته می‌شود تا سرور آن را «دانلود» ثبت کند. بررسی دسترسی همان است که برای پخش.
 * @returns {Promise<Blob>}
 */
export async function fetchVoiceCallRecordingBlob(callId, { download = false } = {}) {
  const { url } = await getVoiceCallRecordingUrl(callId);
  const target = download ? `${url}${url.includes("?") ? "&" : "?"}download=1` : url;
  const failMessage = download ? "دانلود فایل صوتی انجام نشد." : "پخش صدا انجام نشد.";
  const res = await fetch(target, { credentials: "include" });
  if (res.status === 410) throw new Error("فایل این تماس دیگر نگه‌داری نمی‌شود");
  if (!res.ok) throw new Error(failMessage);
  const raw = await res.blob();
  return raw.type ? raw : new Blob([raw], { type: "audio/ogg" });
}

/* ---------- تماس‌های یک گفت‌وگو، برای پیام‌های سیستمی ---------- */

/**
 * به سرور خبر می‌دهد که فایل ضبط به اشتراک گذاشته شد (برای دفتر دسترسی).
 * خطایش هرگز به کاربر نمی‌رسد.
 */
export function reportVoiceCallRecordingShared(callId) {
  apiFetch(`/voice-calls/${callId}/recording/shared`, { method: "POST" }).catch(() => {});
}

/** @type {Map<string, Promise<object[]>>} */
const callsByTicket = new Map();
/** the last list seen per chat, readable in the first render (call bubbles are there with the messages) */
const callsResolved = new Map();
const callsListeners = new Set();
const callsRetries = new Map();
const callsCacheKey = (ticketId) => `ticket_calls:${ticketId}`;

/** The server has answered for this chat: a call missing from the list is really not there. */
export function ticketVoiceCallsConfirmed(ticketId) {
  return callsResolved.has(String(ticketId));
}

/** Calls of a chat known right now (memory, else the copy saved on the phone); undefined if never loaded. */
export function getTicketVoiceCallsSync(ticketId) {
  const key = String(ticketId);
  if (callsResolved.has(key)) return callsResolved.get(key);
  const saved = getCacheSync(callsCacheKey(key), { allowStale: true });
  return Array.isArray(saved?.data) ? saved.data : undefined;
}

export function listTicketVoiceCalls(ticketId, { force = false } = {}) {
  const key = String(ticketId);
  if (!force && callsByTicket.has(key)) return callsByTicket.get(key);
  const p = request(`/tickets/${ticketId}/voice-calls`)
    .then((data) => {
      const list = Array.isArray(data) ? data : Array.isArray(data?.calls) ? data.calls : [];
      const calls = list.map(normalizeCall).filter(Boolean);
      callsResolved.set(key, calls);
      callsRetries.delete(key);
      setCache(callsCacheKey(key), calls).catch(() => {});
      return calls;
    })
    .catch(() => {
      callsByTicket.delete(key);
      // a failed request says nothing about the calls: rows and groups keep what is known, and it is asked again
      const tries = (callsRetries.get(key) || 0) + 1;
      callsRetries.set(key, tries);
      if (tries <= 3) setTimeout(() => invalidateTicketVoiceCalls(ticketId), tries * 3000);
      return getTicketVoiceCallsSync(key) ?? [];
    });
  callsByTicket.set(key, p);
  return p;
}

/** بعد از پایان تماس، فهرست همان گفت‌وگو دوباره گرفته شود */
export function invalidateTicketVoiceCalls(ticketId) {
  if (ticketId == null) return;
  callsByTicket.delete(String(ticketId));
  callsListeners.forEach((cb) => {
    try {
      cb(String(ticketId));
    } catch {
      // ignore
    }
  });
}

export function subscribeToTicketVoiceCallsInvalidation(cb) {
  callsListeners.add(cb);
  return () => callsListeners.delete(cb);
}

export function isVoiceCallSystemMessage(message) {
  return message?.system === "VOICE_CALL";
}

/* ---------- تنظیم پزشک ---------- */

export async function getVoiceCallSettings() {
  try {
    const data = await request("/voice-call/settings");
    return typeof data?.patient_can_call === "boolean"
      ? { patientCanCall: data.patient_can_call }
      : null;
  } catch {
    return null;
  }
}

export async function updateVoiceCallSettings({ patientCanCall }) {
  const data = await request(
    "/voice-call/settings",
    { method: "PUT", body: JSON.stringify({ patient_can_call: patientCanCall }) },
    "ذخیره نشد."
  );
  return {
    patientCanCall: typeof data?.patient_can_call === "boolean" ? data.patient_can_call : patientCanCall,
  };
}
