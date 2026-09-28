# Progressive Doctor Profile Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On client navigation to `/dr/[slug]`, render the profile piece by piece (all requests in parallel, size-matched skeletons, in-order reveal, CLS 0) instead of one spinner until everything loads.

**Architecture:** Split `getAggregatedProfileData` (legacy path) into (a) per-piece fetchers in `profilePieces.ts` and (b) a pure `assembleProfile(pieces, ctx)`; SSR keeps calling the aggregator, which now fetches pieces in its old order and assembles. The client uses a new `useProgressiveProfile(slug)` hook: one react-query query per piece, dependency-gated, returning the assembled profile plus per-section readiness; the page renders sections through an in-order reveal with skeletons, behind the GrowthBook flag `profile.progressive-client`.

**Tech Stack:** Next.js 14 pages router, React 18, @tanstack/react-query v4, GrowthBook, Jest + @testing-library/react, Playwright.

**Spec:** `apps/patient/docs/superpowers/specs/2026-09-28-progressive-profile-design.md`

All paths below are relative to `apps/patient/`. Run commands from `apps/patient/`.

## Global Constraints

- SSR HTML output of `/dr/[slug]` must not change (aggregator output identical — enforced by the Task 1 characterization snapshot).
- Analytics must not change: count, timing relative to data, and payload of `pageViewEvent`, `profile_render_result`, `trackDoctorProfileViewByDoctorId`, `addPageView`/`incrementPageView`, `window.doctor`, `setProfileData`, view-as events (memory rule `analytics-events-must-not-change`; verified with `scripts/perf/event-parity.js` + `parity-compare.js` → `0 differing rows`).
- Microservice-allowlisted doctors and center pages: untouched.
- No backend changes; every piece keeps its current timeout and error handling.
- UI text Persian, RTL-first; never `dir="ltr"` (rule `rtl-first-no-ltr`).
- Tailwind arbitrary `calc()` needs underscores: `w-[calc(100%_-_690px)]`.
- Flag name exactly `profile.progressive-client`, default off (off = current behaviour).
- Metrics/tests never carry slugs or personal data from real users; pick doctors live from search results.

## Review Focus

1. Slug that redirects (old/alias slug) under the flag → browser ends on the canonical URL exactly as today, no half-rendered profile left on screen. (Task 4 test `redirect`.)
2. Doctor with no consult center, no gallery, no reviews (hidden rates) → those sections resolve to *hidden*, nothing below the viewport jumps into view out of order. (Task 5 test `hidden sections collapse only at the boundary`.)
3. A piece request fails (e.g. biography 500) → only that section hides; header and booking still render; no error page. (Task 4 test `piece failure isolates`.)
4. Entering the profile directly (no search cache) → header skeleton, not an empty header or a crash. (Task 3 test `no seed`.)
5. Back/Forward to a profile already visited → renders fully from cache in the first frame, no skeleton flash. (Task 7 e2e `back to visited profile`.)

---

## File Structure

| File | Responsibility |
|---|---|
| `src/modules/profile/functions/profilePieces.ts` (new) | Piece types + one fetcher per piece (moved verbatim from the aggregator, same timeouts) + small derived helpers (`resolveRelatedSpecialityLinks`, `findConsultCenter`, `resolveProfileUserId`). |
| `src/modules/profile/functions/assembleProfile.ts` (new) | Pure `assembleProfile(pieces, ctx)` → the existing `{ props }` shape; `undefined` parts for pending pieces. |
| `src/modules/profile/functions/getAggregatedProfileData.ts` (modify) | Keeps slug validation/redirect + microservice branch; legacy path = fetch pieces in old order → `assembleProfile`. |
| `src/modules/profile/functions/__fixtures__/aggregatorPieces.ts` (new) | Deterministic API responses for the characterization test. |
| `src/modules/profile/functions/getAggregatedProfileData.spec.ts` (new) | Characterization snapshot of today's output. |
| `src/modules/profile/utils/profileSeedFromSearch.ts` (new) | Find a search result by slug in the react-query cache → header seed. |
| `src/modules/profile/hooks/useProgressiveProfile.ts` (new) | Per-piece queries, dependency gating, redirect/404, readiness. |
| `src/modules/profile/utils/sectionReadiness.ts` (new) | Pure: pieces → per-section ready booleans; in-order reveal. |
| `src/modules/profile/components/ProfileSectionSkeleton.tsx` (new) | Size-matched skeletons (head, booking, generic card). |
| `src/modules/profile/views/aside.tsx`, `sections.tsx` (modify) | Each section gets an `id`; consumers pass readiness. |
| `src/pages/dr/[slug].tsx` (modify) | Flag switch, no spinners on progressive path, reveal wrapper, analytics gating. |
| `e2e/specs/profile-progressive.spec.ts` (new) | No spinner, seed header, CLS 0, redirect/404, back-to-visited. |
| `docs/performance.md` (modify) | New section with before/after numbers. |

---

### Task 1: Characterization snapshot of the aggregator

Pins today's legacy output so the refactor in Task 2 is provably behaviour-preserving.

**Files:**
- Create: `src/modules/profile/functions/__fixtures__/aggregatorPieces.ts`
- Create: `src/modules/profile/functions/getAggregatedProfileData.spec.ts`

**Interfaces:**
- Produces: fixture constants `FIXTURE_SLUG`, `fixtureResponses` (used again in Task 2/4 tests).

- [ ] **Step 1: Write the fixtures**

```ts
// src/modules/profile/functions/__fixtures__/aggregatorPieces.ts
// Deterministic API responses for a typical legacy doctor (consult + office center).
// Shapes mirror real drprofile / ravi / seapi responses (captured 2026-09-28, PII replaced).
export const FIXTURE_SLUG = 'دکتر-تست-نمونه-0';

export const fixtureResponses = {
  slugValidation: {
    slug: FIXTURE_SLUG,
    id: 'owner-1',
    owner_id: 'owner-1',
    server_id: 1,
    user_id: 777,
  },
  rateDetails: { hide_rates: false, countOfFeedbacks: 12, details: { count_of_feedbacks: 12 } },
  reviews: { result: [{ id: 'r1', description: 'خوب' }], total: 1 },
  waitingTime: [{ center_id: '5532', waiting_time_title: 'کمتر از نیم ساعت' }],
  risman: null,
  fullName: { name: 'تست', family: 'نمونه' },
  expertise: [
    {
      alias_title: 'متخصص داخلی',
      degree: { name: 'متخصص' },
      expertise: { name: 'بیماریهای داخلی' },
      groups: [{ id: 5, name: 'داخلی', en_slug: 'internal' }],
      graduation_date: '1390-01-01',
    },
  ],
  image: { image: 'https://pic.paziresh24.com/api/image/1' },
  biography: { biography: 'بیوگرافی' },
  medicalCode: { medical_code: '123456' },
  centers: [
    { id: '5532', user_center_id: 'uc-consult', name: 'ویزیت آنلاین', city: 'تهران', city_en_slug: 'tehran', services: [] },
    { id: 'c-1', user_center_id: 'uc-1', name: 'مطب', city: 'تهران', city_en_slug: 'tehran', services: [] },
  ],
  gallery: [{ id: 'g1', image: 'https://pic.paziresh24.com/api/image/2' }],
  pageView: { page_view: 15238 },
  onlineServices: [{ id: 's1', free_price: 4000000, hours_of_work: 'x' }],
  onlineChannels: ['chat'],
  internalLinks: [{ title: 'متخصص داخلی تهران', link: '/s/tehran/internal/' }],
  widgets: [],
  bikoInsurance: null,
  centerFacilities: {},
};
```

- [ ] **Step 2: Write the characterization test (mocks every network module)**

```ts
// src/modules/profile/functions/getAggregatedProfileData.spec.ts
import { FIXTURE_SLUG, fixtureResponses as R } from './__fixtures__/aggregatorPieces';

jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: jest.fn() }) }));
jest.mock('@/common/apis/services/doctor/validateDoctorSlug', () => ({ validateDoctorSlug: jest.fn(async () => R.slugValidation) }));
jest.mock('./getRateDetailsData', () => ({ getRateDetailsData: jest.fn(async () => R.rateDetails) }));
jest.mock('@/common/apis/services/reviews/getReviews', () => ({ getReviews: jest.fn(async () => R.reviews) }));
jest.mock('./getAverageWaitingTime', () => ({ getAverageWaitingTime: jest.fn(async () => R.waitingTime) }));
jest.mock('@/common/apis/services/doctor/getDoctorFullName', () => ({ getDoctorFullName: jest.fn(async () => R.fullName) }));
jest.mock('@/common/apis/services/doctor/getDoctorExpertise', () => ({ getDoctorExpertise: jest.fn(async () => R.expertise) }));
jest.mock('@/common/apis/services/doctor/getDoctorImage', () => ({ getDoctorImage: jest.fn(async () => R.image) }));
jest.mock('@/common/apis/services/doctor/getDoctorBiography', () => ({ getDoctorBiography: jest.fn(async () => R.biography) }));
jest.mock('@/common/apis/services/doctor/getDoctorMedicalCode', () => ({ getDoctorMedicalCode: jest.fn(async () => R.medicalCode) }));
jest.mock('@/common/apis/services/doctor/getDoctorCenters', () => ({ getDoctorCenters: jest.fn(async () => R.centers) }));
jest.mock('@/common/apis/services/doctor/getDoctorCenterServices', () => ({ getDoctorCenterServices: jest.fn(async () => R.onlineServices) }));
jest.mock('@/common/apis/services/doctor/getDoctorOnlineChannels', () => ({ getDoctorOnlineChannels: jest.fn(async () => R.onlineChannels) }));
jest.mock('@/common/apis/services/doctor/getDoctorKeywordTags', () => ({ getDoctorKeywordTags: jest.fn(async () => []) }));
jest.mock('@/modules/profile/utils/fetchDoctorGalleryFromDrprofile', () => ({ fetchDoctorGalleryFromDrprofile: jest.fn(async () => R.gallery) }));
jest.mock('@/common/apis/services/profile/internalLinks', () => ({ internalLinks: jest.fn(async () => R.internalLinks) }));
jest.mock('@/common/apis/services/biko/getDoctorInsurance', () => ({ getDoctorInsuranceFromBiko: jest.fn(async () => R.bikoInsurance) }));
jest.mock('@/modules/profile/functions/fetchDoctorCenterFacilities', () => ({ fetchDoctorCenterFacilitiesMap: jest.fn(async () => R.centerFacilities) }));
jest.mock('./getProfileData', () => ({ getProfile: jest.fn(async () => ({ fullProfileData: null })) }));
jest.mock('@/common/apis/client', () => ({
  drProfileClient: { get: jest.fn(async (url: string) => ({ data: url.endsWith('/page-view') ? R.pageView : { user_id: 777 } })) },
  hamdastClient: { get: jest.fn(async () => ({ data: R.widgets })) },
  apiGatewayClient: { get: jest.fn(async () => ({ data: {} })) },
}));
jest.mock('axios', () => ({ get: jest.fn(async () => ({ data: R.risman })) }));

import { getAggregatedProfileData } from './getAggregatedProfileData';

const CLIENT_OPTIONS = {
  useNewDoctorFullNameAPI: true,
  useNewDoctorExpertiseAPI: true,
  useNewDoctorImageAPI: true,
  useNewDoctorBiographyAPI: true,
  useNewDoctorCentersAPI: true,
  useNewDoctorGalleryAPI: true,
  fetchExpertiseKeywordTags: false,
  useProfileMicroservice: false,
};

describe('getAggregatedProfileData (legacy) — characterization', () => {
  it('client call output is stable', async () => {
    const out = await getAggregatedProfileData(FIXTURE_SLUG, undefined, false, CLIENT_OPTIONS);
    expect(out).toMatchSnapshot();
  });

  it('server call output is stable (dehydratedState excluded: contains timestamps)', async () => {
    const out: any = await getAggregatedProfileData(FIXTURE_SLUG, undefined, true, CLIENT_OPTIONS);
    const { dehydratedState, ...props } = out.props;
    expect(props).toMatchSnapshot();
    expect(dehydratedState.queries.map((q: any) => q.queryKey)).toMatchSnapshot();
  });

  it('university (partner) call skips drprofile page-view/user/widgets', async () => {
    const out = await getAggregatedProfileData(FIXTURE_SLUG, 'uni', false, CLIENT_OPTIONS);
    expect(out).toMatchSnapshot();
  });
});
```

- [ ] **Step 3: Run it, write the snapshot**

Run: `npx jest src/modules/profile/functions/getAggregatedProfileData.spec.ts --ci=false`
Expected: PASS, `3 snapshots written`. Open the `.snap` and check `information.display_name` is `تست نمونه`, `centers[0].services` is non-empty (online-service hydration ran), `similarLinks[0].caption` is `متخصص داخلی تهران`. If a mock path is wrong the test throws a real network error — fix the mock path, don't loosen the test.

- [ ] **Step 4: Commit**

```bash
git add src/modules/profile/functions/__fixtures__ src/modules/profile/functions/getAggregatedProfileData.spec.ts src/modules/profile/functions/__snapshots__
git commit -m "test(profile): characterization snapshot of legacy profile aggregation"
```

---

### Task 2: Split the aggregator into piece fetchers + pure `assembleProfile`

**Files:**
- Create: `src/modules/profile/functions/profilePieces.ts`
- Create: `src/modules/profile/functions/assembleProfile.ts`
- Create: `src/modules/profile/functions/assembleProfile.spec.ts`
- Modify: `src/modules/profile/functions/getAggregatedProfileData.ts` (legacy half, today lines 379–867)

**Interfaces:**
- Consumes: Task 1 fixtures.
- Produces (used by Tasks 4–6):

```ts
// profilePieces.ts
export type Pending = undefined;             // not arrived yet
export type ProfilePieces = {
  slugInfo?: any | null;                     // from slug navigation (null = validation failed)
  validatedSlug?: string;
  fullProfile?: Record<string, any> | null;
  rateDetails?: any | null;
  reviews?: any | null;                      // null = not fetched (hidden rates) or failed
  waitingTime?: any[] | null;
  risman?: any | null;                       // already passed through dropStaleRismanSlotTime
  fullName?: { name?: string | null; family?: string | null } | null;
  expertise?: any[] | null;
  image?: { image?: string } | null;
  biography?: { biography?: string } | null;
  medicalCode?: string;                      // '' when missing
  centers?: any[] | null;
  keywordTags?: any[];
  gallery?: any[] | null;
  pageView?: number | null;
  onlineServices?: any[] | null;             // raw center services for 5532
  onlineChannels?: string[];
  internalLinks?: any[] | null;
  userData?: any | null;
  widgets?: { widgets: any[]; widgetsData: any };
  bikoInsurance?: any | null;
  centerFacilities?: Record<string, any>;
  samanAvailability?: any | null;
};
export const fetchRateDetails: (slug: string) => Promise<any | null>;
export const fetchReviews: (slug: string) => Promise<any>;            // getReviews({slug, sort:'default_order'})
export const fetchWaitingTime: (slug: string) => Promise<any[]>;
export const fetchRisman: (slugInfo: any) => Promise<any | null>;
export const fetchFullName / fetchExpertise / fetchImage: (slug: string) => Promise<...>;
export const fetchBiography: (slug: string) => Promise<{ biography?: string } | null>; // includes the empty→retry once
export const fetchMedicalCode: (slug: string, slugInfo: any) => Promise<string>;
export const fetchCenters: (slug: string, university?: string) => Promise<any[] | null>;
export const fetchKeywordTags: (slug: string, fullName: any, centers: any[] | null) => Promise<any[]>;
export const fetchGallery: (slug: string, university?: string) => Promise<any[] | null>;
export const fetchPageView: (slug: string) => Promise<number | null>;
export const fetchOnlineServices: (slug: string) => Promise<{ services: any[] | null; channels: string[] }>;
export const fetchInternalLinks: (links: string[]) => Promise<any[] | null>;
export const fetchUserData: (slug: string) => Promise<any | null>;
export const fetchWidgets: (information: any, userData: any) => Promise<{ widgets: any[]; widgetsData: any }>;
export const fetchBikoInsurance: (userId: any) => Promise<any | null>;          // withBudget 900ms
export const fetchCenterFacilities: (userId: any, centers: any[]) => Promise<Record<string, any>>;
export const findConsultCenter: (pieces: ProfilePieces) => any | undefined;
export const resolveRelatedSpecialityLinks: (pieces: ProfilePieces) => string[];
export const resolveProfileUserId: (pieces: ProfilePieces) => any;

// assembleProfile.ts
export type AssembleContext = { university?: string; isServer: boolean; options?: AggregatorOptions; queryClient?: QueryClient };
export function assembleProfile(pieces: ProfilePieces, ctx: AssembleContext): { props: Record<string, any> };
```

- [ ] **Step 1: Write the failing `assembleProfile` tests**

```ts
// src/modules/profile/functions/assembleProfile.spec.ts
import { assembleProfile } from './assembleProfile';
import { FIXTURE_SLUG, fixtureResponses as R } from './__fixtures__/aggregatorPieces';

const full = {
  slugInfo: R.slugValidation,
  validatedSlug: FIXTURE_SLUG,
  fullProfile: null,
  rateDetails: R.rateDetails,
  reviews: R.reviews,
  waitingTime: R.waitingTime,
  risman: null,
  fullName: R.fullName,
  expertise: R.expertise,
  image: R.image,
  biography: R.biography,
  medicalCode: '123456',
  centers: R.centers,
  keywordTags: [],
  gallery: R.gallery,
  pageView: 15238,
  onlineServices: R.onlineServices,
  onlineChannels: R.onlineChannels,
  internalLinks: R.internalLinks,
  userData: { user_id: 777 },
  widgets: { widgets: [], widgetsData: {} },
  bikoInsurance: null,
  centerFacilities: {},
  samanAvailability: null,
};
const ctx = { isServer: false, options: { useNewDoctorFullNameAPI: true, useNewDoctorExpertiseAPI: true, useNewDoctorImageAPI: true, useNewDoctorBiographyAPI: true, useNewDoctorCentersAPI: true, useNewDoctorGalleryAPI: true } };

describe('assembleProfile', () => {
  it('with every piece equals the aggregator snapshot (client)', async () => {
    // same object the Task 1 snapshot recorded for the client call
    expect(assembleProfile(full, ctx)).toMatchSnapshot();
  });

  it('pending pieces yield undefined parts, not empty ones', () => {
    const { props } = assembleProfile({ validatedSlug: FIXTURE_SLUG, fullName: R.fullName, image: R.image, expertise: R.expertise }, ctx);
    expect(props.information.display_name).toBe('تست نمونه');
    expect(props.centers).toBeUndefined();
    expect(props.feedbacks).toBeUndefined();
    expect(props.media?.gallery).toBeUndefined();
    expect(props.similarLinks).toBeUndefined();
  });

  it('failed piece (null) yields the same empty value the aggregator used', () => {
    const { props } = assembleProfile({ ...full, gallery: null, internalLinks: null }, ctx);
    expect(props.media?.gallery ?? []).toEqual([]);
    expect(Array.isArray(props.similarLinks)).toBe(true);
  });
});
```

Also add to `getAggregatedProfileData.spec.ts` (Task 1 file):

```ts
it('assembleProfile(all pieces) equals the aggregator output', async () => {
  const { assembleProfile } = await import('./assembleProfile');
  const out = await getAggregatedProfileData(FIXTURE_SLUG, undefined, false, CLIENT_OPTIONS);
  // pieces exactly as the aggregator fetched them (the spy captures them — see Step 3 `onPieces`)
  expect(assembleProfile(lastPieces!, { isServer: false, options: CLIENT_OPTIONS })).toEqual(out);
});
```
with, at the top of that spec, `let lastPieces: any; jest.mock('./assembleProfile', () => { const real = jest.requireActual('./assembleProfile'); return { ...real, assembleProfile: (p: any, c: any) => { lastPieces = p; return real.assembleProfile(p, c); } }; });`

- [ ] **Step 2: Run to confirm failure**

Run: `npx jest src/modules/profile/functions --ci`
Expected: FAIL — `Cannot find module './assembleProfile'`.

- [ ] **Step 3: Implement `profilePieces.ts`**

Move code verbatim from `getAggregatedProfileData.ts` into fetchers (same calls, params, timeouts, `.catch` behaviour):

```ts
// src/modules/profile/functions/profilePieces.ts
import { apiGatewayClient, drProfileClient, hamdastClient } from '@/common/apis/client';
import { getDoctorBiography } from '@/common/apis/services/doctor/getDoctorBiography';
import { getDoctorMedicalCode } from '@/common/apis/services/doctor/getDoctorMedicalCode';
import { getDoctorCenters } from '@/common/apis/services/doctor/getDoctorCenters';
import { getDoctorCenterServices } from '@/common/apis/services/doctor/getDoctorCenterServices';
import { getDoctorExpertise } from '@/common/apis/services/doctor/getDoctorExpertise';
import { getDoctorFullName } from '@/common/apis/services/doctor/getDoctorFullName';
import { getDoctorImage } from '@/common/apis/services/doctor/getDoctorImage';
import { getDoctorOnlineChannels } from '@/common/apis/services/doctor/getDoctorOnlineChannels';
import { getDoctorKeywordTags } from '@/common/apis/services/doctor/getDoctorKeywordTags';
import { getDoctorInsuranceFromBiko } from '@/common/apis/services/biko/getDoctorInsurance';
import { internalLinks } from '@/common/apis/services/profile/internalLinks';
import { getReviews } from '@/common/apis/services/reviews/getReviews';
import { CENTERS } from '@/common/types/centers';
import { fetchDoctorGalleryFromDrprofile } from '@/modules/profile/utils/fetchDoctorGalleryFromDrprofile';
import { fetchDoctorCenterFacilitiesMap } from '@/modules/profile/functions/fetchDoctorCenterFacilities';
import { buildRismanDoctorId } from '@/modules/profile/utils/buildRismanDoctorId';
import { dropStaleRismanSlotTime } from '@/modules/profile/utils/dropStaleRismanSlotTime';
import { withoutHamdastBimehnamaWidgets } from '@/modules/profile/utils/bikoInsuranceProfile';
import { withoutHamdastCheraghWidgets } from '@/modules/profile/utils/cheraghFacilitiesProfile';
import axios from 'axios';
import isEmpty from 'lodash/isEmpty';
import { getAverageWaitingTime } from './getAverageWaitingTime';
import { getRateDetailsData } from './getRateDetailsData';

const RISMAN_DOCTORS = 'https://apigw.paziresh24.com/v1/risman/doctors/';
const HAMDAST_WIDGETS = '/api/v1/widgets/';
const IGNORED_CENTER_ID = '5532';

export type ProfilePieces = { /* exactly as in Interfaces above */ };

const settled = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);

export const fetchRateDetails = (slug: string) => settled(getRateDetailsData({ slug }), null);
export const fetchReviews = (slug: string) => getReviews({ slug, sort: 'default_order' });
export const fetchWaitingTime = (slug: string) => getAverageWaitingTime({ slug });
export const fetchRisman = async (slugInfo: any) => {
  const id = buildRismanDoctorId(slugInfo?.owner_id, slugInfo?.server_id);
  if (!id) return null;
  const { data } = await axios.get(RISMAN_DOCTORS, { params: { doctor_id: id }, timeout: 1500 });
  return dropStaleRismanSlotTime(data);
};
export const fetchFullName = (slug: string) => getDoctorFullName(slug);
export const fetchExpertise = (slug: string) => getDoctorExpertise(slug);
export const fetchImage = (slug: string) => getDoctorImage(slug);
/** Parallel fan-out can drop biography on prod; one dedicated retry when empty (as before). */
export const fetchBiography = async (slug: string) => {
  const first = await settled(getDoctorBiography(slug), null);
  if (typeof first?.biography === 'string' && first.biography.trim()) return first;
  return getDoctorBiography(slug);
};
export const fetchMedicalCode = async (slug: string, slugInfo: any) => {
  const r = await settled(getDoctorMedicalCode(slug, { id: slugInfo?.id ?? slugInfo?.owner_id, server_id: slugInfo?.server_id }), null as any);
  return r?.medical_code?.trim() || '';
};
export const fetchCenters = (slug: string, university?: string) => getDoctorCenters(slug, university, { onlyBookable: false });
export const fetchKeywordTags = (slug: string, fullName: any, centers: any[] | null) => {
  const searchText = [fullName?.name ?? '', fullName?.family ?? ''].filter(Boolean).join(' ').trim();
  const city =
    centers?.find?.((c: any) => c?.id !== IGNORED_CENTER_ID && c?.city?.slug)?.city?.slug ||
    centers?.find?.((c: any) => c?.id !== IGNORED_CENTER_ID && c?.city_en_slug)?.city_en_slug ||
    'ir';
  return getDoctorKeywordTags({ slug, searchText: searchText || undefined, cityEnSlug: typeof city === 'string' ? city : 'ir' }).catch(() => []);
};
export const fetchGallery = (slug: string, university?: string) => settled(fetchDoctorGalleryFromDrprofile(slug, university), null);
export const fetchPageView = async (slug: string): Promise<number | null> => {
  try {
    const { data } = await drProfileClient.get(`/api/doctors/${encodeURIComponent(slug)}/page-view`, { timeout: 2000 });
    const d: any = data;
    const n = [d?.page_view, d?.count_of_page_view, d?.number_of_visits, d?.views, d?.view, d?.data?.page_view, d?.data?.count_of_page_view, d?.data?.number_of_visits].find(v => typeof v === 'number');
    return typeof n === 'number' && Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
};
export const fetchOnlineServices = async (slug: string) => {
  const [s, c] = await Promise.allSettled([getDoctorCenterServices(slug, CENTERS.CONSULT), getDoctorOnlineChannels(slug)]);
  return { services: s.status === 'fulfilled' ? s.value ?? null : null, channels: c.status === 'fulfilled' ? c.value : [] };
};
export const fetchInternalLinks = (links: string[]) => (links.length ? settled(internalLinks({ links }), null) : Promise.resolve([]));
export const fetchUserData = async (slug: string) => {
  try {
    const { data } = await drProfileClient.get(`/api/doctors/${encodeURIComponent(slug)}`, { timeout: 3000 });
    return data;
  } catch {
    return null;
  }
};
export const fetchWidgets = async (information: any, userData: any) => { /* body of old fetchWidgetsData, verbatim, using HAMDAST_WIDGETS */ };
export const fetchBikoInsurance = (userId: any) => withBudget(getDoctorInsuranceFromBiko(userId, { timeoutMs: 1500 }), 900, null);
export const fetchCenterFacilities = (userId: any, centers: any[]) => fetchDoctorCenterFacilitiesMap(userId, centers, { timeoutMs: 1200 });

const withBudget = async <T,>(promise: Promise<T>, budgetMs: number, fallback: T): Promise<T> => { /* verbatim from aggregator */ };

export const findConsultCenter = (p: ProfilePieces) => {
  const centers = (p.centers?.length ?? 0) > 0 ? p.centers : Array.isArray(p.fullProfile?.centers) && p.fullProfile!.centers.length > 0 ? p.fullProfile!.centers : null;
  return centers?.find?.((c: any) => String(c?.id) === CENTERS.CONSULT);
};
export const resolveRelatedSpecialityLinks = (p: ProfilePieces): string[] => { /* getProdLikeRelatedSpecialityLinks + group-expertise normalization, moved */ };
export const resolveProfileUserId = (p: ProfilePieces) => p.userData?.user_id ?? p.slugInfo?.user_id ?? p.fullProfile?.user_id;
```

For the three `/* … verbatim … */` bodies copy the exact code from `getAggregatedProfileData.ts` (`fetchWidgetsData` lines 132–170, `withBudget` 762–774, `getProdLikeRelatedSpecialityLinks` 98–123 fed by the group-expertise normalization 702–723). No behaviour edits.

- [ ] **Step 4: Implement `assembleProfile.ts`**

Move lines 442–865 of the aggregator into `assembleProfile(pieces, ctx)`, replacing each `await` with the corresponding piece and each `*Result.status === 'fulfilled' ? … : fallback` with `pieces.x ?? fallback`. Pending rule — at the top:

```ts
const has = <K extends keyof ProfilePieces>(k: K) => pieces[k] !== undefined;
```
and in the returned props emit `undefined` for a part whose inputs are pending:
- `centers`: `has('centers') ? centers : undefined`
- `feedbacks`: `has('rateDetails') && (has('reviews') || pieces.rateDetails?.hide_rates || pieces.rateDetails === null) ? {...} : undefined`
- `media`: build as today, but `media.gallery = has('gallery') ? … : undefined`
- `similarLinks`: `has('internalLinks') ? … : undefined`
- `waitingTimeInfo`: `has('waitingTime') ? … : undefined`
- `onlineVisit`: `has('centers') && (!findConsultCenter(pieces) || has('onlineServices')) ? … : undefined`
- `hamdastWidgets`/`hamdastWidgetsData`: `has('widgets') ? … : undefined`
- `bikoInsurance`: `has('bikoInsurance') ? … : undefined`; `centerFacilities`: `has('centerFacilities') ? … : undefined`
- `history.count_of_page_view` only when `has('pageView')`
- `information` is always built (it only needs name/image/expertise; missing ones fall through `overwriteProfileData` exactly as a failed call does today).
Keep `queryClient.setQueryData` for online services and `dehydratedState` only when `ctx.isServer && ctx.queryClient`.

- [ ] **Step 5: Rewire the aggregator's legacy path**

In `getAggregatedProfileData.ts` keep lines 174–378 (microservice branch, slug validation, redirects, Splunk events) unchanged. Replace 379–867 with:

```ts
  const queryClient = new QueryClient();
  const pieces: ProfilePieces = { slugInfo, validatedSlug, fullProfile: fullProfileData };
  pieces.rateDetails = await fetchRateDetails(validatedSlug);
  const shouldFetchReviews = !!pieces.rateDetails && !pieces.rateDetails.hide_rates;
  const o = options ?? {};
  const [reviews, waiting, risman, fullName, expertise, image, biography, medicalCode, centers] = await Promise.allSettled([
    shouldFetchReviews ? queryClient.fetchQuery([ServerStateKeysEnum.Feedbacks, { slug: validatedSlug, sort: 'default_order' }], () => fetchReviews(validatedSlug)) : Promise.resolve(null),
    fetchWaitingTime(validatedSlug),
    fetchRisman(slugInfo),
    o.useNewDoctorFullNameAPI ? fetchFullName(validatedSlug) : Promise.resolve(null),
    o.useNewDoctorExpertiseAPI ? fetchExpertise(validatedSlug) : Promise.resolve(null),
    o.useNewDoctorImageAPI ? fetchImage(validatedSlug) : Promise.resolve(null),
    o.useNewDoctorBiographyAPI ? getDoctorBiography(validatedSlug) : Promise.resolve(null),
    fetchMedicalCode(validatedSlug, slugInfo),
    o.useNewDoctorCentersAPI ? fetchCenters(validatedSlug, university) : Promise.resolve(null),
  ]);
  const v = (r: PromiseSettledResult<any>) => (r.status === 'fulfilled' ? r.value : null);
  Object.assign(pieces, { reviews: v(reviews), waitingTime: v(waiting), risman: v(risman), fullName: v(fullName), expertise: v(expertise), image: v(image), medicalCode: v(medicalCode) ?? '', centers: v(centers) });
  pieces.samanAvailability = await samanAvailabilityPromise; // unchanged prefetch block kept above
  // biography: keep the old two-step (parallel call above, dedicated retry here)
  const bio = v(biography);
  pieces.biography = o.useNewDoctorBiographyAPI && !(typeof bio?.biography === 'string' && bio.biography.trim()) ? await getDoctorBiography(validatedSlug) : bio;
  pieces.keywordTags = o.fetchExpertiseKeywordTags ? await fetchKeywordTags(validatedSlug, pieces.fullName, pieces.centers ?? null) : [];
  pieces.gallery = o.useNewDoctorGalleryAPI ? await fetchGallery(validatedSlug, university) : null;
  pieces.pageView = university ? null : await fetchPageView(validatedSlug);
  if (findConsultCenter(pieces)) {
    const r = await fetchOnlineServices(validatedSlug);
    pieces.onlineServices = r.services;
    pieces.onlineChannels = r.channels;
  } else {
    pieces.onlineServices = null;
    pieces.onlineChannels = [];
  }
  pieces.internalLinks = await fetchInternalLinks(resolveRelatedSpecialityLinks(pieces));
  if (!university) {
    pieces.userData = !slugInfo?.user_id ? await fetchUserData(validatedSlug) : null;
    const userId = resolveProfileUserId(pieces);
    const pre = assembleProfile(pieces, { university, isServer, options }).props; // information/centers for widgets & facilities, as before
    const [w, b, f] = await Promise.allSettled([
      fetchWidgets(pre.information, pieces.userData ?? { user_id: userId }),
      fetchBikoInsurance(userId),
      fetchCenterFacilities(userId, pre.centers),
    ]);
    pieces.widgets = w.status === 'fulfilled' ? w.value : { widgets: [], widgetsData: {} };
    pieces.bikoInsurance = b.status === 'fulfilled' ? b.value : null;
    pieces.centerFacilities = f.status === 'fulfilled' ? f.value : {};
  }
  return assembleProfile(pieces, { university, isServer, options, queryClient });
```

Note on `pageView` for `university`: the old code skipped the call; `null` here must render the same as "not fetched" — `assembleProfile` only overwrites `count_of_page_view` for a number, so `null` is equivalent.

- [ ] **Step 6: Run all profile tests**

Run: `npx jest src/modules/profile --ci`
Expected: PASS, and the Task 1 snapshots **unchanged** (`0 snapshots updated`). If a snapshot differs, the refactor changed behaviour — fix code, never `-u`.

- [ ] **Step 7: Type-check the touched files**

Run: `npx tsc --noEmit -p . 2>&1 | grep -E "profilePieces|assembleProfile|getAggregatedProfileData"`
Expected: no output.

- [ ] **Step 8: Commit**

```bash
git add src/modules/profile/functions
git commit -m "refactor(profile): split legacy aggregation into piece fetchers and pure assembleProfile"
```

---

### Task 3: Header seed from the search cache

**Files:**
- Create: `src/modules/profile/utils/profileSeedFromSearch.ts`
- Test: `src/modules/profile/utils/profileSeedFromSearch.spec.ts`

**Interfaces:**
- Produces: `getProfileSeedFromSearch(queryClient: QueryClient, slug: string): ProfileSeed | null` with `type ProfileSeed = { display_name: string; image?: string; expertiseText?: string; pageView?: string }`.

- [ ] **Step 1: Failing tests**

```ts
// src/modules/profile/utils/profileSeedFromSearch.spec.ts
import { QueryClient } from '@tanstack/react-query';
import { getProfileSeedFromSearch } from './profileSeedFromSearch';

const card = { slug: 'دکتر-الف-0', url: '/dr/دکتر-الف-0/', display_name: 'الف ب', image: 'https://pic.paziresh24.com/api/image/1', display_expertise: 'متخصص داخلی', view: '15K', type: 'doctor' };

describe('getProfileSeedFromSearch', () => {
  it('finds a doctor card by slug in any search query', () => {
    const qc = new QueryClient();
    qc.setQueryData(['search', { route: 'tehran/internal' }], { search: { result: [{ slug: 'x' }, card] } });
    expect(getProfileSeedFromSearch(qc, 'دکتر-الف-0')).toEqual({ display_name: 'الف ب', image: card.image, expertiseText: 'متخصص داخلی', pageView: '15K' });
  });
  it('matches a URL-encoded slug', () => {
    const qc = new QueryClient();
    qc.setQueryData(['search', {}], { search: { result: [card] } });
    expect(getProfileSeedFromSearch(qc, encodeURIComponent('دکتر-الف-0'))?.display_name).toBe('الف ب');
  });
  it('no seed when the slug is not cached (direct entry)', () => {
    expect(getProfileSeedFromSearch(new QueryClient(), 'دکتر-الف-0')).toBeNull();
  });
  it('ignores non-doctor records and malformed cache data', () => {
    const qc = new QueryClient();
    qc.setQueryData(['search', 1], { search: { result: [{ ...card, type: 'center' }] } });
    qc.setQueryData(['search', 2], 'garbage');
    expect(getProfileSeedFromSearch(qc, 'دکتر-الف-0')).toBeNull();
  });
});
```

- [ ] **Step 2: Run — expect FAIL (module not found)**

Run: `npx jest src/modules/profile/utils/profileSeedFromSearch.spec.ts --ci`

- [ ] **Step 3: Implement**

```ts
// src/modules/profile/utils/profileSeedFromSearch.ts
import type { QueryClient } from '@tanstack/react-query';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';

export type ProfileSeed = { display_name: string; image?: string; expertiseText?: string; pageView?: string };

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Header data for an instant first frame, taken from a search result the user just tapped. */
export const getProfileSeedFromSearch = (queryClient: QueryClient, slug: string): ProfileSeed | null => {
  const wanted = decode(slug);
  for (const [, data] of queryClient.getQueriesData([ServerStateKeysEnum.Search])) {
    const results = (data as any)?.search?.result;
    if (!Array.isArray(results)) continue;
    const hit = results.find((r: any) => r?.type === 'doctor' && typeof r?.slug === 'string' && decode(r.slug) === wanted);
    if (hit?.display_name) {
      return { display_name: hit.display_name, image: hit.image, expertiseText: hit.display_expertise, pageView: hit.view };
    }
  }
  return null;
};
```

- [ ] **Step 4: Run — expect PASS.** Also confirm the search page caches under `ServerStateKeysEnum.Search` with `{ search: { result } }`: `grep -n "ServerStateKeysEnum.Search" src/pages/s/[[...params]].tsx src/common/apis/services/search/search.ts` — if the cached shape differs, adjust the fixture **and** implementation to the real shape.

- [ ] **Step 5: Commit**

```bash
git add src/modules/profile/utils/profileSeedFromSearch.*
git commit -m "feat(profile): header seed from cached search results"
```

---

### Task 4: `useProgressiveProfile` hook

**Files:**
- Create: `src/modules/profile/hooks/useProgressiveProfile.ts`
- Test: `src/modules/profile/hooks/useProgressiveProfile.spec.tsx`

**Interfaces:**
- Consumes: Task 2 fetchers/`assembleProfile`, Task 3 seed, `validateDoctorSlug`, `resolveDoctorProfileSlugNavigation`, `shouldLookupFullProfileForSlug`, `getProfile`.
- Produces:

```ts
export type ProgressiveProfile = {
  props: Record<string, any>;     // assembleProfile(pieces).props
  pieces: ProfilePieces;
  seed: ProfileSeed | null;
  complete: boolean;              // every applicable piece settled
  fatal: { statusCode: number } | null; // slug not found / header data failed with no seed
};
export function useProgressiveProfile(slug: string, enabled: boolean): ProgressiveProfile;
```

Query keys: `['profilePiece', <piece>, validatedSlugOrSlug, ...deps]`, `staleTime: 60_000`, `retry: 1`, `refetchOnWindowFocus: false`.

- [ ] **Step 1: Failing tests** (mock `profilePieces` fetchers and slug validation; wrap in a fresh `QueryClientProvider`)

```tsx
// src/modules/profile/hooks/useProgressiveProfile.spec.tsx
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FIXTURE_SLUG, fixtureResponses as R } from '../functions/__fixtures__/aggregatorPieces';

const deferred = () => { let resolve!: (v: any) => void, reject!: (e: any) => void; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const d: Record<string, ReturnType<typeof deferred>> = {};
const gate = (k: string) => jest.fn(() => (d[k] = d[k] ?? deferred()).promise);

jest.mock('@/common/apis/services/doctor/validateDoctorSlug', () => ({ validateDoctorSlug: gate('slug') }));
jest.mock('@/modules/profile/functions/getProfileData', () => ({ getProfile: jest.fn(async () => ({ fullProfileData: null })) }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: jest.fn() }) }));
jest.mock('@/modules/profile/functions/profilePieces', () => {
  const real = jest.requireActual('@/modules/profile/functions/profilePieces');
  return { ...real, fetchRateDetails: gate('rate'), fetchReviews: gate('reviews'), fetchWaitingTime: gate('waiting'), fetchRisman: gate('risman'),
    fetchFullName: gate('name'), fetchExpertise: gate('expertise'), fetchImage: gate('image'), fetchBiography: gate('bio'), fetchMedicalCode: gate('code'),
    fetchCenters: gate('centers'), fetchKeywordTags: gate('tags'), fetchGallery: gate('gallery'), fetchPageView: gate('pv'), fetchOnlineServices: gate('online'),
    fetchInternalLinks: gate('links'), fetchUserData: gate('user'), fetchWidgets: gate('widgets'), fetchBikoInsurance: gate('biko'), fetchCenterFacilities: gate('fac') };
});
const replace = jest.fn();
Object.defineProperty(window, 'location', { value: { ...window.location, replace }, writable: true });

import { useProgressiveProfile } from './useProgressiveProfile';
const wrap = (qc = new QueryClient()) => ({ children }: any) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;

beforeEach(() => { for (const k of Object.keys(d)) delete d[k]; replace.mockReset(); });

it('tier A starts immediately, in parallel, before slug validation resolves', async () => {
  renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => ['slug', 'name', 'image', 'expertise', 'bio', 'centers', 'gallery', 'rate', 'waiting', 'pv'].forEach(k => expect(d[k]).toBeDefined()));
  expect(d.code).toBeUndefined();   // needs slugInfo
  expect(d.reviews).toBeUndefined(); // needs rate details
});

it('each piece shows up as soon as it resolves (header before centers)', async () => {
  const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => expect(d.name).toBeDefined());
  d.name.resolve(R.fullName); d.image.resolve(R.image); d.expertise.resolve(R.expertise);
  await waitFor(() => expect(result.current.props.information?.display_name).toBe('تست نمونه'));
  expect(result.current.props.centers).toBeUndefined();
  d.centers.resolve(R.centers);
  await waitFor(() => expect(result.current.props.centers).toHaveLength(2));
});

it('tier B waits for its dependency', async () => {
  renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => expect(d.slug).toBeDefined());
  d.slug.resolve(R.slugValidation);
  await waitFor(() => expect(d.code).toBeDefined());
  d.rate.resolve(R.rateDetails);
  await waitFor(() => expect(d.reviews).toBeDefined());
});

it('hidden rates → reviews never requested, feedbacks still resolve', async () => {
  const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => expect(d.rate).toBeDefined());
  d.rate.resolve({ ...R.rateDetails, hide_rates: true });
  await waitFor(() => expect(result.current.props.feedbacks).toBeDefined());
  expect(d.reviews).toBeUndefined();
});

it('piece failure isolates: biography fails, header still renders, no fatal', async () => {
  const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap(new QueryClient({ defaultOptions: { queries: { retry: false } } })) });
  await waitFor(() => expect(d.bio).toBeDefined());
  d.bio.reject(new Error('500')); d.name.resolve(R.fullName); d.image.resolve(R.image); d.expertise.resolve(R.expertise);
  await waitFor(() => expect(result.current.pieces.biography).toBeNull());
  expect(result.current.fatal).toBeNull();
  expect(result.current.props.information.display_name).toBe('تست نمونه');
});

it('redirect: slug validation says redirect → location.replace, same as today', async () => {
  renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => expect(d.slug).toBeDefined());
  d.slug.resolve({ redirect: { route: '/dr/دکتر-جدید-0/', status_code: 301 } });
  await waitFor(() => expect(replace).toHaveBeenCalledWith(encodeURI('/dr/دکتر-جدید-0/')));
});

it('not found → fatal 404', async () => {
  const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => expect(d.slug).toBeDefined());
  d.slug.resolve({ error: 'not found' });
  await waitFor(() => expect(result.current.fatal).toEqual({ statusCode: 404 }));
});

it('disabled → no requests', () => {
  renderHook(() => useProgressiveProfile(FIXTURE_SLUG, false), { wrapper: wrap() });
  expect(Object.keys(d)).toHaveLength(0);
});
```

Before writing the redirect/not-found expectations, read `src/modules/profile/utils/resolveDoctorProfileSlugNavigation.ts` and `validateDoctorSlug.ts` and use the exact response shapes they handle (the two shapes above are placeholders for *their* redirect and error variants — copy real ones from `resolveDoctorProfileSlugNavigation`'s existing spec if present).

- [ ] **Step 2: Run — expect FAIL (module not found)**

Run: `npx jest src/modules/profile/hooks/useProgressiveProfile.spec.tsx --ci`

- [ ] **Step 3: Implement**

```ts
// src/modules/profile/hooks/useProgressiveProfile.ts
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import useCustomize from '@/common/hooks/useCustomize';
import { useFeatureValue } from '@growthbook/growthbook-react';
import { newApiFeatureFlaggingCondition } from '@/common/helper/newApiFeatureFlaggingCondition';
import { validateDoctorSlug } from '@/common/apis/services/doctor/validateDoctorSlug';
import { getProfile } from '@/modules/profile/functions/getProfileData';
import { resolveDoctorProfileSlugNavigation, shouldLookupFullProfileForSlug } from '@/modules/profile/utils/resolveDoctorProfileSlugNavigation';
import { assembleProfile } from '@/modules/profile/functions/assembleProfile';
import * as P from '@/modules/profile/functions/profilePieces';
import { getProfileSeedFromSearch, type ProfileSeed } from '@/modules/profile/utils/profileSeedFromSearch';
import { reportSlugNavigation } from '@/modules/profile/utils/reportSlugNavigation';

const OPTIONS = {
  useNewDoctorFullNameAPI: true, useNewDoctorExpertiseAPI: true, useNewDoctorImageAPI: true,
  useNewDoctorBiographyAPI: true, useNewDoctorCentersAPI: true, useNewDoctorGalleryAPI: true,
  useProfileMicroservice: false,
} as const;
const Q = { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } as const;

export function useProgressiveProfile(slug: string, enabled: boolean) {
  const qc = useQueryClient();
  const university = useCustomize(s => s.customize?.partnerKey);
  const chips = useFeatureValue<{ slugs?: string[] }>('profile.expertise-chips-like-search', { slugs: [] });
  const fetchTags = newApiFeatureFlaggingCondition(chips?.slugs ?? [], slug);
  const [seed] = useState<ProfileSeed | null>(() => (enabled ? getProfileSeedFromSearch(qc, slug) : null));
  const key = (piece: string, ...deps: unknown[]) => ['profilePiece', piece, slug, university ?? null, ...deps];
  const q = <T,>(piece: string, fn: () => Promise<T>, on: boolean, ...deps: unknown[]) =>
    useQuery<T>(key(piece, ...deps), fn, { ...Q, enabled: enabled && on }); // eslint-disable-line react-hooks/rules-of-hooks

  // Tier A — all at once
  const nav = q('slug', async () => {
    const validation = await validateDoctorSlug(slug).catch(() => null);
    const full = validation && shouldLookupFullProfileForSlug(slug, validation)
      ? await getProfile({ slug, university, isServer: false }).then(r => ({ data: r.fullProfileData ?? null, redirect: r.redirect })).catch(() => null)
      : null;
    return validation ? resolveDoctorProfileSlugNavigation({ slug, slugValidation: validation, fullProfile: full }) : null;
  }, true);
  const name = q('name', () => P.fetchFullName(slug), true);
  const expertise = q('expertise', () => P.fetchExpertise(slug), true);
  const image = q('image', () => P.fetchImage(slug), true);
  const bio = q('bio', () => P.fetchBiography(slug), true);
  const centers = q('centers', () => P.fetchCenters(slug, university), true);
  const gallery = q('gallery', () => P.fetchGallery(slug, university), true);
  const rate = q('rate', () => P.fetchRateDetails(slug), true);
  const waiting = q('waiting', () => P.fetchWaitingTime(slug), true);
  const pageView = q('pv', () => P.fetchPageView(slug), !university);

  // Tier B — dependency gated
  const navOk = nav.data && nav.data.type === 'ok' ? nav.data : null; // adapt to DoctorSlugNavigation's success variant name
  const slugInfo = nav.isSuccess ? navOk?.slugInfo ?? null : undefined;
  const reviewsOn = rate.isSuccess && !!rate.data && !rate.data.hide_rates;
  const reviews = q('reviews', () => P.fetchReviews(slug), reviewsOn);
  const code = q('code', () => P.fetchMedicalCode(slug, slugInfo), slugInfo !== undefined);
  const risman = q('risman', () => P.fetchRisman(slugInfo), slugInfo !== undefined);
  const partial: P.ProfilePieces = {
    validatedSlug: navOk?.validatedSlug ?? slug,
    slugInfo, fullProfile: nav.isSuccess ? navOk?.fullProfileData ?? null : undefined,
    fullName: settledValue(name), expertise: settledValue(expertise), image: settledValue(image),
    biography: settledValue(bio), centers: settledValue(centers), gallery: settledValue(gallery),
    rateDetails: settledValue(rate), waitingTime: settledValue(waiting),
    pageView: university ? null : settledValue(pageView),
    reviews: rate.isSuccess && !reviewsOn ? null : settledValue(reviews),
    medicalCode: code.isSuccess ? code.data : code.isError ? '' : undefined,
    risman: settledValue(risman),
  };
  const consult = partial.centers !== undefined ? P.findConsultCenter(partial) : undefined;
  const online = q('online', () => P.fetchOnlineServices(slug), !!consult);
  const tags = q('tags', () => P.fetchKeywordTags(slug, partial.fullName, partial.centers ?? null), fetchTags && partial.fullName !== undefined && partial.centers !== undefined);
  const linksReady = partial.centers !== undefined && partial.expertise !== undefined;
  const links = q('links', () => P.fetchInternalLinks(P.resolveRelatedSpecialityLinks(partial)), linksReady, linksReady ? P.resolveRelatedSpecialityLinks(partial).join('|') : '');
  const user = q('user', () => P.fetchUserData(slug), !university && slugInfo !== undefined && !slugInfo?.user_id);
  const userId = slugInfo !== undefined && (!!slugInfo?.user_id || user.isFetched || !!university) ? P.resolveProfileUserId({ ...partial, userData: user.data ?? null }) : undefined;

  const pieces: P.ProfilePieces = {
    ...partial,
    onlineServices: partial.centers === undefined ? undefined : !consult ? null : online.isSuccess ? online.data.services : online.isError ? null : undefined,
    onlineChannels: !consult ? [] : online.data?.channels,
    keywordTags: !fetchTags ? [] : tags.isSuccess ? tags.data : tags.isError ? [] : undefined,
    internalLinks: settledValue(links),
    userData: user.data ?? null,
  };
  const pre = useMemo(() => assembleProfile(pieces, { university, isServer: false, options: OPTIONS }).props, [JSON.stringify(pieces)]);
  const widgets = q('widgets', () => P.fetchWidgets(pre.information, pieces.userData ?? { user_id: userId }), !university && userId !== undefined);
  const biko = q('biko', () => P.fetchBikoInsurance(userId), !university && userId !== undefined);
  const facilities = q('fac', () => P.fetchCenterFacilities(userId, pre.centers), !university && userId !== undefined && pre.centers !== undefined);
  if (university) Object.assign(pieces, { widgets: { widgets: [], widgetsData: {} }, bikoInsurance: null, centerFacilities: {} });
  else Object.assign(pieces, {
    widgets: widgets.isSuccess ? widgets.data : widgets.isError ? { widgets: [], widgetsData: {} } : undefined,
    bikoInsurance: settledValue(biko),
    centerFacilities: facilities.isSuccess ? facilities.data : facilities.isError ? {} : undefined,
  });

  // Redirect / 404: exactly the aggregator's client behaviour
  useEffect(() => {
    if (!nav.data) return;
    reportSlugNavigation(slug, nav.data, false); // the Splunk events moved out of the aggregator (see Step 4)
    if (nav.data.type === 'redirect') location.replace(encodeURI(nav.data.destination));
  }, [nav.data]);

  const props = useMemo(() => assembleProfile(pieces, { university, isServer: false, options: OPTIONS }).props, [JSON.stringify(pieces)]);
  const complete = Object.values(pieces).every(v => v !== undefined);
  const headFailed = name.isError && image.isError && expertise.isError;
  const fatal = nav.data?.type === 'notFound' ? { statusCode: 404 } : headFailed && !seed ? { statusCode: 500 } : null;
  return { props, pieces, seed, complete, fatal };
}

function settledValue<T>(r: { isSuccess: boolean; isError: boolean; data?: T }): T | null | undefined {
  return r.isSuccess ? (r.data as T) : r.isError ? null : undefined;
}
```

Implementation notes (do these, they're not optional):
- `DoctorSlugNavigation` variant names: read `resolveDoctorProfileSlugNavigation.ts` and replace `'ok' | 'redirect' | 'notFound'` above with its real `type` values and field names.
- `q(...)` wraps `useQuery` — it's called unconditionally, in the same order every render (hooks rule holds); keep it that way.
- Replace the `JSON.stringify(pieces)` memo deps with a stable dependency list of the query `data`/`status` values if the lint rule complains; don't drop memoization (assembly runs on every render otherwise).

- [ ] **Step 4: Move the slug-navigation Splunk events into a shared helper**

Create `src/modules/profile/utils/reportSlugNavigation.ts` containing the three `splunkInstance('doctor-profile').sendEvent(...)` blocks from `getAggregatedProfileData.ts` (redirect, 404, self-redirect/primary) with the same payloads, `export function reportSlugNavigation(slug: string, navigation: DoctorSlugNavigation, isServer: boolean)`. Call it from the aggregator at the same points (the Task 1 snapshot tests still pass — they mock splunk) and from the hook as above. Event parity (Task 8) verifies payloads.

- [ ] **Step 5: Run — expect PASS**

Run: `npx jest src/modules/profile --ci`

- [ ] **Step 6: Commit**

```bash
git add src/modules/profile/hooks/useProgressiveProfile.* src/modules/profile/utils/reportSlugNavigation.ts src/modules/profile/functions/getAggregatedProfileData.ts
git commit -m "feat(profile): useProgressiveProfile — parallel per-piece queries with dependency gating"
```

---

### Task 5: Section readiness + in-order reveal + skeletons

**Files:**
- Create: `src/modules/profile/utils/sectionReadiness.ts`
- Test: `src/modules/profile/utils/sectionReadiness.spec.ts`
- Create: `src/modules/profile/components/ProfileSectionSkeleton.tsx`

**Interfaces:**
- Produces:

```ts
export type SectionId = 'head' | 'booking' | 'risman' | 'about' | 'credentials' | 'gallery' | 'waiting' | 'centers' | 'reviews' | 'widgets' | 'insurance' | 'seo' | 'recommend';
export function sectionReady(id: SectionId, pieces: ProfilePieces, seed: ProfileSeed | null): boolean;
export type RevealState = 'pending' | 'decided';
/** order = DOM order; returns 'decided' only for a ready section with every section before it decided. */
export function revealInOrder(order: SectionId[], ready: (id: SectionId) => boolean): Record<SectionId, RevealState>;
export const ProfileSectionSkeleton: (props: { variant: 'head' | 'booking' | 'card'; height: number }) => JSX.Element;
export const SECTION_SKELETON_HEIGHT: Record<SectionId, number>; // px at 412px width, measured in Step 5
```

- [ ] **Step 1: Failing tests**

```ts
// src/modules/profile/utils/sectionReadiness.spec.ts
import { revealInOrder, sectionReady } from './sectionReadiness';

describe('revealInOrder', () => {
  const order = ['head', 'booking', 'about', 'gallery'] as const;
  it('a ready section below a pending one stays pending', () => {
    const r = revealInOrder([...order], id => id !== 'booking');
    expect(r).toEqual({ head: 'decided', booking: 'pending', about: 'pending', gallery: 'pending' });
  });
  it('all ready → all decided', () => {
    expect(Object.values(revealInOrder([...order], () => true))).toEqual(['decided', 'decided', 'decided', 'decided']);
  });
  it('hidden sections collapse only at the boundary: decided prefix is contiguous', () => {
    const r = revealInOrder([...order], id => id === 'head' || id === 'gallery');
    expect(r.gallery).toBe('pending');
  });
});

describe('sectionReady', () => {
  it('head is ready from seed alone', () => {
    expect(sectionReady('head', {}, { display_name: 'الف' })).toBe(true);
    expect(sectionReady('head', {}, null)).toBe(false);
  });
  it('head without seed needs name, image and expertise settled (null counts as settled)', () => {
    expect(sectionReady('head', { fullName: { name: 'a' }, image: null, expertise: [] }, null)).toBe(true);
  });
  it('booking needs centers and, with a consult center, online services', () => {
    expect(sectionReady('booking', { centers: [{ id: 'c' }] }, null)).toBe(true);
    expect(sectionReady('booking', { centers: [{ id: '5532' }] }, null)).toBe(false);
    expect(sectionReady('booking', { centers: [{ id: '5532' }], onlineServices: [] }, null)).toBe(true);
  });
  it('reviews need rate details and (unless hidden) reviews', () => {
    expect(sectionReady('reviews', { rateDetails: { hide_rates: true }, reviews: null }, null)).toBe(true);
    expect(sectionReady('reviews', { rateDetails: { hide_rates: false } }, null)).toBe(false);
  });
});
```

- [ ] **Step 2: Run — expect FAIL.** `npx jest src/modules/profile/utils/sectionReadiness.spec.ts --ci`

- [ ] **Step 3: Implement**

```ts
// src/modules/profile/utils/sectionReadiness.ts
import type { ProfilePieces } from '@/modules/profile/functions/profilePieces';
import type { ProfileSeed } from './profileSeedFromSearch';
import { CENTERS } from '@/common/types/centers';

export type SectionId = 'head' | 'booking' | 'risman' | 'about' | 'credentials' | 'gallery' | 'waiting' | 'centers' | 'reviews' | 'widgets' | 'insurance' | 'seo' | 'recommend';
const settled = (v: unknown) => v !== undefined;

export function sectionReady(id: SectionId, p: ProfilePieces, seed: ProfileSeed | null): boolean {
  switch (id) {
    case 'head': return !!seed || (settled(p.fullName) && settled(p.image) && settled(p.expertise));
    case 'booking': {
      if (!settled(p.centers)) return false;
      const consult = p.centers?.some?.((c: any) => String(c?.id) === CENTERS.CONSULT);
      return !consult || settled(p.onlineServices);
    }
    case 'risman': return settled(p.risman);
    case 'about': return settled(p.biography);
    case 'credentials': return settled(p.fullProfile) && settled(p.expertise);
    case 'gallery': return settled(p.gallery);
    case 'waiting': return settled(p.rateDetails) && settled(p.reviews);
    case 'centers': return settled(p.centers) && settled(p.centerFacilities);
    case 'reviews': return settled(p.rateDetails) && (!!p.rateDetails?.hide_rates || p.rateDetails === null || settled(p.reviews));
    case 'widgets': return settled(p.widgets);
    case 'insurance': return settled(p.bikoInsurance);
    case 'seo': return settled(p.internalLinks);
    case 'recommend': return settled(p.centers) && settled(p.expertise);
  }
}

export type RevealState = 'pending' | 'decided';
export function revealInOrder(order: SectionId[], ready: (id: SectionId) => boolean) {
  const out = {} as Record<SectionId, RevealState>;
  let open = true;
  for (const id of order) {
    open = open && ready(id);
    out[id] = open ? 'decided' : 'pending';
  }
  return out;
}
```

(Check the `waiting` mapping against `sections.tsx`: the waiting-time chart reads `feedbacks.statistics`, which comes from reviews/rate data — confirm in `assembleProfile` which piece fills `feedbacks.statistics` and depend on exactly that.)

- [ ] **Step 4: Run — expect PASS.**

- [ ] **Step 5: Skeleton component with measured heights**

Measure real section heights at 412 px on local prod build for 3 doctors (pick live from `/s/tehran/internal/`): in the browser console on a fully loaded profile, `[...document.querySelectorAll('main section, main [data-section-id]')].map(e => [e.dataset.sectionId, e.getBoundingClientRect().height])`. Use the median per section. Then:

```tsx
// src/modules/profile/components/ProfileSectionSkeleton.tsx
import Skeleton from '@/common/components/atom/skeleton/skeleton';
import type { SectionId } from '@/modules/profile/utils/sectionReadiness';

// Median rendered height (px) at 412px width, measured 2026-09-28 on 3 real profiles. Re-measure if a section's design changes.
export const SECTION_SKELETON_HEIGHT: Record<SectionId, number> = {
  head: 0, booking: 0, risman: 0, about: 0, credentials: 0, gallery: 0, waiting: 0, centers: 0, reviews: 0, widgets: 0, insurance: 0, seo: 0, recommend: 0,
}; // ← replace every 0 with the measured median before committing; a 0 left here is a bug (test in Step 6).

export const ProfileSectionSkeleton = ({ id }: { id: SectionId }) => {
  const h = SECTION_SKELETON_HEIGHT[id];
  if (id === 'head') {
    return (
      <div className="bg-white p-4 flex flex-col gap-3" style={{ height: h }} aria-busy="true">
        <div className="flex gap-3 items-center">
          <Skeleton w="85px" h="85px" rounded="full" />
          <div className="flex flex-col gap-2 flex-grow">
            <Skeleton w="60%" h="1.25rem" rounded="md" />
            <Skeleton w="40%" h="1rem" rounded="md" />
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="bg-white p-4 flex flex-col gap-3 md:rounded-lg" style={{ height: h }} aria-busy="true">
      <Skeleton w="40%" h="1.25rem" rounded="md" />
      <Skeleton w="100%" h="1rem" rounded="md" />
      <Skeleton w="85%" h="1rem" rounded="md" />
    </div>
  );
};
```

- [ ] **Step 6: Guard test — no unmeasured height**

Add to `sectionReadiness.spec.ts`:

```ts
import { SECTION_SKELETON_HEIGHT } from '../components/ProfileSectionSkeleton';
it('every skeleton height is measured', () => {
  Object.entries(SECTION_SKELETON_HEIGHT).forEach(([id, h]) => expect([id, h > 0]).toEqual([id, true]));
});
```

Run: `npx jest src/modules/profile/utils --ci` → PASS.

- [ ] **Step 7: Commit**

```bash
git add src/modules/profile/utils/sectionReadiness.* src/modules/profile/components/ProfileSectionSkeleton.tsx
git commit -m "feat(profile): section readiness, in-order reveal and size-matched skeletons"
```

---

### Task 6: Wire the page behind `profile.progressive-client`

**Files:**
- Modify: `src/modules/profile/views/aside.tsx`, `src/modules/profile/views/sections.tsx` (add `id: SectionId` to every returned section object)
- Modify: `src/pages/dr/[slug].tsx`
- Test: `src/pages/dr/__tests__/progressiveProfile.spec.tsx` (new)

**Interfaces:**
- Consumes: Tasks 3–5.

- [ ] **Step 1: Give every section an id**

In `aside.tsx` and `sections.tsx`, add `id: '<SectionId>'` to each section object returned (booking/services → `'booking'`, Saman booking → `'booking'`, risman → `'risman'`, about/biography → `'about'`, credentials → `'credentials'`, gallery → `'gallery'`, aparat video → `'gallery'`, waiting chart → `'waiting'`, centers/address list → `'centers'`, reviews → `'reviews'`, Hamdast widget blocks → `'widgets'`, Biko → `'insurance'`, SEO box/similar links → `'seo'`, recommend → `'recommend'`). Existing `id`s (e.g. `'risman'`) keep their value. Render each `<Section>` with `data-section-id={section.id}` (for the Task 5 measurement and e2e).

- [ ] **Step 2: Failing page test**

```tsx
// src/pages/dr/__tests__/progressiveProfile.spec.tsx
// Renders DoctorProfile with the flag on and useProgressiveProfile mocked to a given state.
import { render, screen } from '@testing-library/react';
jest.mock('@growthbook/growthbook-react', () => ({ ...jest.requireActual('@growthbook/growthbook-react'), useFeatureIsOn: (k: string) => k === 'profile.progressive-client' }));
const state: any = { props: {}, pieces: {}, seed: { display_name: 'الف ب', image: 'https://pic.paziresh24.com/api/image/1' }, complete: false, fatal: null };
jest.mock('@/modules/profile/hooks/useProgressiveProfile', () => ({ useProgressiveProfile: () => state }));
// … plus the existing page-level mocks used by src/pages/dr specs, if any; otherwise mock next/router with { query: { slug: 's' }, events: { on() {}, off() {} } }

import DoctorProfile from '../[slug]';

it('no full-page spinner; header shows the seed name', () => {
  render(<DoctorProfile shouldFetchOnClient slug="s" />);
  expect(screen.queryByTestId('loading')).toBeNull();
  expect(screen.getByText('الف ب')).toBeInTheDocument();
  expect(document.querySelectorAll('[aria-busy="true"]').length).toBeGreaterThan(0);
});

it('fatal 404 → ErrorPage', () => {
  state.fatal = { statusCode: 404 };
  render(<DoctorProfile shouldFetchOnClient slug="s" />);
  expect(screen.getByText(/404|یافت نشد/)).toBeInTheDocument();
  state.fatal = null;
});
```

(Check `Loading` renders `data-testid` — if not, assert on its root class instead. If mounting the full page needs too many providers, test a new `ProgressiveProfileBody` component extracted in Step 3 instead of the page.)

- [ ] **Step 3: Implement the page switch**

In `src/pages/dr/[slug].tsx`:

```tsx
const progressiveOn = useFeatureIsOn('profile.progressive-client');
const useProgressive = progressiveOn && !!shouldFetchOnClient && !props?.information && !isSsrErrorPage;
const progressive = useProgressiveProfile(currentSlug, useProgressive);
const legacy = useProfileClientFetch(currentSlug, !useProgressive && !isSsrErrorPage && (!!shouldFetchOnClient || !props?.information));
const clientData = useProgressive ? { props: progressive.props } : legacy.data;
const isLoading = useProgressive ? false : legacy.isLoading;
const isError = useProgressive ? !!progressive.fatal : legacy.isError;
```

- Header `args`: when `progressive.seed` and the real value is still undefined, fall back — `displayName: profileData.information.display_name ?? progressive.seed?.display_name`, `imageUrl: doctorProfileLcpImageUrl || progressive.seed?.image`, `serviceList` from `seed.expertiseText` split on `|`, `pageViewCount ?? seed.pageView`. When `!sectionReady('head', …)`, render `<ProfileSectionSkeleton id="head" />` instead of `Fragment2 PlasmicProfileHead`.
- Sections: compute `const order = [...asideSections, ...mainSections].map(s => s.id)` (DOM order on mobile: head, aside, main); `const reveal = revealInOrder(order, id => !useProgressive || sectionReady(id, progressive.pieces, progressive.seed))`. For each section: `reveal[id] === 'pending'` → `<ProfileSectionSkeleton id={id} />` (skip the `isShow` filter for pending ones — a pending section always shows its skeleton); `'decided'` → today's `isShow`/`isShowFallback` logic.
- Remove, for the progressive path only, the `isLoading && shouldFetchOnClient` aside `<Loading/>` and the full-page `<Loading/>` early return (both are already inert because `isLoading` is `false` there).
- Error: `progressive.fatal` → `<ErrorPage statusCode={progressive.fatal.statusCode} refresh={() => location.reload()} slug={currentSlug} />`.

- [ ] **Step 4: Analytics gating (hard rule)**

Every analytics/side-effect `useEffect` in the page that reads profile data gets `if (useProgressive && !progressive.complete) return;` as its first line **and** `progressive.complete` in its deps: the `pageViewEvent` effect, `profile_render_result`, the `information` effect (`incrementPageView`, `addPageView`/`recordMicroserviceProfilePageView`, `window.doctor`, `recommendEvent`, `setProfileData`), `trackDoctorProfileViewByDoctorId`, `useFeedbackDataStore` sync, view-as page-view event. With the flag off, `useProgressive` is false → behaviour identical.

- [ ] **Step 5: Run unit tests + type-check + lint**

```bash
npx jest src/pages/dr src/modules/profile --ci
npx tsc --noEmit -p . 2>&1 | grep -E "pages/dr/\[slug\]|modules/profile/(hooks|utils|components|functions)/(useProgressive|sectionReadiness|ProfileSectionSkeleton|assembleProfile|profilePieces)"
npx eslint "src/pages/dr/[slug].tsx" src/modules/profile
```
Expected: tests PASS; no *new* tsc errors in these files (pre-existing errors in `[slug].tsx` lines ~77/159/620/651/708 exist on main — compare with `git stash` if unsure); lint clean.

- [ ] **Step 6: Commit**

```bash
git add src/pages/dr src/modules/profile/views
git commit -m "feat(profile): progressive client rendering behind profile.progressive-client"
```

---

### Task 7: e2e — no spinner, seed header, CLS 0, redirect/404, back-to-visited

**Files:**
- Create: `e2e/specs/profile-progressive.spec.ts`

- [ ] **Step 1: Write the spec** (follow `e2e/specs/search-back-keep-alive.spec.ts` for fixtures/helpers; force the flag on via `localStorage`/GrowthBook forced features the same way other specs do — check `e2e/README.md`; if there's no mechanism, add a query-param override `?gb_force=profile.progressive-client` in `src/common/growthbook/client.ts` limited to non-production `NODE_ENV` **or** to `local.paziresh24.com` host)

```ts
import { test, expect } from '../fixtures';

test.describe('پروفایل تدریجی', () => {
  test.use({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });

  test('از سرچ به پروفایل: بدون اسپینر تمام‌صفحه، هدر از همان فریم اول، CLS صفر', async ({ page }) => {
    await page.goto('/s/tehran/internal/?gb_force=profile.progressive-client');
    const card = page.locator('a[href*="/dr/"]:visible').nth(2);
    await card.scrollIntoViewIfNeeded();
    const name = (await card.locator('h2, h3').first().innerText()).trim();
    await page.evaluate(() => {
      (window as any).__cls = 0;
      new PerformanceObserver(l => l.getEntries().forEach((e: any) => { if (!e.hadRecentInput) (window as any).__cls += e.value; })).observe({ type: 'layout-shift', buffered: false });
    });
    // slow the network so pieces arrive visibly apart
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 200_000, uploadThroughput: 100_000 });
    await card.tap();
    await page.waitForURL(/\/dr\//);
    await expect(page.getByText(name).first()).toBeVisible({ timeout: 1500 });
    await expect(page.locator('main .animate-spin, main [data-testid="loading"]')).toHaveCount(0);
    await expect(page.locator('[aria-busy="true"]').first()).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 20_000 });
    expect(await page.evaluate(() => (window as any).__cls)).toBeLessThan(0.01);
  });

  test('back to visited profile renders fully without skeletons', async ({ page }) => {
    await page.goto('/s/tehran/internal/?gb_force=profile.progressive-client');
    const card = page.locator('a[href*="/dr/"]:visible').first();
    await card.tap();
    await page.waitForURL(/\/dr\//);
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 20_000 });
    await page.goBack();
    await page.goForward();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 300 });
  });

  test('redirect slug still redirects', async ({ page }) => {
    // Find a redirecting slug live: an old slug without the trailing "-0" usually redirects; skip if none.
    const r = await page.request.get('/dr/%D8%AF%DA%A9%D8%AA%D8%B1-%D8%B2%DB%8C%D9%86%D8%A8-%D8%AE%D8%B2%D8%A7%D8%A6%DB%8C-%D9%BE%D9%88%D9%84/', { maxRedirects: 0 });
    test.skip(![301, 302, 307, 308].includes(r.status()), 'no redirecting slug available');
    await page.goto('/s/tehran/internal/?gb_force=profile.progressive-client');
    await page.evaluate(u => (window as any).next.router.push(u), new URL(r.url()).pathname);
    await page.waitForURL(u => u.pathname !== new URL(r.url()).pathname, { timeout: 15_000 });
  });

  test('unknown slug → error page, no infinite skeleton', async ({ page }) => {
    await page.goto('/s/tehran/internal/?gb_force=profile.progressive-client');
    await page.evaluate(() => (window as any).next.router.push('/dr/%D8%AF%DA%A9%D8%AA%D8%B1-%D9%86%D8%A7%D9%85%D9%88%D8%AC%D9%88%D8%AF-xyz/'));
    await expect(page.getByText(/یافت نشد|404/)).toBeVisible({ timeout: 15_000 });
  });
});
```

The redirect test's hard-coded slug is a placeholder for "some slug that redirects" — before committing, find one live (search results' `url` vs an older alias) and replace it; never use a slug taken from Clarity/user data.

- [ ] **Step 2: Build and run against local prod build**

```bash
npm run build
NODE_ENV=production PORT=443 node server.js   # background
E2E_BASE_URL=https://local.paziresh24.com E2E_VIDEO=off npx playwright test e2e/specs/profile-progressive.spec.ts
```
Expected: PASS. If CLS ≥ 0.01, find the shifting node (`PerformanceObserver` entry `.sources[0].node`), fix its skeleton height or reveal order, re-run.

- [ ] **Step 3: Real-flows, both targets**

```bash
E2E_BASE_URL=https://local.paziresh24.com E2E_VIDEO=off npm run e2e:real-flows
E2E_VIDEO=off npm run e2e:real-flows
```
Expected: local green (flag off by default → legacy path) — then re-run local with the flag forced on for the profile specs. Production baseline for comparison.

- [ ] **Step 4: Commit**

```bash
git add e2e/specs/profile-progressive.spec.ts src/common/growthbook/client.ts
git commit -m "test(e2e): progressive profile — no spinner, seed header, CLS 0, redirect/404, back"
```

---

### Task 8: Analytics parity, perf numbers, docs

**Files:**
- Modify: `docs/performance.md` (new section §۳.۱۰, roadmap row 3 → ✅)

- [ ] **Step 1: Event parity, flag off vs flag on**

```bash
node scripts/perf/event-parity.js /tmp/base.json            # flag off
PROGRESSIVE=1 node scripts/perf/event-parity.js /tmp/new.json   # add a PROGRESSIVE env → append ?gb_force=profile.progressive-client to the entry URL (one-line change in the script)
node scripts/perf/parity-compare.js /tmp/base.json /tmp/new.json
```
Expected: `0 differing rows`. Any difference → fix the gating in Task 6 Step 4, not the script.

- [ ] **Step 2: Perf before/after (CPU ×4, 5 alternating runs each)**

Measure time from tap to: first header paint, booking card visible, last skeleton gone. Use a scratch script modelled on `scripts/perf/back-to-search-timing.js` (wait for `[data-section-id="booking"]:not([aria-busy])` and `[aria-busy]` count 0). Record medians.

- [ ] **Step 3: Document**

Add §۳.۱۰ «پروفایل تدریجی» to `docs/performance.md` in the doc's Persian style: mechanism (pieces, tiers, in-order reveal, seed), the flag, the numbers from Step 2 dated 2026-09-28, traps (analytics gating; skeleton heights must be re-measured when a section's design changes; `SECTION_SKELETON_HEIGHT` guard test). Mark roadmap row 3 (skeleton on routeChangeStart) ✅ for `/dr` and add a history row.

- [ ] **Step 4: Commit**

```bash
git add docs/performance.md scripts/perf/event-parity.js
git commit -m "docs(perf): progressive profile — mechanism, numbers, traps"
```
