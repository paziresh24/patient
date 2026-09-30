/**
 * Former GrowthBook gate `new_onlinevisit_box`. The new online-visit box (and the
 * matching +15/ceil-5 display buffer) is now on for every doctor, so this only
 * checks a slug exists. Kept as a shared hook so the profile box and the
 * receipt/myTurn/factor call sites stay on one switch.
 */
export const useNewOnlineVisitBoxEnabled = (slug?: string | null): boolean => Boolean(slug);
