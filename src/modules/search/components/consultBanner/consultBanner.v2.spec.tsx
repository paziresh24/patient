/**
 * The new minimal consult banner (consultBannerV2) behind GrowthBook `search:consult-banner-v2`.
 * Same size as today's bar; never says «متخصص» (residents and «کارشناس» are listed under a category); with a
 * category too, a tap goes straight to that category's online-visit list.
 */
import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
let mockArm = 'v2';
jest.mock('@growthbook/growthbook-react', () => ({
  useFeatureValue: () => mockArm,
  useFeatureIsOn: () => false,
  useFeature: () => ({}),
  useGrowthBook: () => null,
}));
let mockQuery: Record<string, string> = {};
jest.mock('next/compat/router', () => ({ useRouter: () => ({ query: mockQuery }) }));
jest.mock('@/common/utils/onlineVisitPriceWithVat', () => ({
  ...jest.requireActual('@/common/utils/onlineVisitPriceWithVat'),
  useOnlineVisitPriceWithVat: () => false,
}));
let mockLive: any;
jest.mock('../../hooks/useSearch', () => ({ useSearch: () => mockLive }));
const mockChangeRoute = jest.fn();
jest.mock('../../hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute: mockChangeRoute }) }));
jest.mock('@/common/apis/services/search/search', () => ({ useSearch: () => ({ data: undefined, isLoading: false, isSuccess: false }) }));
jest.mock('@/modules/profile/hooks/useDoctorRateDetails', () => ({ doctorSlugFromSearchHit: () => '', useRaviCardRate: () => undefined }));
const mockSend = jest.fn();
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: mockSend }) }));
jest.mock('@/common/components/atom/modal', () => () => null);
jest.mock('../card/card', () => () => null);

import ConsultBanner from './consultBanner';
import { onlineSummary } from './consultBannerV2';

const online = { title: 'ویزیت آنلاین', url: '/x' };
const doc = (id: string, rial?: number, image = `https://pic.paziresh24.com/api/image/${id}`) => ({
  _id: id,
  type: 'doctor',
  title: `دکتر ${id}`,
  image,
  actions: [online],
  consult_services: rial ? [{ free_price: String(rial) }] : [],
});
const doctors = [doc('1', 900000), doc('2', 400000), doc('3'), doc('4', 650000), doc('5', 500000), { ...doc('6'), actions: [] }];
const eye = { title: 'چشم پزشکی', value: 'ophthalmology' };
const live = (selectedCategory?: any, result: any[] = doctors) => ({
  selectedCategory,
  isConsult: false,
  searchCity: { en_slug: 'tehran' },
  result,
  search: { query_id: 'q9', result },
});
const sent = (type: string) =>
  mockSend.mock.calls.map(c => c[0]).filter(e => e.type === `search_visit_online_doctor_recommendation-${type}`);

beforeEach(() => {
  mockSend.mockClear();
  mockChangeRoute.mockClear();
  mockArm = 'v2';
  mockQuery = {};
  localStorage.clear();
  // an earlier page of this browser already got the arm from GrowthBook (see decideConsultDesign)
  localStorage.setItem('p24_consult_banner_arm', 'v2');
  Element.prototype.getClientRects = () => [{}] as any;
  // the modal (useModal) asks for the viewport
  window.matchMedia = ((q: string) => ({
    matches: true,
    media: q,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  })) as any;
});

test('summary: online doctors only, photos max 4, lowest fee in toman', () => {
  const s = onlineSummary(doctors, false);
  expect(s.count).toBe(5);
  expect(s.photos.map(p => p.id)).toEqual(['1', '2', '3']);
  expect(s.minPriceToman).toBe(40000);
});

test('with a category: no «متخصص», count + fee, the button and the box open today’s modal (one open-modal), never the online list', () => {
  mockLive = live(eye);
  render(<ConsultBanner />);
  const bar = screen.getByTestId('consult-banner');
  expect(bar.dataset.design).toBe('v2');
  expect(bar.textContent).toContain('ویزیت آنلاین چشم پزشکی');
  expect(bar.textContent).not.toContain('متخصص');
  expect(bar.textContent).toContain('۵ پزشک آنلاین');
  expect(bar.textContent).toContain('+۲');
  expect(bar.textContent).not.toContain('بدون نوبت');
  // owner 2026-11-24: no price on the banner
  expect(bar.textContent).not.toContain('تومان');
  expect(bar.textContent).toContain('گفت‌وگوی متنی');
  expect(bar.textContent).toContain('تماس تلفنی');
  expect(bar.querySelectorAll('img')).toHaveLength(3);
  expect(sent('bar-view')[0].event.design).toBe('v2');
  fireEvent.click(screen.getByText('شروع گفت‌وگو'));
  expect(sent('open-modal')).toHaveLength(1);
  expect(sent('click-button')).toHaveLength(0);
  expect(mockChangeRoute).not.toHaveBeenCalled();
  fireEvent.click(bar);
  expect(sent('open-modal')).toHaveLength(2);
  expect(mockChangeRoute).not.toHaveBeenCalled();
});

test('without a category: the same as today — the box sends click-bar, the button click-button, both go to the online list', () => {
  mockLive = live(undefined);
  render(<ConsultBanner />);
  fireEvent.click(screen.getByText('شروع گفت‌وگو'));
  expect(sent('click-button')).toHaveLength(1);
  expect(sent('click-bar')).toHaveLength(0);
  fireEvent.click(screen.getByTestId('consult-banner'));
  expect(sent('click-bar')).toHaveLength(1);
  expect(mockChangeRoute).toHaveBeenCalledTimes(2);
  expect(mockChangeRoute).toHaveBeenCalledWith({ query: { turn_type: 'consult' } });
});

test('few doctors: no count, no photos ⇒ still a clean bar', () => {
  mockLive = live(undefined, [doc('1', undefined, '')]);
  render(<ConsultBanner />);
  const bar = screen.getByTestId('consult-banner');
  expect(bar.textContent).toContain('ویزیت آنلاین پزشک');
  expect(bar.textContent).not.toContain('+');
  expect(bar.textContent).not.toMatch(/[۰-۹]+ پزشک/);
  expect(bar.querySelectorAll('img')).toHaveLength(0);
});

test("«N پزشک آماده» = free online visit within 15 minutes (the cards' green rule); fewer than 3 ⇒ the online count", () => {
  const soon = Math.floor(Date.now() / 1000) + 600;
  const later = Math.floor(Date.now() / 1000) + 7200;
  mockLive = live(eye, [
    { ...doc('1', 900000), consult_freeturn: soon },
    { ...doc('2'), consult_freeturn: soon },
    { ...doc('3'), consult_freeturn: soon },
    { ...doc('4'), consult_freeturn: later },
    { ...doc('5'), consult_freeturn: later },
  ]);
  render(<ConsultBanner />);
  const bar = screen.getByTestId('consult-banner');
  expect(bar.textContent).toContain('۳ پزشک آماده');
  // photos + «+M» = the ready doctors: 3 ready, 3 photos ⇒ no «+»
  expect(bar.querySelectorAll('img')).toHaveLength(3);
  expect(bar.textContent).not.toContain('+');
});

test('arm v2: bar-view carries arm and preview false', () => {
  mockLive = live(eye);
  render(<ConsultBanner />);
  expect(sent('bar-view')[0].event).toMatchObject({ design: 'v2', arm: 'v2', preview: false });
});

test('first page of a browser in arm v2: today’s banner (no switch on screen), outside the A/B, the arm kept for the next page', () => {
  localStorage.removeItem('p24_consult_banner_arm');
  mockLive = live(eye);
  render(<ConsultBanner />);
  expect(screen.getByTestId('consult-banner').dataset.design).toBeUndefined();
  expect(sent('bar-view')[0].event).toMatchObject({ design: 'v1', arm: null });
  expect(localStorage.getItem('p24_consult_banner_arm')).toBe('v2');
});

test('arm control ⇒ today’s banner, bar-view arm control', () => {
  mockArm = 'control';
  localStorage.setItem('p24_consult_banner_arm', 'control');
  mockLive = live(eye);
  render(<ConsultBanner />);
  expect(screen.getByTestId('consult-banner').dataset.design).toBeUndefined();
  expect(sent('bar-view')[0].event).toMatchObject({ design: 'v1', arm: 'control', preview: false });
});

test('owner preview: ?consult_banner_navid=1 shows v2 outside the experiment and is remembered; =0 forgets', () => {
  mockArm = 'off';
  localStorage.removeItem('p24_consult_banner_arm');
  mockQuery = { consult_banner_navid: '1' };
  window.history.replaceState(null, '', '/s/tehran/ophthalmology/?consult_banner_navid=1');
  mockLive = live(eye);
  const first = render(<ConsultBanner />);
  expect(screen.getByTestId('consult-banner').dataset.design).toBe('v2');
  expect(sent('bar-view').pop().event).toMatchObject({ design: 'v2', arm: null, preview: true });
  first.unmount();
  mockQuery = {};
  window.history.replaceState(null, '', '/s/tehran/dermatology/');
  const second = render(<ConsultBanner />);
  expect(screen.getByTestId('consult-banner').dataset.design).toBe('v2');
  second.unmount();
  mockQuery = { consult_banner_navid: '0' };
  window.history.replaceState(null, '', '/s/tehran/ophthalmology/?consult_banner_navid=0');
  render(<ConsultBanner />);
  expect(screen.getByTestId('consult-banner').dataset.design).toBeUndefined();
});

test('flag off ⇒ today’s banner, and a kept arm is dropped for the next page', () => {
  mockArm = 'off';
  localStorage.removeItem('p24_consult_banner_arm');
  mockLive = live(eye);
  render(<ConsultBanner />);
  expect(screen.getByTestId('consult-banner').dataset.design).toBeUndefined();
  expect(sent('bar-view')[0].event).toMatchObject({ design: 'v1', arm: null, preview: false });
});
