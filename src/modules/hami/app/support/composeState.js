/**
 * What the owner sees instead of the message bar, as the support site decides it (TicketsPage → chat-input-section):
 * a viewer cannot write; a closed request that cannot be reopened says so; a request closed more than five days
 * ago is old. Everything else (open, or closed recently) keeps the message bar: writing again reopens it.
 */
export const OLD_CLOSED_DAYS = 5;

export const SUPPORT_NOTICE = {
  viewer: "شما به عنوان مشاهده‌کننده دسترسی به ارسال پیام ندارید.",
  cannotReopen: "این گفتگو امکان بازگشایی ندارد.",
  oldClosed: "این گفتگو قدیمی است و امکان بازگشایی ندارد.",
};

/** @returns {string|null} the notice to show instead of the message bar, or null to show it */
export function supportComposeNotice(ticket, now = Date.now()) {
  if (!ticket) return null;
  if (ticket.is_viewer) return SUPPORT_NOTICE.viewer;
  const isOwner = ticket.view_reason === "owner";
  if (!isOwner) return null;
  if (ticket.can_open === false) return SUPPORT_NOTICE.cannotReopen;
  if (ticket.ticket_status === 5 && ticket.status_changed_at) {
    const changed = new Date(ticket.status_changed_at).getTime();
    if (Number.isFinite(changed) && changed < now - OLD_CLOSED_DAYS * 24 * 60 * 60 * 1000) return SUPPORT_NOTICE.oldClosed;
  }
  return null;
}
