/**
 * The consult bar (owner 2026-11-11): the pre-!647 «full» bar won the A/B of 2026-11-11 (doctor-list opens 4.04% vs
 * 0.93% of terminals that saw the bar) and is the bar for everyone. No A/B, no arm, no close button; the
 * CONSULT_BAR_* env vars of the test are ignored if they are still set.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';

let mockEnv: Record<string, string | undefined> = {};
jest.mock('next/config', () => () => ({ publicRuntimeConfig: mockEnv, serverRuntimeConfig: {} }));

let mockLive: {
  selectedCategory?: { title: string; value: string };
  selectedSubCategory?: any;
  isConsult: boolean;
  isInPersonView?: boolean;
  searchCity?: any;
  search?: any;
};

jest.mock('../../hooks/useSearch', () => ({ useSearch: () => mockLive }));
const mockChangeRoute = jest.fn();
jest.mock('../../hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute: mockChangeRoute }) }));
let mockConsultSearch: any = { data: undefined, isLoading: false, isSuccess: false };
jest.mock('@/common/apis/services/search/search', () => ({ useSearch: () => mockConsultSearch }));
jest.mock('@/modules/profile/hooks/useDoctorRateDetails', () => ({ doctorSlugFromSearchHit: () => '', useRaviCardRate: () => undefined }));
const mockSend = jest.fn();
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: mockSend }) }));
// a real portal, as the app's modal is: a tap inside it must not bubble back to the bar and re-send open-modal
jest.mock('@/common/components/atom/modal', () => {
  const { createPortal } = jest.requireActual('react-dom');
  return ({ isOpen, children }: any) => (isOpen ? createPortal(<div data-testid="modal">{children}</div>, document.body) : null);
});
jest.mock('../card/card', () => () => <div data-testid="substitute-card" />);
jest.mock('@/common/utils/onlineVisitFactorUrl', () => ({ onlineVisitFactorUrl: () => '#factor' }));

import ConsultBanner from './consultBanner';

const heart = { title: 'قلب و عروق', value: 'cardiovascular' };
const kids = { title: 'اطفال', value: 'pediatrics' };
const text = () => document.body.textContent ?? '';
const sent = (type: string) => mockSend.mock.calls.map(([e]) => e).filter(e => e.type === type);
const now = Date.now();
// the A/B's env as it is live today (100% full arm, open window) and a 0% variant: both must change nothing
const abEnvFull = {
  CONSULT_BAR_FULL_PCT: '100',
  CONSULT_BAR_AB_START: new Date(now - 3_600_000).toISOString(),
  CONSULT_BAR_AB_END: new Date(now + 3_600_000).toISOString(),
};
const abEnvSlim = { ...abEnvFull, CONSULT_BAR_FULL_PCT: '0' };

let rects: jest.SpyInstance;
beforeAll(() => {
  // useModal asks for the viewport; jsdom has no matchMedia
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
  document.cookie = 'terminal_id=term-1; path=/';
  // jsdom lays nothing out: an element counts as on screen unless it (or a parent) is display:none
  rects = jest.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
    let el: Element | null = this;
    while (el) {
      if (window.getComputedStyle(el).display === 'none') return [] as unknown as DOMRectList;
      el = el.parentElement;
    }
    return [{}] as unknown as DOMRectList;
  });
});
afterEach(() => {
  rects.mockRestore();
  mockConsultSearch = { data: undefined, isLoading: false, isSuccess: false };
  mockEnv = {};
  document.cookie = 'terminal_id=; max-age=0; path=/';
  document.documentElement.removeAttribute('data-consult-bar');
});

describe('ConsultBanner hold (docs/performance.md §۳.۲۱)', () => {
  it('shows nothing while held before its first reveal, then the final shape at once', () => {
    mockLive = { selectedCategory: undefined, isConsult: false };
    const { rerender } = render(<ConsultBanner hold />);
    expect(text()).toBe('');

    // the category arrives while the skeleton is still up: no reshaping yet
    mockLive = { selectedCategory: heart, isConsult: false };
    rerender(<ConsultBanner hold />);
    expect(text()).toBe('');

    rerender(<ConsultBanner hold={false} />);
    expect(screen.getByTestId('consult-banner').textContent).toContain('قلب و عروق');
  });

  it('stays visible while held once shown, keeps its category, and is always a single bar', () => {
    mockLive = { selectedCategory: heart, isConsult: false };
    const { rerender } = render(<ConsultBanner />);
    mockLive = { selectedCategory: kids, isConsult: false };
    rerender(<ConsultBanner hold />);
    expect(screen.getAllByTestId('consult-banner')).toHaveLength(1);
    expect(screen.getByTestId('consult-banner').textContent).toContain('قلب و عروق');
    rerender(<ConsultBanner hold={false} />);
    expect(screen.getAllByTestId('consult-banner')).toHaveLength(1);
    expect(screen.getByTestId('consult-banner').textContent).toContain('اطفال');
  });

  it('hides at once on consult, even while held', () => {
    mockLive = { selectedCategory: heart, isConsult: false };
    const { rerender } = render(<ConsultBanner />);
    mockLive = { selectedCategory: heart, isConsult: true };
    rerender(<ConsultBanner hold />);
    expect(text()).toBe('');
  });

  it('«نوبت حضوری» filter: no online-visit invitation (Hamidi, 2026-10-16)', () => {
    mockLive = { selectedCategory: heart, isConsult: false, isInPersonView: true };
    render(<ConsultBanner />);
    expect(text()).toBe('');
  });
});

describe('ConsultBanner is the full (pre-!647) bar for everyone (owner 2026-11-11)', () => {
  it('with a category: the old copy, the doctors picture and the «گفت‌وگو با پزشک» button; no close button', () => {
    mockLive = { selectedCategory: heart, isConsult: false };
    render(<ConsultBanner />);
    const bar = screen.getByTestId('consult-banner');
    expect(bar.textContent).toContain('همین الان با پزشک متخصص قلب و عروق گفت‌وگو کنید');
    expect(bar.textContent).toContain('گفت‌وگو با پزشک');
    expect(bar.querySelector('img')?.getAttribute('alt')).toBe('ویزیت آنلاین');
    expect(text()).not.toContain('گفتگوی فوری با پزشک در ۲ دقیقه');
    expect(screen.queryByRole('button', { name: 'بستن' })).toBeNull();
  });

  it('with a category: a tap opens the substitute-doctor modal once, with no arm on the event', () => {
    mockLive = { selectedCategory: heart, isConsult: false };
    render(<ConsultBanner />);
    fireEvent.click(screen.getByTestId('consult-banner'));
    const opens = sent('search_visit_online_doctor_recommendation-open-modal');
    expect(opens).toHaveLength(1);
    expect(opens[0].event?.consult_bar_arm).toBeUndefined();
    expect(mockChangeRoute).not.toHaveBeenCalled();
  });

  it('without a category: the photos + button bar (A/B winner 2026-11-12) that goes straight to the online list, with a click-bar event', () => {
    mockLive = { selectedCategory: undefined, isConsult: false };
    render(<ConsultBanner />);
    const bar = screen.getByTestId('consult-banner');
    expect(bar.textContent).toContain('همین الان با پزشک متخصص گفت‌وگو کنید');
    expect(bar.textContent).toContain('گفت‌وگو با پزشک');
    // no results to take photos from: the button without photos
    expect(bar.querySelector('img')).toBeNull();
    fireEvent.click(bar);
    expect(mockChangeRoute).toHaveBeenCalledWith({ query: { turn_type: 'consult' } });
    const clicks = sent('search_visit_online_doctor_recommendation-click-bar');
    expect(clicks).toHaveLength(1);
    expect(clicks[0]).toMatchObject({ group: 'search_visit_online_doctor_recommendation', event: { has_category: false } });
    expect(clicks[0].event).not.toHaveProperty('consult_bar_arm');
  });

  it('one bar-view per search shown, without an arm; a new search sends one more', () => {
    mockLive = { selectedCategory: heart, isConsult: false, search: { query_id: 'q1' }, searchCity: { en_slug: 'tehran' } };
    const { rerender } = render(<ConsultBanner />);
    act(() => {});
    rerender(<ConsultBanner />);
    const views = sent('search_visit_online_doctor_recommendation-bar-view');
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({
      group: 'search_visit_online_doctor_recommendation',
      event: { has_category: true, category: 'cardiovascular', city: 'tehran', query_id: 'q1' },
    });
    expect(views[0].event).not.toHaveProperty('consult_bar_arm');

    mockLive = { ...mockLive, search: { query_id: 'q2' } };
    rerender(<ConsultBanner />);
    expect(sent('search_visit_online_doctor_recommendation-bar-view')).toHaveLength(2);
  });

  it('the modal: doctor-card and more-doctors taps send their own events, and never a second open-modal', () => {
    mockConsultSearch = {
      data: { search: { result: [0, 1, 2].map(i => ({ url: `/dr/doc-${i}`, title: `دکتر ${i}` })) } },
      isLoading: false,
      isSuccess: true,
    };
    mockLive = { selectedCategory: heart, isConsult: false };
    render(<ConsultBanner />);
    fireEvent.click(screen.getByTestId('consult-banner'));
    fireEvent.click(screen.getByTestId('substitute-card'));
    const cards = sent('search_visit_online_doctor_recommendation-click-doctor-card');
    expect(cards).toHaveLength(1);
    expect(cards[0].event).toEqual({ slug: expect.stringMatching(/^doc-[012]$/) });
    fireEvent.click(screen.getByText(/مشاهده سایر سرویس دهندگان آنلاین/));
    expect(sent('search_visit_online_doctor_recommendation-click-more-doctors')).toHaveLength(1);
    expect(mockChangeRoute).toHaveBeenCalledWith({ query: { turn_type: 'consult' } });
    expect(sent('search_visit_online_doctor_recommendation-open-modal')).toHaveLength(1);
  });

  it('no bar-view for the next search while the bar is held under its skeleton; one when it is revealed', () => {
    mockLive = { selectedCategory: heart, isConsult: false, search: { query_id: 'q1' } };
    const { rerender } = render(<ConsultBanner />);
    expect(sent('search_visit_online_doctor_recommendation-bar-view')).toHaveLength(1);
    mockLive = { selectedCategory: kids, isConsult: false, search: { query_id: 'q2' } };
    rerender(<ConsultBanner hold />);
    rerender(<ConsultBanner hold />);
    expect(sent('search_visit_online_doctor_recommendation-bar-view')).toHaveLength(1);
    rerender(<ConsultBanner hold={false} />);
    const views = sent('search_visit_online_doctor_recommendation-bar-view');
    expect(views).toHaveLength(2);
    expect(views[1].event).toMatchObject({ category: 'pediatrics', query_id: 'q2' });
  });

  it('no bar-view when the bar is not on screen (desktop) or held before its first reveal', () => {
    mockLive = { selectedCategory: heart, isConsult: false, search: { query_id: 'q1' } };
    rects.mockImplementation(() => [] as unknown as DOMRectList);
    const { unmount } = render(<ConsultBanner />);
    expect(sent('search_visit_online_doctor_recommendation-bar-view')).toHaveLength(0);
    unmount();
    rects.mockImplementation(() => [{}] as unknown as DOMRectList);
    render(<ConsultBanner hold />);
    expect(sent('search_visit_online_doctor_recommendation-bar-view')).toHaveLength(0);
  });

  it.each([
    ['live A/B env (100% full)', abEnvFull],
    ['A/B env at 0% full', abEnvSlim],
  ])('%s is ignored: the same full bar, no A/B markup, no arm on any event', (_, env) => {
    mockEnv = env;
    mockLive = { selectedCategory: heart, isConsult: false, search: { query_id: 'q1' } };
    const { container } = render(<ConsultBanner />);
    expect(screen.getAllByTestId('consult-banner')).toHaveLength(1);
    expect(screen.getByTestId('consult-banner').textContent).toContain('همین الان با پزشک متخصص قلب و عروق گفت‌وگو کنید');
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('style')).toBeNull();
    expect(container.innerHTML).not.toContain('data-consult-bar');
    expect(document.documentElement.hasAttribute('data-consult-bar')).toBe(false);
    fireEvent.click(screen.getByTestId('consult-banner'));
    mockSend.mock.calls.forEach(([e]) => expect(e.event ?? {}).not.toHaveProperty('consult_bar_arm'));
  });
});
