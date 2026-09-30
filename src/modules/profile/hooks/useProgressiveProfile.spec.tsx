import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { FIXTURE_SLUG, fixtureResponses as R } from '../functions/__fixtures__/aggregatorPieces';

function mockDeferred() {
  let resolve!: (v: any) => void, reject!: (e: any) => void;
  const promise = new Promise((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}
var mockD: Record<string, ReturnType<typeof mockDeferred>> = {}; // eslint-disable-line no-var
// lazy: jest.mock factories run before this module body (hoisted imports)
function mockGate(k: string) {
  return jest.fn((...a: any[]) => {
    // requests under the alias' canonical slug get their own deferred: '<piece>@alias'
    // …and a second doctor (client navigation /dr/A → /dr/B): '<piece>@b'
    const id = a[0] === 'دکتر-کانونی-0' ? `${k}@alias` : a[0] === 'دکتر-دوم-0' ? `${k}@b` : k;
    return (mockD[id] = mockD[id] ?? mockDeferred()).promise;
  });
}
var mockSendEvent = jest.fn(); // eslint-disable-line no-var

jest.mock('@/common/apis/services/doctor/validateDoctorSlug', () => ({ validateDoctorSlug: mockGate('slug') }));
jest.mock('@/modules/profile/functions/getProfileData', () => ({ getProfile: jest.fn(async () => ({ fullProfileData: null })) }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: (...a: any[]) => mockSendEvent(...a) }) }));
jest.mock('@/common/apis/client', () => ({}));
jest.mock('@/common/apis/services/booking/samanDoctorAvailabilityStatus', () => ({ samanDoctorAvailabilityStatus: mockGate('saman') }));
var mockFlagOn = false; // eslint-disable-line no-var
jest.mock('@/common/growthbook/client', () => ({ growthbook: {} }));
jest.mock('@/common/growthbook/isOnForSlug', () => ({ isOnForSlug: () => mockFlagOn }));
jest.mock('@/common/apis/services/hami/chatLifecycleSettings', () => ({
  ...jest.requireActual('@/common/apis/services/hami/chatLifecycleSettings'),
  fetchChatLifecycleAutoCloseHours: jest.fn(async () => 72),
}));
jest.mock('@/common/apis/services/booking/getFirstAvailableBooking', () => ({
  ...jest.requireActual('@/common/apis/services/booking/getFirstAvailableBooking'),
  getFirstAvailableBooking: jest.fn((p: any) => ((mockD[`first:${p.service_id}:${p.user_center_id}`] = mockD[`first:${p.service_id}:${p.user_center_id}`] ?? mockDeferred()).promise)),
}));
jest.mock('@/modules/profile/functions/profilePieces', () => {
  const real = jest.requireActual('@/modules/profile/functions/profilePieces');
  return {
    ...real,
    fetchRateDetails: mockGate('rate'),
    fetchReviews: mockGate('reviews'),
    fetchWaitingTime: mockGate('waiting'),
    fetchRisman: mockGate('risman'),
    fetchFullName: mockGate('name'),
    fetchExpertise: mockGate('expertise'),
    fetchImage: mockGate('image'),
    fetchBiography: mockGate('bio'),
    fetchMedicalCode: mockGate('code'),
    fetchCenters: mockGate('centers'),
    fetchKeywordTags: mockGate('tags'),
    fetchGallery: mockGate('gallery'),
    fetchPageView: mockGate('pv'),
    fetchOnlineServices: mockGate('online'),
    fetchInternalLinks: mockGate('links'),
    fetchUserData: mockGate('user'),
    fetchWidgets: mockGate('widgets'),
    fetchBikoInsurance: mockGate('biko'),
    fetchCenterFacilities: mockGate('fac'),
  };
});
const replace = jest.fn();
Object.defineProperty(window, 'location', { value: { ...window.location, replace }, writable: true });

import { prefetchBookingPieces, useProgressiveProfile } from './useProgressiveProfile';
import { getProfile } from '@/modules/profile/functions/getProfileData';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
const d = mockD;
const wrap =
  (qc = new QueryClient(), strict = false) =>
  ({ children }: any) => {
    const tree = <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    return strict ? <StrictMode>{tree}</StrictMode> : tree;
  };

// Real shapes handled by validateDoctorSlug / resolveDoctorProfileSlugNavigation
const REDIRECT = { redirect: { route: '/dr/دکتر-جدید-0/', statusCode: 301 } };
const NOT_FOUND = { error: 'Slug not found' };

beforeEach(() => {
  for (const k of Object.keys(d)) delete d[k];
  replace.mockReset();
  mockSendEvent.mockReset();
});

it('tier A starts immediately, in parallel, before slug validation resolves', async () => {
  renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() =>
    ['slug', 'name', 'image', 'expertise', 'bio', 'centers', 'gallery', 'rate', 'waiting', 'pv'].forEach(k =>
      expect(d[k]).toBeDefined(),
    ),
  );
  expect(d.code).toBeUndefined(); // needs slugInfo
  expect(d.reviews).toBeUndefined(); // needs rate details
});

it('each piece shows up as soon as it resolves (header before centers)', async () => {
  const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => expect(d.name).toBeDefined());
  d.name.resolve(R.fullName);
  d.image.resolve(R.image);
  d.expertise.resolve(R.expertise);
  await waitFor(() => expect(result.current.props.information?.display_name).toBe('تست نمونه'));
  expect(result.current.props.centers).toBeUndefined();
  d.centers.resolve(R.centers);
  await waitFor(() => expect(result.current.props.centers).toHaveLength(2));
});

// Expertise chips "like search" are on for every doctor (GrowthBook flag removed), so keyword
// tags are always requested once name + centers are known.
it('keyword tags are always fetched after name and centers', async () => {
  const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => expect(d.name).toBeDefined());
  expect(d.tags).toBeUndefined();
  d.name.resolve(R.fullName);
  d.centers.resolve(R.centers);
  await waitFor(() => expect(d.tags).toBeDefined());
  d.tags.resolve([{ name: 'x' }]);
  await waitFor(() => expect(result.current.props.keywordTags).toEqual([{ name: 'x' }]));
});

it('tier B waits for its dependency', async () => {
  renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => expect(d.slug).toBeDefined());
  d.slug.resolve(R.slugValidation);
  await waitFor(() => expect(d.code).toBeDefined());
  d.rate.resolve(R.rateDetails);
  await waitFor(() => expect(d.reviews).toBeDefined());
});

it('alias: validation error + full-profile under another slug → pieces re-issued under validatedSlug, no fatal', async () => {
  const ALIAS = 'دکتر-کانونی-0';
  (getProfile as jest.Mock).mockResolvedValueOnce({ fullProfileData: { slug: ALIAS } });
  const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => ['name', 'image', 'expertise', 'rate'].forEach(k => expect(d[k]).toBeDefined()));
  // optimistic URL-slug header requests fail (slug unknown to drprofile) — incl. their one retry
  for (const k of ['name', 'image', 'expertise']) {
    d[k].reject(new Error('404'));
    d[k].promise.catch(() => undefined);
  }
  d.rate.resolve(R.rateDetails);
  await waitFor(() => expect(result.current.fatal).toBeNull());
  d.slug.resolve(NOT_FOUND);
  await waitFor(() => expect(d['name@alias']).toBeDefined());
  expect(result.current.fatal).toBeNull();
  expect(d.reviews).toBeUndefined(); // reviews only under validatedSlug
  d['rate@alias'].resolve(R.rateDetails); // rate re-issued under the canonical slug too
  await waitFor(() => expect(d['reviews@alias']).toBeDefined());
  d['name@alias'].resolve(R.fullName);
  d['image@alias'].resolve(R.image);
  d['expertise@alias'].resolve(R.expertise);
  await waitFor(() => expect(result.current.props.information?.display_name).toBe('تست نمونه'));
  expect(result.current.props.slug).toBe(ALIAS);
  expect(result.current.fatal).toBeNull();
  expect(replace).not.toHaveBeenCalled();
}, 10000);

it('client navigation to another doctor: nothing of A shows under B, B reads its own seed', async () => {
  const B = 'دکتر-دوم-0';
  const qc = new QueryClient();
  qc.setQueryData([ServerStateKeysEnum.Search, 'b'], {
    search: { result: [{ type: 'doctor', slug: B, display_name: 'دکتر دوم', display_expertise: 'قلب' }] },
  });
  const { result, rerender } = renderHook(({ slug }) => useProgressiveProfile(slug, true), {
    wrapper: wrap(qc),
    initialProps: { slug: FIXTURE_SLUG },
  });
  await waitFor(() => ['slug', 'name', 'image', 'expertise'].forEach(k => expect(d[k]).toBeDefined()));
  d.slug.resolve(R.slugValidation);
  d.name.resolve(R.fullName);
  d.image.resolve(R.image);
  d.expertise.resolve(R.expertise);
  await waitFor(() => expect(result.current.pieces.fullName).toBeDefined());
  expect(result.current.seed).toBeNull();

  rerender({ slug: B });
  // B shows B's own search data (never A's) until B's responses arrive
  expect(result.current.pieces.fullName).toEqual({ name: 'دکتر', family: 'دوم' });
  expect(result.current.pieces.image).toBeUndefined();
  expect(result.current.props.information?.display_name).not.toBe('تست نمونه');
  expect(result.current.seed).toEqual(expect.objectContaining({ display_name: 'دکتر دوم' }));
  expect(result.current.complete).toBe(false);
  await waitFor(() => expect(d['name@b']).toBeDefined());
  expect(result.current.pieces.fullName).toEqual({ name: 'دکتر', family: 'دوم' });
  expect(result.current.complete).toBe(false);
});

it('fatal 500: header pieces all fail under the final slug and there is no seed', async () => {
  const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => ['name', 'image', 'expertise'].forEach(k => expect(d[k]).toBeDefined()));
  for (const k of ['name', 'image', 'expertise']) {
    d[k].reject(new Error('500'));
    d[k].promise.catch(() => undefined);
  }
  await new Promise(r => setTimeout(r, 1500)); // past the one retry
  expect(result.current.fatal).toBeNull(); // slug resolution still pending
  d.slug.resolve(R.slugValidation);
  await waitFor(() => expect(result.current.fatal).toEqual({ statusCode: 500 }));
}, 10000);

it('slugInfo with user_id → user data never requested; widgets/biko wait for header pieces', async () => {
  renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => expect(d.slug).toBeDefined());
  d.slug.resolve(R.slugValidation);
  await waitFor(() => expect(d.code).toBeDefined());
  expect(d.biko).toBeUndefined();
  d.name.resolve(R.fullName);
  d.image.resolve(R.image);
  d.expertise.resolve(R.expertise);
  d.bio.resolve(R.biography);
  d.centers.resolve(R.centers);
  await waitFor(() => expect(d.biko).toBeDefined());
  expect(d.user).toBeUndefined();
});

it('hidden rates → reviews never requested, feedbacks still resolve', async () => {
  const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => expect(d.rate).toBeDefined());
  d.rate.resolve({ ...R.rateDetails, hide_rates: true });
  await waitFor(() => expect(result.current.props.feedbacks).toBeDefined());
  expect(d.reviews).toBeUndefined();
});

it('piece failure isolates: biography fails, header still renders, no fatal', async () => {
  // per-piece retry: 1 (hook option wins over client defaults) → the retry hits the same rejected promise
  const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => expect(d.bio).toBeDefined());
  d.bio.reject(new Error('500'));
  d.bio.promise.catch(() => undefined);
  d.name.resolve(R.fullName);
  d.image.resolve(R.image);
  d.expertise.resolve(R.expertise);
  await waitFor(() => expect(result.current.pieces.biography).toBeNull(), { timeout: 3000 });
  expect(result.current.fatal).toBeNull();
  expect(result.current.props.information.display_name).toBe('تست نمونه');
});

it('redirect: slug validation says redirect → location.replace, same as today; events once (StrictMode)', async () => {
  const { rerender } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap(new QueryClient(), true) });
  await waitFor(() => expect(d.slug).toBeDefined());
  d.slug.resolve(REDIRECT);
  await waitFor(() => expect(replace).toHaveBeenCalledWith(encodeURI('/dr/دکتر-جدید-0/')));
  rerender();
  expect(replace).toHaveBeenCalledTimes(1);
  const redirects = mockSendEvent.mock.calls.filter(([e]) => e.group === 'doctor_slug_redirect');
  expect(redirects).toHaveLength(1);
  expect(redirects[0][0]).toMatchObject({
    type: 'slug_validation_alias',
    event: { original_slug: FIXTURE_SLUG, redirect_route: '/dr/دکتر-جدید-0/', redirect_status_code: 301, isServer: false },
  });
});

it('not found → fatal 404 + 404 event', async () => {
  const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap() });
  await waitFor(() => expect(d.slug).toBeDefined());
  d.slug.resolve(NOT_FOUND);
  await waitFor(() => expect(result.current.fatal).toEqual({ statusCode: 404 }));
  expect(mockSendEvent).toHaveBeenCalledWith(expect.objectContaining({ group: 'doctor_profile_404', type: 'page_not_found' }));
});

it('disabled → no requests', () => {
  renderHook(() => useProgressiveProfile(FIXTURE_SLUG, false), { wrapper: wrap() });
  expect(Object.keys(d)).toHaveLength(0);
});

describe('prefetchBookingPieces (started at the tap)', () => {
  const consultHit = (slug: string) => ({
    type: 'doctor',
    slug,
    display_name: 'تست نمونه',
    server_id: 1,
    centers: [{ id: 'c1', status: 1, name: 'مطب' }],
    center_id: ['c1', '5532'],
    consult_services: [{ id: 's1', free_price: 6000000 }],
  });

  it('warms exactly the queries the profile reads: no second request for centers, online services or Saman', async () => {
    const qc = new QueryClient();
    qc.setQueryData([ServerStateKeysEnum.Search, 'x'], { search: { result: [consultHit(FIXTURE_SLUG)] } });
    prefetchBookingPieces(qc, FIXTURE_SLUG, undefined);
    await waitFor(() => ['centers', 'online', 'saman', 'waiting'].forEach(k => expect(d[k]).toBeDefined()));
    // the header fetchers report to Splunk: never started before the profile itself
    ['name', 'expertise', 'image', 'bio', 'slug'].forEach(k => expect(d[k]).toBeUndefined());
    d.centers.resolve(R.centers);
    d.online.resolve({ services: [], channels: [] });
    d.saman.resolve({ centers: [] });
    d.waiting.resolve(R.waitingTime ?? []);

    const P = jest.requireMock('@/modules/profile/functions/profilePieces');
    const { samanDoctorAvailabilityStatus } = jest.requireMock('@/common/apis/services/booking/samanDoctorAvailabilityStatus');
    const before = { centers: P.fetchCenters.mock.calls.length, online: P.fetchOnlineServices.mock.calls.length, waiting: P.fetchWaitingTime.mock.calls.length };
    const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap(qc) });
    await waitFor(() => expect(result.current.pieces.centers).toEqual(R.centers));
    expect(P.fetchCenters.mock.calls.length).toBe(before.centers);
    expect(P.fetchOnlineServices.mock.calls.length).toBe(before.online);
    expect(P.fetchWaitingTime.mock.calls.length).toBe(before.waiting);
    expect(qc.getQueryData([ServerStateKeysEnum.SamanDoctorAvailabilityStatus, FIXTURE_SLUG])).toEqual({ centers: [] });
    expect(samanDoctorAvailabilityStatus).toHaveBeenCalledTimes(1);
  });

  it('still in flight when the profile opens: the booking card stays loading and waits for that same request', async () => {
    const qc = new QueryClient();
    qc.setQueryData([ServerStateKeysEnum.Search, 'x'], { search: { result: [consultHit(FIXTURE_SLUG)] } });
    prefetchBookingPieces(qc, FIXTURE_SLUG, undefined);
    await waitFor(() => ['centers', 'online', 'saman'].forEach(k => expect(d[k]).toBeDefined()));

    const P = jest.requireMock('@/modules/profile/functions/profilePieces');
    const before = { centers: P.fetchCenters.mock.calls.length, online: P.fetchOnlineServices.mock.calls.length };
    const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap(qc) });
    await waitFor(() => expect(d.name).toBeDefined()); // the profile's own queries have started
    expect(qc.getQueryState(['profilePiece', 'centers', FIXTURE_SLUG, null, FIXTURE_SLUG])?.status).toBe('loading');
    expect(P.fetchCenters.mock.calls.length).toBe(before.centers);

    d.centers.resolve(R.centers);
    d.online.resolve({ services: [], channels: [] });
    await waitFor(() => expect(result.current.pieces.centers).toEqual(R.centers));
    await waitFor(() => expect(result.current.pieces.onlineServices).toEqual([]));
    expect(P.fetchCenters.mock.calls.length).toBe(before.centers);
    expect(P.fetchOnlineServices.mock.calls.length).toBe(before.online);
  });

  it('a failed prefetch leaves nothing cached: the profile starts as without it (own request)', async () => {
    const qc = new QueryClient();
    qc.setQueryData([ServerStateKeysEnum.Search, 'x'], { search: { result: [consultHit(FIXTURE_SLUG)] } });
    prefetchBookingPieces(qc, FIXTURE_SLUG, undefined);
    await waitFor(() => expect(d.centers).toBeDefined());
    const P = jest.requireMock('@/modules/profile/functions/profilePieces');
    const failed = d.centers;
    delete d.centers; // the retry (and the profile's own request) get a fresh deferred
    failed.reject(new Error('network'));
    await waitFor(() => expect(d.centers).toBeDefined(), { timeout: 3000 }); // retry: 1 (after ~1s)
    const retry = d.centers;
    delete d.centers;
    retry.reject(new Error('network'));
    const centersKey = ['profilePiece', 'centers', FIXTURE_SLUG, null, FIXTURE_SLUG];
    await waitFor(() => expect(qc.getQueryCache().find(centersKey, { exact: true })).toBeUndefined());

    const calls = P.fetchCenters.mock.calls.length;
    const { result } = renderHook(() => useProgressiveProfile(FIXTURE_SLUG, true), { wrapper: wrap(qc) });
    await waitFor(() => expect(P.fetchCenters.mock.calls.length).toBe(calls + 1));
    d.centers.resolve(R.centers);
    await waitFor(() => expect(result.current.pieces.centers).toEqual(R.centers));
  });

  it("prefetches the online-visit CTA's first free slot for each bookable consult service, under the card's key", async () => {
    const qc = new QueryClient();
    qc.setQueryData([ServerStateKeysEnum.Search, 'x'], { search: { result: [consultHit(FIXTURE_SLUG)] } });
    prefetchBookingPieces(qc, FIXTURE_SLUG, undefined);
    await waitFor(() => ['centers', 'online'].forEach(k => expect(d[k]).toBeDefined()));
    d.centers.resolve(R.centers); // includes 5532 with user_center_id 'uc-consult'
    d.online.resolve({
      services: [
        { id: 'cs1|1', can_booking: true, service: { id: 'sv1', title: 'ویزیت آنلاین' } },
        { id: 'cs2|1', can_booking: false, can_request: false, service: { id: 'old', title: 'قدیمی' } },
      ],
      channels: [],
    });
    await waitFor(() => expect(d['first:sv1:uc-consult']).toBeDefined());
    expect(d['first:old:uc-consult']).toBeUndefined(); // not bookable: the card does not show it
    d['first:sv1:uc-consult'].resolve({ status: 0, result: { free_turn: { from: 1790000000 } } });
    await waitFor(() => expect(qc.getQueryData(['firstAvailableBooking', '5532', 'sv1', 'uc-consult'])).toBeDefined());
  });

  it('online visit missing from the search card but present in the centers: still prefetched, after the centers', async () => {
    const qc = new QueryClient();
    const hit = { ...consultHit(FIXTURE_SLUG), center_id: ['c1'], consult_services: [] };
    qc.setQueryData([ServerStateKeysEnum.Search, 'x'], { search: { result: [hit] } });
    prefetchBookingPieces(qc, FIXTURE_SLUG, undefined);
    await waitFor(() => expect(d.centers).toBeDefined());
    expect(d.online).toBeUndefined();
    d.centers.resolve(R.centers); // includes the 5532 center
    await waitFor(() => expect(d.online).toBeDefined());
  });

  it('chat lifecycle hours: prefetched by slug only when the flag is on for this doctor', async () => {
    const lifecycle = jest.requireMock('@/common/apis/services/hami/chatLifecycleSettings');
    const qc = new QueryClient();
    qc.setQueryData([ServerStateKeysEnum.Search, 'x'], { search: { result: [consultHit(FIXTURE_SLUG)] } });
    mockFlagOn = false;
    prefetchBookingPieces(qc, FIXTURE_SLUG, undefined);
    await waitFor(() => expect(d.online).toBeDefined());
    expect(lifecycle.fetchChatLifecycleAutoCloseHours).not.toHaveBeenCalled();

    const qc2 = new QueryClient();
    qc2.setQueryData([ServerStateKeysEnum.Search, 'x'], { search: { result: [consultHit(FIXTURE_SLUG)] } });
    mockFlagOn = true;
    prefetchBookingPieces(qc2, FIXTURE_SLUG, undefined);
    await waitFor(() => expect(lifecycle.fetchChatLifecycleAutoCloseHours).toHaveBeenCalledWith({ doctorSlug: FIXTURE_SLUG }));
    await waitFor(() => expect(qc2.getQueryData(lifecycle.chatLifecycleSlugKey(FIXTURE_SLUG))).toBe(72));
    mockFlagOn = false;
  });

  it('no online-visit request when the tapped card has no online visit', async () => {
    const qc = new QueryClient();
    const hit = { ...consultHit(FIXTURE_SLUG), center_id: ['c1'], consult_services: [] };
    qc.setQueryData([ServerStateKeysEnum.Search, 'x'], { search: { result: [hit] } });
    prefetchBookingPieces(qc, FIXTURE_SLUG, undefined);
    await waitFor(() => expect(d.centers).toBeDefined());
    expect(d.online).toBeUndefined();
  });
});
