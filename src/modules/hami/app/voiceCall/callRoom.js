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
