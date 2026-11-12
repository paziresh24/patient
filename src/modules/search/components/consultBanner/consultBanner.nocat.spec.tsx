/**
 * The no-category consult-bar A/B (owner, 2026-11-11). On search pages without a specialty (e.g. /s/?text=سردرد):
 * «rich» = the bar drawn like the specialty bar (photos of online-visit doctors from the results on screen + the blue
 * «گفت‌وگو با پزشک» button, generic copy); «plain» = today's one-line bar. Both go to the online-visit list.
 * Env off ⇒ exactly today's page and events; specialty pages never change.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';

let mockEnv: Record<string, string | undefined> = {};
jest.mock('next/config', () => () => ({ publicRuntimeConfig: mockEnv, serverRuntimeConfig: {} }));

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
import { CONSULT_BAR_NOCAT_ATTR, __resetConsultBarNocatArm, decideConsultBarNocatArm } from './consultBarNocatExperiment';

const START = '2026-11-12T10:00:00+03:30';
const END = '2026-11-12T11:00:00+03:30';
const startMs = Date.parse(START);
const endMs = Date.parse(END);
const config = { pct: 50, start: startMs, end: endMs };
const on = { CONSULT_BAR_NOCAT_RICH_PCT: '50', CONSULT_BAR_NOCAT_AB_START: START, CONSULT_BAR_NOCAT_AB_END: END };
const heart = { title: 'قلب و عروق', value: 'cardiovascular' };
const online = { title: 'ویزیت آنلاین', url: '/x' };
const booking = { title: 'نوبت‌دهی', url: '/y' };
const doctors = [
  { _id: '1', type: 'doctor', title: 'دکتر ۱', image: 'https://pic.paziresh24.com/api/image/1', actions: [online, booking] },
  { _id: '2', type: 'doctor', title: 'دکتر ۲', image: 'https://pic.paziresh24.com/api/image/2', actions: [booking] },
  { _id: '3', type: 'doctor', title: 'دکتر ۳', image: '', actions: [online] },
  // the stock silhouette of a doctor without a photo is not a photo
  { _id: '3m', type: 'doctor', title: 'دکتر ۳م', image: 'https://www.paziresh24.com/api/getImage/p24/search-men/noimage.png', actions: [online] },
  { _id: '3w', type: 'doctor', title: 'دکتر ۳ز', image: 'https://www.paziresh24.com/api/getImage/p24/search-women/noimage.png', actions: [online] },
  // a centre is not a doctor; the same doctor twice shows once
  { _id: 'c1', type: 'center', title: 'مرکز', image: 'https://pic.paziresh24.com/api/image/c1', actions: [online] },
  { _id: '1', type: 'doctor', title: 'دکتر ۱', image: 'https://pic.paziresh24.com/api/image/1', actions: [online, booking] },
  { _id: '4', type: 'doctor', title: 'دکتر ۴', image: 'https://pic.paziresh24.com/api/image/4', actions: [online] },
  { _id: '5', type: 'doctor', title: 'دکتر ۵', image: 'https://pic.paziresh24.com/api/image/5', actions: [online] },
  { _id: '6', type: 'doctor', title: 'دکتر ۶', image: 'https://pic.paziresh24.com/api/image/6', actions: [online] },
  { _id: '7', type: 'doctor', title: 'دکتر ۷', image: 'https://pic.paziresh24.com/api/image/7', actions: [online] },
];
const noCategory = (result: any[] = doctors) => ({
  selectedCategory: undefined,
  isConsult: false,
  searchCity: { en_slug: 'ir' },
  result,
  search: { query_id: 'q1', result },
});
const terminalIn = (arm: 'rich' | 'plain') =>
  Array.from({ length: 500 }, (_, i) => `term-${i}`).find(
    id => decideConsultBarNocatArm({ config, terminalId: id, now: startMs }) === arm,
  )!;
const setTerminal = (id: string | null) => {
  document.cookie = id ? `terminal_id=${id}; path=/` : 'terminal_id=; max-age=0; path=/';
};
const sent = (type: string) => mockSend.mock.calls.map(([e]) => e).filter(e => e.type === type);
const VIEW = 'search_visit_online_doctor_recommendation-bar-view';
const CLICK_BAR = 'search_visit_online_doctor_recommendation-click-bar';
const CLICK_BUTTON = 'search_visit_online_doctor_recommendation-click-button';
const isShown = (el: Element | null) => {
  let node: Element | null = el;
  while (node) {
    if (window.getComputedStyle(node).display === 'none') return false;
    node = node.parentElement;
  }
  return !!el;
};

let rects: jest.SpyInstance;
beforeAll(() => {
  window.matchMedia =
    window.matchMedia ??
    ((query: string) =>
      ({
        matches: true,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
      } as any));
});
beforeEach(() => {
  mockSend.mockClear();
  mockChangeRoute.mockClear();
  rects = jest.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
    return (isShown(this) ? [{}] : []) as unknown as DOMRectList;
  });
});
afterEach(() => {
  rects.mockRestore();
  jest.useRealTimers();
  mockEnv = {};
  setTerminal(null);
  document.documentElement.removeAttribute(CONSULT_BAR_NOCAT_ATTR);
  __resetConsultBarNocatArm();
  document.head.querySelectorAll('style').forEach(s => s.remove());
});

describe('env off (default): today’s no-category bar, today’s events', () => {
  it('one plain bar, no rich bar, no script/style, no arm on bar-view or click-bar', () => {
    jest.useFakeTimers().setSystemTime(startMs + 1);
    setTerminal(terminalIn('rich'));
    mockLive = noCategory();
    const { container } = render(<ConsultBanner />);
    expect(screen.getAllByTestId('consult-banner')).toHaveLength(1);
    expect(screen.queryByTestId('consult-banner-rich')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('style')).toBeNull();
    expect(container.innerHTML).not.toContain('data-consult-bar-nocat');
    expect(sent(VIEW)).toHaveLength(1);
    expect(sent(VIEW)[0].event).not.toHaveProperty('consult_bar_nocat_arm');
    fireEvent.click(screen.getByTestId('consult-banner'));
    expect(sent(CLICK_BAR)[0].event).toEqual({ has_category: false });
    expect(document.documentElement.hasAttribute(CONSULT_BAR_NOCAT_ATTR)).toBe(false);
  });
});

describe('env on, inside the window', () => {
  beforeEach(() => {
    mockEnv = on;
    jest.useFakeTimers().setSystemTime(startMs + 60_000);
  });

  it('specialty pages are exactly as without the test: same markup, no arm on events', () => {
    setTerminal(terminalIn('rich'));
    mockLive = { selectedCategory: heart, isConsult: false, search: { query_id: 'q1', result: doctors } };
    const withEnv = render(<ConsultBanner />);
    const htmlOn = withEnv.container.innerHTML;
    fireEvent.click(screen.getByTestId('consult-banner'));
    withEnv.unmount();
    mockSend.mock.calls.forEach(([e]) => expect(e.event ?? {}).not.toHaveProperty('consult_bar_nocat_arm'));
    mockEnv = {};
    const withoutEnv = render(<ConsultBanner />);
    expect(htmlOn).toBe(withoutEnv.container.innerHTML);
  });

  it('rich arm: the specialty-bar look with generic copy, real photos of up to 4 online-visit doctors, the button', () => {
    setTerminal(terminalIn('rich'));
    mockLive = noCategory();
    render(<ConsultBanner />);
    const rich = screen.getByTestId('consult-banner-rich');
    expect(isShown(rich)).toBe(true);
    expect(isShown(screen.getByTestId('consult-banner'))).toBe(false);
    expect(rich.textContent).toContain('همین الان با پزشک متخصص گفت‌وگو کنید');
    expect(rich.textContent).toContain('گفت‌وگو با پزشک');
    const srcs = Array.from(rich.querySelectorAll('img')).map(i => i.getAttribute('src'));
    // only doctors whose card offers «ویزیت آنلاین» and who have a photo, in result order, at most 4
    expect(srcs).toEqual([1, 4, 5, 6].map(i => `https://pic.paziresh24.com/api/image/${i}`));
  });

  it('rich arm: bar-view carries the arm; the button sends click-button (not click-bar) and opens the online list', () => {
    setTerminal(terminalIn('rich'));
    mockLive = noCategory();
    render(<ConsultBanner />);
    expect(sent(VIEW)).toHaveLength(1);
    expect(sent(VIEW)[0].event).toMatchObject({ has_category: false, consult_bar_nocat_arm: 'rich', query_id: 'q1' });
    fireEvent.click(screen.getByText('گفت‌وگو با پزشک'));
    expect(sent(CLICK_BUTTON)).toHaveLength(1);
    expect(sent(CLICK_BUTTON)[0]).toMatchObject({
      group: 'search_visit_online_doctor_recommendation',
      event: { has_category: false, consult_bar_nocat_arm: 'rich' },
    });
    expect(sent(CLICK_BAR)).toHaveLength(0);
    expect(mockChangeRoute).toHaveBeenCalledTimes(1);
    expect(mockChangeRoute).toHaveBeenCalledWith({ query: { turn_type: 'consult' } });
    expect(sent('search_visit_online_doctor_recommendation-open-modal')).toHaveLength(0);
  });

  it('rich arm: a tap elsewhere on the box sends click-bar with the arm and opens the online list', () => {
    setTerminal(terminalIn('rich'));
    mockLive = noCategory();
    render(<ConsultBanner />);
    fireEvent.click(screen.getByTestId('consult-banner-rich'));
    expect(sent(CLICK_BAR)).toHaveLength(1);
    expect(sent(CLICK_BAR)[0].event).toEqual({ has_category: false, consult_bar_nocat_arm: 'rich' });
    expect(sent(CLICK_BUTTON)).toHaveLength(0);
    expect(mockChangeRoute).toHaveBeenCalledWith({ query: { turn_type: 'consult' } });
  });

  it('rich arm without any online-visit doctor with a photo: the button without photos', () => {
    setTerminal(terminalIn('rich'));
    mockLive = noCategory([doctors[1], doctors[2]]);
    render(<ConsultBanner />);
    const rich = screen.getByTestId('consult-banner-rich');
    expect(rich.querySelectorAll('img')).toHaveLength(0);
    expect(rich.textContent).toContain('گفت‌وگو با پزشک');
  });

  it('plain arm: today’s bar on screen, the rich one hidden; bar-view and click-bar carry the arm', () => {
    setTerminal(terminalIn('plain'));
    mockLive = noCategory();
    render(<ConsultBanner />);
    const plain = screen.getByTestId('consult-banner');
    expect(isShown(plain)).toBe(true);
    expect(isShown(screen.getByTestId('consult-banner-rich'))).toBe(false);
    expect(plain.querySelector('img')).toBeNull();
    expect(sent(VIEW)).toHaveLength(1);
    expect(sent(VIEW)[0].event).toMatchObject({ has_category: false, consult_bar_nocat_arm: 'plain' });
    fireEvent.click(plain);
    expect(sent(CLICK_BAR)[0].event).toEqual({ has_category: false, consult_bar_nocat_arm: 'plain' });
  });

  it('no terminal: outside the test — today’s plain bar on screen, no arm on any event', () => {
    mockLive = noCategory();
    render(<ConsultBanner />);
    expect(isShown(screen.getByTestId('consult-banner'))).toBe(true);
    expect(isShown(screen.getByTestId('consult-banner-rich'))).toBe(false);
    expect(sent(VIEW)).toHaveLength(1);
    expect(sent(VIEW)[0].event).not.toHaveProperty('consult_bar_nocat_arm');
    fireEvent.click(screen.getByTestId('consult-banner'));
    expect(sent(CLICK_BAR)[0].event).toEqual({ has_category: false });
  });

  it('after the end of the window: back to the plain bar on the next search, and no arm', () => {
    setTerminal(terminalIn('rich'));
    mockLive = noCategory();
    const { rerender } = render(<ConsultBanner />);
    expect(isShown(screen.getByTestId('consult-banner-rich'))).toBe(true);
    jest.setSystemTime(endMs + 1);
    mockLive = { ...noCategory(), search: { query_id: 'q2', result: doctors } };
    act(() => {
      rerender(<ConsultBanner />);
    });
    // one impression for the new search, without the arm (not one with the stale arm and one without)
    const q2 = sent(VIEW).filter(e => e.event.query_id === 'q2');
    expect(q2).toHaveLength(1);
    expect(q2[0].event).not.toHaveProperty('consult_bar_nocat_arm');
    expect(isShown(screen.getByTestId('consult-banner'))).toBe(true);
    expect(isShown(screen.getByTestId('consult-banner-rich'))).toBe(false);
    fireEvent.click(screen.getByTestId('consult-banner'));
    expect(sent(CLICK_BAR)[0].event).toEqual({ has_category: false });
  });

  it('rich arm, «load more»: the photos stay those of the whole list (search.result is only the last page)', () => {
    setTerminal(terminalIn('rich'));
    mockLive = noCategory();
    const { rerender } = render(<ConsultBanner />);
    const before = Array.from(screen.getByTestId('consult-banner-rich').querySelectorAll('img')).map(i => i.getAttribute('src'));
    const page2 = [{ _id: '9', type: 'doctor', title: 'دکتر ۹', image: 'https://pic.paziresh24.com/api/image/9', actions: [online] }];
    mockLive = { ...noCategory(), result: [...doctors, ...page2], search: { query_id: 'q1', result: page2 } };
    rerender(<ConsultBanner />);
    const after = Array.from(screen.getByTestId('consult-banner-rich').querySelectorAll('img')).map(i => i.getAttribute('src'));
    expect(after).toEqual(before);
    expect(sent(VIEW)).toHaveLength(1);
  });

  it('rich arm: the photos overlap like the specialty picture (every photo after the first is pulled in)', () => {
    setTerminal(terminalIn('rich'));
    mockLive = noCategory();
    render(<ConsultBanner />);
    const imgs = Array.from(screen.getByTestId('consult-banner-rich').querySelectorAll('img'));
    expect(imgs[0].className).not.toContain('-ms-3');
    imgs.slice(1).forEach(img => expect(img.className).toContain('-ms-3'));
  });
});
