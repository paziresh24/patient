import { toBrowserPath } from "./hamiPaths";

/**
 * Takes the user to a message inside its chat (from the player bar or the floating video circle).
 * The chat restores its own scroll after it opens, so the message is kept centered for a moment.
 */
export function goToMessage(router, { ticketId, messageId }) {
  if (!ticketId) return;
  const q = messageId != null ? `?m=${encodeURIComponent(messageId)}` : "";
  router.push(`${toBrowserPath(`/chats/${ticketId}`)}${q}`);
  if (messageId == null) return;
  const mid = String(messageId);
  let tries = 0;
  const keep = () => {
    const el = document.querySelector(`[data-message-id="${CSS.escape(mid)}"]`);
    if (el) el.scrollIntoView({ block: "center" });
    tries += 1;
    if (tries < 12) window.setTimeout(keep, 200);
  };
  window.setTimeout(keep, 250);
}
