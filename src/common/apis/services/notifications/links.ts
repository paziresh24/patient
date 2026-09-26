/** Shiraze's own site is off-platform; its notifications open the in-platform launcher instead. */
export const SHIRAZE_LAUNCHER_URL = 'https://www.paziresh24.com/_/shiraze/launcher/?direct=true';

const PLATFORM_HOST = /^(?:[a-z0-9-]+\.)*paziresh24\.com$/i;
const SHIRAZE_HOST = /^(?:[a-z0-9-]+\.)*shiraze\.app$/i;

/**
 * Notification links never leave paziresh24.com: in-app paths ("/…"), in-page
 * anchors ("#…") and https URLs on paziresh24.com or a subdomain pass through,
 * shiraze.app goes to its launcher, anything else becomes `null` (no link).
 * Mirrors platformUrl in the notifications service, which enforces it on write.
 */
export function platformNotificationUrl(url?: string | null): string | null {
  const value = url?.trim();
  if (!value) return null;
  if (value.startsWith('#')) return value;
  if (value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\')) return value;

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (SHIRAZE_HOST.test(parsed.hostname)) return SHIRAZE_LAUNCHER_URL;
  if (
    parsed.protocol === 'https:' &&
    PLATFORM_HOST.test(parsed.hostname) &&
    !parsed.port &&
    !parsed.username &&
    !parsed.password
  ) {
    return parsed.toString();
  }
  return null;
}
