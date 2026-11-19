export const countUnreadChats = (tickets) =>
  tickets.filter((t) => Number(t.unread_count) > 0 || t.marked_unread === true).length;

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
