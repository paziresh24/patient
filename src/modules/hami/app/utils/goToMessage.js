import { toBrowserPath } from "./hamiPaths";

/**
 * Waits for the message to be on the screen, then scrolls to it and flashes it,
 * the way tapping the pinned message or a quote does (MessageList listens for this event).
 */
export function highlightMessageWhenReady(messageId) {
  const mid = String(messageId);
  let tries = 0;
  const look = () => {
    const el = document.querySelector(`[data-message-id="${CSS.escape(mid)}"]`);
    if (el) {
      window.dispatchEvent(new CustomEvent("hami:highlight-message", { detail: { id: mid } }));
      return;
    }
    tries += 1;
    if (tries < 25) window.setTimeout(look, 200);
  };
  window.setTimeout(look, 250);
}

/**
 * Takes the user to a message inside its chat (from the player bar or the floating video circle).
 * The chat restores its own scroll after it opens, so the message is kept centered for a moment.
 */
export function goToMessage(router, { ticketId, messageId }) {
  if (!ticketId) return;
  const q = messageId != null ? `?m=${encodeURIComponent(messageId)}` : "";
  router.push(`${toBrowserPath(`/chats/${ticketId}`)}${q}`);
  if (messageId != null) highlightMessageWhenReady(messageId);
}
