import { useEffect, useState } from 'react';

/**
 * Personal preview switch for the redesigned mobile filter sheet (MobileFilterSheet).
 *
 * Off for everyone by default. A viewer opts in for their own browser with `?filter_sheet_navid=1` on any page
 * (kept in localStorage + a cookie) and opts out with `?filter_sheet_navid=0`. This is deliberately a separate key
 * from `visit_price_preview` / `doctor_card_v2`, so those links never load the new sheet.
 * Client only: false on the server and on the first client render, so the server HTML is identical for every visitor.
 */
export const FILTER_SHEET_PARAM = 'filter_sheet_navid';
const COOKIE_RE = new RegExp(`(?:^|;\\s*)${FILTER_SHEET_PARAM}=on`);

function write(on: boolean) {
  try {
    if (on) window.localStorage.setItem(FILTER_SHEET_PARAM, 'on');
    else window.localStorage.removeItem(FILTER_SHEET_PARAM);
  } catch {
    /* storage blocked: the cookie still carries it */
  }
  document.cookie = on ? `${FILTER_SHEET_PARAM}=on; path=/; max-age=2592000; samesite=lax` : `${FILTER_SHEET_PARAM}=; path=/; max-age=0`;
}

export function isFilterSheetPreviewOn(): boolean {
  if (typeof window === 'undefined') return false;
  const q = new URLSearchParams(window.location.search).get(FILTER_SHEET_PARAM);
  if (q === '1' || q === 'on') write(true);
  if (q === '0' || q === 'off') write(false);
  try {
    if (window.localStorage.getItem(FILTER_SHEET_PARAM) === 'on') return true;
  } catch {
    /* ignore */
  }
  return COOKIE_RE.test(document.cookie);
}

export function useFilterSheetPreview() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(isFilterSheetPreviewOn()), []);
  return on;
}
