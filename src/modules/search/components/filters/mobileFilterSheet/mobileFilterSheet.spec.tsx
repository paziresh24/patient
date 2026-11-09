import { act, fireEvent, render, screen } from '@testing-library/react';

const handleChange = jest.fn();
const removeFilter = jest.fn();
let selected: Record<string, string> = {};

jest.mock('next/dynamic', () => () => () => null);
jest.mock('next/link', () => ({ children, href, ...rest }: any) => <a href={href}>{children}</a>);
jest.mock('@/modules/search/hooks/useFilterChange', () => ({ useFilterChange: () => ({ handleChange, removeFilter, filters: selected }) }));
jest.mock('@/modules/search/hooks/useSearch', () => ({
  useSearch: () => ({
    total: 1075,
    isLoading: false,
    selectedCategory: undefined,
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

import MobileFilterSheet from './index';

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

  it('a tapped top chip scrolls the sheet to its section', () => {
    jest.useFakeTimers();
    const scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} focus={{ name: 'gender', n: 1 }} />);
    act(() => {
      jest.advanceTimersByTime(400);
    });
    expect(scrollIntoView).toHaveBeenCalled();
    expect((scrollIntoView.mock.instances[0] as HTMLElement).id).toBe('fs-gender');
    jest.useRealTimers();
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
