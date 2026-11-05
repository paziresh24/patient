import { fireEvent, render, screen } from '@testing-library/react';

// owner 2026-11-05: changing the city must re-run the SAME search (text + filters) for the new city, not wipe it.
const changeRoute = jest.fn();
jest.mock('../../hooks/useSearchRouter', () => ({
  useSearchRouter: () => ({ pathname: '/s/[[...params]]', query: { text: 'دیسک کمر', turn_type: 'consult', city_id: '' }, asPath: '/s/tehran/?text=x' }),
}));
jest.mock('../../hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute }) }));
jest.mock('../../hooks/useSearch', () => ({ useSearch: () => ({ selectedFilters: {}, searchCity: {} }) }));
jest.mock('@/common/apis/services/search/suggestion', () => ({ useSearchSuggestion: () => ({ data: [] }) }));
jest.mock('@/common/hooks/useResponsive', () => ({ __esModule: true, default: () => ({ isMobile: true }) }));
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

import { Suggestion } from './suggestion';

const CityPicker = ({ onClickCity }: { onClickCity: (c: any) => void }) => (
  <button data-testid="pick" onClick={() => onClickCity({ id: '2', name: 'شیراز', en_slug: 'shiraz' })} />
);

describe('city change keeps the search', () => {
  beforeEach(() => changeRoute.mockClear());

  it('does not drop the previous query (text, turn_type, filters)', () => {
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={CityPicker as any} />);
    fireEvent.click(screen.getByTestId('pick'));

    expect(changeRoute).toHaveBeenCalledTimes(1);
    const arg = changeRoute.mock.calls[0][0];
    expect(arg.params).toEqual({ city: 'shiraz' });
    expect(arg.previousQueries).not.toBe(false);
  });

  it('clears around-me coordinates so the new city decides the results', () => {
    render(<Suggestion showPlasmicSuggestion plasmicSearchComponent={CityPicker as any} />);
    fireEvent.click(screen.getByTestId('pick'));

    const { query } = changeRoute.mock.calls[0][0];
    expect(query).toMatchObject({ lat: null, lon: null });
  });
});
