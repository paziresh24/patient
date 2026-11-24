import { CARD_ARM_COOKIE, CARD_EXP_HOSTS, CARD_GB_COOKIE, isPhoneUserAgent, parseArmCookie } from '@/modules/search/components/productCard/doctorCardV2/experiment';
import { ME_WAIT_MS, isAppWebViewUserAgent, meGet, whoIs, type MeGet } from '@/modules/search/components/productCard/doctorCardV2/gbArm';
import { ALL_PHONES_ARM, FILTER_ROLLOUT_FEATURE, isFilterArm, isFilterRolloutForAll, type FilterArmInfo } from './filterRollout';
import { FILTER_SHEET_PARAM } from './useFilterSheetPreview';

type MinimalGrowthBook = {
  ready?: boolean;
  getFeatures?: () => Record<string, { rules?: unknown[] } | undefined>;
  getAttributes?: () => Record<string, unknown>;
  setAttributes?: (attrs: Record<string, unknown>) => unknown;
  evalFeature?: (key: string) => { value?: unknown } | undefined;
};

/**
 * The filter arm GrowthBook gives this visitor, or null (today's page, as for everyone). Never throws, never waits more than
 * `waitMs` (the same login lookup the card rollout uses, so a visitor already known to this pod costs nothing).
 *
 * Out (null) unless ALL hold: the feature has a rule in GrowthBook (no rule ⇒ nothing is looked up for anyone), the main site,
 * no personal preview (`?filter_sheet_navid` or its cookie), not the phone apps' old web view, a PHONE (no desktop, no tablet), a valid
 * login that is not a doctor.
 * GrowthBook attributes: `user_id` (the hash key), `logged_in`, `is_doctor`, `device` (`mobile` | `desktop`).
 */
export const gbFilterArm = async ({
  growthbook: growthbookIn,
  host,
  userAgent,
  cookies,
  query,
  me = meGet,
  waitMs = ME_WAIT_MS,
}: {
  growthbook: unknown;
  host?: string | null;
  userAgent?: unknown;
  cookies?: Record<string, string | undefined>;
  query?: Record<string, unknown>;
  me?: MeGet;
  waitMs?: number;
}): Promise<FilterArmInfo | null> => {
  try {
    const growthbook = growthbookIn as MinimalGrowthBook | null | undefined;
    if (!growthbook?.ready) return null;
    const rules = growthbook.getFeatures?.()?.[FILTER_ROLLOUT_FEATURE]?.rules;
    if (!Array.isArray(rules) || rules.length === 0) return null;
    if (!CARD_EXP_HOSTS.includes(String(host ?? ''))) return null;
    if (query && FILTER_SHEET_PARAM in query) return null;
    if (cookies?.[FILTER_SHEET_PARAM] === 'on') return null;
    if (isAppWebViewUserAgent(userAgent)) return null;
    // phones only (owner 2026-11-14: «فقط موبایل را رول اوت کنیم … دسکتاپ تکمیل نیست، بیشتر کاربرها با گوشی میان»): a desktop or
    // tablet visitor is in no arm — no lookup, no events, today's filters — and both arms (new and control) are phones, so they compare
    if (!isPhoneUserAgent(userAgent)) return null;
    // on for EVERY phone (one «force new» rule): the page is drawn with the new filters on the server for a visitor without a
    // login too — before, only a logged-in visitor got them here and everybody else saw today's filters first, then the swap in
    // the browser (the list jumped; owner 2026-11-24). Only a known doctor is left out, as the browser fallback does.
    const forAll = isFilterRolloutForAll(growthbook.getFeatures?.());
    const token = cookies?.token;
    if (!token) return forAll ? { ...ALL_PHONES_ARM } : null;

    const { user } = await whoIs(token, me, waitMs);
    if (user?.doctor) return null;
    if (!user) return forAll ? { ...ALL_PHONES_ARM } : null;

    const device = 'mobile' as const;
    // evaluated with this visitor's attributes, then the request's own attributes are put back (the card rollout reads them too)
    const before = growthbook.getAttributes?.() ?? {};
    growthbook.setAttributes?.({
      ...before,
      id: user.id,
      user_id: Number.isFinite(Number(user.id)) ? Number(user.id) : user.id,
      logged_in: true,
      is_doctor: false,
      device,
    });
    let value: unknown;
    try {
      value = growthbook.evalFeature?.(FILTER_ROLLOUT_FEATURE)?.value;
    } finally {
      growthbook.setAttributes?.(before);
    }
    return isFilterArm(value) ? { arm: value, device } : null;
  } catch {
    return null;
  }
};

/**
 * NOT applied since 2026-11-16 (owner: the two rollouts run together — the card rollout holds ~every logged-in phone visitor, so
 * this guard left the filter rollout with nobody). Kept as a helper for a report or a later guard. What it answered:
 * never two rollouts on one visitor (owner 2026-11-14: «با کارت سرچ تداخل نداشته باشیم … با هم به کاربر نشون داده نشه»).
 * A visitor the card rollout already holds — its GrowthBook arm for this request, a page drawn in a card arm, or the card's
 * own cookies from earlier in the visit — gets no filter arm: today's filters, no filter events. Both filter arms lose the
 * same share (the two splits are independent), so the filter comparison stays fair and the card rollout is left untouched.
 */
export const inCardRollout = ({
  cardGb,
  cardSsr,
  cookies,
}: {
  cardGb?: unknown;
  cardSsr?: unknown;
  cookies?: Record<string, string | undefined>;
}): boolean => {
  if (cardGb || cardSsr) return true;
  if (parseArmCookie(cookies?.[CARD_ARM_COOKIE])) return true;
  return /^(control|design1|design2)\./.test(String(cookies?.[CARD_GB_COOKIE] ?? ''));
};
