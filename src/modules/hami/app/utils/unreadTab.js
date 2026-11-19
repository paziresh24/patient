export const countUnreadChats = (tickets) =>
  tickets.filter((t) => Number(t.unread_count) > 0 || t.marked_unread === true).length;

/** The unread tab has every unread chat the server counted: no next page can add one. */
export function unreadTabComplete(filter, archiveView, server, tickets) {
  return filter !== "all" && !archiveView && server != null && countUnreadChats(tickets) >= server.total;
}
