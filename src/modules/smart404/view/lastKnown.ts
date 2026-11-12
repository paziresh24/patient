import type { LastKnown } from '../engine/resolve';

/**
 * A removed doctor's specialty. Mohammad 2026-11-12: «بعدا مشخص میکنیم فعلا فقط بدون یارو متخصص پوسته» — where this is read
 * from is decided later; until then a short table of the cases we know. Only for a page the profile service answers
 * «User not found» (removed), never for a link that never existed («Slug not found»).
 */
export const KNOWN_SPECIALTY: Record<string, string> = {
  'دکتر-رضا-آقاجانی': 'متخصص پوست',
};

const PROFILE_API = 'https://drprofile.paziresh24.com/api/doctors/';

/** the profile service is asked only for a slug whose specialty we know, and its answer (headers and body) within 4 s */
export const profileLastKnown =
  (fetcher: typeof fetch = fetch, table: Record<string, string> = KNOWN_SPECIALTY, timeoutMs = 4000): LastKnown =>
  async slug => {
    const specialty = table[slug];
    if (!specialty) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetcher(`${PROFILE_API}${encodeURIComponent(slug)}`, { credentials: 'omit', signal: controller.signal });
      if (response.status !== 404) return undefined;
      const body = await response.json().catch(() => undefined);
      return body?.error === 'User not found' ? { specialty } : undefined;
    } finally {
      clearTimeout(timer);
    }
  };
