import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';

var mockSearchResult: any[] = []; // eslint-disable-line no-var
var mockSearchError = false; // eslint-disable-line no-var
var mockAvailability: Record<string, boolean> = {}; // eslint-disable-line no-var
var mockPartnerKey: string | undefined; // eslint-disable-line no-var
var mockSendEvent = jest.fn(); // eslint-disable-line no-var
var mockPages: Record<number, any[]> = {}; // eslint-disable-line no-var
var mockSamanFull: Record<string, any> = {}; // eslint-disable-line no-var
var mockRoutes: Record<string, any[] | 'error'> = {}; // eslint-disable-line no-var

jest.mock('@/common/apis/services/search/search', () => ({
  search: async (params: any) => {
    const byRoute = mockRoutes[params.route];
    if (byRoute === 'error') throw new Error('search down');
    return { search: { result: byRoute ?? mockPages[params.query.page] ?? [] } };
  },
  useSearch: () =>
    mockSearchError
      ? { data: undefined, isSuccess: false, isError: true, isLoading: false }
      : { data: { search: { result: mockSearchResult } }, isSuccess: true, isError: false, isLoading: false },
}));
// Booking-page insurance lookup (DrProfile + Biko): none listed in these tests — the search hit's list is the fallback.
jest.mock('./doctorInsurance', () => ({ useDoctorsInsurance: () => ({}) }));
jest.mock('@/common/apis/services/booking/samanDoctorAvailabilityStatus', () => ({
  samanDoctorAvailabilityStatus: async (slug: string) =>
    mockSamanFull[slug] ?? {
      in_person_availability: { booking_available: !!mockAvailability[slug], nearest_time_slot: null, nearest_available_time: null },
    },
}));
jest.mock('@/common/hooks/useCustomize', () => ({
  __esModule: true,
  default: (selector: any) => selector({ customize: { partnerKey: mockPartnerKey } }),
}));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: (...a: any[]) => mockSendEvent(...a) }) }));
jest.mock('@/modules/profile/hooks/useDoctorRateDetails', () => ({
  doctorSlugFromSearchHit: (hit: any) => hit?.url?.split('/').filter(Boolean).pop(),
  useRaviCardRate: () => undefined,
}));
jest.mock('@/modules/booking/components/recommend/card/card', () => ({
  __esModule: true,
  default: ({ listOfDoctors, showMore, clickRecommendEvent, onShowMoreClick }: any) => (
    <div>
      {listOfDoctors.map((doctor: any) => (
        <div key={doctor.id} data-testid="recommend-card">
          {doctor.displayName} | {doctor.url} | {doctor.action[0].title} | {doctor.action[0].description} | href:{doctor.action[0].href}
          <button onClick={() => clickRecommendEvent(doctor.id, 'action_button')}>book {doctor.displayName}</button>
        </div>
      ))}
      <a
        href={showMore.url}
        onClick={event => {
          event.preventDefault();
          onShowMoreClick?.();
        }}
      >
        {showMore.text}
      </a>
    </div>
  ),
}));
jest.mock('@/modules/search/components/card/card', () => ({
  __esModule: true,
  default: ({ baseInfo, actions }: any) => (
    <div data-testid="suggestion-card">
      {baseInfo.displayName} | {actions[0].text} | {actions[0].description}
    </div>
  ),
}));
var mockRandom = jest.fn(() => 0); // eslint-disable-line no-var
jest.mock('lodash/random', () => ({ __esModule: true, default: (...args: any[]) => (mockRandom as any)(...args) }));

import { LOCAL_PRIVATE_SPECIALISTS } from './config';
import { LocalPrivateSpecialistSuggestion, LocalPrivateSpecialistsRecommend } from './LocalPrivateSpecialists';

const OWN = 'دکتر-عبدالمجید-طاهری-0';
// The simple list mode (no plan, random pick): Dr. Taheri used to run it; he has a plan now (owner 2026-10-24).
const config = { ...LOCAL_PRIVATE_SPECIALISTS[OWN], plan: undefined, order: undefined };
const hit = (slug: string, extra: Record<string, unknown> = {}) => ({
  id: slug,
  type: 'doctor',
  title: slug,
  url: `/dr/${slug}/`,
  display_expertise: 'متخصص رادیولوژی',
  presence_freeturn: '1792416600',
  is_bulk: false,
  satisfaction: 90,
  rates_count: 50,
  actions: [{ title: 'نوبت‌دهی', top_title: '<span>اولین نوبت: <b>فردا</b></span>' }],
  ...extra,
});

const renderWith = (ui: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const sentTypes = () => mockSendEvent.mock.calls.map(([payload]) => payload.type);
const sent = (type: string) => mockSendEvent.mock.calls.map(([payload]) => payload).find(payload => payload.type === `profile_local_private_specialists-${type}`);

beforeEach(() => {
  mockSamanFull = {};
  mockRoutes = {};
  mockPartnerKey = undefined;
  mockSearchError = false;
  mockSendEvent.mockReset();
  mockSearchResult = [
    hit(OWN),
    hit('bookable', { satisfaction: 95, rates_count: 200 }),
    hit('second', { satisfaction: 80, rates_count: 10 }),
    hit('closed-by-saman'),
    hit('no-indexed-turn', { presence_freeturn: null }),
    hit('phone-only', { is_bulk: true }),
  ];
  // The own doctor and «closed-by-saman» are what the stale index would still list.
  mockAvailability = {
    [OWN]: true,
    bookable: true,
    second: true,
    'closed-by-saman': false,
    'no-indexed-turn': true,
    'phone-only': true,
  };
});

describe('LocalPrivateSpecialistsRecommend (booking «full» modal)', () => {
  it('lists only doctors Saman confirms bookable, never the own doctor', async () => {
    renderWith(<LocalPrivateSpecialistsRecommend config={config} ownSlug={OWN} />);
    await waitFor(() => expect(screen.getAllByTestId('recommend-card')).toHaveLength(2));
    expect(screen.getAllByTestId('recommend-card')[0]).toHaveTextContent('bookable | /dr/bookable/ | دریافت نوبت | اولین نوبت: فردا');
    expect(screen.getByText('سایر پزشکان سونوگرافی در شهرکرد')).toBeInTheDocument();
    expect(screen.getByText('همه پزشکان سونوگرافی شهرکرد').closest('a')).toHaveAttribute(
      'href',
      `/s/shahrekord/imaging/?result_type=${encodeURIComponent('پزشکان مطبی')}`,
    );
  });

  it('sends view once with the shown doctors, then click-doctor and click-more', async () => {
    renderWith(<LocalPrivateSpecialistsRecommend config={config} ownSlug={OWN} />);
    await waitFor(() => expect(sent('view')).toBeDefined());
    expect(sent('view')).toEqual({
      group: 'profile_local_private_specialists',
      type: 'profile_local_private_specialists-view',
      event: {
        slug: OWN,
        placement: 'booking-full',
        variant: 'local-private-specialists',
        city: 'shahrekord',
        expertise: 'رادیولوژی',
        shown_doctors: ['bookable', 'second'],
        shown_count: 2,
        bookable_count: 2,
        candidate_count: 3,
      },
    });

    fireEvent.click(screen.getByText('book second'));
    expect(sent('click-doctor')).toEqual(
      expect.objectContaining({
        keepalive: true,
        event: expect.objectContaining({ doctor: 'second', position: 2, element: 'action_button', first_turn: 'اولین نوبت: فردا' }),
      }),
    );

    fireEvent.click(screen.getByText('همه پزشکان سونوگرافی شهرکرد'));
    expect(sent('click-more')?.event).toEqual(
      expect.objectContaining({ placement: 'booking-full', target: `/s/shahrekord/imaging/?result_type=${encodeURIComponent('پزشکان مطبی')}` }),
    );
    expect(sentTypes().filter(type => type.endsWith('-view'))).toHaveLength(1);
    expect(sent('empty')).toBeUndefined();
  });

  it('renders nothing and sends «empty» when no doctor is bookable', async () => {
    mockAvailability = {};
    const { container } = renderWith(<LocalPrivateSpecialistsRecommend config={config} ownSlug={OWN} />);
    await waitFor(() => expect(sent('empty')).toBeDefined());
    expect(container).toBeEmptyDOMElement();
    expect(sent('empty')?.event).toEqual(expect.objectContaining({ reason: 'no_bookable', candidate_count: 3 }));
    expect(sent('view')).toBeUndefined();
  });

  it('sends «empty» with reason search_error when search fails', async () => {
    mockSearchError = true;
    const { container } = renderWith(<LocalPrivateSpecialistsRecommend config={config} ownSlug={OWN} />);
    await waitFor(() => expect(sent('empty')?.event).toEqual(expect.objectContaining({ reason: 'search_error' })));
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing and sends nothing for partner (university) sites', async () => {
    mockPartnerKey = 'some-university';
    const { container } = renderWith(<LocalPrivateSpecialistsRecommend config={config} ownSlug={OWN} />);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(container).toBeEmptyDOMElement();
    expect(mockSendEvent).not.toHaveBeenCalled();
  });
});

describe('LocalPrivateSpecialistSuggestion (profile)', () => {
  it('shows one bookable doctor under the title and sends view with it', async () => {
    renderWith(<LocalPrivateSpecialistSuggestion config={config} ownSlug={OWN} />);
    await waitFor(() => expect(screen.getByTestId('suggestion-card')).toBeInTheDocument());
    expect(screen.getAllByTestId('suggestion-card')).toHaveLength(1);
    // Dr. Taheri's profile card (config.availableTitle): the booking page's card and its count heading
    expect(screen.getByTestId('suggestion-card')).toHaveTextContent('bookable');
    expect(screen.getByTestId('suggestion-card')).toHaveTextContent('اولین نوبت: فردا');
    expect(screen.getByRole('button', { name: 'دریافت نوبت از دکتر bookable' })).toBeInTheDocument();
    expect(screen.getByTestId('local-specialists-count')).toHaveTextContent('پزشک سونوگرافی در شهرکرد');
    expect(screen.getByTestId('local-specialists-count')).toHaveTextContent('همین حالا نوبت خالی');
    expect(screen.getByText('مشاهده سایر پزشکان سونوگرافی شهرکرد')).toBeInTheDocument();
    await waitFor(() => expect(sent('view')).toBeDefined());
    expect(sent('view')?.event).toEqual(
      expect.objectContaining({ placement: 'profile', shown_doctors: ['bookable'], shown_count: 1, bookable_count: 2 }),
    );
  });

  it('renders nothing and sends «empty» when no doctor is bookable', async () => {
    mockAvailability = {};
    const { container } = renderWith(<LocalPrivateSpecialistSuggestion config={config} ownSlug={OWN} />);
    await waitFor(() => expect(sent('empty')).toBeDefined());
    expect(container).toBeEmptyDOMElement();
    expect(sent('empty')?.event).toEqual(expect.objectContaining({ placement: 'profile', reason: 'no_bookable' }));
  });
});

describe('simple list mode: the random pick', () => {
  it('is made once per mount — a refetch must not swap the card under the visitor', async () => {
    mockRandom.mockClear();
    mockRandom.mockReturnValue(1);
    const { rerender } = renderWith(<LocalPrivateSpecialistSuggestion config={config} ownSlug={OWN} />);
    await waitFor(() => expect(screen.getByTestId('suggestion-card')).toHaveTextContent('second'));
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <LocalPrivateSpecialistSuggestion config={config} ownSlug={OWN} />
      </QueryClientProvider>,
    );
    expect(mockRandom).toHaveBeenCalledTimes(1);
    mockRandom.mockReturnValue(0);
  });
});

describe('Dr. Taheri (plan, owner 2026-10-24)', () => {
  const taheri = LOCAL_PRIVATE_SPECIALISTS[OWN];
  const JAFARI = 'دکتر-عصمت-جعفری-دهکردی';
  const KIANI = 'دکتر-حسن-کیانی-هرچگانی-0';
  const MORADI = 'دکتر-الهام-مرادی-8';
  const status = (inPerson: boolean, slot: string | null, onlineOk = false) => ({
    in_person_availability: { booking_available: inPerson, nearest_time_slot: slot },
    online_visit_availability: { booking_available: onlineOk },
  });
  const searched: string[] = [];

  beforeEach(() => {
    searched.length = 0;
    mockSearchResult = [
      hit(OWN),
      hit(KIANI, { satisfaction: 95, rates_count: 300, consult_active_booking: true, consult_freeturn: 1792509900 }),
      hit(JAFARI, { satisfaction: 92, rates_count: 308 }),
      hit(MORADI, { satisfaction: 93, rates_count: 142 }),
      hit('office-x', { satisfaction: 99, rates_count: 400 }),
    ];
    mockSamanFull = {
      [JAFARI]: status(true, '2026-10-24T09:50:00+03:30'),
      // Kiani is on the same day AND has a bookable online visit: inside one group that bonus would put him first
      [KIANI]: status(true, '2026-10-24T17:30:00+03:30', true),
      [MORADI]: status(true, '2026-10-24T17:20:00+03:30'),
      'office-x': status(true, '2026-10-24T08:00:00+03:30'),
    };
  });

  it('Dr. Kiani first, Dr. Jafari second, Dr. Moradi third (owner 2026-11-01), then the offices; no online doctors', async () => {
    renderWith(<LocalPrivateSpecialistsRecommend config={taheri} ownSlug={OWN} />);
    await waitFor(() => expect(screen.getAllByTestId('recommend-card')).toHaveLength(4));
    const cards = screen.getAllByTestId('recommend-card').map(card => (card.textContent ?? '').split(' | ')[0]);
    expect(cards.slice(0, 3)).toEqual([KIANI, JAFARI, MORADI]);
    expect(cards[3]).toBe('office-x');
    expect(screen.getAllByTestId('recommend-card').every(card => !/ویزیت آنلاین/.test(card.textContent ?? ''))).toBe(true);
  });

  it('the profile card is Kiani, the same one every time; with him full, the next group', async () => {
    renderWith(<LocalPrivateSpecialistSuggestion config={taheri} ownSlug={OWN} />);
    await waitFor(() => expect(screen.getByTestId('suggestion-card')).toHaveTextContent(`دریافت نوبت از دکتر ${KIANI}`));
    expect(screen.getByTestId('suggestion-card')).toHaveTextContent('منتخب مراجعان');
    expect(screen.getByTestId('local-specialists-count')).toHaveTextContent('پزشک سونوگرافی در شهرکرد');
  });

  it.each([
    [0, KIANI],
    [5, KIANI], // [6,2,2]: draws 0–5 → Kiani (60%)
    [6, JAFARI],
    [7, JAFARI],
    [8, MORADI],
    [9, MORADI],
  ])('the profile card rotates over the first three doctors (draw %i → %s)', async (draw, expected) => {
    mockRandom.mockReturnValue(draw);
    renderWith(<LocalPrivateSpecialistSuggestion config={taheri} ownSlug={OWN} />);
    await waitFor(() => expect(screen.getByTestId('suggestion-card')).toHaveTextContent(`دریافت نوبت از دکتر ${expected}`));
    expect(mockRandom).toHaveBeenCalledWith(0, 9); // [6,2,2] → one draw in 0..9
    mockRandom.mockReturnValue(0);
  });

  it('Dr. Kiani full → Dr. Jafari, not a random office', async () => {
    mockSamanFull[KIANI] = status(false, null);
    renderWith(<LocalPrivateSpecialistSuggestion config={taheri} ownSlug={OWN} />);
    await waitFor(() => expect(screen.getByTestId('suggestion-card')).toHaveTextContent(`دریافت نوبت از دکتر ${JAFARI}`));
  });
});

describe('Dr. Asilian (any center, quality floor, earliest turn)', () => {
  const ASILIAN = 'دکتر-علی-اصیلیان';
  const asilian = { ...LOCAL_PRIVATE_SPECIALISTS[ASILIAN], plan: undefined }; // the pre-2026-10-24 rules (plan has its own describe)
  const derm = (slug: string, freeturn: string, center: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    hit(slug, {
      display_expertise: 'متخصص بیماریهای پوست',
      presence_freeturn: freeturn,
      satisfaction: 90,
      rates_count: 100,
      centers: [{ center_type: 1, city_name: 'اصفهان', ...center }],
      actions: [{ title: 'نوبت‌دهی', top_title: `<span>اولین نوبت: <b>${slug}-turn</b></span>` }],
      ...extra,
    });

  beforeEach(() => {
    mockSearchResult = [
      derm('page1-later', '1792600000', { map: { lat: 32.6276, lon: 51.6651 } }),
      derm('other-town', '1792400000', { map: { lat: 33.98, lon: 51.43 }, city_name: 'کاشان' }),
      derm('low-rated', '1792300000', { map: { lat: 32.6276, lon: 51.6651 } }, { satisfaction: 70 }),
    ];
    mockPages = {
      2: [derm('page2-hospital-soon', '1792500000', { center_type: 3, map: { lat: 32.6717, lon: 51.6473 } })],
      3: [derm('page3-clinic-no-coords', '1792550000', { center_type: 2, map: { lat: null, lon: null } })],
      4: [derm('page4-resident', '1792450000', { map: { lat: 32.63, lon: 51.66 } }, { display_expertise: 'دانشجوی تخصص بیماریهای پوست' })],
    };
    mockAvailability = {
      'page1-later': true,
      'other-town': true,
      'low-rated': true,
      'page2-hospital-soon': true,
      'page3-clinic-no-coords': true,
      'page4-resident': true,
    };
  });

  it('merges 4 search pages, keeps good city specialists of any center type, earliest turn first, no distance', async () => {
    renderWith(<LocalPrivateSpecialistsRecommend config={asilian} ownSlug={ASILIAN} />);
    await waitFor(() => expect(screen.getAllByTestId('recommend-card')).toHaveLength(3));
    const cards = screen.getAllByTestId('recommend-card').map(card => card.textContent ?? '');
    expect(cards[0]).toContain('page2-hospital-soon | /dr/page2-hospital-soon/ | دریافت نوبت | اولین نوبت: page2-hospital-soon-turn');
    expect(cards[1]).toContain('page3-clinic-no-coords');
    expect(cards[2]).toContain('page1-later');
    expect(cards.join()).not.toMatch(/other-town|low-rated|resident|متر|کیلومتر/);
    expect(screen.getByText('سایر پزشکان پوست اصفهان')).toBeInTheDocument();
    expect(screen.getByText('همه پزشکان پوست اصفهان').closest('a')).toHaveAttribute('href', '/s/isfahan/dermatology/');
    await waitFor(() => expect(sent('view')).toBeDefined());
    expect(sent('view')?.event).toEqual(
      expect.objectContaining({ placement: 'booking-full', shown_doctors: ['page2-hospital-soon', 'page3-clinic-no-coords', 'page1-later'] }),
    );
    expect(sent('view')?.event).not.toHaveProperty('shown_distances_km');
  });

  it('profile shows the earliest-turn doctor, tagged profile-open while own booking is open', async () => {
    renderWith(<LocalPrivateSpecialistSuggestion config={asilian} ownSlug={ASILIAN} placement="profile-open" />);
    await waitFor(() => expect(screen.getByTestId('suggestion-card')).toBeInTheDocument());
    expect(screen.getByTestId('suggestion-card')).toHaveTextContent(
      'page2-hospital-soon | دریافت نوبت از دکتر page2-hospital-soon | اولین نوبت: page2-hospital-soon-turn',
    );
    expect(screen.getByText('مشاهده سایر پزشکان پوست اصفهان')).toBeInTheDocument();
    await waitFor(() =>
      expect(sent('view')?.event).toEqual(expect.objectContaining({ placement: 'profile-open', shown_doctors: ['page2-hospital-soon'] })),
    );
  });
});

describe('Dr. Norouzi (one card per doctor)', () => {
  const NOROUZI = 'دکتر-سعید-نوروزی-0';
  const norouzi = LOCAL_PRIVATE_SPECIALISTS[NOROUZI];
  const ortho = (slug: string, title: string, freeturn: string) =>
    hit(slug, {
      title,
      display_expertise: 'متخصص ارتوپدی',
      presence_freeturn: freeturn,
      satisfaction: 90,
      rates_count: 60,
      centers: [{ center_type: 1, city_name: 'ملایر', map: { lat: null, lon: null } }],
      actions: [{ title: 'نوبت‌دهی', top_title: `<span>اولین نوبت: <b>${slug}</b></span>` }],
    });

  beforeEach(() => {
    mockSearchResult = [
      ortho('torkashvand-office', 'نادر ترکاشوند', '1792500000'),
      ortho('torkashvand-clinic', 'نادر ترکاشوند', '1792490000'),
      ortho('vafaei', 'امیر وفائی', '1792495000'),
      ortho(NOROUZI, 'سعید نوروزی', '1792400000'),
    ];
    mockPages = { 2: [ortho('sarlak', 'شهاب سرلک', '1792900000')] };
    mockAvailability = { 'torkashvand-office': true, 'torkashvand-clinic': true, vafaei: true, sarlak: true, [NOROUZI]: true };
  });

  it('shows Torkashvand once (the earlier profile), never Dr. Norouzi himself', async () => {
    renderWith(<LocalPrivateSpecialistsRecommend config={norouzi} ownSlug={NOROUZI} />);
    await waitFor(() => expect(screen.getAllByTestId('recommend-card')).toHaveLength(3));
    const cards = screen.getAllByTestId('recommend-card').map(card => card.textContent ?? '');
    expect(cards[0]).toContain('/dr/torkashvand-clinic/');
    expect(cards[1]).toContain('/dr/vafaei/');
    expect(cards[2]).toContain('/dr/sarlak/');
    expect(cards.join()).not.toContain('torkashvand-office');
    expect(cards.join()).not.toContain(NOROUZI);
    expect(screen.getByText('سایر پزشکان ارتوپدی ملایر')).toBeInTheDocument();
    expect(screen.getByText('همه پزشکان ارتوپدی ملایر').closest('a')).toHaveAttribute('href', '/s/malayer/orthopedics/');
  });

  it('falls back to the other profile when the earlier one is not bookable', async () => {
    mockAvailability = { ...mockAvailability, 'torkashvand-clinic': false };
    renderWith(<LocalPrivateSpecialistsRecommend config={norouzi} ownSlug={NOROUZI} />);
    await waitFor(() => expect(screen.getAllByTestId('recommend-card')).toHaveLength(3));
    const cards = screen.getAllByTestId('recommend-card').map(card => card.textContent ?? '');
    expect(cards.join()).toContain('/dr/torkashvand-office/');
    expect(cards.join()).not.toContain('torkashvand-clinic');
  });
});

describe('Dr. Asilian tiers in the UI', () => {
  const ASILIAN = 'دکتر-علی-اصیلیان';
  const asilian = { ...LOCAL_PRIVATE_SPECIALISTS[ASILIAN], plan: undefined }; // tiers mode, kept as a supported mode
  const CLINIC = 'b894f993-5968-11eb-9fd5-005056b09c11';
  const derm = (slug: string, extra: Record<string, unknown> = {}) =>
    hit(slug, {
      display_expertise: 'متخصص بیماریهای پوست',
      presence_freeturn: '1792500000',
      satisfaction: 90,
      rates_count: 100,
      centers: [{ id: 'office', center_type: 1, city_name: 'اصفهان', map: { lat: 32.63, lon: 51.66 } }],
      actions: [{ title: 'نوبت‌دهی', top_title: `<span>اولین نوبت: <b>${slug}</b></span>` }],
      ...extra,
    });
  const status = (inPerson: boolean, onlineOk: boolean, clinicOk = false) => ({
    in_person_availability: { booking_available: inPerson },
    online_visit_availability: { booking_available: onlineOk },
    centers: [
      { id: CLINIC, availability_status: { booking_available: clinicOk, nearest_time_slot: clinicOk ? '2026-10-24T08:00:00+03:30' : null } },
    ],
  });

  beforeEach(() => {
    mockSearchResult = [
      derm('clinic-doc', { centers: [{ id: CLINIC, center_type: 3, city_name: 'اصفهان', map: { lat: 32.67, lon: 51.65 } }] }),
      derm('online-doc', {
        consult_active_booking: true,
        consult_freeturn: 1792509900,
        consult_services: [{ id: 'svc-1' }],
        centers: [
          { id: 'office-2', center_type: 1, city_name: 'اصفهان', map: { lat: 32.49, lon: 51.78 } },
          { id: '5532', center_type: 3, city_name: 'تهران' },
        ],
        actions: [{ title: 'ویزیت آنلاین', top_title: '<span>پاسخ: <b>آنلاین و آماده مشاوره</b></span>' }],
      }),
      derm('office-doc'),
    ];
    mockPages = {};
    mockAvailability = {};
    mockSamanFull = { 'clinic-doc': status(true, false, true), 'online-doc': status(false, true), 'office-doc': status(true, false) };
  });

  it('carousel: clinic, then online (straight to the online invoice), then office', async () => {
    renderWith(<LocalPrivateSpecialistsRecommend config={asilian} ownSlug={ASILIAN} />);
    await waitFor(() => expect(screen.getAllByTestId('recommend-card')).toHaveLength(3));
    const [clinicCard, onlineCard, officeCard] = screen.getAllByTestId('recommend-card').map(card => card.textContent ?? '');
    expect(officeCard).toContain('office-doc | /dr/office-doc/ | دریافت نوبت');
    expect(clinicCard).toContain('clinic-doc | /dr/clinic-doc/ | دریافت نوبت | نوبت در همین کلینیک · اولین نوبت:');
    expect(clinicCard).toContain('href:/dr/clinic-doc/');
    expect(onlineCard).toContain('online-doc | /dr/online-doc/ | ویزیت آنلاین | ویزیت آنلاین · پاسخ: آنلاین و آماده مشاوره');
    expect(onlineCard).toContain('href:/factor/v2/online-doc/svc-1/');
    await waitFor(() => expect(sent('view')).toBeDefined());
    expect(sent('view')?.event).toEqual(
      expect.objectContaining({ shown_doctors: ['clinic-doc', 'online-doc', 'office-doc'], shown_tiers: ['clinic', 'online', 'office'] }),
    );
    fireEvent.click(screen.getByText('book online-doc'));
    expect(sent('click-doctor')?.event).toEqual(expect.objectContaining({ doctor: 'online-doc', position: 2, tier: 'online' }));
  });

  it('profile card: the clinic doctor; with no clinic doctor, the online one with «ویزیت آنلاین با دکتر …»', async () => {
    const first = renderWith(<LocalPrivateSpecialistSuggestion config={asilian} ownSlug={ASILIAN} />);
    await waitFor(() =>
      expect(screen.getByTestId('suggestion-card')).toHaveTextContent('clinic-doc | دریافت نوبت از دکتر clinic-doc | نوبت در همین کلینیک'),
    );
    first.unmount();
    mockSamanFull['clinic-doc'] = status(true, false, false);
    renderWith(<LocalPrivateSpecialistSuggestion config={asilian} ownSlug={ASILIAN} />);
    await waitFor(() =>
      expect(screen.getByTestId('suggestion-card')).toHaveTextContent(
        'online-doc | ویزیت آنلاین با دکتر online-doc | ویزیت آنلاین · پاسخ: آنلاین و آماده مشاوره',
      ),
    );
  });

  it('keeps its events free of plan fields', async () => {
    renderWith(<LocalPrivateSpecialistsRecommend config={asilian} ownSlug={ASILIAN} />);
    await waitFor(() => expect(sent('view')).toBeDefined());
    expect(sent('view')?.event).not.toHaveProperty('scenario');
    expect(sent('view')?.event).not.toHaveProperty('shown_modes');
  });

  it('office doctors alone when no clinic or online doctor is available', async () => {
    mockSamanFull = { 'clinic-doc': status(true, false, false), 'online-doc': status(false, false), 'office-doc': status(true, false) };
    renderWith(<LocalPrivateSpecialistsRecommend config={asilian} ownSlug={ASILIAN} />);
    await waitFor(() => expect(screen.getAllByTestId('recommend-card').length).toBeGreaterThan(0));
    const cards = screen.getAllByTestId('recommend-card').map(card => card.textContent ?? '');
    expect(cards.join()).toContain('office-doc');
    expect(cards.join()).not.toContain('online-doc');
    await waitFor(() => expect(sent('view')?.event?.shown_tiers).toEqual(cards.map(() => 'office')));
  });
});

describe('plan mode in the UI (Dr. Sakhanvar)', () => {
  const SAKHANVAR = 'دکتر-همایون-سخنور-0';
  const sakhanvar = LOCAL_PRIVATE_SPECIALISTS[SAKHANVAR];
  const ALFATI = 'دکتر-حمیده-الفتی-2';
  const ZAHEDIFAR = 'دکتر-آزاده-زاهدی-فر-2';
  const qazvin = [{ id: 'office', center_type: 1, city_name: 'قزوین', map: { lat: 36.32, lon: 49.99 } }];
  const doc = (slug: string, expertise: string, extra: Record<string, unknown> = {}) =>
    hit(slug, { display_expertise: expertise, satisfaction: 92, rates_count: 120, centers: qazvin, ...extra });
  const online = (extra: Record<string, unknown> = {}) => ({
    consult_active_booking: true,
    consult_freeturn: 1792509900,
    consult_services: [{ id: 'svc' }],
    ...extra,
  });
  const status = (inPerson: boolean, onlineOk: boolean, slot: string | null = null) => ({
    in_person_availability: { booking_available: inPerson, nearest_time_slot: slot },
    online_visit_availability: { booking_available: onlineOk },
  });

  beforeEach(() => {
    mockSearchResult = [doc(ALFATI, 'فوق تخصص گوارش و کبد بالغین'), doc('office-gi', 'فوق تخصص گوارش و کبد بالغین'), doc(SAKHANVAR, 'فوق تخصص گوارش و کبد بالغین')];
    mockRoutes = {
      'qazvin/internal': [doc(ZAHEDIFAR, 'متخصص بیماریهای داخلی'), doc('local-int', 'متخصص بیماریهای داخلی', online())],
      'ir/gastroenterology': [
        doc('nat-gi', 'فوق تخصص گوارش و کبد بالغین', online({ centers: [{ id: 't', city_name: 'تهران' }], satisfaction: 97, rates_count: 900 })),
        doc('nat-kids', 'فوق تخصص گوارش اطفال', online({ centers: [{ id: 't', city_name: 'تهران' }], satisfaction: 97, rates_count: 900 })),
      ],
    };
    mockSamanFull = {
      [ALFATI]: status(true, false, '2026-10-24T16:10:00+03:30'),
      [ZAHEDIFAR]: status(true, false, '2026-10-26T08:30:00+03:30'),
      'local-int': status(false, true),
      'office-gi': status(true, false, '2026-10-25T09:00:00+03:30'),
      'nat-gi': status(false, true),
      'nat-kids': status(false, true),
    };
  });

  it('carousel: gastroenterology first (Dr. Alfati, Qazvin offices, national online), then the internist with its badge and internal online', async () => {
    renderWith(<LocalPrivateSpecialistsRecommend config={sakhanvar} ownSlug={SAKHANVAR} />);
    await waitFor(() => expect(screen.getAllByTestId('recommend-card')).toHaveLength(5));
    const cards = screen.getAllByTestId('recommend-card').map(card => card.textContent ?? '');
    expect(cards[0]).toMatch(new RegExp(`^${ALFATI} \\| /dr/${ALFATI}/ \\| دریافت نوبت \\| اولین نوبت: .+ \\| href:/dr/${ALFATI}/`));
    expect(cards[1]).toContain('office-gi | /dr/office-gi/ | دریافت نوبت | اولین نوبت:');
    expect(cards[2]).toContain('nat-gi | /dr/nat-gi/ | ویزیت آنلاین | ویزیت آنلاین · از پزشکان برتر کشور | href:/factor/v2/nat-gi/svc/');
    expect(cards[3]).toContain(`${ZAHEDIFAR} | /dr/${ZAHEDIFAR}/ | دریافت نوبت | متخصص داخلی · اولین نوبت:`);
    expect(cards[4]).toContain('local-int | /dr/local-int/ | ویزیت آنلاین | ویزیت آنلاین · پزشک قزوین | href:/factor/v2/local-int/svc/');
    expect(cards.join()).not.toMatch(/nat-kids|سخنور/);
    expect(screen.getByText('سایر پزشکان گوارش قزوین')).toBeInTheDocument();

    await waitFor(() => expect(sent('view')).toBeDefined());
    expect(sent('view')?.event).toEqual(
      expect.objectContaining({
        scenario: 'plan',
        placement: 'booking-full',
        shown_doctors: [ALFATI, 'office-gi', 'nat-gi', ZAHEDIFAR, 'local-int'],
        shown_tiers: ['preferred', 'office', 'national-online', 'preferred', 'local-online'],
        shown_modes: ['in-person', 'in-person', 'online', 'in-person', 'online'],
        bookable_tiers: { preferred: 2, 'local-online': 1, office: 1, 'national-online': 1 },
        candidate_tiers: { preferred: 2, 'local-online': 1, office: 1, 'national-online': 1 },
        title: 'سایر پزشکان گوارش قزوین',
      }),
    );
    expect(sent('view')?.event.shown_lines[4]).toBe('ویزیت آنلاین · پزشک قزوین');

    fireEvent.click(screen.getByText('book local-int'));
    expect(sent('click-doctor')?.event).toEqual(
      expect.objectContaining({
        scenario: 'plan',
        doctor: 'local-int',
        position: 5,
        tier: 'local-online',
        mode: 'online',
        line: 'ویزیت آنلاین · پزشک قزوین',
        target: '/factor/v2/local-int/svc/',
      }),
    );
  });

  it('profile: Dr. Alfati and Qazvin gastroenterologists full → a national online gastroenterologist before the internists', async () => {
    mockSamanFull[ALFATI] = status(false, false);
    mockSamanFull['office-gi'] = status(false, false);
    renderWith(<LocalPrivateSpecialistSuggestion config={sakhanvar} ownSlug={SAKHANVAR} />);
    await waitFor(() =>
      expect(screen.getByTestId('suggestion-card')).toHaveTextContent('nat-gi | ویزیت آنلاین با دکتر nat-gi | ویزیت آنلاین · از پزشکان برتر کشور'),
    );
    expect(screen.getByText('ویزیت آنلاین با پزشکان برتر گوارش')).toBeInTheDocument();
    expect(screen.getByText('مشاهده سایر پزشکان آنلاین گوارش')).toBeInTheDocument();
  });

  it('profile: while Dr. Alfati is full, the next Qazvin gastroenterologist', async () => {
    mockSamanFull[ALFATI] = status(false, false);
    renderWith(<LocalPrivateSpecialistSuggestion config={sakhanvar} ownSlug={SAKHANVAR} />);
    await waitFor(() => expect(screen.getByTestId('suggestion-card')).toHaveTextContent('office-gi | دریافت نوبت از دکتر office-gi'));
    expect(screen.getByText('سایر پزشکان گوارش قزوین')).toBeInTheDocument();
  });

  it('profile: the internist under «متخصصان داخلی قزوین» when no gastroenterologist is bookable', async () => {
    mockSamanFull[ALFATI] = status(false, false);
    mockSamanFull['office-gi'] = status(false, false);
    mockSamanFull['nat-gi'] = status(false, false);
    renderWith(<LocalPrivateSpecialistSuggestion config={sakhanvar} ownSlug={SAKHANVAR} />);
    await waitFor(() =>
      expect(screen.getByTestId('suggestion-card')).toHaveTextContent(`${ZAHEDIFAR} | دریافت نوبت از دکتر ${ZAHEDIFAR} | متخصص داخلی · اولین نوبت:`),
    );
    expect(screen.getByText('متخصصان داخلی قزوین')).toBeInTheDocument();
    fireEvent.click(screen.getByText('مشاهده سایر متخصصان داخلی قزوین'));
    expect(sent('click-more')?.event).toEqual(expect.objectContaining({ target: '/s/qazvin/internal/' }));
    await waitFor(() =>
      expect(sent('view')?.event).toEqual(
        expect.objectContaining({ shown_tiers: ['preferred'], title: 'متخصصان داخلی قزوین', bookable_tiers: expect.objectContaining({ preferred: 1 }) }),
      ),
    );
  });

  it('profile: no preferred doctor bookable → the local online doctor, its heading and the online search link', async () => {
    mockSamanFull[ALFATI] = status(false, false);
    mockSamanFull['office-gi'] = status(false, false);
    mockSamanFull['nat-gi'] = status(false, false);
    mockSamanFull[ZAHEDIFAR] = status(false, false);
    renderWith(<LocalPrivateSpecialistSuggestion config={sakhanvar} ownSlug={SAKHANVAR} />);
    await waitFor(() =>
      expect(screen.getByTestId('suggestion-card')).toHaveTextContent('local-int | ویزیت آنلاین با دکتر local-int | ویزیت آنلاین · پزشک قزوین'),
    );
    expect(screen.getByText('ویزیت آنلاین با پزشکان گوارش و داخلی قزوین')).toBeInTheDocument();
    fireEvent.click(screen.getByText('مشاهده سایر پزشکان آنلاین گوارش قزوین'));
    expect(sent('click-more')?.event).toEqual(expect.objectContaining({ target: '/s/qazvin/gastroenterology/?turn_type=consult' }));
  });

  it('an unexpected error inside the suggestion hides only the suggestion', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = { ...sakhanvar, plan: { ...sakhanvar.plan!, preferred: null as any } };
    const { container } = renderWith(
      <div>
        <span>booking card</span>
        <LocalPrivateSpecialistSuggestion config={broken} ownSlug={SAKHANVAR} />
      </div>,
    );
    await waitFor(() => expect(screen.getByText('booking card')).toBeInTheDocument());
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(container.querySelector('[data-testid="local-private-specialists"]')).toBeNull();
    // ...and the catch is logged (it used to vanish silently: visitors with an error looked like visitors never shown a card)
    expect(sent('error')?.event).toEqual(
      expect.objectContaining({ slug: SAKHANVAR, placement: 'profile', scenario: 'plan', name: expect.any(String), message: expect.any(String) }),
    );
    expect(sent('error')?.event.message.length).toBeLessThanOrEqual(200);
    spy.mockRestore();
  });

  it('a failing national route only empties that tier', async () => {
    mockRoutes['ir/gastroenterology'] = 'error';
    renderWith(<LocalPrivateSpecialistsRecommend config={sakhanvar} ownSlug={SAKHANVAR} />);
    // the plan queries retry once (1 s) before the tier is dropped
    await waitFor(() => expect(screen.getAllByTestId('recommend-card')).toHaveLength(4), { timeout: 5000 });
    expect(sent('empty')).toBeUndefined();
  });

  it('nobody bookable anywhere: nothing shown, «empty» with the candidates per tier', async () => {
    Object.keys(mockSamanFull).forEach(slug => (mockSamanFull[slug] = status(false, false)));
    const { container } = renderWith(<LocalPrivateSpecialistsRecommend config={sakhanvar} ownSlug={SAKHANVAR} />);
    await waitFor(() => expect(sent('empty')).toBeDefined());
    expect(container).toBeEmptyDOMElement();
    expect(sent('empty')?.event).toEqual(
      expect.objectContaining({ reason: 'no_bookable', candidate_tiers: { preferred: 2, 'local-online': 1, office: 1, 'national-online': 1 } }),
    );
  });
});
