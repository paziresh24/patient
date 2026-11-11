/**
 * The call page the Android app opens in its own screen when the phone is locked (/_/calls/lock).
 * Chrome never shows over the lock screen and this screen has no login, so the ring push carries a grant for this
 * one call (in the URL fragment). Every request of this page sends it as X-Call-Grant; the backend accepts it only on
 * that call's own routes. Nothing else of the messenger runs here.
 */

/** call id from ?call=, grant from #g= ; null when either is missing */
export function readLockParams(search, hash) {
  const callId = Number(new URLSearchParams(search || "").get("call"));
  const grant = new URLSearchParams(String(hash || "").replace(/^#/, "")).get("g");
  if (!(callId > 0) || !grant || grant.length > 512) return null;
  return { callId, grant };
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
