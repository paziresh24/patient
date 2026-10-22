/** Tickets the user has opened / marked read this session (until a new incoming message). */
const locallyReadTicketIds = new Set();

export function markTicketLocallyRead(ticketId) {
  const id = Number(ticketId);
  if (!id || Number.isNaN(id)) return;
  locallyReadTicketIds.add(id);
}

export function clearTicketLocallyRead(ticketId) {
  const id = Number(ticketId);
  if (!id || Number.isNaN(id)) return;
  locallyReadTicketIds.delete(id);
}

export function isTicketLocallyRead(ticketId) {
  const id = Number(ticketId);
  return id > 0 && !Number.isNaN(id) && locallyReadTicketIds.has(id);
}

export function applyLocalReadToTicket(ticket) {
  if (!ticket || !isTicketLocallyRead(ticket.id)) return ticket;
  if ((Number(ticket.unread_count) || 0) === 0 && ticket.seen) return ticket;
  return { ...ticket, unread_count: 0, seen: true };
}

export function applyLocalReadToTickets(tickets) {
  if (!Array.isArray(tickets) || locallyReadTicketIds.size === 0) return tickets;
  let changed = false;
  const next = tickets.map((ticket) => {
    const patched = applyLocalReadToTicket(ticket);
    if (patched !== ticket) changed = true;
    return patched;
  });
  return changed ? next : tickets;
}
