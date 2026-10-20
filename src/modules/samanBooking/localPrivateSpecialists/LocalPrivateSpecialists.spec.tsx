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

jest.mock('@/common/apis/services/search/search', () => ({
  search: async (params: any) => ({ search: { result: mockPages[params.query.page] ?? [] } }),
  useSearch: () =>
    mockSearchError
      ? { data: undefined, isSuccess: false, isError: true, isLoading: false }
      : { data: { search: { result: mockSearchResult } }, isSuccess: true, isError: false, isLoading: false },
}));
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
jest.mock('lodash/random', () => ({ __esModule: true, default: () => 0 }));

import { LOCAL_PRIVATE_SPECIALISTS } from './config';
import { LocalPrivateSpecialistSuggestion, LocalPrivateSpecialistsRecommend } from './LocalPrivateSpecialists';

const OWN = 'دکتر-عبدالمجید-طاهری-0';
const config = LOCAL_PRIVATE_SPECIALISTS[OWN];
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
  window.localStorage.clear();
  mockSamanFull = {};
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
    expect(screen.getByText('سایر پزشکان رادیولوژی شهرکرد')).toBeInTheDocument();
    expect(screen.getByText('همه پزشکان رادیولوژی شهرکرد').closest('a')).toHaveAttribute(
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

    fireEvent.click(screen.getByText('همه پزشکان رادیولوژی شهرکرد'));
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
    expect(screen.getByTestId('suggestion-card')).toHaveTextContent('bookable | دریافت نوبت از دکتر bookable | اولین نوبت: فردا');
    expect(screen.getByText('سایر پزشکان رادیولوژی شهرکرد')).toBeInTheDocument();
    expect(screen.getByText('مشاهده سایر پزشکان رادیولوژی شهرکرد')).toBeInTheDocument();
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

describe('Dr. Asilian (any center, quality floor, earliest turn)', () => {
  const ASILIAN = 'دکتر-علی-اصیلیان';
  const asilian = LOCAL_PRIVATE_SPECIALISTS[ASILIAN];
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
  const asilian = LOCAL_PRIVATE_SPECIALISTS[ASILIAN];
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
      expect.objectContaining({
        shown_doctors: ['clinic-doc', 'online-doc', 'office-doc'],
        shown_tiers: ['clinic', 'online', 'office'],
        viewer_demoted: 0,
      }),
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

describe('Dr. Asilian: the card adapts to what this viewer ignores', () => {
  const ASILIAN = 'دکتر-علی-اصیلیان';
  const asilian = LOCAL_PRIVATE_SPECIALISTS[ASILIAN];
  const KEY = `p24:local-specialists:${ASILIAN}`;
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
  const onlineHit = (slug: string) =>
    derm(slug, {
      consult_active_booking: true,
      consult_freeturn: 1792509900,
      centers: [
        { id: 'o', center_type: 1, city_name: 'اصفهان', map: { lat: 32.49, lon: 51.78 } },
        { id: '5532', center_type: 3, city_name: 'تهران' },
      ],
      actions: [{ title: 'ویزیت آنلاین', top_title: '<span>پاسخ: <b>آنلاین</b></span>' }],
    });
  const status = (inPerson: boolean, onlineOk: boolean) => ({
    in_person_availability: { booking_available: inPerson },
    online_visit_availability: { booking_available: onlineOk },
    centers: [],
  });
  const memory = () => JSON.parse(window.localStorage.getItem(KEY) ?? 'null');

  beforeEach(() => {
    mockSearchResult = [onlineHit('online-1'), onlineHit('online-2'), derm('office-1')];
    mockPages = {};
    mockAvailability = {};
    mockSamanFull = { 'online-1': status(false, true), 'online-2': status(false, true), 'office-1': status(true, false) };
  });

  it('first visit: online; after two ignored online views: the office doctor; views are remembered', async () => {
    let view = renderWith(<LocalPrivateSpecialistSuggestion config={asilian} ownSlug={ASILIAN} />);
    await waitFor(() => expect(screen.getByTestId('suggestion-card')).toHaveTextContent('online-1'));
    await waitFor(() => expect(memory()?.tiers?.online).toBe(1));
    expect(sent('view')?.event).toEqual(expect.objectContaining({ viewer_tier_skips: 0, viewer_prior_views: 0 }));
    view.unmount();

    view = renderWith(<LocalPrivateSpecialistSuggestion config={asilian} ownSlug={ASILIAN} />);
    await waitFor(() => expect(screen.getByTestId('suggestion-card')).toHaveTextContent('online-1'));
    await waitFor(() => expect(memory()?.tiers?.online).toBe(2));
    view.unmount();

    mockSendEvent.mockReset();
    renderWith(<LocalPrivateSpecialistSuggestion config={asilian} ownSlug={ASILIAN} />);
    await waitFor(() => expect(screen.getByTestId('suggestion-card')).toHaveTextContent('office-1 | دریافت نوبت از دکتر office-1'));
    await waitFor(() =>
      expect(sent('view')?.event).toEqual(expect.objectContaining({ shown_tiers: ['office'], viewer_tier_skips: 1 })),
    );
  });

  it('a click resets that doctor and tier', async () => {
    window.localStorage.setItem(KEY, JSON.stringify({ doctors: { 'online-1': 1 }, tiers: { online: 1 }, updatedAt: Date.now() }));
    renderWith(<LocalPrivateSpecialistsRecommend config={asilian} ownSlug={ASILIAN} />);
    await waitFor(() => expect(screen.getAllByTestId('recommend-card')).toHaveLength(3));
    fireEvent.click(screen.getByText('book online-1'));
    expect(memory()?.doctors?.['online-1']).toBeUndefined();
    expect(memory()?.tiers?.online).toBeUndefined();
    expect(sent('click-doctor')?.event).toEqual(expect.objectContaining({ doctor: 'online-1', tier: 'online' }));
  });

  it('carousel: doctors this viewer ignored twice move to the end', async () => {
    window.localStorage.setItem(KEY, JSON.stringify({ doctors: { 'online-1': 2 }, tiers: {}, updatedAt: Date.now() }));
    renderWith(<LocalPrivateSpecialistsRecommend config={asilian} ownSlug={ASILIAN} />);
    await waitFor(() => expect(screen.getAllByTestId('recommend-card')).toHaveLength(3));
    const cards = screen.getAllByTestId('recommend-card').map(card => card.textContent ?? '');
    expect(cards[0]).toContain('online-2');
    expect(cards[1]).toContain('office-1');
    expect(cards[2]).toContain('online-1');
    await waitFor(() => expect(sent('view')?.event).toEqual(expect.objectContaining({ viewer_demoted: 1 })));
  });

  it('broken or expired storage is ignored', async () => {
    window.localStorage.setItem(KEY, '{not json');
    const first = renderWith(<LocalPrivateSpecialistSuggestion config={asilian} ownSlug={ASILIAN} />);
    await waitFor(() => expect(screen.getByTestId('suggestion-card')).toHaveTextContent('online-1'));
    first.unmount();
    window.localStorage.setItem(KEY, JSON.stringify({ doctors: {}, tiers: { online: 5 }, updatedAt: Date.now() - 31 * 24 * 3600 * 1000 }));
    renderWith(<LocalPrivateSpecialistSuggestion config={asilian} ownSlug={ASILIAN} />);
    await waitFor(() => expect(screen.getByTestId('suggestion-card')).toHaveTextContent('online-1'));
  });

  it('Dr. Taheri keeps no viewer memory', async () => {
    mockSearchResult = [hit('bookable', { satisfaction: 95, rates_count: 200 })];
    mockAvailability = { bookable: true };
    mockSamanFull = {};
    renderWith(<LocalPrivateSpecialistSuggestion config={LOCAL_PRIVATE_SPECIALISTS['دکتر-عبدالمجید-طاهری-0']} ownSlug="دکتر-عبدالمجید-طاهری-0" />);
    await waitFor(() => expect(screen.getByTestId('suggestion-card')).toBeInTheDocument());
    await waitFor(() => expect(sent('view')).toBeDefined());
    expect(window.localStorage.length).toBe(0);
    expect(sent('view')?.event).not.toHaveProperty('viewer_tier_skips');
  });
});
