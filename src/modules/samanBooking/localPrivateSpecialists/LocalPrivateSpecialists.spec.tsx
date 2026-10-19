import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';

var mockSearchResult: any[] = []; // eslint-disable-line no-var
var mockSearchError = false; // eslint-disable-line no-var
var mockAvailability: Record<string, boolean> = {}; // eslint-disable-line no-var
var mockPartnerKey: string | undefined; // eslint-disable-line no-var
var mockSendEvent = jest.fn(); // eslint-disable-line no-var

jest.mock('@/common/apis/services/search/search', () => ({
  useSearch: () =>
    mockSearchError
      ? { data: undefined, isSuccess: false, isError: true, isLoading: false }
      : { data: { search: { result: mockSearchResult } }, isSuccess: true, isError: false, isLoading: false },
}));
jest.mock('@/common/apis/services/booking/samanDoctorAvailabilityStatus', () => ({
  samanDoctorAvailabilityStatus: async (slug: string) => ({
    in_person_availability: { booking_available: !!mockAvailability[slug], nearest_time_slot: null, nearest_available_time: null },
  }),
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
          {doctor.displayName} | {doctor.url} | {doctor.action[0].title} | {doctor.action[0].description}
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
