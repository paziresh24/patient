import { render, screen } from '@testing-library/react';
import { useState } from 'react';

let routerQuery: Record<string, string> = {};
let routerReplace: jest.Mock = jest.fn(() => Promise.resolve(true));
jest.mock('../../hooks/useSearchRouter', () => ({
  useSearchRouter: () => ({ pathname: '/s/[[...params]]', query: routerQuery, asPath: '/s/tehran/', replace: (...a: unknown[]) => routerReplace(...a) }),
}));
jest.mock('../../hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute: jest.fn() }) }));
let selectedFilters: Record<string, string> = {};
jest.mock('../../hooks/useSearch', () => ({ useSearch: () => ({ selectedFilters, searchCity: {} }) }));
jest.mock('@/common/apis/services/search/suggestion', () => ({ useSearchSuggestion: () => ({ data: [] }) }));
jest.mock('@/common/hooks/useResponsive', () => ({ __esModule: true, default: () => ({ isMobile: true }) }));
jest.mock('@/common/hooks/useVirtualBack', () => ({ __esModule: true, default: () => ({ neutralizeBack: jest.fn() }) }));
jest.mock('@/common/hooks/useLockScroll', () => ({ __esModule: true, default: () => ({ lockScroll: jest.fn(), openScroll: jest.fn() }) }));
jest.mock('../../functions/suggestionEvents', () => ({ __esModule: true, default: { open: jest.fn() } }));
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

import { Suggestion } from './suggestion';

/** Like the Plasmic box: the text is read once, when it mounts (`defaultValue`). */
const UncontrolledBox = ({ defaultValue }: { defaultValue: string }) => {
  const [value] = useState(defaultValue);
  return <input data-testid="box" value={value} readOnly />;
};

describe('search box text follows the URL (owner, 2026-10-29)', () => {
  it('drops a searched text after Back to a page without one', () => {
    routerQuery = { text: 'دیسک کمر' };
    const { rerender } = render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={UncontrolledBox} />);
    expect((screen.getByTestId('box') as HTMLInputElement).value).toBe('دیسک کمر');
    // the previous response is kept while the next one loads, with the old text in it
    routerQuery = {};
    selectedFilters = { text: 'دیسک کمر' };
    rerender(<Suggestion showPlasmicSuggestion plasmicSearchComponent={UncontrolledBox} />);
    expect((screen.getByTestId('box') as HTMLInputElement).value).toBe('');
  });
});

/** Like the Plasmic box: opens only on a tap on its input (its own state), never from the store. */
const TapToOpenBox = ({ onFocusChange }: { onFocusChange?: (v: boolean) => void }) => {
  const [open, setOpen] = useState(false);
  return (
    <div onClick={() => { setOpen(true); onFocusChange?.(true); }}>
      <input data-testid="box" readOnly />
      {open && <div data-testid="suggestions" />}
    </div>
  );
};

describe('?suggest=1 (the home-screen search widget)', () => {
  it('drops the parameter first, then taps the box open with its input focused (the box ignores the store)', async () => {
    const { act } = await import('@testing-library/react');
    jest.useFakeTimers();
    window.history.replaceState({}, '', '/s/?suggest=1&text=x');
    // a slow phone: the replace promise does not resolve while this test runs
    routerReplace = jest.fn(() => new Promise<boolean>(() => undefined));
    routerQuery = { suggest: '1', text: 'x' };
    const first = render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={TapToOpenBox} />);
    expect(routerReplace).toHaveBeenCalledWith({ pathname: '/s/[[...params]]', query: { text: 'x' } }, undefined, { shallow: true, scroll: false });
    // nothing opens while the parameter is still in the address (the page closes the sheet on a route change)
    await act(async () => { jest.advanceTimersByTime(1000); });
    expect(screen.queryByTestId('suggestions')).toBeNull();
    // the page remounts the box while the parameter drops; the open still comes, on the box that is there now
    first.unmount();
    routerQuery = { text: 'x' };
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={TapToOpenBox} />);
    window.history.replaceState({}, '', '/s/?text=x');
    await act(async () => { jest.advanceTimersByTime(300); });
    expect(screen.getByTestId('suggestions')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByTestId('box'));
    jest.useRealTimers();
    window.history.replaceState({}, '', '/');
    routerQuery = {};
    routerReplace = jest.fn(() => Promise.resolve(true));
  });

  it('the old (non-Plasmic) box opens through the store', async () => {
    const { act } = await import('@testing-library/react');
    const { useSearchStore } = await import('../../store/search');
    useSearchStore.getState().setIsOpenSuggestion(false);
    routerQuery = { suggest: '1' };
    routerReplace = jest.fn(() => Promise.resolve(true));
    render(<Suggestion />);
    await act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
    expect(useSearchStore.getState().isOpenSuggestion).toBe(true);
    routerQuery = {};
  });
});
