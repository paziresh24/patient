import { useEffect, useState } from 'react';

/**
 * The owner's personal preview of the redesigned mobile menu on production (2026-11-24):
 * `?menu_v2_navid=1` shows it and is remembered in this browser (navigation inside the site drops the query);
 * `?menu_v2_navid=0` forgets it. Everyone else keeps today's menu. Presentation only: same links, same data.
 */
export const MENU_V2_PARAM = 'menu_v2_navid';
export const MENU_V2_KEY = 'p24_menu_v2_navid';

export const readMenuV2Preview = (): boolean => {
  try {
    const param = new URLSearchParams(window.location.search).get(MENU_V2_PARAM);
    if (param === '1') window.localStorage.setItem(MENU_V2_KEY, '1');
    else if (param === '0') window.localStorage.removeItem(MENU_V2_KEY);
    return window.localStorage.getItem(MENU_V2_KEY) === '1';
  } catch {
    return false;
  }
};

/** false on the server and on the first client render (no hydration mismatch), then true only for the owner's browser. */
export const useMenuV2 = () => {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(readMenuV2Preview()), []);
  return on;
};
