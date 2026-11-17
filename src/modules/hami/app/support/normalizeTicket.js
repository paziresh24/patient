import { isSupportMode } from "./mode";

/**
 * The support backend's ticket list speaks a little differently from Hami's: no unread counter (a `seen`
 * flag instead) and the opening text rather than the last message. The list is written for Hami's shape.
 */
export function normalizeSupportTicket(ticket) {
  if (!ticket || !isSupportMode()) return ticket;
  return {
    ...ticket,
    unread_count: ticket.unread_count ?? (ticket.seen === false ? 1 : 0),
    last_message_content: ticket.last_message_content ?? ticket.first_message_content ?? null,
  };
}
