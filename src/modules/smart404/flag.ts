import { useEffect, useState } from 'react';

const STORAGE_KEY = 'p24_smart404';
export const SMART404_QUERY = 'smart404';

/**
 * Opt-in per browser: `?smart404=1` turns the smart 404 preview on (kept in localStorage), `?smart404=0` turns it off.
 * Off for everyone else; any error → off. Read only in the browser, after mount.
 */
export const isSmart404On = (search?: string): boolean => {
  try {
    const fromUrl = new URLSearchParams(search ?? window.location.search).get(SMART404_QUERY);
    if (fromUrl === '1') window.localStorage.setItem(STORAGE_KEY, '1');
    else if (fromUrl === '0') window.localStorage.removeItem(STORAGE_KEY);
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

export const turnSmart404Off = () => {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // nothing to do: the flag is off when storage is unavailable
  }
};

/** `false` on the server and on the first client render (same HTML for everyone); the flag after mount. */
export const useSmart404Flag = (): boolean => {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(isSmart404On()), []);
  return on;
};
