import { fireEvent, render, screen } from '@testing-library/react';
import { FilterChip, MobileRowFilter } from './index';
import { areaPageResponse, parentPageResponse } from '../../../__fixtures__/areaPages';

const removeFilter = jest.fn();
const changeRoute = jest.fn();
let mockSearch: any;
let mockAsPath = '/s/tehran/dermatology/saadat-abad/';
let mockParams: string[] = ['tehran', 'dermatology', 'saadat-abad'];

jest.mock('@/modules/search/hooks/useFilterChange', () => ({ useFilterChange: () => ({ removeFilter, handleChange: jest.fn(), filters: {} }) }));
jest.mock('@/modules/search/hooks/useSearch', () => ({ useSearch: () => mockSearch }));
jest.mock('@/modules/search/hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute }) }));
jest.mock('@/modules/search/hooks/useSearchRouter', () => ({ useSearchRouter: () => ({ asPath: mockAsPath, query: { params: mockParams } }) }));
jest.mock('@/modules/search/store/search', () => ({ useSearchStore: (sel: any) => sel({ city: { en_slug: 'tehran', name: 'تهران' } }) }));
jest.mock('@/common/hooks/useModal', () => ({ __esModule: true, default: () => ({ handleOpen: jest.fn(), handleClose: jest.fn(), modalProps: { isOpen: false, onClose: jest.fn() } }) }));
jest.mock('@/common/components/atom/modal', () => ({ __esModule: true, default: ({ children, title }: any) => <div data-testid={`modal-${title}`}>{children}</div> }));
jest.mock('../advancedSearch', () => ({ __esModule: true, default: () => null }));
jest.mock('../advancedSearch/sections/radio', () => ({ __esModule: true, default: () => null }));
let mockApp = false;
jest.mock('@/common/hooks/useIsNewAppShell', () => ({ __esModule: true, default: () => mockApp }));
jest.mock('../mobileCategories', () => ({ __esModule: true, default: () => null }));

const base = (r: any, extra = {}) => ({
  total: 5,
  isLoading: false,
  isLanding: false,
  orderItems: { default: 'مرتبط‌ترین' },
  searchCity: { en_slug: 'tehran' },
  selectedCategory: { title: 'پوست و مو', value: 'dermatology' },
  selectedSubCategory: undefined,
  filters: [],
  area: r.area,
  areaLinks: r.area ? undefined : r.area_links,
  ...extra,
});

describe('row filter chips — the neighbourhood lives in the existing row (DR-43)', () => {
  beforeEach(() => {
    mockApp = false;
    removeFilter.mockClear();
    changeRoute.mockClear();
  });

  it('area page: a selected chip next to the specialty chip, same chip component, × leaves the area and keeps filters', () => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/?freeturn=today&utm_source=g&page=2';
    mockParams = ['tehran', 'dermatology', 'saadat-abad'];
    mockSearch = base(areaPageResponse);
    const { container } = render(<MobileRowFilter />);
    const chips = [...container.querySelectorAll('.border.\\!rounded-3xl')];
    const texts = chips.map(c => c.textContent);
    const iSpecialty = texts.findIndex(t => t?.includes('پوست و مو'));
    const iArea = texts.findIndex(t => t?.includes('سعادت‌آباد'));
    expect(iArea).toBeGreaterThan(-1);
    expect(iArea).toBe(iSpecialty + 1);
    expect(chips[iArea].className).toBe(chips[iSpecialty].className); // same size/style as its sibling
    fireEvent.click(chips[iArea].querySelector('button')!);
    expect(removeFilter).not.toHaveBeenCalled();
    // the visitor's and the shell's query keys stay (changeRoute keeps them, drops only the page); only city + specialty are given
    expect(changeRoute).toHaveBeenCalledWith({ params: { city: 'tehran', category: 'dermatology' } });
    expect(chips[iArea].querySelector('button')!.getAttribute('aria-label')).toBe('حذف سعادت‌آباد');
  });

  it('parent listing: a quiet «محله‌ها» chip and a sheet with links that keep the visitor\'s filters', () => {
    mockAsPath = '/s/tehran/dermatology/?freeturn=today';
    mockParams = ['tehran', 'dermatology'];
    mockSearch = base(parentPageResponse);
    render(<MobileRowFilter />);
    expect(screen.getByText('محله‌ها', { selector: 'div' })).toBeTruthy();
    const hrefs = [...screen.getByTestId('areas-sheet').querySelectorAll('a')].map(a => a.getAttribute('href'));
    expect(hrefs).toEqual(['/s/tehran/dermatology/vanak/?freeturn=today', '/s/tehran/dermatology/saadat-abad/?freeturn=today']);
  });

  it('sheet counts are hidden while a filter is on (they are for the unfiltered list)', () => {
    mockAsPath = '/s/tehran/dermatology/?freeturn=today';
    mockParams = ['tehran', 'dermatology'];
    mockSearch = base(parentPageResponse);
    render(<MobileRowFilter />);
    expect(screen.getByTestId('areas-sheet').textContent).not.toMatch(/[۰-۹]/);
    mockAsPath = '/s/tehran/dermatology/';
    const { unmount } = render(<MobileRowFilter />);
    unmount();
  });

  it('inside the installed app shell the «محله‌ها» chip is not added, the selected area chip still is', () => {
    mockApp = true;
    mockAsPath = '/s/tehran/dermatology/';
    mockParams = ['tehran', 'dermatology'];
    mockSearch = base(parentPageResponse);
    const { unmount } = render(<MobileRowFilter />);
    expect(screen.queryByText('محله‌ها', { selector: 'div' })).toBeNull();
    unmount();
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    mockParams = ['tehran', 'dermatology', 'saadat-abad'];
    mockSearch = base(areaPageResponse);
    render(<MobileRowFilter />);
    expect(screen.getByText('سعادت‌آباد', { selector: 'div' })).toBeTruthy();
  });

  it('a city/specialty without neighbourhoods gets neither chip nor sheet (the row is exactly today\'s)', () => {
    mockAsPath = '/s/ahvaz/dermatology/';
    mockParams = ['ahvaz', 'dermatology'];
    mockSearch = base({}, {});
    const { container } = render(<MobileRowFilter />);
    expect(screen.queryByText('محله‌ها', { selector: 'div' })).toBeNull();
    expect(screen.queryByTestId('areas-sheet')).toBeNull();
    expect(container.textContent).not.toContain('سعادت');
  });

  it('FilterChip: an ordinary removable chip still removes its query filter', () => {
    render(<FilterChip name="freeturn" title="امروز" removable isActive />);
    fireEvent.click(screen.getByRole('button'));
    expect(removeFilter).toHaveBeenCalledWith('freeturn');
  });
});
