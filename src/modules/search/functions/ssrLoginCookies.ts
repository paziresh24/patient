import { Params, search } from '@/common/apis/services/search/search';
import { logger } from '@/common/utils/logger';

/**
 * DR-02 — let the server render of the search page ask search AS the visitor, so a logged-in
 * visitor's first paint is already their own list (without it the server asks anonymously and only
 * the browser's later calls are personal).
 *
 * ⚠️ Ordering constraint: the HTML of `www.paziresh24.com/s/*` is cached by the CDN and shared between
 * visitors. This may only be switched on AFTER the CDN rule for `/s/*` keys on the three login cookies
 * below; before that, one visitor's personal page would be served to others.
 */

export type SsrLoginCookieHeaders = { Cookie: string; Origin: string };

// The only host whose CDN rule is (to be) keyed on the login cookies. The same pods also serve the
// apex, the second site, the platform host and partner hosts — none of them may forward.
const PERSONAL_SSR_HOST = 'www.paziresh24.com';

// Exactly the cookies the search gateway reads identity from, and exactly the ones the CDN keys the
// search API cache on. Forwarding anything else would split that cache or leak unrelated cookies.
const LOGIN_COOKIE_NAMES = ['token', 'gozargah_token', 'gozargah-token'] as const;

// Printable ASCII without the characters a cookie value cannot carry (RFC 6265 cookie-octet).
const SAFE_COOKIE_VALUE = /^[\x21\x23-\x2B\x2D-\x3A\x3C-\x5B\x5D-\x7E]+$/;

// The personal call is an extra: a slow one may cost the page at most this before it falls back to
// the anonymous list. In the range of the other server-side calls here (2–5 s); the anonymous call
// itself keeps having no timeout, as before.
export const SSR_LOGIN_COOKIE_SEARCH_TIMEOUT_MS = 3000;

export const isSsrLoginCookieForwardingEnabled = (value: unknown): boolean => value === 'true';

export const buildSsrLoginCookieHeaders = ({
  enabled,
  host,
  brandHost,
  cookieHeader,
}: {
  enabled: boolean;
  /** Raw `Host` request header. */
  host: unknown;
  /** Raw `x-brand-identity` request header (it overrides the host elsewhere in the app). */
  brandHost?: unknown;
  /** Raw `Cookie` request header. */
  cookieHeader: unknown;
}): SsrLoginCookieHeaders | null => {
  if (!enabled) return null;
  if (host !== PERSONAL_SSR_HOST) return null;
  if (brandHost !== undefined && brandHost !== '' && brandHost !== PERSONAL_SSR_HOST) return null;

  const raw = Array.isArray(cookieHeader) ? cookieHeader.join(';') : cookieHeader;
  if (typeof raw !== 'string' || !raw) return null;

  const found = new Map<string, string>();
  for (const pair of raw.split(';')) {
    const separator = pair.indexOf('=');
    if (separator < 1) continue;
    const name = pair.slice(0, separator).trim();
    if (!(LOGIN_COOKIE_NAMES as readonly string[]).includes(name)) continue;
    // Raw value, not decoded: the CDN cache key and the gateway both see what the browser sent.
    const value = pair.slice(separator + 1).trim();
    if (!SAFE_COOKIE_VALUE.test(value)) continue;
    // Two different values for one login cookie: which one the CDN and the gateway would pick is
    // not ours to guess, so the visitor is treated as anonymous.
    if (found.has(name) && found.get(name) !== value) return null;
    found.set(name, value);
  }
  if (!found.size) return null;

  return {
    Cookie: LOGIN_COOKIE_NAMES.filter(name => found.has(name))
      .map(name => `${name}=${found.get(name)}`)
      .join('; '),
    // The gateway accepts identity only with the site's own Origin. Never send Authorization.
    Origin: `https://${PERSONAL_SSR_HOST}`,
  };
};

/**
 * The server-side search call of the search page. Without personal headers this is the same call as
 * before. With them, any failure of the personal call (error status, timeout, network) falls back to
 * that same anonymous call, so a logged-in visitor never gets an error an anonymous one would not.
 */
export const searchForSsr = async (params: Params, personalHeaders: SsrLoginCookieHeaders | null) => {
  if (!personalHeaders) return search(params);
  try {
    return await search({ ...params, headers: personalHeaders, timeout: SSR_LOGIN_COOKIE_SEARCH_TIMEOUT_MS });
  } catch (error) {
    // The error object is never logged or rethrown: it carries the request headers, i.e. the visitor's
    // login cookie. Only its code and status are — without them a personal call that keeps failing
    // looks exactly like an anonymous page for a visitor without history.
    const failure = error as { code?: unknown; response?: { status?: unknown } } | null;
    logger.warn('SearchSSR', 'personal search failed, anonymous fallback', {
      code: typeof failure?.code === 'string' ? failure.code : undefined,
      status: typeof failure?.response?.status === 'number' ? failure.response.status : undefined,
    });
    return search(params);
  }
};
