/**
 * DR-56 v0 (ghane docs/dev-requests/dr-56-search-landing-v2.md): who sees the new city landing,
 * and the origin every one of its links carries.
 *
 * The split is a hash of `terminal_id`, decided in the browser only. The HTML of /s/* is shared by
 * the CDN, so a server-side split would hand one visitor's arm to everyone; visitors without a
 * terminal yet (first visit, crawlers) and the app are left out and keep today's page.
 */

/** Must match the `argIn.ref` entry of `semantic-core` in semantic-search rules.json (!249). */
export const LANDING_REF = 'search_landing';

export type LandingArm = 'v0' | 'control';

/** `SEARCH_LANDING_V0_PERCENT`: an integer share 0..100; anything else is 0 (off). */
export const parseLandingPercent = (raw: unknown): number => {
  const n = Number.parseInt(String(raw ?? '').trim(), 10);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(n, 100);
};

const fnv1a32 = (input: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

/** 0..99, salted so this split is independent of other experiments keyed on the same id. */
export const landingBucket = (terminalId: string): number => fnv1a32(`dr56:${terminalId}`) % 100;

/** `null` = not in the experiment at all (no `landing_view` either). */
export const landingVariant = ({
  terminalId,
  percent,
  isApp,
}: {
  terminalId?: string | null;
  percent: number;
  isApp: boolean;
}): LandingArm | null => {
  if (isApp || !terminalId) return null;
  return landingBucket(terminalId) < percent ? 'v0' : 'control';
};

/** A landing link: the target plus `ref`, block (`lb`) and position (`lp`), empty params dropped. */
export const landingUrl = (path: string, params: Record<string, string | undefined>, block: string, position?: number): string => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') query.set(key, value);
  });
  query.set('ref', LANDING_REF);
  query.set('lb', block);
  if (position) query.set('lp', String(position));
  return `${path}?${query.toString()}`;
};
