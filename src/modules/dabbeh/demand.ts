import { useEffect, useState } from 'react';
import { DABBEH_ODDS_URL } from './constants';
import { isDabbehRolloutSlug } from './rollout';

/**
 * The line above the queue box: the appointment-odds service's own sentence (the appointment-odds folder of repo Mohammadi/dabbeh,
 * «احتمال نوبت‌گیری پزشک», measured from real booking events). The service answers `queueLine` only for a doctor
 * it measures as high-competition — the queue then reads as help for an overloaded doctor, not as selling
 * appointments. Its wording is the one this box always used («… از مراجعان، موفق به دریافت نوبت شدند»).
 */
export interface DabbehDemand {
  /** The service's sentence, word for word. */
  text: string;
}

/**
 * The fixed line. Every other doctor gets only the service's own line (a fixed sentence would be a claim
 * without data); the rollout profile (the owner's own test profile, no booking history) shows this one as if
 * it were high-competition, while the service is still asked so its answer stays exercised.
 */
export const DABBEH_DEMAND_FALLBACK = 'کمتر از نیمی از مراجعان، موفق به دریافت نوبت شدند';

/** The line for this doctor: pinned on the rollout profile, otherwise the service's answer (see parseDemand). */
export const demandFor = (slug: string, parsed: DabbehDemand | null | undefined): DabbehDemand | null | undefined =>
  isDabbehRolloutSlug(slug) ? { text: DABBEH_DEMAND_FALLBACK } : parsed;

/**
 * The service's answer →
 * - `{ text }`: its line for this doctor
 * - `null`: it answered and says nothing for this doctor (easy to book, or no history) → no line
 * - `undefined`: no answer yet → no line yet
 */
export const parseDemand = (body: any): DabbehDemand | null | undefined => {
  if (!body || (body.status !== 'ready' && body.status !== 'stale')) return undefined;
  return typeof body.queueLine === 'string' && body.queueLine.trim() ? { text: body.queueLine.trim() } : null;
};

/**
 * One GET after mount, through this site's own origin (next.config.js rewrite to the service), the same for
 * every visitor so the answer stays cacheable (performance.md rule 7).
 */
export const useDabbehDemand = (slug: string, releaseAt: string | null | undefined) => {
  const [body, setBody] = useState<unknown>(null);

  useEffect(() => {
    if (!DABBEH_ODDS_URL || !slug) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ doctor: slug, availableNow: '0' });
    if (releaseAt) params.set('nextOpeningAt', releaseAt);
    fetch(`${DABBEH_ODDS_URL}?${params}`, { signal: controller.signal })
      .then(response => (response.ok ? response.json() : null))
      .then(setBody)
      .catch(() => setBody(null));
    return () => controller.abort();
  }, [slug, releaseAt]);

  return demandFor(slug, parseDemand(body));
};
