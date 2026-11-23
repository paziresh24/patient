/**
 * The no-category consult bar (owner, 2026-11-12). On search pages without a specialty (e.g. /s/?text=سردرد) everyone sees
 * the bar drawn like the specialty bar: photos of online-visit doctors from the results on screen + the «گفت‌وگو با پزشک»
 * button, generic copy; both go to the online-visit list. This was the «rich» arm of the 1-hour A/B of 2026-11-12
 * (!818; per terminal that saw the bar, taps 3.94% vs 2.09%) — it won and is now the only no-category bar. The A/B is gone:
 * leftover CONSULT_BAR_NOCAT_* env is ignored and no event carries an arm.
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

// what was configured during the test window; still possibly set in gitops after this change
const leftoverEnv = {
  CONSULT_BAR_NOCAT_RICH_PCT: '50',
  CONSULT_BAR_NOCAT_AB_START: '2026-11-12T09:30:00+03:30',
  CONSULT_BAR_NOCAT_AB_END: '2026-11-12T10:30:00+03:30',
};
const insideOldWindow = Date.parse('2026-11-12T10:00:00+03:30');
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
const photoSrcs = () => Array.from(screen.getByTestId('consult-banner').querySelectorAll('img')).map(i => i.getAttribute('src'));

let rects: jest.SpyInstance;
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
  document.documentElement.removeAttribute('data-consult-bar-nocat');
  document.head.querySelectorAll('style').forEach(s => s.remove());
});

describe('no-category bar: the photos + button bar for everyone', () => {
  it('one bar, on screen, generic copy, real photos of up to 4 online-visit doctors, the button; no A/B markup', () => {
    mockLive = noCategory();
    const { container } = render(<ConsultBanner />);
    expect(screen.getAllByTestId('consult-banner')).toHaveLength(1);
    const bar = screen.getByTestId('consult-banner');
    expect(isShown(bar)).toBe(true);
    expect(bar.textContent).toContain('همین الان با پزشک متخصص گفت‌وگو کنید');
    expect(bar.textContent).toContain('گفت‌وگو با پزشک');
    // only doctors whose card offers «ویزیت آنلاین» and who have a photo, in result order, at most 4
    expect(photoSrcs()).toEqual([1, 4, 5, 6].map(i => `https://pic.paziresh24.com/api/image/${i}`));
    expect(screen.queryByTestId('consult-banner-rich')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('style')).toBeNull();
    expect(container.innerHTML).not.toContain('data-consult-bar-nocat');
    expect(document.documentElement.hasAttribute('data-consult-bar-nocat')).toBe(false);
  });

  it('bar-view once, without an arm; the button sends click-button (not click-bar) and opens the online list', () => {
    mockLive = noCategory();
    render(<ConsultBanner />);
    expect(sent(VIEW)).toHaveLength(1);
    expect(sent(VIEW)[0].event).toEqual({ has_category: false, category: null, city: 'ir', query_id: 'q1', design: 'v1', arm: null, preview: false });
    fireEvent.click(screen.getByText('گفت‌وگو با پزشک'));
    expect(sent(CLICK_BUTTON)).toHaveLength(1);
    expect(sent(CLICK_BUTTON)[0]).toEqual({
      group: 'search_visit_online_doctor_recommendation',
      type: CLICK_BUTTON,
      event: { has_category: false },
    });
    expect(sent(CLICK_BAR)).toHaveLength(0);
    expect(mockChangeRoute).toHaveBeenCalledTimes(1);
    expect(mockChangeRoute).toHaveBeenCalledWith({ query: { turn_type: 'consult' } });
    expect(sent('search_visit_online_doctor_recommendation-open-modal')).toHaveLength(0);
  });

  it('a tap elsewhere on the box sends click-bar without an arm and opens the online list', () => {
    mockLive = noCategory();
    render(<ConsultBanner />);
    fireEvent.click(screen.getByTestId('consult-banner'));
    expect(sent(CLICK_BAR)).toHaveLength(1);
    expect(sent(CLICK_BAR)[0].event).toEqual({ has_category: false });
    expect(sent(CLICK_BUTTON)).toHaveLength(0);
    expect(mockChangeRoute).toHaveBeenCalledWith({ query: { turn_type: 'consult' } });
  });

  it('without any online-visit doctor with a photo: the button without photos', () => {
    mockLive = noCategory([doctors[1], doctors[2]]);
    render(<ConsultBanner />);
    const bar = screen.getByTestId('consult-banner');
    expect(bar.querySelectorAll('img')).toHaveLength(0);
    expect(bar.textContent).toContain('گفت‌وگو با پزشک');
  });

  it('«load more»: the photos stay those of the whole list (search.result is only the last page)', () => {
    mockLive = noCategory();
    const { rerender } = render(<ConsultBanner />);
    const before = photoSrcs();
    const page2 = [{ _id: '9', type: 'doctor', title: 'دکتر ۹', image: 'https://pic.paziresh24.com/api/image/9', actions: [online] }];
    mockLive = { ...noCategory(), result: [...doctors, ...page2], search: { query_id: 'q1', result: page2 } };
    rerender(<ConsultBanner />);
    expect(photoSrcs()).toEqual(before);
    expect(sent(VIEW)).toHaveLength(1);
  });

  it('a new search sends one more bar-view', () => {
    mockLive = noCategory();
    const { rerender } = render(<ConsultBanner />);
    mockLive = { ...noCategory(), search: { query_id: 'q2', result: doctors } };
    act(() => {
      rerender(<ConsultBanner />);
    });
    expect(sent(VIEW).map(e => e.event.query_id)).toEqual(['q1', 'q2']);
  });

  it('the photos overlap like the specialty picture (every photo after the first is pulled in)', () => {
    mockLive = noCategory();
    render(<ConsultBanner />);
    const imgs = Array.from(screen.getByTestId('consult-banner').querySelectorAll('img'));
    expect(imgs[0].className).not.toContain('-ms-3');
    imgs.slice(1).forEach(img => expect(img.className).toContain('-ms-3'));
  });
});

describe('leftover CONSULT_BAR_NOCAT_* env is ignored', () => {
  it.each(['term-1', 'term-2', 'term-3', 'term-4', 'term-5', 'term-6', null])(
    'terminal %s inside the old window: same markup as without the env, no arm on any event, nothing on <html>',
    terminal => {
      jest.useFakeTimers().setSystemTime(insideOldWindow);
      setTerminal(terminal);
      mockLive = noCategory();
      const without = render(<ConsultBanner />);
      const htmlOff = without.container.innerHTML;
      without.unmount();
      mockSend.mockClear();

      mockEnv = leftoverEnv;
      const withEnv = render(<ConsultBanner />);
      expect(withEnv.container.innerHTML).toBe(htmlOff);
      fireEvent.click(screen.getByText('گفت‌وگو با پزشک'));
      fireEvent.click(screen.getByTestId('consult-banner'));
      expect(sent(VIEW)).toHaveLength(1);
      expect(sent(CLICK_BUTTON)).toHaveLength(1);
      expect(sent(CLICK_BAR)).toHaveLength(1);
      mockSend.mock.calls.forEach(([e]) => expect(e.event ?? {}).not.toHaveProperty('consult_bar_nocat_arm'));
      expect(document.documentElement.hasAttribute('data-consult-bar-nocat')).toBe(false);
    },
  );

  it('specialty pages: same markup with and without the env, unchanged specialty bar', () => {
    mockLive = { selectedCategory: heart, isConsult: false, search: { query_id: 'q1', result: doctors } };
    const without = render(<ConsultBanner />);
    const htmlOff = without.container.innerHTML;
    expect(htmlOff).toContain('alt="ویزیت آنلاین"');
    without.unmount();
    mockEnv = leftoverEnv;
    expect(render(<ConsultBanner />).container.innerHTML).toBe(htmlOff);
  });
});
