/**
 * The search card's in-person button goes straight to the booking page (owner 2026-11-08). When that booking page then
 * says the doctor is full and the visitor closes it (Back, or the sheet's close), they belong back on their search
 * results, not on the doctor's profile (owner 2026-11-11: «از کارد سرچ … وقتی بک میزنه نباید بره» تو پروفایل؛ «اگر تو
 * پروفایل وارد مطبه بشه و باز نباشه طبیعیه برگرده تو پروفایل»).
 *
 * The card always reaches the booking page by a client-side navigation, so the mark lives in this page's memory only:
 * any full load (a reload, another site, a new tab, a link opened directly) starts without it and keeps the profile.
 */
const FRESH_MS = 30 * 60 * 1000;
let mark: { slug: string; at: number } | null = null;

const bare = (slug: unknown) => {
  const s = String(slug ?? '').trim();
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Called by the search card right before it leaves for this doctor's booking page. */
export const markFromSearchCard = (slug: unknown, now = Date.now()) => {
  const s = bare(slug);
  mark = s ? { slug: s, at: now } : null;
};

/** Whether this page reached this doctor's booking page from the search card (recently, without a full load since). */
export const cameFromSearchCard = (slug: unknown, now = Date.now()): boolean => {
  const s = bare(slug);
  return !!mark && !!s && mark.slug === s && now - mark.at >= 0 && now - mark.at < FRESH_MS;
};

/** For tests: forget the mark, as a full page load does. */
export const clearFromSearchCard = () => {
  mark = null;
};

/** The sheet's own history entry is the one on top (useSheetHistory pushes it with this state). */
const onSheetEntry = () => !!(window.history.state as { __p24sheets?: unknown } | null)?.__p24sheets;

/**
 * One step back to the search results once the closing sheet's own history entry is gone. On a phone the sheet sits on
 * its own entry: Back has already popped it, the close button pops it a moment later — going back before that would
 * only land on the booking page again. On desktop there is no such entry and it goes back at once. If Back did not
 * leave this page (no earlier entry), the visitor goes where they always went: `fallback` (the profile).
 */
export const backToSearchAfterSheet = (fallback: () => void, tries = 20) => {
  if (onSheetEntry() && tries > 0) {
    window.setTimeout(() => backToSearchAfterSheet(fallback, tries - 1), 50);
    return;
  }
  const from = window.location.href;
  window.history.back();
  window.setTimeout(() => {
    if (window.location.href === from) fallback();
  }, 600);
};

/** The «نوبت پزشک پر شده است» sheet closed: back to the search results when the card sent the visitor, else `toProfile`. */
export const leaveFullDoctor = (slug: unknown, toProfile: () => void) => {
  if (cameFromSearchCard(slug)) {
    mark = null; // used once
    backToSearchAfterSheet(toProfile);
  } else toProfile();
};
