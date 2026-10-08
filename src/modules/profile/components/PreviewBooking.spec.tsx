import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: jest.fn(), events: { on: jest.fn(), off: jest.fn() } }) }));
var mockSendDoctorProfileEvent = jest.fn(); // eslint-disable-line no-var
jest.mock('@/modules/profile/events/nightBatEvents', () => ({ sendDoctorProfileEvent: (...a: any[]) => mockSendDoctorProfileEvent(...a) }));
var mockSplunk = jest.fn(); // eslint-disable-line no-var
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: (...a: any[]) => mockSplunk(...a) }) }));
var mockSetAttributes = jest.fn(); // eslint-disable-line no-var
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useGrowthBook: () => ({ setAttributes: mockSetAttributes, getAttributes: () => ({}), isOn: () => false, ready: true }),
  useFeatureIsOn: () => false,
  useFeatureValue: (_: string, d: any) => d,
}));
var mockGet = jest.fn((..._a: any[]) => new Promise(() => undefined)); // eslint-disable-line no-var
jest.mock('@/common/apis/client', () => {
  const c = { get: (...a: any[]) => mockGet(...a), post: (...a: any[]) => mockGet(...a), interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } } };
  return new Proxy({}, { get: () => c });
});
jest.mock('@/common/fragment/fragment2', () => ({ Fragment2: ({ Component, args, variants }: any) => <Component {...args} {...variants} /> }));
jest.mock('.plasmic/plasmic/paziresh_24_booking/PlasmicGlobalContextsProvider', () => ({ __esModule: true, default: ({ children }: any) => children }));
jest.mock('uuid', () => ({ v4: () => 'x' }));
// The Plasmic card itself is not under test here: only what Services feeds it and what it does around it.
jest.mock('.plasmic/Services', () => ({ __esModule: true, default: (p: any) => <div data-testid="plasmic-services">{p.service?.id}</div> }));
jest.mock('@/modules/profile/views/services/presence', () => ({ __esModule: true, default: () => <div data-testid="presence" /> }));

// eslint-disable-next-line import/first
import { buildPreviewBookingSection, PreviewBooking } from './PreviewBooking';

const SLUG = 'دکتر-الف';
const key = (piece: string) => ['profilePiece', piece, SLUG, null, SLUG];
const OFFICE = { id: 'c1', name: 'مطب', status: 1, city: 'tehran', services: [{ id: 's1', can_request: 0 }] };
const CONSULT = { id: '5532', name: 'ویزیت آنلاین', status: 1, services: [] };
const SAMAN = {
  in_person_availability: { booking_available: true, nearest_time_slot: null, nearest_available_time: null },
  online_visit_availability: { booking_available: true, nearest_time_slot: null, nearest_available_time: null },
  centers: [],
};

const HIT = { type: 'doctor', slug: SLUG, display_name: 'الف ب', display_expertise: 'قلب', server_id: 1, id: 'd1', centers: [{ id: 'c1', status: 1, name: 'مطب' }] };
const withData = (qc: QueryClient, { consult = false, online = true, saman = true, search = true } = {}) => {
  if (search) qc.setQueryData([ServerStateKeysEnum.Search, 'x'], { search: { result: [HIT] } });
  qc.setQueryData(key('centers'), consult ? [OFFICE, CONSULT] : [OFFICE]);
  if (consult && online) qc.setQueryData(key('online'), { services: [{ id: 'o1', can_booking: 1, service: { id: 'sv1', title: 'ویزیت آنلاین' } }], channels: [] });
  if (saman) qc.setQueryData([ServerStateKeysEnum.SamanDoctorAvailabilityStatus, SLUG], SAMAN);
};

beforeEach(() => {
  (global as any).IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addListener: () => undefined, removeListener: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined })) as any;
  mockSendDoctorProfileEvent.mockReset();
  mockSplunk.mockReset();
  mockSetAttributes.mockReset();
  mockGet.mockClear();
});

describe('buildPreviewBookingSection', () => {
  it('null until centers and Saman (and online services for an online-visit doctor) are in the cache', () => {
    const qc = new QueryClient();
    expect(buildPreviewBookingSection(qc, SLUG, {})).toBeNull();
    withData(qc, { saman: false });
    expect(buildPreviewBookingSection(qc, SLUG, {})).toBeNull();
    const qc2 = new QueryClient();
    withData(qc2, { consult: true, online: false });
    expect(buildPreviewBookingSection(qc2, SLUG, {})).toBeNull();
    const qc3 = new QueryClient();
    withData(qc3, { search: false });
    expect(buildPreviewBookingSection(qc3, SLUG, {})).toBeNull();
  });

  it('with the data: the profile booking section, in preview mode', () => {
    const qc = new QueryClient();
    withData(qc, { consult: true });
    const section = buildPreviewBookingSection(qc, SLUG, {});
    expect(section?.sectionId).toBe('booking');
    expect(section.function().preview).toBe(true);
  });
});

describe('PreviewBooking (Services in preview mode)', () => {
  it('renders the card from the cache with no analytics, no GrowthBook write and no request', () => {
    const qc = new QueryClient();
    withData(qc, { consult: true });
    const section = buildPreviewBookingSection(qc, SLUG, {})!;
    const { container } = render(
      <QueryClientProvider client={qc}>
        <PreviewBooking section={section} />
      </QueryClientProvider>,
    );
    expect(container.querySelector('[data-section-id="booking"]')).not.toBeNull();
    expect(container.querySelector('#book-me')).toBeNull(); // the profile's anchor id stays unique
    expect(mockSendDoctorProfileEvent).not.toHaveBeenCalled();
    expect(mockSplunk).not.toHaveBeenCalled();
    expect(mockSetAttributes).not.toHaveBeenCalled();
    expect(mockGet).not.toHaveBeenCalled();
  });
});
