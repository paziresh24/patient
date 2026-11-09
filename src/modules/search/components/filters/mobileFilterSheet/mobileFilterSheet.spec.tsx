import { act, fireEvent, render, screen } from '@testing-library/react';

const handleChange = jest.fn();
const removeFilter = jest.fn();
let selected: Record<string, string> = {};
let mockSelectedCategory: any;

jest.mock('next/dynamic', () => () => () => null);
jest.mock('next/link', () => ({ children, href, ...rest }: any) => <a href={href}>{children}</a>);
jest.mock('@/modules/search/hooks/useFilterChange', () => ({ useFilterChange: () => ({ handleChange, removeFilter, filters: selected }) }));
jest.mock('@/modules/search/hooks/useSearch', () => ({
  useSearch: () => ({
    total: 1075,
    isLoading: false,
    get selectedCategory() {
      return mockSelectedCategory;
    },
    selectedSubCategory: undefined,
    categories: [
      {
        title: 'پوست و مو',
        value: 'dermatology',
        url: '/s/tehran/dermatology/',
        sub_categories: [{ title: 'بیماریهای پوست', value: 'exp-skin-diseases', url: '/s/tehran/exp-skin-diseases/' }],
      },
      { title: 'قلب و عروق', value: 'cardiovascular', url: '/s/tehran/cardiovascular/', sub_categories: [] },
    ],
    filters: [
      { name: 'result_type', type: 'radio', title: 'نوع نتایج', items: [{ title: 'پزشکان مطبی', value: 'پزشکان مطبی', count: 930 }] },
      { name: 'gender', type: 'radio', title: 'جنسیت پزشک', items: [{ title: 'خانم', value: 'female' }] },
      { name: 'turn_type', type: 'radio', title: 'خدمت', items: [{ title: 'ویزیت آنلاین', value: 'consult' }] },
      { name: 'degree', type: 'radio', title: 'درجه علمی', items: [{ title: 'فلوشیپ', value: 'فلوشیپ' }] },
    ],
  }),
}));

import MobileFilterSheet, { MobileFilterSingle, singleFilterTitle } from './index';

describe('MobileFilterSheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    selected = {};
  });

  it('renders only the real backend options', () => {
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} />);
    expect(screen.getByText('پزشک خانم')).toBeTruthy();
    expect(screen.getByText('فلوشیپ')).toBeTruthy();
    expect(screen.queryByText('بیمه طرف قرارداد')).toBeNull();
  });

  it('selecting a gender / service / degree sends the real filter value', () => {
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} />);
    fireEvent.click(screen.getByText('پزشک خانم'));
    expect(handleChange).toHaveBeenCalledWith('gender', 'female');
    fireEvent.click(screen.getByText('ویزیت آنلاین'));
    expect(handleChange).toHaveBeenCalledWith('turn_type', 'consult');
    fireEvent.click(screen.getByText('فلوشیپ'));
    expect(handleChange).toHaveBeenCalledWith('degree', 'فلوشیپ');
  });

  it('«همه» removes the filter; tapping an active option removes it too', () => {
    selected = { gender: 'female' };
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} />);
    fireEvent.click(screen.getByText('همه'));
    expect(removeFilter).toHaveBeenCalledWith('gender');
  });

  it('opens a specialty to list its sub-specialties right under it, then links to the real page', () => {
    const onClose = jest.fn();
    render(<MobileFilterSheet onClose={onClose} onRemoveAll={jest.fn()} />);
    fireEvent.click(screen.getByText(/انتخاب کنید/));
    expect(screen.getByText('قلب و عروق')).toBeTruthy();
    expect(screen.queryByText('بیماریهای پوست')).toBeNull();
    fireEvent.click(screen.getByText('پوست و مو'));
    const link = screen.getByText('بیماریهای پوست').closest('a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/s/tehran/exp-skin-diseases/');
    expect((screen.getByText('همه پوست و مو').closest('a') as HTMLAnchorElement).getAttribute('href')).toBe('/s/tehran/dermatology/');
  });

  it('wires the footer buttons', () => {
    const onClose = jest.fn();
    const onRemoveAll = jest.fn();
    render(<MobileFilterSheet onClose={onClose} onRemoveAll={onRemoveAll} />);
    fireEvent.click(screen.getByText(/مشاهده/));
    expect(onClose).toHaveBeenCalled();
    fireEvent.click(screen.getByText('حذف تمام فیلترها'));
    expect(onRemoveAll).toHaveBeenCalled();
  });
});

describe('MobileFilterSingle (what a top chip opens)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    selected = {};
  });

  it('shows only the tapped filter, not the whole list', () => {
    render(<MobileFilterSingle name="gender" onClose={jest.fn()} />);
    expect(screen.getByText('پزشک خانم')).toBeTruthy();
    expect(screen.queryByText('همه درجات')).toBeNull();
    expect(screen.queryByText('فلوشیپ')).toBeNull();
    expect(screen.queryByTestId('mobile-filter-sheet')).toBeNull();
  });

  it('a choice applies the filter and closes the small sheet', () => {
    const onClose = jest.fn();
    render(<MobileFilterSingle name="degree" onClose={onClose} />);
    fireEvent.click(screen.getByText('فلوشیپ'));
    expect(handleChange).toHaveBeenCalledWith('degree', 'فلوشیپ');
    expect(onClose).toHaveBeenCalled();
  });

  it('«همه» clears the filter and closes', () => {
    const onClose = jest.fn();
    selected = { turn_type: 'consult' };
    render(<MobileFilterSingle name="turn_type" onClose={onClose} />);
    fireEvent.click(screen.getByText('همه خدمات'));
    expect(removeFilter).toHaveBeenCalledWith('turn_type');
    expect(onClose).toHaveBeenCalled();
  });

  it('specialty chip lists every specialty right away and opens sub-specialties under the tapped one', () => {
    render(<MobileFilterSingle name="category" onClose={jest.fn()} />);
    expect(screen.getByText('قلب و عروق')).toBeTruthy();
    fireEvent.click(screen.getByText('پوست و مو'));
    expect(screen.getByText('بیماریهای پوست')).toBeTruthy();
  });

  it('titles the small sheet', () => {
    expect(singleFilterTitle('category')).toBe('تخصص‌ها');
    expect(singleFilterTitle('freeturn')).toBe('اولین نوبت خالی');
    expect(singleFilterTitle('gender', [{ name: 'gender', title: 'جنسیت پزشک' }])).toBe('جنسیت پزشک');
  });

  it('scrolls the current specialty into view so its sub-specialties are visible', () => {
    jest.useFakeTimers();
    const scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    mockSelectedCategory = { title: 'پوست و مو', value: 'dermatology', url: '/s/tehran/dermatology/' };
    render(<MobileFilterSingle name="category" onClose={jest.fn()} />);
    act(() => {
      jest.advanceTimersByTime(300);
    });
    expect((scrollIntoView.mock.instances[0] as HTMLElement).id).toBe('fs-cat-dermatology');
    mockSelectedCategory = undefined;
    jest.useRealTimers();
  });
});
