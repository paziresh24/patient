import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';

var mockRoutes: Record<string, any[]> = {}; // eslint-disable-line no-var
var mockSaman: Record<string, any> = {}; // eslint-disable-line no-var
var mockSendEvent = jest.fn(); // eslint-disable-line no-var
var mockSearchCalls: any[] = []; // eslint-disable-line no-var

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
jest.mock('@/modules/booking/components/recommend/card/card', () => ({
  __esModule: true,
  default: ({ listOfDoctors, clickRecommendEvent }: any) => (
    <div>
      {listOfDoctors.map((doctor: any) => (
        <div key={doctor.id} data-testid="card">
          {doctor.displayName} | {doctor.displayAddress} | {doctor.url} | {doctor.action[0].title}
          <button onClick={() => clickRecommendEvent(doctor.id, 'action_button')}>book {doctor.displayName}</button>
        </div>
      ))}
    </div>
  ),
}));

import UniversityInPersonSuggestion from './UniversityInPersonSuggestion';
import { universityContext } from './rank';

const FEIZ = '272';
const OTHER_MUI = '501';
const future = String(Math.floor(Date.now() / 1000) + 86_400);
const EYE = [{ degree: { name: 'متخصص' }, expertise: { name: 'چشم پزشکی' }, expertise_groups: [{ name: 'چشم پزشکی' }] }];
const doctor = (slug: string, centers: string[]) => ({
  type: 'doctor',
  title: slug,
  url: `/dr/${slug}/`,
  expertises: EYE,
  centers: centers.map(id => ({ id, name: id === FEIZ ? 'بیمارستان فیض' : 'مرکز دیگر' })),
  freeturns_info: centers.map(center_id => ({ center_id, freeturn: future })),
});
const bookable = (center: string, ok = true) => ({
  centers: [{ id: center, availability_status: { booking_available: ok, nearest_time_slot: ok ? '2026-11-19T09:00:00+03:30' : null } }],
});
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
  mockSendEvent.mockClear();
});

it('shows bookable colleagues of the same center, links tagged, and reports view + click', async () => {
  mockRoutes[`center:${FEIZ}`] = [doctor('همکار-فیض', [FEIZ]), doctor('دکتر-خودش', [FEIZ])];
  mockSaman['همکار-فیض'] = bookable(FEIZ);
  renderWith(<UniversityInPersonSuggestion context={context} expertises={profileExpertises} ownSlug="دکتر-خودش" citySlug="isfahan" placement="profile" />);

  expect(await screen.findByText('نوبت حضوری از پزشکان همین مرکز درمانی')).toBeTruthy();
  const cards = screen.getAllByTestId('card');
  expect(cards).toHaveLength(1);
  expect(cards[0].textContent).toContain('همکار-فیض | بیمارستان فیض | /dr/همکار-فیض/?ref=university_inperson_suggestion | دریافت نوبت');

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
        event: expect.objectContaining({ slug: 'دکتر-خودش', university: 'mui', shown_doctors: ['همکار-فیض'], shown_tiers: [1] }),
      }),
    ),
  );
  fireEvent.click(screen.getByText('book همکار-فیض'));
  expect(mockSendEvent).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'university_inperson_suggestion-click-doctor',
      event: expect.objectContaining({ doctor: 'همکار-فیض', tier: 1, center_id: FEIZ }),
      keepalive: true,
    }),
  );
});

it('falls back to other centers of the same university, with the university heading', async () => {
  mockRoutes['ir/exp-ophthalmology'] = [doctor('همکار-دانشگاه', [OTHER_MUI])];
  mockSaman['همکار-دانشگاه'] = bookable(OTHER_MUI);
  renderWith(<UniversityInPersonSuggestion context={context} expertises={profileExpertises} ownSlug="دکتر-خودش" citySlug="isfahan" placement="profile" />);
  expect(await screen.findByText('نوبت حضوری از پزشکان همین دانشگاه')).toBeTruthy();
  expect(screen.getAllByTestId('card')).toHaveLength(1);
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
      plain={{ title: 'نوبت حضوری از پزشکان همین مرکز یا دانشگاه' }}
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

it('checks the next batch with Saman only when nobody in the first one is bookable', async () => {
  mockRoutes[`center:${FEIZ}`] = Array.from({ length: 10 }, (_, i) => doctor(`همکار${i}`, [FEIZ]));
  mockSaman['همکار9'] = bookable(FEIZ); // only the 10th candidate is bookable
  renderWith(<UniversityInPersonSuggestion context={context} expertises={profileExpertises} ownSlug="دکتر-خودش" placement="profile" />);
  expect(await screen.findByText('نوبت حضوری از پزشکان همین مرکز درمانی')).toBeTruthy();
  expect(screen.getAllByTestId('card')[0].textContent).toContain('همکار9');
  await waitFor(() =>
    expect(mockSendEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'university_inperson_suggestion-view', event: expect.objectContaining({ checked_count: 10 }) }),
    ),
  );
  expect(mockSendEvent.mock.calls.filter(([e]) => e.type.endsWith('-empty'))).toHaveLength(0);
});

it('Saman down for every candidate → nothing shown, «saman_error» (not «no_bookable»)', async () => {
  mockRoutes[`center:${FEIZ}`] = [doctor('همکار-الف', [FEIZ])];
  mockSaman['همکار-الف'] = 'down';
  const { container } = renderWith(<UniversityInPersonSuggestion context={context} expertises={profileExpertises} ownSlug="دکتر-خودش" placement="profile" />);
  await waitFor(
    () =>
      expect(mockSendEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'university_inperson_suggestion-empty', event: expect.objectContaining({ reason: 'saman_error' }) }),
      ),
    { timeout: 4000 },
  );
  expect(container.textContent).toBe('');
});
