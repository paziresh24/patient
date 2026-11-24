/**
 * Who gets the lean home (docs/performance.md §۳.۳۰). Decided on the server, from what is the same for every
 * visitor of a host (the HTML of `/` is shared by the CDN): anything else falls back to the full home, which is
 * exactly today's page.
 *
 * - Locale: only `fa`. The lean parts are rendered in Persian; `/en` keeps the full page.
 * - Theme config (`theme-config:<host>`, partner sites): the lean page draws the logo/shortcuts/SEO line/app banner on
 *   the server once and hydrates header/footer/bottom nav before the config reaches the client store, so only a
 *   config that changes nothing they draw qualifies: every key equals the default (useCustomize), except the few
 *   only the client reads later (`oauth` → login modal, `shortcuts` only drawn when `homePageShortcuts` is on).
 *   Every partner host (partnerKey, own title/logo/background/menus…) → full page.
 * - `?partner:title=` in the URL → full page (it changes the <title>).
 * - `?suggest=1` (the home-screen search widget) → full page: its box opens the suggestions ready to type and drops
 *   the parameter (suggestion.tsx); the lean search island does not do that.
 * The client adds its own rule (leanHome.tsx): doctors, the app's web view and the new app shell hand over to the
 * full page right after load.
 */
import { DEFAULT_THEME_CONFIG } from '@/common/hooks/useCustomize';

/** Keys only the client reads, after the islands hydrated (or never on the lean parts). */
const CLIENT_ONLY_KEYS = new Set(['oauth', 'shortcuts']);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const isLeanTheme = (themeConfig: Record<string, unknown> | null | undefined): boolean => {
  if (!themeConfig || typeof themeConfig !== 'object') return true;
  const defaults = DEFAULT_THEME_CONFIG as Record<string, unknown>;
  for (const [key, value] of Object.entries(themeConfig)) {
    if (CLIENT_ONLY_KEYS.has(key)) continue;
    if (key === 'homePageShortcuts') {
      if (value) return false;
      continue;
    }
    if (key in defaults ? !same(value, defaults[key]) : value !== undefined && value !== null && value !== false && value !== '')
      return false;
  }
  return true;
};

export const isLeanHomeRequest = (input: {
  locale?: string;
  defaultLocale?: string;
  themeConfig?: Record<string, unknown> | null;
  query?: Record<string, unknown>;
}): boolean => {
  const locale = input.locale ?? input.defaultLocale ?? 'fa';
  if (locale !== 'fa') return false;
  if (input.query && input.query['partner:title'] !== undefined) return false;
  if (input.query && input.query.suggest === '1') return false;
  return isLeanTheme(input.themeConfig);
};
