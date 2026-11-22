import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';

var mockRoutes: Record<string, any[]> = {}; // eslint-disable-line no-var
var mockSaman: Record<string, any> = {}; // eslint-disable-line no-var
var mockSendEvent = jest.fn(); // eslint-disable-line no-var
var mockSearchCalls: any[] = []; // eslint-disable-line no-var
var mockRealTurns: Record<string, any> = {}; // eslint-disable-line no-var
var mockRealTurnCalls: any[] = []; // eslint-disable-line no-var

jest.mock('@/common/apis/services/search/search', () => ({
  search: async (params: any) => {
    mockSearchCalls.push(params);
    const key = params.query?.center ? `center:${params.query.center}` : params.route;
    return { search: { result: mockRoutes[key] ?? [] } };
  },
}));
jest.mock('@/common/apis/services/booking/samanDoctorAvailabilityStatus', () => ({
  samanDoctorAvailabilityStatus: async (slug: string) => {
    if (mockSaman[slug] === 'down') throw new Error('saman down');
    return mockSaman[slug] ?? { centers: [] };
  },
}));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: (...a: any[]) => mockSendEvent(...a) }) }));
jest.mock('./realTurn', () => ({
  firstRealTurn: async (request: any) => {
    mockRealTurnCalls.push(request);
    const turn = mockRealTurns[request.slug];
    if (turn === 'down') throw new Error('booking down');
    return turn ?? null;
  },
}));
// next/dynamic loads synchronously here: the REAL new search card (DoctorCardV2), only its save/share chunk left out
jest.mock('next/dynamic', () => (loader: () => unknown) =>
  String(loader).includes('cardActionsV2')
    ? () => null
    : (props: any) =>
        require('react').createElement(require('@/modules/search/components/productCard/doctorCardV2/doctorCardV2').DoctorCardV2, props),
);

import UniversityInPersonSuggestion from './UniversityInPersonSuggestion';
import { universityContext } from './rank';
import { PROFILE_CARD_MIN_HEIGHT, slotText } from './UniversityInPersonSuggestion';

const FEIZ = '272';
const OTHER_MUI = '501';
const future = String(Math.floor(Date.now() / 1000) + 86_400);
const EYE = [{ degree: { name: 'متخصص' }, expertise: { name: 'چشم پزشکی' }, expertise_groups: [{ name: 'چشم پزشکی' }] }];
const doctor = (slug: string, centers: string[]) => ({
  type: 'doctor',
  title: slug,
  url: `/dr/${slug}/`,
  expertises: EYE,
  centers: centers.map(id => ({ id, name: id === FEIZ ? 'بیمارستان فیض' : 'مرکز دیگر', city_name: 'اصفهان', user_center_id: `uc-${id}`, center_type: 2 })),
  freeturns_info: centers.map(center_id => ({ center_id, freeturn: future })),
});
const bookable = (center: string, ok = true) => ({
  centers: [{ id: center, availability_status: { booking_available: ok, nearest_time_slot: ok ? '2026-11-19T09:00:00+03:30' : null } }],
});
const SLOT = Math.floor(Date.now() / 1000) + 3 * 86_400;
const realTurn = (serviceId = 'svc-1') => ({ from: SLOT, serviceId });
const profileExpertises = {
  group_expertises: [{ name: 'چشم پزشکی', en_slug: 'ophthalmology' }],
  expertises: [{ expertise_name: 'چشم پزشکی', degree_name: 'متخصص', slug: 'ophthalmology' }],
};
const context = universityContext([{ id: FEIZ }])!;

const renderWith = (ui: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

beforeEach(() => {
  mockRoutes = {};
  mockSaman = {};
  mockSearchCalls = [];
  mockRealTurns = {};
  mockRealTurnCalls = [];
  mockSendEvent.mockClear();
});

it('shows bookable colleagues of the same center, links tagged, and reports view + click', async () => {
  mockRoutes[`center:${FEIZ}`] = [doctor('همکار-فیض', [FEIZ]), doctor('دکتر-خودش', [FEIZ])];
  mockSaman['همکار-فیض'] = bookable(FEIZ);
  mockRealTurns['همکار-فیض'] = realTurn();
  renderWith(<UniversityInPersonSuggestion context={context} expertises={profileExpertises} ownSlug="دکتر-خودش" citySlug="isfahan" placement="profile" />);

  expect(await screen.findByText('پزشکانی که در بیمارستان فیض نوبت خالی دارند')).toBeTruthy();
  const cards = screen.getAllByTestId('university-suggestion-card');
  expect(cards).toHaveLength(1);
  // the real new card, design 2 («stack»), hospital state
  const card = cards[0].querySelector('[data-doctor-card-v2]')!;
  expect(card.getAttribute('data-doctor-card-v2')).toBe('stack');
  expect(card.getAttribute('data-doctor-card-v2-kind')).toBe('hospital');
  expect(card.textContent).toContain('ویزیت حضوری');
  expect(card.textContent).toContain('اولین نوبت:');
  expect(card.textContent).toContain(slotText(SLOT));
  expect(card.textContent).toContain('بیمارستان فیض');
  expect(card.textContent).not.toContain('نوبت اینترنتی ندارد');
  // the in-person box opens booking at exactly the center and service whose free turn was found — no booking tap of
  // the search card's own (it would pick a center from Saman, maybe an office outside the university)
  const links = Array.from(card.querySelectorAll('a')).map(a => decodeURIComponent(a.getAttribute('href') ?? ''));
  // (Next's Link drops the trailing slash in href; the site adds it back)
  expect(links).toContain(`/booking/همکار-فیض?centerId=${FEIZ}&serviceId=svc-1&ref=university_inperson_suggestion`);
  expect(links).toContain('/dr/همکار-فیض?ref=university_inperson_suggestion');
  expect(card.querySelector('.vpp-box')).toBeNull();
  // the real turn was read at that university center, with the center's booking id from the search hit
  expect(mockRealTurnCalls).toEqual([{ slug: 'همکار-فیض', centerId: FEIZ, userCenterId: `uc-${FEIZ}` }]);

  // searched: own center, the university's expertise list (index filter), the city's hospital doctors
  expect(mockSearchCalls.map(c => [c.route, c.query.center ?? c.query.university ?? c.query.result_type])).toEqual(
    expect.arrayContaining([
      ['', FEIZ],
      ['ir/exp-ophthalmology', 'mui'],
      ['isfahan/ophthalmology', 'پزشکان+بیمارستانی'],
    ]),
  );
  await waitFor(() =>
    expect(mockSendEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'university_inperson_suggestion-view',
        event: expect.objectContaining({ slug: 'دکتر-خودش', university: 'mui', shown_doctors: ['همکار-فیض'], shown_tiers: [1], shown_slots: [SLOT] }),
      }),
    ),
  );
  const bookingBox = Array.from(card.querySelectorAll('a')).find(a => (a.getAttribute('href') ?? '').startsWith('/booking/'))!;
  bookingBox.addEventListener('click', event => event.preventDefault()); // jsdom: no navigation
  fireEvent.click(bookingBox);
  expect(mockSendEvent).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'university_inperson_suggestion-click-doctor',
      event: expect.objectContaining({ doctor: 'همکار-فیض', position: 1, tier: 1, center_id: FEIZ, slot: SLOT, element: 'action-button' }),
      keepalive: true,
    }),
  );
});

it('falls back to other centers of the same university; the heading names the city', async () => {
  mockRoutes['ir/exp-ophthalmology'] = [doctor('همکار-دانشگاه', [OTHER_MUI])];
  mockSaman['همکار-دانشگاه'] = bookable(OTHER_MUI);
  mockRealTurns['همکار-دانشگاه'] = realTurn();
  renderWith(<UniversityInPersonSuggestion context={context} expertises={profileExpertises} ownSlug="دکتر-خودش" citySlug="isfahan" placement="profile" />);
  expect(await screen.findByText('پزشکانی که در اصفهان نوبت خالی دارند')).toBeTruthy();
  expect(screen.getAllByTestId('university-suggestion-card')).toHaveLength(1);
});

it('Saman says bookable but there is no real free time (Dr. Jamshidian) → no doctor shown, «no_real_turn», the box says so', async () => {
  mockRoutes[`center:${FEIZ}`] = [doctor('همکار-بی-وقت', [FEIZ])];
  mockSaman['همکار-بی-وقت'] = bookable(FEIZ);
  const { container } = renderWith(<UniversityInPersonSuggestion context={context} expertises={profileExpertises} ownSlug="دکتر-خودش" placement="profile" />);
  await waitFor(() =>
    expect(mockSendEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'university_inperson_suggestion-empty',
        event: expect.objectContaining({ reason: 'no_real_turn', saman_open_count: 1, real_checked_count: 1 }),
      }),
    ),
  );
  expect(container.textContent).toBe('فعلاً پزشک دیگری از همین دانشگاه نوبت خالی ندارد');
});

it('the real-turn read failing for everyone → no doctor shown, «turn_check_error», no claim', async () => {
  mockRoutes[`center:${FEIZ}`] = [doctor('همکار-خطا', [FEIZ])];
  mockSaman['همکار-خطا'] = bookable(FEIZ);
  mockRealTurns['همکار-خطا'] = 'down';
  const { container } = renderWith(<UniversityInPersonSuggestion context={context} expertises={profileExpertises} ownSlug="دکتر-خودش" placement="profile" />);
  await waitFor(() =>
    expect(mockSendEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'university_inperson_suggestion-empty', event: expect.objectContaining({ reason: 'turn_check_error' }) }),
    ),
  );
  expect(container.textContent).toBe('پزشکان دیگرِ همین دانشگاه');
});

it('nobody bookable at a university center → nothing on screen (not even the heading), and an «empty» event', async () => {
  mockRoutes[`center:${FEIZ}`] = [doctor('همکار-دیگر', [FEIZ])];
  mockSaman['همکار-دیگر'] = bookable(FEIZ, false);
  const { container } = renderWith(
    <UniversityInPersonSuggestion
      context={context}
      expertises={profileExpertises}
      ownSlug="دکتر-خودش"
      placement="booking-full"
      plain={{}}
    />,
  );
  await waitFor(() =>
    expect(mockSendEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'university_inperson_suggestion-empty',
        event: expect.objectContaining({ reason: 'no_bookable', candidate_count: 1 }),
      }),
    ),
  );
  expect(container.textContent).toBe('');
});

it('reads the next Saman batch only when nobody in the first one has a real turn', async () => {
  mockRoutes[`center:${FEIZ}`] = Array.from({ length: 10 }, (_, i) => doctor(`همکار${i}`, [FEIZ]));
  mockSaman['همکار9'] = bookable(FEIZ); // only the 10th candidate is bookable
  mockRealTurns['همکار9'] = realTurn();
  renderWith(<UniversityInPersonSuggestion context={context} expertises={profileExpertises} ownSlug="دکتر-خودش" placement="profile" />);
  expect(await screen.findByText('پزشکانی که در بیمارستان فیض نوبت خالی دارند')).toBeTruthy();
  expect(screen.getAllByTestId('university-suggestion-card')[0].textContent).toContain('همکار9');
  await waitFor(() =>
    expect(mockSendEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'university_inperson_suggestion-view', event: expect.objectContaining({ checked_count: 10 }) }),
    ),
  );
  expect(mockSendEvent.mock.calls.filter(([e]) => e.type.endsWith('-empty'))).toHaveLength(0);
});

it('Saman down for every candidate → no doctor, «saman_error» (not «no_bookable»), the box kept without a claim', async () => {
  mockRoutes[`center:${FEIZ}`] = [doctor('همکار-الف', [FEIZ])];
  mockSaman['همکار-الف'] = 'down';
  renderWith(<UniversityInPersonSuggestion context={context} expertises={profileExpertises} ownSlug="دکتر-خودش" placement="profile" />);
  await waitFor(
    () =>
      expect(mockSendEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'university_inperson_suggestion-empty', event: expect.objectContaining({ reason: 'saman_error' }) }),
      ),
    { timeout: 4000 },
  );
  // the reserved box stays, and does not claim «nobody has a turn» when the check failed
  expect(screen.getByTestId('university-inperson-empty').textContent).toBe('پزشکان دیگرِ همین دانشگاه');
});

it('shows the time in Tehran, whatever the device clock zone', () => {
  // 2026-12-05 05:10 UTC = 14 آذر 08:40 Tehran
  expect(slotText(Date.UTC(2026, 11, 5, 5, 10) / 1000)).toMatch(/14 آذر ساعت 08:40|۱۴ آذر ساعت ۰۸:۴۰/);
});

it('profile: the card place is held from the first paint (no layout shift), and kept with a link when nobody has a turn', async () => {
  mockRoutes[`center:${FEIZ}`] = [doctor('همکار-بی-نوبت', [FEIZ])];
  mockSaman['همکار-بی-نوبت'] = bookable(FEIZ, false);
  renderWith(
    <UniversityInPersonSuggestion
      context={context}
      expertises={profileExpertises}
      ownSlug="دکتر-خودش"
      placement="profile"
      emptyLink={{ title: 'همهٔ پزشکان بیمارستان فیض', href: '/center/feiz/' }}
    />,
  );
  // before any answer: the reserved box is already there, at the card's height
  const loading = screen.getByTestId('university-inperson-loading');
  expect(loading.className).toContain(PROFILE_CARD_MIN_HEIGHT);
  // nobody bookable: the same height, a link to the doctor's own hospital (inside the university), never collapsed
  const empty = await screen.findByTestId('university-inperson-empty');
  expect(empty.className).toContain(PROFILE_CARD_MIN_HEIGHT);
  expect(screen.getByText('همهٔ پزشکان بیمارستان فیض').getAttribute('href')).toBe('/center/feiz/');
  expect(screen.queryByTestId('university-suggestion-card')).toBeNull();
});

it('profile with several doctors: side by side in one row, inside the same reserved height', async () => {
  mockRoutes[`center:${FEIZ}`] = [doctor('همکار-۱', [FEIZ]), doctor('همکار-۲', [FEIZ])];
  mockSaman['همکار-۱'] = bookable(FEIZ);
  mockSaman['همکار-۲'] = bookable(FEIZ);
  mockRealTurns['همکار-۱'] = realTurn();
  mockRealTurns['همکار-۲'] = realTurn();
  renderWith(<UniversityInPersonSuggestion context={context} expertises={profileExpertises} ownSlug="دکتر-خودش" placement="profile" />);
  const box = await screen.findByTestId('university-inperson-suggestion');
  expect(box.className).toContain(PROFILE_CARD_MIN_HEIGHT);
  const cards = screen.getAllByTestId('university-suggestion-card');
  expect(cards).toHaveLength(2);
  expect(cards[0].className).toContain('shrink-0');
  expect(cards[0].parentElement!.className).toContain('overflow-x-auto');
});
