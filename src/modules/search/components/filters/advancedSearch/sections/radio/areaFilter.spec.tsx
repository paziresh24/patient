import { fireEvent, render, renderHook } from '@testing-library/react';
import RadioFilter from './radio';
import { useFilterChange } from '@/modules/search/hooks/useFilterChange';
import { areaPageResponse, parentPageResponse } from '@/modules/search/__fixtures__/areaPages';

const push = jest.fn();
const changeRoute = jest.fn();
let mockSearch: any;
let mockQuery: Record<string, any>;
jest.mock('@/common/utils/haptics', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/modules/search/hooks/useSearchRouter', () => ({
  useSearchRouter: () => ({ query: mockQuery, asPath: '/s/x/', push }),
}));
jest.mock('@/modules/search/hooks/useSearch', () => ({ useSearch: () => mockSearch }));
jest.mock('@/modules/search/hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute }) }));

const asSearch = (r: any) => ({ selectedFilters: r.selected_filters, filters: r.filters });

beforeEach(() => {
  push.mockClear();
  changeRoute.mockClear();
  mockQuery = { params: ['tehran', 'dermatology'] };
  mockSearch = asSearch(parentPageResponse);
});

describe('neighbourhood = an ordinary backend filter group (DR-43)', () => {
  it('its items are crawlable <a href>s that navigate to the item href in-app (not a query key)', () => {
    const { items, name, title } = parentPageResponse.filters[0];
    const { container } = render(<RadioFilter title={title} items={items} name={name} />);
    const links = Array.from(container.querySelectorAll('a')).map(a => a.getAttribute('href'));
    expect(links).toEqual(['/s/tehran/dermatology/vanak/', '/s/tehran/dermatology/saadat-abad/']);
    fireEvent.click(container.querySelectorAll('a')[0]);
    expect(push).toHaveBeenCalledWith('/s/tehran/dermatology/vanak/', undefined, { shallow: true, scroll: true });
    expect(changeRoute).not.toHaveBeenCalled();
  });

  it('keeps the visitor\'s filters because the item href already carries them', () => {
    const items = [{ title: 'ونک', value: 'vanak', href: '/s/tehran/dermatology/vanak/?freeturn=today' }];
    const { container } = render(<RadioFilter items={items} name="area" />);
    fireEvent.click(container.querySelector('a')!);
    expect(push).toHaveBeenCalledWith('/s/tehran/dermatology/vanak/?freeturn=today', undefined, { shallow: true, scroll: true });
  });

  it('a modified click (new tab) is left to the browser', () => {
    const { container } = render(<RadioFilter items={parentPageResponse.filters[0].items} name="area" />);
    fireEvent.click(container.querySelector('a')!, { ctrlKey: true });
    expect(push).not.toHaveBeenCalled();
  });

  it('on an area page the current area is the checked one', () => {
    mockSearch = asSearch(areaPageResponse);
    const { container } = render(<RadioFilter items={areaPageResponse.filters[0].items} name="area" />);
    const checked = Array.from(container.querySelectorAll('input')).map(i => i.checked);
    expect(checked).toEqual([false, true]);
  });

  it('ordinary radio filters still change a query value', () => {
    const { container } = render(<RadioFilter items={[{ title: 'زن', value: 'female' }]} name="gender" />);
    fireEvent.click(container.querySelector('input')!);
    expect(changeRoute).toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('removing the area filter goes to reset_href, keeping the visitor\'s query', () => {
    mockSearch = { selectedFilters: areaPageResponse.selected_filters, filters: [{ ...areaPageResponse.filters[0], reset_href: '/s/tehran/dermatology/?freeturn=today' }] };
    const { result } = renderHook(() => useFilterChange());
    result.current.removeFilter('area');
    expect(push).toHaveBeenCalledWith('/s/tehran/dermatology/?freeturn=today', undefined, { shallow: true, scroll: true });
    expect(changeRoute).not.toHaveBeenCalled();
  });

  it('another filter is still removed by its query key', () => {
    mockQuery = { params: ['tehran', 'dermatology', 'saadat-abad'], gender: 'female', freeturn: 'today' };
    mockSearch = asSearch(areaPageResponse);
    const { result } = renderHook(() => useFilterChange());
    result.current.removeFilter('gender');
    expect(push).not.toHaveBeenCalled();
    expect(changeRoute.mock.calls[0][0].query).not.toHaveProperty('area');
    expect(changeRoute.mock.calls[0][0].query).toMatchObject({ freeturn: 'today' });
  });
});
