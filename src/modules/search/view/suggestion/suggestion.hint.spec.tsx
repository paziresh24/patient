import { act, render, screen } from '@testing-library/react';

jest.mock('../../hooks/useSearchRouter', () => ({
  useSearchRouter: () => ({ pathname: '/', query: {}, asPath: '/' }),
}));
jest.mock('../../hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute: jest.fn() }) }));
jest.mock('../../hooks/useSearch', () => ({ useSearch: () => ({ selectedFilters: {}, searchCity: {} }) }));
jest.mock('@/common/apis/services/search/suggestion', () => ({ useSearchSuggestion: () => ({ data: [] }) }));
jest.mock('@/common/hooks/useResponsive', () => ({ __esModule: true, default: () => ({ isMobile: false }) }));
jest.mock('@/common/hooks/useVirtualBack', () => ({ __esModule: true, default: () => ({ neutralizeBack: jest.fn() }) }));
jest.mock('@/common/hooks/useLockScroll', () => ({ __esModule: true, default: () => ({ lockScroll: jest.fn(), openScroll: jest.fn() }) }));
jest.mock('@growthbook/growthbook-react', () => ({ useFeatureIsOn: () => false }));
jest.mock('@/common/fragment', () => ({ Fragment: () => null }));
jest.mock('@/common/fragment/fragment2', () => ({
  Fragment2: ({ Component, args }: { Component: any; args: any }) => <Component {...args} />,
}));
jest.mock('../../../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider', () => ({
  __esModule: true,
  default: ({ children }: { children: any }) => <>{children}</>,
}));
jest.mock('../../components/suggestion/searchBar', () => ({ __esModule: true, default: () => null }));
jest.mock('.plasmic/plasmic/paziresh_24_search/PlasmicSearch', () => ({ __esModule: true, default: () => null }));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: { SEARCH_HOME_HINT_PERCENT: '100' } }));
let terminal: string | undefined;
let partnerKey: string | undefined;
jest.mock('@/common/hooks/useCustomize', () => ({ __esModule: true, default: (sel: any) => sel({ customize: { partnerKey } }) }));
jest.mock('cookies-next', () => ({ getCookie: (k: string) => (k === 'terminal_id' ? terminal : undefined) }));
jest.mock('@/common/utils/isPwa', () => ({ isPWA: () => false }));
jest.mock('@/common/utils/isNativeWebView', () => ({ isNativeWebView: () => false }));

import { HINT_CONTROL, HINT_LEAVE_MS, HINT_ROTATE_MS, HINT_ROTATING, hintArm } from '../../functions/searchHint';
import { useSearchStore } from '../../store/search';
import { Suggestion } from './suggestion';

const idFor = (arm: string) => {
  for (let i = 0; i < 500; i++) if (hintArm({ terminalId: `t-${i}`, percent: 100, isApp: false }) === arm) return `t-${i}`;
  throw new Error('no id for ' + arm);
};

let seen: Array<string | undefined> = [];
let leavingSeen: boolean[] = [];
let animatedSeen: boolean[] = [];
const Box = ({ searchPlaceholder, searchPlaceholderLeaving, searchPlaceholderAnimated }: { searchPlaceholder?: string; searchPlaceholderLeaving?: boolean; searchPlaceholderAnimated?: boolean }) => {
  seen.push(searchPlaceholder);
  leavingSeen.push(!!searchPlaceholderLeaving);
  animatedSeen.push(!!searchPlaceholderAnimated);
  return <input id="searchInput" data-testid="box" placeholder={searchPlaceholder ?? 'today'} readOnly />;
};
const last = () => seen[seen.length - 1];

beforeEach(() => {
  seen = [];
  leavingSeen = [];
  animatedSeen = [];
  terminal = undefined;
  partnerKey = undefined;
  jest.useFakeTimers();
  useSearchStore.setState({ isOpenSuggestion: false, userSearchValue: '' } as any);
});
afterEach(() => jest.useRealTimers());

describe('search box hint (owner, 2026-10-31)', () => {
  it('listing and every other page show «جستجو در پذیرش۲۴», whatever the visitor’s arm', () => {
    terminal = idFor('rotating');
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={Box} />);
    expect(last()).toBe(HINT_CONTROL);
  });

  it('the app home keeps its own hint', () => {
    terminal = idFor('control');
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={Box} searchHint="keep" />);
    expect(last()).toBeUndefined();
  });

  it('home, current arm: today’s hint (the page default)', () => {
    terminal = idFor('current');
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={Box} searchHint="home" />);
    expect(last()).toBeUndefined();
  });

  it('home, control arm: «جستجو در پذیرش۲۴»', () => {
    terminal = idFor('control');
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={Box} searchHint="home" />);
    expect(last()).toBe(HINT_CONTROL);
  });

  it('home, no terminal yet: today’s hint', () => {
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={Box} searchHint="home" />);
    expect(last()).toBeUndefined();
  });

  it('home, rotating arm: starts on the first example, moves every 3 s, loops, and stops while the box is open or has text', () => {
    terminal = idFor('rotating');
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={Box} searchHint="home" />);
    expect(last()).toBe(HINT_ROTATING[0]);
    act(() => void jest.advanceTimersByTime(HINT_ROTATE_MS + HINT_LEAVE_MS));
    expect(last()).toBe(HINT_ROTATING[1]);
    act(() => void jest.advanceTimersByTime(HINT_ROTATE_MS * (HINT_ROTATING.length - 1)));
    expect(last()).toBe(HINT_ROTATING[0]);

    // the visitor opens the box: the example stays put
    act(() => useSearchStore.setState({ isOpenSuggestion: true } as any));
    const frozen = last();
    act(() => void jest.advanceTimersByTime(HINT_ROTATE_MS * 3));
    expect(last()).toBe(frozen);
  });

  it('home, rotating arm: the example fades out for 200 ms, then the next one comes in; only this arm is animated', () => {
    terminal = idFor('rotating');
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={Box} searchHint="home" />);
    // first paint: the plain placeholder, no overlay (nothing blinks)
    expect(animatedSeen[animatedSeen.length - 1]).toBe(false);
    expect(leavingSeen[leavingSeen.length - 1]).toBe(false);
    act(() => void jest.advanceTimersByTime(HINT_ROTATE_MS));
    // fading out: the overlay takes over with the same text
    expect(animatedSeen[animatedSeen.length - 1]).toBe(true);
    expect(leavingSeen[leavingSeen.length - 1]).toBe(true);
    expect(last()).toBe(HINT_ROTATING[0]);
    act(() => void jest.advanceTimersByTime(HINT_LEAVE_MS));
    expect(leavingSeen[leavingSeen.length - 1]).toBe(false);
    expect(last()).toBe(HINT_ROTATING[1]);
    // the other arms never animate
    seen = [];
    animatedSeen = [];
    terminal = idFor('control');
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={Box} searchHint="home" />);
    expect(animatedSeen.every(a => a === false)).toBe(true);
  });

  it('home, rotating arm: a click into the box during the fade keeps the example the visitor was reading', () => {
    terminal = idFor('rotating');
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={Box} searchHint="home" />);
    const box = screen.getByTestId('box');
    act(() => void jest.advanceTimersByTime(HINT_ROTATE_MS)); // fade-out starts
    act(() => void box.focus()); // clicked during the 200 ms
    act(() => void jest.advanceTimersByTime(HINT_LEAVE_MS));
    expect(last()).toBe(HINT_ROTATING[0]);
    expect(leavingSeen[leavingSeen.length - 1]).toBe(false);
  });

  it('home, rotating arm: stops while the box has focus (desktop click does not reach the store) and resumes on blur', () => {
    terminal = idFor('rotating');
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={Box} searchHint="home" />);
    const box = screen.getByTestId('box');
    act(() => void box.focus());
    const frozen = last();
    act(() => void jest.advanceTimersByTime(HINT_ROTATE_MS * 3));
    expect(last()).toBe(frozen);
    act(() => void box.blur());
    act(() => void jest.advanceTimersByTime(HINT_ROTATE_MS + HINT_LEAVE_MS));
    expect(last()).not.toBe(frozen);
  });

  it('home, rotating arm: keeps rotating after the focused input was unmounted without a blur (mobile overlay closing)', () => {
    terminal = idFor('rotating');
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={Box} searchHint="home" />);
    const box = screen.getByTestId('box');
    act(() => void box.focus());
    const frozen = last();
    act(() => void jest.advanceTimersByTime(HINT_ROTATE_MS));
    expect(last()).toBe(frozen);
    // the overlay input disappears while focused: no focusout is sent
    act(() => void box.remove());
    act(() => void jest.advanceTimersByTime(HINT_ROTATE_MS + HINT_LEAVE_MS));
    expect(last()).not.toBe(frozen);
  });

  it('a partner site keeps its own hint and is outside the experiment', () => {
    terminal = idFor('rotating');
    partnerKey = 'uni';
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={Box} searchHint="home" />);
    expect(last()).toBeUndefined();
  });

  it('home, rotating arm, reduced motion: stays on the first example', () => {
    terminal = idFor('rotating');
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} })) as any;
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={Box} searchHint="home" />);
    act(() => void jest.advanceTimersByTime(HINT_ROTATE_MS * 4));
    expect(last()).toBe(HINT_ROTATING[0]);
    window.matchMedia = original;
  });
});
