/**
 * What the support web services can do, as the messenger sees it.
 *
 * Hami's backend has features the support backend never had (stories, announcements, voice calls, health
 * records, smart intake, …). On the support pages those are off: their buttons are hidden (canUse) and,
 * as a safety net, a call to a path the support backend does not serve is answered here with a 404
 * and never leaves the phone (isServedBySupport) — so a missed button costs a quiet empty state, not a
 * burst of failed requests or a login prompt.
 */
import { isSupportMode } from "./mode";

/** Feature switches of support mode. Anything not listed here is off. */
export const SUPPORT_CAPABILITIES = Object.freeze({
  tickets: true, // list, open, reply
  attachments: true, // sent with the message (multipart), not presigned
  messageEdit: true, // PUT/DELETE /messages/:id
  quotes: true,
  // support has no WebSocket: new messages come from polling the list and the open chat
  polling: true,
  realtimeSocket: false,
  stories: false,
  announcements: false,
  voiceCalls: false,
  quickReplies: false, // a staff tool
  healthRecord: false,
  smartIntake: false,
  autoReply: false,
  ticketTransfer: false,
  ownerTrust: false,
  externalReferral: false,
  clinicalCopilot: false,
  blockUser: false, // a staff tool
  pinnedMessage: false, // a message pinned in a chat (not the pinned request in the list: that one works)
  messageForward: false,
  messageReport: false,
  push: false,
  search: false, // the Hami chat search endpoints are not support's (the bell takes its place in the header)
  markSeen: false, // «mark as read / unread»: support has no such call
  archive: false,
  bulkSelect: false, // multi-select exists for mark-read / archive / delete
  ticketClose: false, // closing is the agent's, not the owner's
  banners: false, // «turn on notifications», «SMS is off» and the like
  tips: false, // the online-visit welcome card / tip under the header
  ticketDataTags: false, // the strip of tracking code, send-on-Enter, …
  userProfile: false, // opening a person's Hami profile from an avatar or the header
  assistantDrawer: false, // the patient-app widgets drawer and the chat-recovery dock
  ticketRename: false,
  ticketDelete: false, // admins only on the support backend
  chatLifecycleSettings: false,
});

/** Is this messenger feature on for the page the user is on? Hami pages: always. */
export function canUse(feature) {
  return !isSupportMode() || SUPPORT_CAPABILITIES[feature] === true;
}

const ID = "[^/]+";
/** [method, path] the support backend serves for people (not staff). Path is relative to the API base. */
const SERVED_BY_SUPPORT = [
  ["GET", /^\/tickets$/],
  ["POST", /^\/tickets$/],
  ["GET", /^\/tickets\/topics$/],
  ["POST", /^\/tickets\/triage$/],
  ["GET", /^\/tickets\/inputs$/],
  ["GET", /^\/tickets\/inputs\/status$/],
  ["GET", new RegExp(`^/tickets/${ID}$`)],
  ["POST", new RegExp(`^/tickets/${ID}$`)],
  ["PUT", new RegExp(`^/tickets/${ID}$`)],
  ["GET", new RegExp(`^/tickets/${ID}/inputs$`)],
  ["POST", new RegExp(`^/tickets/${ID}/pin$`)],
  ["DELETE", new RegExp(`^/tickets/${ID}/pin$`)],
  ["PUT", new RegExp(`^/messages/${ID}$`)],
  ["DELETE", new RegExp(`^/messages/${ID}$`)],
  ["POST", new RegExp(`^/messages/${ID}/feedback$`)],
  ["GET", /^\/notifications$/],
  ["POST", /^\/notifications\/mark-as-read$/],
  ["GET", /^\/permissions\/can-participate$/],
  ["GET", new RegExp(`^/site-config/${ID}$`)],
  ["GET", /^\/systemDefaults$/],
  ["GET", new RegExp(`^/capabilities/${ID}/me$`)],
  ["GET", /^\/surveys$/],
  ["POST", /^\/auth\/logout$/],
];

/** Does the support backend serve this call? `path` has no base, no query: «/tickets/12». */
export function isServedBySupport(method, path) {
  const m = String(method || "GET").toUpperCase();
  const p = path.replace(/\/+$/, "") || "/";
  return SERVED_BY_SUPPORT.some(([verb, re]) => verb === m && re.test(p));
}

/** The answer a call gets when support does not serve it. */
export function unsupportedResponse() {
  return new Response(JSON.stringify({ status: "UNSUPPORTED", message: "این امکان در پشتیبانی فعال نیست." }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });
}
