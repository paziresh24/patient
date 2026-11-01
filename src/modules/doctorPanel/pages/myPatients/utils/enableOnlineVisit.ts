import { enableOnlineVisitGuarded, toggleCanBooking } from '../../../apis/myPatients';
import type { OnlineVisitGuardChat } from '../../../apis/myPatients';

/**
 * Online-visit activation — single source (port of nelson's features/book-list/enableOnlineVisit): every activation
 * goes through the luthuli guard route; no GrowthBook flag decides who is covered. Failures that happen before any
 * write (403 centre not in the session account list / 404 service row missing / 503 profile service down) fall back to
 * the legacy switch (which has its own open-chat guard: 409). 502 and network errors are NOT retried on the legacy path.
 */
const LEGACY_FALLBACK_STATUSES = new Set([403, 404, 503]);

export type OnlineVisitEnableResult =
  | { blocked: true; openCount: number; chats: OnlineVisitGuardChat[] }
  | { blocked: false; canBooking: number; via: 'guard' | 'legacy' };

const httpStatusOf = (err: unknown): unknown => {
  if (typeof err !== 'object' || err === null) return undefined;
  return (err as { response?: { status?: unknown } }).response?.status;
};

/** Network / server errors are thrown so the caller shows its own toast (a legacy 409 too). */
export async function enableOnlineVisit(userCenterId: string | number): Promise<OnlineVisitEnableResult> {
  let res;
  try {
    res = await enableOnlineVisitGuarded(userCenterId);
  } catch (err) {
    if (!LEGACY_FALLBACK_STATUSES.has(Number(httpStatusOf(err)))) throw err;
    // the legacy service is a switch: it takes the current state (off = 0) and flips it; the read-back is the truth
    const next = await toggleCanBooking(userCenterId, 0);
    return { blocked: false, canBooking: next, via: 'legacy' };
  }
  if (res.allowed === false) {
    const chats = res.chats ?? [];
    return { blocked: true, openCount: Number(res.open_count ?? chats.length ?? 0), chats };
  }
  return { blocked: false, canBooking: Number(res.can_booking ?? 1), via: 'guard' };
}
