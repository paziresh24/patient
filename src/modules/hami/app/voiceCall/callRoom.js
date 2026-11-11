/** Where the call room goes when the call is over: back to that chat (the notification link carries ?ticket=). */
export function chatPathAfterCall(ticketId) {
  const id = String(ticketId ?? "");
  return /^\d{1,12}$/.test(id) ? `/chats/${id}` : "/chats";
}

/**
 * LiveKit room options. disconnectOnPageLeave is off: the speaker button opens the app link (p24push://call/route),
 * which fires beforeunload without leaving the page, and LiveKit left the room on it — the call reconnected, and on a
 * later tap dropped. A real page leave is handled by the provider's own pagehide handler.
 */
export function callRoomOptions(audioCaptureDefaults) {
  return { adaptiveStream: true, dynacast: true, audioCaptureDefaults, disconnectOnPageLeave: false };
}

/**
 * The speaker state after (re)joining the room. In the app the route is the phone's own (Telecom) and outlives a
 * reconnect, so the button keeps showing it; in a browser a new room plays on the default output again.
 */
export function speakerAfterJoin(prevSpeaker, inApp) {
  return inApp ? !!prevSpeaker : false;
}

/**
 * The provider's state after an update. IDLE replaces the state: merged into it, the last call's startedAt and
 * speaker leaked into the next call (its timer started minutes in, the app's speaker showed on).
 */
export function applyPatch(prev, patch, idle) {
  if (typeof patch === "function") return patch(prev);
  return patch === idle ? idle : { ...prev, ...patch };
}

/** The state a call's view builds on: the same call keeps its own (timer, speaker), another one starts from idle. */
export function stateForCall(prev, call, idle) {
  const same = call?.id != null && prev?.call?.id != null && String(prev.call.id) === String(call.id);
  return same ? prev : idle;
}

/**
 * The app's call tag (p24call) belongs to one call: "call:hami-<id>". With no call known yet the tag is kept
 * (the room page reads it before the call is loaded); for another call it is stale.
 */
export function tagMatchesCall(tag, callId) {
  if (!tag) return false;
  if (callId == null) return true;
  const m = /-(\d+)$/.exec(String(tag));
  return !m || m[1] === String(callId);
}
