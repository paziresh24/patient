/**
 * The consult-bar A/B in the component (owner, 2026-11-11): «full» = the bar as it was before MR !647 (2026-10-31),
 * «slim» = today's bar. Env off ⇒ exactly today's bar and today's events.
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
import { CONSULT_BAR_ATTR, __resetConsultBarArm, decideConsultBarArm } from './consultBarExperiment';

const START = '2026-11-12T10:00:00+03:30';
const END = '2026-11-12T11:00:00+03:30';
const startMs = Date.parse(START);
const config = { pct: 50, start: startMs, end: Date.parse(END) };
const on = { CONSULT_BAR_FULL_PCT: '50', CONSULT_BAR_AB_START: START, CONSULT_BAR_AB_END: END };
const heart = { title: 'قلب و عروق', value: 'cardiovascular' };
const terminalIn = (arm: 'full' | 'slim') =>
  Array.from({ length: 500 }, (_, i) => `term-${i}`).find(id => decideConsultBarArm({ config, terminalId: id, now: startMs }) === arm)!;
const setTerminal = (id: string | null) => {
  document.cookie = id ? `terminal_id=${id}; path=/` : 'terminal_id=; max-age=0; path=/';
};
const sentTypes = () => mockSend.mock.calls.map(([e]) => e.type);
const sent = (type: string) => mockSend.mock.calls.map(([e]) => e).filter(e => e.type === type);

let rects: jest.SpyInstance;
beforeAll(() => {
  // useModal asks for the viewport; jsdom has no matchMedia
  window.matchMedia =
    window.matchMedia ??
    ((query: string) => ({ matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }) as any);
});
beforeEach(() => {
  mockSend.mockClear();
  mockChangeRoute.mockClear();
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
  jest.useRealTimers();
  mockEnv = {};
  setTerminal(null);
  document.documentElement.removeAttribute(CONSULT_BAR_ATTR);
  __resetConsultBarArm();
});

describe('env off (default): today’s bar, today’s events', () => {
  it('renders only the slim bar, no old bar, no script, no arm on any event, no bar view', () => {
    jest.useFakeTimers().setSystemTime(startMs + 1);
    setTerminal(terminalIn('full'));
    mockLive = { selectedCategory: heart, isConsult: false };
    const { container } = render(<ConsultBanner />);
    expect(screen.getAllByTestId('consult-banner')).toHaveLength(1);
    expect(screen.queryByTestId('consult-banner-full')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('style')).toBeNull();
    fireEvent.click(screen.getByTestId('consult-banner'));
    expect(sentTypes()).toEqual(['search_visit_online_doctor_recommendation-open-modal']);
    expect(mockSend.mock.calls[0][0].event).toBeUndefined();
    expect(document.documentElement.hasAttribute(CONSULT_BAR_ATTR)).toBe(false);
  });
});

describe('env on, inside the window', () => {
  beforeEach(() => {
    mockEnv = on;
    jest.useFakeTimers().setSystemTime(startMs + 60_000);
  });

  it('full arm: the pre-!647 bar is the one on screen, with its copy, picture and button', () => {
    setTerminal(terminalIn('full'));
    mockLive = { selectedCategory: heart, isConsult: false };
    render(<ConsultBanner />);
    const full = screen.getByTestId('consult-banner-full');
    expect(full.textContent).toContain('همین الان با پزشک متخصص قلب و عروق گفت‌وگو کنید');
    expect(full.textContent).toContain('گفت‌وگو با پزشک');
    expect(full.querySelector('img')?.getAttribute('alt')).toBe('ویزیت آنلاین');
    expect(document.documentElement.getAttribute(CONSULT_BAR_ATTR)).toBe('full');
    expect(window.getComputedStyle(full).display).not.toBe('none');
    expect(window.getComputedStyle(screen.getByTestId('consult-banner').parentElement!).display).toBe('none');
  });

  it('full arm without a category: the old one-line shape that goes straight to the online list', () => {
    setTerminal(terminalIn('full'));
    mockLive = { selectedCategory: undefined, isConsult: false };
    render(<ConsultBanner />);
    const full = screen.getByTestId('consult-banner-full');
    expect(full.querySelector('img')).toBeNull();
    fireEvent.click(full);
    expect(mockChangeRoute).toHaveBeenCalledWith({ query: { turn_type: 'consult' } });
    expect(sent('search_visit_online_doctor_recommendation-click-bar')[0].event).toMatchObject({ consult_bar_arm: 'full', has_category: false });
  });

  it('slim arm: today’s bar on screen, the old one hidden', () => {
    setTerminal(terminalIn('slim'));
    mockLive = { selectedCategory: heart, isConsult: false };
    render(<ConsultBanner />);
    expect(document.documentElement.getAttribute(CONSULT_BAR_ATTR)).toBe('slim');
    expect(window.getComputedStyle(screen.getByTestId('consult-banner-full')).display).toBe('none');
    expect(window.getComputedStyle(screen.getByTestId('consult-banner').parentElement!).display).not.toBe('none');
  });

  it.each(['full', 'slim'] as const)('%s arm: one bar view per search, and the arm on every bar event', arm => {
    setTerminal(terminalIn(arm));
    mockLive = { selectedCategory: heart, isConsult: false, search: { query_id: 'q1' }, searchCity: { en_slug: 'tehran' } };
    const { rerender } = render(<ConsultBanner />);
    act(() => {
      jest.runOnlyPendingTimers();
    });
    rerender(<ConsultBanner />);
    const views = sent('search_visit_online_doctor_recommendation-bar-view');
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({
      group: 'search_visit_online_doctor_recommendation',
      event: { consult_bar_arm: arm, has_category: true, category: 'cardiovascular', city: 'tehran', query_id: 'q1' },
    });

    fireEvent.click(screen.getByTestId(arm === 'full' ? 'consult-banner-full' : 'consult-banner'));
    const opens = sent('search_visit_online_doctor_recommendation-open-modal');
    // one open per tap — the old bar's modal sat inside the tappable box, so taps inside it bubbled back (portal) and
    // sent open-modal again; here it does not
    expect(opens).toHaveLength(1);
    expect(opens[0].event).toMatchObject({ consult_bar_arm: arm });

    // a new search: one more view
    mockLive = { ...mockLive, search: { query_id: 'q2' } };
    rerender(<ConsultBanner />);
    expect(sent('search_visit_online_doctor_recommendation-bar-view')).toHaveLength(2);
  });

  it('no bar view while it is held under the skeleton, or when it is not on screen (desktop)', () => {
    setTerminal(terminalIn('slim'));
    mockLive = { selectedCategory: heart, isConsult: false, search: { query_id: 'q1' } };
    rects.mockImplementation(() => [] as unknown as DOMRectList);
    render(<ConsultBanner />);
    expect(sent('search_visit_online_doctor_recommendation-bar-view')).toHaveLength(0);
  });

  it('a terminal-less visitor sees the slim bar and sends no bar view', () => {
    mockLive = { selectedCategory: heart, isConsult: false, search: { query_id: 'q1' } };
    render(<ConsultBanner />);
    expect(document.documentElement.getAttribute(CONSULT_BAR_ATTR)).toBe('off');
    expect(window.getComputedStyle(screen.getByTestId('consult-banner-full')).display).toBe('none');
    expect(sent('search_visit_online_doctor_recommendation-bar-view')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('consult-banner'));
    expect(sent('search_visit_online_doctor_recommendation-open-modal')[0].event).toBeUndefined();
  });
});

describe('env on, outside the window', () => {
  it('before the start: the slim bar for everyone, no arm, no bar view', () => {
    mockEnv = on;
    jest.useFakeTimers().setSystemTime(startMs - 1);
    setTerminal(terminalIn('full'));
    mockLive = { selectedCategory: heart, isConsult: false, search: { query_id: 'q1' } };
    render(<ConsultBanner />);
    expect(window.getComputedStyle(screen.getByTestId('consult-banner-full')).display).toBe('none');
    expect(sent('search_visit_online_doctor_recommendation-bar-view')).toHaveLength(0);
  });
});
