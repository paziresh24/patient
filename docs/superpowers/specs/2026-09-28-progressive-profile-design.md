# Progressive doctor profile on client navigation — design

Date: 2026-09-28 · Status: approved in chat, awaiting spec review · Branch: `perf/mobile-render`

## Goal

When a user opens `/dr/[slug]` via client navigation (e.g. from search), there is no
full-page spinner. The page frame renders at once; every data piece is requested in
parallel and each section appears as soon as its data (and everything above it) is
decided; pending sections show size-matched skeletons; nothing in the viewport moves
(CLS = 0).

## Why (measured, local prod build, mobile, CPU ×4 — 2026-09-28)

- Client data comes from one call, `getAggregatedProfileData` (legacy path,
  `src/modules/profile/functions/getAggregatedProfileData.ts`), which runs ~8
  **sequential** request waves: slug validation → (full-profile) → rate details →
  9 parallel content calls → biography retry → keyword tags → gallery → page-view →
  online services → internal links → drprofile user → widgets/biko/facilities.
- The page renders `<Loading/>` until the whole chain finishes
  (`src/pages/dr/[slug].tsx` — full-page branch and the aside spinner).
- User-visible: ~1 s of spinner after the shell, then a ~0.7 s render of everything at once.

## Scope

In: legacy client path (non-allowlisted doctors, `shouldFetchOnClient`).
Out: SSR HTML output (must stay identical), microservice-allowlisted doctors (full SSR),
center pages, any backend change.

## Architecture

### 1. `assembleProfile(pieces)` — pure, shared

Extract the merge/assembly half of `getAggregatedProfileData` (today lines ~442–865:
`overwriteProfileData`, display name resolution, online-visit hydration, group
expertises, related links → similarLinks, title/description, breadcrumbs,
`finalProps`) into a pure function in `src/modules/profile/functions/assembleProfile.ts`.

- Input: an object of optional piece results (`slugInfo`, `fullProfile`,
  `rateDetails`, `reviews`, `waitingTime`, `risman`, `fullName`, `expertise`, `image`,
  `biography`, `medicalCode`, `centers`, `keywordTags`, `gallery`, `pageView`,
  `onlineServices`, `onlineChannels`, `internalLinks`, `userData`, `widgets`,
  `bikoInsurance`, `centerFacilities`, `samanAvailability`) plus `university`/options.
- Output: the existing `props` shape. A piece that has not arrived yields `undefined`
  in its part of the output (never an "empty" value), so consumers can tell *pending*
  from *empty*.
- SSR keeps its current fetch order and calls `assembleProfile` with all pieces →
  identical output (guarded by a snapshot test).

### 2. `useProgressiveProfile(slug)` — client hook

`src/modules/profile/hooks/useProgressiveProfile.ts`. One react-query query per piece,
each with its own key (per-piece caching for Back/Forward and repeat visits), reusing
the existing API service functions and timeouts.

| Tier | Starts | Pieces |
|---|---|---|
| A | on mount | slug validation, full name, expertise, image, biography, centers, gallery, rate details, waiting time, page-view, keyword tags (if flag) |
| B | when its dependency resolves | reviews (rate details, not hidden) · full-profile lookup (slug validation says so) · medical code, Risman (slugInfo) · online services + channels (centers has consult center) · internal links (centers + expertise) · drprofile user (no user_id in slugInfo) · widgets, biko, facilities (user_id; facilities also centers) |

The biography follow-up retry is preserved (one extra request if the first returned empty).

Returns `{ profile, ready, error }`: `profile` = `assembleProfile(currentPieces)`,
`ready` = per-section booleans (see §4).

**Seed from search:** on mount the hook scans the react-query cache for search result
entries containing this slug and derives `{ display_name, image, expertise text }`.
Used only for the header until real data arrives; search code is untouched. No seed →
header skeleton.

**Redirect / 404:** slug-validation handling (`resolveDoctorProfileSlugNavigation`,
Splunk events, `location.replace`, not-found error) is moved unchanged into the hook's
slug piece; on redirect/404 anything already rendered is discarded exactly as today.

### 3. Page (`src/pages/dr/[slug].tsx`)

- Remove the full-page `<Loading>` branch and the aside `<Loading>` for the progressive path.
- `finalProps` comes from `useProgressiveProfile` whenever the page is a
  client-fetch shell; otherwise the current behaviour.

### 4. Sections: pending / shown / hidden, revealed in order

Each section in `Aside()` and `sections()` gets a `ready` input. States:
*pending* → skeleton of the section's measured mobile height and structure;
*shown*; *hidden* (data says not applicable).

**In-order reveal:** a section leaves *pending* only when its own data is ready **and**
every section above it (in DOM order) has left *pending*. Collapses therefore happen only
at the decided/pending boundary and move skeletons, never real content in the viewport.
Variable-length content (biography, reviews) is clamped to the skeleton height with the
existing "more" control.

| Section | Ready when |
|---|---|
| Header | seed or (full name + image + expertise) |
| Booking/services (aside) | centers + online services (+ Saman availability if used) |
| Risman | risman |
| About/biography | biography |
| Credentials | full profile / expertise |
| Gallery | gallery |
| Waiting-time chart | waiting time |
| Centers/address | centers + facilities |
| Reviews | rate details + reviews |
| Hamdast widgets / insurance | widgets / biko |
| SEO box / related links | internal links |

Skeletons: one `ProfileSectionSkeleton` component parameterised by height/rows, heights
taken from real profiles at 412 px width.

## Analytics — must not change (hard rule)

`pageViewEvent`, `profile_render_result`, `trackDoctorProfileViewByDoctorId`,
page-view mutations (`addPageView` / `incrementPageView`), `window.doctor`,
`setProfileData`, `useFeedbackDataStore`, view-as events: each fires only once every
piece its payload reads has arrived, so count and payload equal today's. Verified with
`scripts/perf/event-parity.js` + `parity-compare.js` → `0 differing rows`.

## Errors

- A piece fails → its section becomes *hidden* (today the data is just dropped);
  react-query retries once in the background.
- Slug validation network error → continue without `slugInfo` (as today); dependent
  tier-B pieces skipped.
- Header data fails and no seed → existing `ErrorPage` with retry.
- Every query keeps its current timeout; a timed-out piece resolves the section to *hidden*.

## Rollout

**Decision (owner, 2026-09-28): no flag.** The progressive path replaces the legacy client
fetch outright (`useProfileClientFetch` and the page spinners are removed); rollback = revert.
Kept simple on purpose. (Superseded text: GrowthBook flag `profile.progressive-client`
(default off): off = current single fetch + spinner; on = progressive. Remove the old path after the flag has been at 100 % for a
stable period.

## Testing

- Unit: `assembleProfile` with all pieces equals today's `finalProps` for recorded real
  doctors (fixtures); with pieces missing → `undefined` parts.
- SSR: HTML of 3 real doctors identical before/after (ignoring dynamic values).
- Analytics parity: `0 differing rows`.
- e2e (new `e2e/specs/profile-progressive.spec.ts`, mobile, throttled network): no
  full-page spinner; header visible in the first frame from seed; viewport CLS = 0;
  redirect and 404 slugs unchanged. `e2e:real-flows` green on local and production baseline.
- Perf: time to booking card visible and to page complete, CPU ×4, before/after →
  `docs/performance.md`.
