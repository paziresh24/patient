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

describe('?suggest=1 (the home-screen search widget)', () => {
  it('drops the parameter first and opens the suggestions only after that route change (the page closes the sheet on a route change)', async () => {
    const { act } = await import('@testing-library/react');
    const { useSearchStore } = await import('../../store/search');
    useSearchStore.getState().setIsOpenSuggestion(false);
    let done: (v: boolean) => void = () => undefined;
    routerReplace = jest.fn(() => new Promise<boolean>(r => (done = r)));
    routerQuery = { suggest: '1', text: 'x' };
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={UncontrolledBox} />);
    expect(routerReplace).toHaveBeenCalledWith({ pathname: '/s/[[...params]]', query: { text: 'x' } }, undefined, { shallow: true, scroll: false });
    expect(useSearchStore.getState().isOpenSuggestion).toBe(false);
    await act(async () => { done(true); await Promise.resolve(); await Promise.resolve(); });
    expect(useSearchStore.getState().isOpenSuggestion).toBe(true);
    routerQuery = {};
    routerReplace = jest.fn(() => Promise.resolve(true));
  });
});
