/**
 * The call page the Android app opens in its own screen when the phone is locked (/_/calls/lock).
 * Chrome never shows over the lock screen and this screen has no login, so the ring push carries a short-lived grant
 * for this one call. The app hands it to this page through its bridge (never in the address, so no script, log or
 * history sees it). Every request sends it as X-Call-Grant; the backend accepts it only on that call's own routes.
 */

/** call id from ?call= ; null when missing */
export function readCallId(search) {
  const callId = Number(new URLSearchParams(search || "").get("call"));
  return callId > 0 ? callId : null;
}

/** the grant from the app's bridge state; null when it is not a usable one */
export function grantFrom(state) {
  const g = state?.grant;
  return typeof g === "string" && g.length > 0 && g.length <= 512 ? g : null;
}

/** the app says the call is over (hung up on the phone, a headset, the notification…) */
export function isOver(state) {
  return ["ended", "declined", "missed"].includes(state?.state);
}

/** LiveKit identity suffix: the backend takes only [a-z0-9]{1,24} */
export function deviceId(random = Math.random) {
  let s = "lock";
  while (s.length < 16) s += Math.floor(random() * 36).toString(36);
  return s;
}

/**
 * a request of this page: the grant instead of a login, never the cookies.
 * api = { url: path → full URL (the messenger's getApiUrl), fetch }
 */
export async function grantRequest(api, grant, path, { method = "GET", body } = {}) {
  const res = await api.fetch(api.url(path), {
    method,
    credentials: "omit",
    headers: { "Content-Type": "application/json", "X-Call-Grant": grant },
    body: body == null ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || String(data?.status ?? "").toUpperCase() === "ERROR") {
    const err = new Error(data?.message || "اتصال تماس انجام نشد.");
    err.status = res.status;
    throw err;
  }
  return data?.data ?? data;
}

/** accept (a second accept of the same call is fine: the app may already have told the server), then the room token */
export async function joinInfo(api, grant, callId, device) {
  try {
    await grantRequest(api, grant, `/voice-calls/${callId}/accept`, { method: "POST", body: { consent: true } });
  } catch (err) {
    if (err.status !== 409) throw err;
  }
  const t = await grantRequest(api, grant, `/voice-calls/${callId}/token?device=${encodeURIComponent(device)}`);
  if (!t?.url || !t?.token) throw new Error("اتصال تماس انجام نشد.");
  return { url: t.url, token: t.token };
}

export function endCall(api, grant, callId) {
  return grantRequest(api, grant, `/voice-calls/${callId}/end`, { method: "POST" }).catch(() => null);
}

/** mm:ss of a running call */
export function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
