import axios from 'axios';
import { JABAZ_HAMDAST_APP_KEY, JABAZ_HAMDAST_PLAN_KEY, JABAZ_PRICE_TOMAN, JABAZ_SUBSCRIPTION_DAYS } from './constants';
import type { JabazSubscription } from './types';

/**
 * Real payment for the queue subscription through Hamdast billing — the same path «خدمات و تعرفه‌ها»
 * (modules/hamdast/components/khedmatActivation.tsx) uses on the site: Hamdast issues the receipt, the
 * patient pays from the wallet or the bank gateway (Katibe), Hamdast keeps the subscription (so it is the
 * same on every device). Off until JABAZ_HAMDAST_APP_KEY / JABAZ_HAMDAST_PLAN_KEY are set: then the
 * prototype's instant purchase stays in place.
 */
export const isRealBilling = () => !!JABAZ_HAMDAST_APP_KEY && !!JABAZ_HAMDAST_PLAN_KEY;

const BILLING = () => `https://hamdast.paziresh24.com/api/v1/apps/${JABAZ_HAMDAST_APP_KEY}/billing`;
const DAY = 24 * 3600_000;

const firstDate = (...values: unknown[]) => {
  for (const value of values) {
    if (typeof value !== 'string' && typeof value !== 'number') continue;
    const at = new Date(typeof value === 'number' && value < 1e12 ? value * 1000 : value);
    if (!Number.isNaN(at.getTime())) return at.toISOString();
  }
  return null;
};

/** Hamdast's active subscription → ours. Field names are read defensively until the app's payload is confirmed. */
export const toJabazSubscription = (active: any, pricePaid = JABAZ_PRICE_TOMAN): JabazSubscription | null => {
  if (!active) return null;
  const startedAt = firstDate(active.started_at, active.start_at, active.start_date, active.created_at) ?? new Date().toISOString();
  const endsAt =
    firstDate(active.expires_at, active.expire_at, active.ends_at, active.end_at, active.end_date) ??
    new Date(new Date(startedAt).getTime() + JABAZ_SUBSCRIPTION_DAYS * DAY).toISOString();
  return { startedAt, endsAt, trackingCode: String(active.receipt_id ?? active.id ?? ''), pricePaid };
};

/** The patient's active queue subscription on Hamdast, or null (none, not logged in, or billing off). */
export const fetchHamdastSubscription = async (): Promise<JabazSubscription | null> => {
  if (!isRealBilling()) return null;
  try {
    const { data } = await axios.get(`${BILLING()}/subscriptions`, { withCredentials: true });
    return data?.has_active_subscription ? toJabazSubscription(data.active_subscription, await fetchPlanPrice()) : null;
  } catch {
    return null;
  }
};

/** The plan's price in toman (Hamdast returns rial), or our constant when billing is off or unreachable. */
export const fetchPlanPrice = async (): Promise<number> => {
  if (!isRealBilling()) return JABAZ_PRICE_TOMAN;
  try {
    const { data } = await axios.get(`${BILLING()}/plans/${JABAZ_HAMDAST_PLAN_KEY}`, { withCredentials: true });
    const rial = Number(data?.amount ?? data?.price);
    return Number.isFinite(rial) && rial > 0 ? Math.round(rial / 10) : JABAZ_PRICE_TOMAN;
  } catch {
    return JABAZ_PRICE_TOMAN;
  }
};
