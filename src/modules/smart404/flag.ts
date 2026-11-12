import { useEffect, useState } from 'react';

const STORAGE_KEY = 'p24_smart404';
export const SMART404_QUERY = 'smart404';

/**
 * Opt-in per browser: `?smart404=1` (design A) or `?smart404=2` (design B) turns the smart 404 preview on (kept in
 * localStorage), `?smart404=0` turns it off. Off for everyone else; any error → off. Read only in the browser, after mount.
 */
export type Smart404Variant = 'a' | 'b';
const VARIANTS: Record<string, Smart404Variant> = { '1': 'a', '2': 'b' };

export const smart404Variant = (search?: string): Smart404Variant | undefined => {
  try {
    const fromUrl = new URLSearchParams(search ?? window.location.search).get(SMART404_QUERY);
    if (fromUrl && VARIANTS[fromUrl]) window.localStorage.setItem(STORAGE_KEY, fromUrl);
    else if (fromUrl === '0') window.localStorage.removeItem(STORAGE_KEY);
    return VARIANTS[window.localStorage.getItem(STORAGE_KEY) ?? ''];
  } catch {
    return undefined;
  }
};

export const isSmart404On = (search?: string): boolean => !!smart404Variant(search);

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

/** The chosen design, read after mount (the page itself only mounts when the flag is on). */
export const useSmart404Variant = (): Smart404Variant => {
  // the page is drawn in the browser only (`ssr: false`): the stored choice is readable on the first render, no A-then-B frame
  const [variant] = useState<Smart404Variant>(() => (typeof window === 'undefined' ? 'a' : smart404Variant() ?? 'a'));
  return variant;
};
