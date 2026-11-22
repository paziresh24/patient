const FLAG_NAME = 'p24_rules_preview';
const QUERY_NAME = 'rules_preview';

/**
 * Opt-in per browser: `?rules_preview=1` shows the new /rules/ page, `=0` hides it again.
 * Until it is approved, everyone else gets the site's 404 page at /rules/, as before.
 */
export const isRulesPreviewOn = (search?: string): boolean => {
  try {
    const fromUrl = new URLSearchParams(search ?? (typeof window !== 'undefined' ? window.location.search : '')).get(QUERY_NAME);
    if (fromUrl === '1') window.localStorage.setItem(FLAG_NAME, '1');
    else if (fromUrl === '0') window.localStorage.removeItem(FLAG_NAME);
    return window.localStorage.getItem(FLAG_NAME) === '1';
  } catch {
    return false;
  }
};
