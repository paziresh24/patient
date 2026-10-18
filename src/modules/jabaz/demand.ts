import getConfig from 'next/config';
import { useEffect, useState } from 'react';

/**
 * How hard this doctor's appointments are to get, from the appointment-odds service (measured from real
 * booking events, see the «احتمال نوبت‌گیری پزشک» project). For a doctor the service marks as
 * high-competition, the queue box shows the service's own line about earlier users — so the queue reads as
 * help for an overloaded doctor, not as selling appointments. For everyone else (and when the service is not
 * configured, still warming up, or has no data) this is null and the box stays as it was.
 */
export interface JabazDemand {
  /** The appointment-odds line, word for word (e.g. «کمتر از نیمی از کاربران قبلی موفق به دریافت نوبت شدند»). */
  text: string;
}

/**
 * Shown on the rollout profile until the appointment-odds service answers for its doctor (the service is
 * not deployed yet, and the test profile has no booking history). The service's own line replaces it.
 */
export const JABAZ_DEMAND_FALLBACK = 'کمتر از نیمی از مراجعان، نوبت این پزشک را گرفته‌اند';

/** Same service and setting as the profile's appointment-odds note (`APPOINTMENT_ODDS_API_URL`, empty = off). */
const endpoint = (): string | null => {
  try {
    const { publicRuntimeConfig } = getConfig() ?? ({} as { publicRuntimeConfig?: Record<string, string> });
    return publicRuntimeConfig?.APPOINTMENT_ODDS_API_URL || null;
  } catch {
    return null;
  }
};

/**
 * Share of earlier users who succeeded, in words — the appointment-odds copy word for word
 * (`successShareText` of the odds note's appointmentOddsCopy.ts; `null` = under 10%).
 */
export const successShareText = (percent: number | null): string => {
  if (percent == null || percent < 10) return 'تعداد کمی از کاربران قبلی موفق به دریافت نوبت شدند';
  if (percent < 45) return 'کمتر از نیمی از کاربران قبلی موفق به دریافت نوبت شدند';
  if (percent <= 55) return 'حدود نیمی از کاربران قبلی موفق به دریافت نوبت شدند';
  if (percent < 90) return 'بیشتر کاربران قبلی موفق به دریافت نوبت شدند';
  return 'تقریباً همهٔ کاربران قبلی موفق به دریافت نوبت شدند';
};

/** The service's display decision → the line, only for a high-competition doctor (same rule as the odds note). */
export const parseDemand = (body: any): JabazDemand | null => {
  if (!body || (body.status !== 'ready' && body.status !== 'stale')) return null;
  const decision = body.displayDecision;
  if (!decision?.shouldRender || decision.state !== 'high_competition_countdown' || !decision.facts) return null;
  const percent = decision.showPercent ? decision.facts.preparedPercent ?? null : null;
  return { text: successShareText(percent) };
};

/** One GET after mount, independent of who is asking, so the answer stays CDN-cacheable (performance.md rule 7). */
export const useJabazDemand = (slug: string, releaseAt: string | null | undefined) => {
  const [body, setBody] = useState<unknown>(null);

  useEffect(() => {
    const base = endpoint();
    if (!base || !slug) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ doctor: slug, availableNow: '0' });
    if (releaseAt) params.set('nextOpeningAt', releaseAt);
    fetch(`${base}${base.includes('?') ? '&' : '?'}${params}`, { signal: controller.signal })
      .then(response => (response.ok ? response.json() : null))
      .then(setBody)
      .catch(() => setBody(null));
    return () => controller.abort();
  }, [slug, releaseAt]);

  return parseDemand(body);
};
