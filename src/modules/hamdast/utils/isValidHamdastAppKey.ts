/** Hamdast catch-all `/_/[app_key]/...` must not SSR-proxy garbage keys. */
export function isValidHamdastAppKey(appKey: unknown): appKey is string {
  if (typeof appKey !== 'string') return false;
  const key = appKey.trim();
  if (!key || key === 'undefined' || key === 'null') return false;
  return /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(key);
}

export function isValidHamdastPageKey(pageKey: unknown): pageKey is string {
  return isValidHamdastAppKey(pageKey);
}
