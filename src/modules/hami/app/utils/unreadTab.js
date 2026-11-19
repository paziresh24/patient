export const countUnreadChats = (tickets) =>
  tickets.filter((t) => Number(t.unread_count) > 0 || t.marked_unread === true).length;

export const countUnreadMessages = (tickets) =>
  tickets.reduce((sum, t) => sum + (Number(t.unread_count) > 0 ? Number(t.unread_count) : 0), 0);

/**
 * The unread tab has every unread message the server counts (`/tickets/unread-count`, the bottom-nav badge):
 * no older page can add one. The list's own paging cannot tell — it always answers «one more page»
 * (totalPages = page + 1) — so without this the tab pages back through the whole history.
 * `total` undefined = still asking, null = the count is unavailable.
 */
export function unreadMessagesComplete(filter, archiveView, total, tickets) {
  return filter !== "all" && !archiveView && typeof total === "number" && countUnreadMessages(tickets) >= total;
}

/** The unread tab has every unread chat the server counted: no next page can add one. */
export function unreadTabComplete(filter, archiveView, server, tickets) {
  return filter !== "all" && !archiveView && server != null && countUnreadChats(tickets) >= server.total;
}

/**
 * A fresh page 1 while more pages are on screen: they stay only if this visit fetched them (back from a
 * chat deep in the list). Pages restored from the device's saved list are replaced, as hami-front does.
 */
export function keepLoadedPages({ isFirstPage, more, page, restoredFromDevice }) {
  return Boolean(isFirstPage && more && page > 1 && !restoredFromDevice);
}
