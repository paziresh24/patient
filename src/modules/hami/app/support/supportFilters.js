/**
 * The support site's list filters for patients and doctors (FilterSidebar): a keyword in the title, the request's
 * status (open 0, answered 1, closed 5) and a period. They become query parameters of GET /tickets.
 */
export const SUPPORT_STATUS_OPTIONS = [
  { id: 0, label: "باز" },
  { id: 1, label: "پاسخ داده شده" },
  { id: 5, label: "بسته شده" },
];

export const SUPPORT_PERIOD_OPTIONS = [
  { id: "7", label: "۷ روز اخیر", days: 7 },
  { id: "30", label: "۳۰ روز اخیر", days: 30 },
  { id: "90", label: "۳ ماه اخیر", days: 90 },
  { id: "365", label: "یک سال اخیر", days: 365 },
];

export const EMPTY_SUPPORT_FILTERS = { keyword: "", statuses: [], period: null };

export function countSupportFilters(f) {
  if (!f) return 0;
  return (f.keyword?.trim() ? 1 : 0) + (f.statuses?.length ? 1 : 0) + (f.period ? 1 : 0);
}

/** Adds the filters to the list's query, as the support site names them. */
export function applySupportFilters(params, f, now = Date.now()) {
  if (!f) return params;
  const keyword = f.keyword?.trim();
  if (keyword) params.set("keyword", keyword);
  if (f.statuses?.length) params.set("ticket_statuses", f.statuses.join(","));
  const period = SUPPORT_PERIOD_OPTIONS.find((p) => p.id === f.period);
  if (period) {
    const from = new Date(now - period.days * 24 * 60 * 60 * 1000);
    from.setHours(0, 0, 0, 0);
    params.set("from_date", String(Math.floor(from.getTime() / 1000)));
    params.set("to_date", String(Math.floor(now / 1000)));
  }
  return params;
}
