const time = (t) => new Date(t?.updated_at || 0).getTime();

/**
 * How far back in time the paged chat list really reaches. The server does not page by `updated_at` (a chat
 * last touched weeks ago can come in page 3 among yesterday's chats), but the list is sorted by it: such a row
 * sank to the bottom of what is loaded and kept sinking with every page (the «نسخه‌یار» chat and the
 * announcements row, 2026-11-19). The frontier is the age the last fetched page has covered — all but its
 * oldest quarter, so one or two stray rows do not drag it back.
 */
export function pageFrontier(page) {
  const times = (page || []).filter((t) => !t?.is_pinned).map(time).filter((n) => n > 0).sort((a, b) => b - a);
  if (!times.length) return null;
  return times[Math.floor((times.length - 1) * 0.75)];
}

/** While older pages are still to come, a row older than the frontier waits for the page that reaches its date. */
export function withinFrontier(list, frontier) {
  if (frontier == null) return list;
  return list.filter((t) => t?.is_pinned || time(t) >= frontier);
}
