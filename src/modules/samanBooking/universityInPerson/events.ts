import type { UniversityContext } from './rank';

/**
 * Splunk (index `p24_search_events_b`, through splunkInstance('search')) events of the university in-person
 * suggestion. One group, every event with the same base fields so the funnel is one query:
 *
 *   event_group = university_inperson_suggestion
 *   event_type  = university_inperson_suggestion-{view|empty|click-doctor|error}
 *
 * Base fields: `slug` (the profile/booking page the suggestion sits on), `placement`, `university`
 * (partner key), `own_centers` (the doctor's university centers). The Splunk client adds `terminal_id`,
 * `current_url` (host = paziresh24.com or the university's own site) and the navigation context.
 *
 *   view          shown_doctors (slugs in display order), shown_tiers (1 same expertise+center, 2 close+center,
 *                 3 same+university, 4 close+university), shown_centers, shown_slots (the real free turn shown, unix
 *                 seconds), shown_km (from the doctor's own center), candidate_count, checked_count (Saman read),
 *                 saman_open_count, real_checked_count (real-turn reads)
 *   empty         reason (`search_error` | `no_candidate` | `saman_error` | `no_bookable` (nobody open in Saman) |
 *                 `turn_check_error` | `no_real_turn` (open in Saman, no free time on this site)) + the counts —
 *                 how often there was nobody to suggest
 *   click-doctor  doctor (slug), position (1-based), tier, center_id, slot (the real turn shown), km, element
 *   click-center  href — the profile card's «همهٔ پزشکان …» link, shown in the reserved place when nobody has a turn
 *   error         message, name (render error; the card is hidden)
 *
 * The suggested doctor's page is opened with `?ref=university_inperson_suggestion` so his later booking can
 * be traced without this event. Clicks use `keepalive`: the page navigates away right after.
 */
export const UNIVERSITY_SUGGESTION_EVENT_GROUP = 'university_inperson_suggestion';
export const UNIVERSITY_SUGGESTION_REF = 'university_inperson_suggestion';

export type UniversitySuggestionPlacement = 'profile' | 'booking-full' | 'booking-queue';
export type UniversitySuggestionEventType = 'view' | 'empty' | 'click-doctor' | 'click-center' | 'error';

export const buildUniversitySuggestionEvent = (
  type: UniversitySuggestionEventType,
  base: { slug: string; placement: UniversitySuggestionPlacement; context: UniversityContext },
  fields: Record<string, unknown> = {},
) => ({
  group: UNIVERSITY_SUGGESTION_EVENT_GROUP,
  type: `${UNIVERSITY_SUGGESTION_EVENT_GROUP}-${type}`,
  event: {
    slug: base.slug,
    placement: base.placement,
    university: base.context.university,
    own_centers: base.context.centerIds,
    ...fields,
  },
  ...(type.startsWith('click') && { keepalive: true }),
});
