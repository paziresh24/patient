import { act, fireEvent, render, screen } from '@testing-library/react';

const handleChange = jest.fn();
const removeFilter = jest.fn();
let selected: Record<string, string> = {};
let mockSelectedCategory: any;

jest.mock('next/dynamic', () => () => () => null);
jest.mock('next/link', () => ({ children, href, ...rest }: any) => <a href={href}>{children}</a>);
const goTo = jest.fn();
const applyMany = jest.fn();
jest.mock('@/modules/search/hooks/useFilterChange', () => ({ useFilterChange: () => ({ handleChange, applyMany, removeFilter, goTo, filters: selected }) }));
jest.mock('@/modules/search/hooks/useSearch', () => ({
  useSearch: () => ({
    total: 1075,
    orderItems: { clinic: 'پیش‌فرض', clinic_doctor_popular: 'محبوب‌ترین', clinic_first_freeturn: 'نزدیک‌ترین نوبت' },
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
      {
        name: 'area',
        type: 'radio',
        title: 'محله و خیابان',
        items: Array.from({ length: 10 }, (_, i) => ({ title: i === 3 ? 'سعادت‌آباد' : `محله ${i}`, value: `a${i}`, count: i + 1, href: `/s/tehran/dermatology/a${i}/` })),
      },
    ],
  }),
}));

import { resetPreviousFilters } from '@/modules/search/hooks/previousFilters';
import MobileFilterSheet, { MobileFilterSingle, singleFilterTitle } from './index';

describe('MobileFilterSheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    selected = {};
    window.localStorage.clear();
    resetPreviousFilters();
  });

  it('renders only the real backend options', () => {
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    expect(screen.getByText('خانم')).toBeTruthy();
    expect(screen.getByText('فلوشیپ')).toBeTruthy();
    expect(screen.queryByText('بیمه طرف قرارداد')).toBeNull();
  });

  it('selecting a gender / service / degree sends the real filter value', () => {
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    fireEvent.click(screen.getByText('خانم'));
    expect(handleChange).toHaveBeenCalledWith('gender', 'female');
    fireEvent.click(screen.getByText('ویزیت آنلاین'));
    expect(handleChange).toHaveBeenCalledWith('turn_type', 'consult');
    fireEvent.click(screen.getByText('فلوشیپ'));
    expect(handleChange).toHaveBeenCalledWith('degree', 'فلوشیپ');
  });

  it('«همه» removes the filter; tapping an active option removes it too', () => {
    selected = { gender: 'female' };
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'همه', pressed: false }));
    expect(removeFilter).toHaveBeenCalledWith('gender');
  });

  it('shows what is chosen as removable chips instead of a counter', () => {
    selected = { gender: 'female', turn_type: 'consult' };
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    const summary = screen.getByTestId('selected-summary');
    expect(summary.textContent).toContain('خانم');
    expect(summary.textContent).toContain('ویزیت آنلاین');
    expect(screen.queryByText(/فیلتر فعال/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'حذف خانم' }));
    expect(removeFilter).toHaveBeenCalledWith('gender');
  });

  it('no chosen filter → no summary', () => {
    selected = {};
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    expect(screen.queryByTestId('selected-summary')).toBeNull();
  });

  it('neighbourhood is one folded row: a tap opens the list, a pick goes to its link and folds it again', () => {
    selected = {};
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    expect(screen.queryByTestId('option-list')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /محله و خیابان/ }));
    expect(screen.getByTestId('option-list')).toBeTruthy();
    fireEvent.click(screen.getByText('سعادت‌آباد'));
    expect(goTo).toHaveBeenCalledWith('/s/tehran/dermatology/a3/');
    expect(screen.queryByTestId('option-list')).toBeNull();
  });

  it('holds everything the chips row has: sort (one folded row); no insurance row (it does nothing outside the visit-price preview)', async () => {
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    // one folded row showing the current order (the default while none is chosen); a tap opens the list, a pick applies and folds it
    const row = screen.getByTestId('sort-row');
    expect(row.textContent).toContain('پیش‌فرض');
    expect(screen.queryByTestId('sort-list')).toBeNull();
    fireEvent.click(row.querySelector('button')!);
    fireEvent.click(screen.getByText('نزدیک‌ترین نوبت'));
    expect(handleChange).toHaveBeenCalledWith('sortBy', 'clinic_first_freeturn');
    expect(screen.queryByTestId('sort-list')).toBeNull();
    await act(async () => {});
    expect(screen.queryByTestId('search-insurance-row')).toBeNull();
    expect(screen.queryByText('بیمهٔ شما')).toBeNull();
  });

  it('the insurance row comes back only inside the visit-price preview (where it changes the prices)', async () => {
    window.localStorage.setItem('visit_price_preview', 'on');
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    await act(async () => {});
    expect(screen.getByTestId('search-insurance-row').textContent).toContain('انتخاب کنید');
  });

  it('the insurance page replaces the list inside the same sheet (no list, no footer under it)', () => {
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="insurance" onView={jest.fn()} />);
    expect(screen.getByTestId('filter-sheet-insurance')).toBeTruthy();
    expect(screen.queryByTestId('mobile-filter-sheet')).toBeNull();
    expect(screen.queryByText('حذف تمام فیلترها')).toBeNull();
  });

  it('specialty, sort, neighbourhood, then the rest (no insurance section outside the price preview)', async () => {
    const { container } = render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    await act(async () => {});
    const ids = Array.from(container.querySelectorAll('section[id^="fs-"]')).map(el => el.id);
    expect(ids.slice(0, 4)).toEqual(['fs-category', 'fs-sortBy', 'fs-area', 'fs-gender']);
    expect(ids).not.toContain('fs-insurance');
    expect(container.querySelector('#fs-sortBy')!.querySelectorAll('button')).toHaveLength(1); // folded: it takes one row, not a third of the screen
  });

  it('«انتخاب‌های قبلی شما»: nothing on a first visit; an earlier visit\'s choices are offered on top, one by one or all at once, and can be forgotten', () => {
    const first = render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    expect(screen.queryByTestId('previous-filters')).toBeNull();
    first.unmount();

    window.localStorage.setItem(
      'p24:search:previous-filters',
      JSON.stringify({
        at: Date.now(),
        items: [
          { name: 'gender', value: 'female', label: 'خانم' },
          { name: 'turn_type', value: 'consult', label: 'ویزیت آنلاین' },
          { name: 'degree', value: 'نیست', label: 'گزینه‌ای که دیگر نیست' },
        ],
      }),
    );
    resetPreviousFilters();
    selected = { turn_type: 'consult' }; // already chosen now: not offered again
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    const box = screen.getByTestId('previous-filters');
    expect(box.textContent).toContain('خانم');
    expect(box.textContent).not.toContain('ویزیت آنلاین');
    expect(box.textContent).not.toContain('گزینه‌ای که دیگر نیست');
    expect(screen.queryByTestId('previous-apply-all')).toBeNull(); // a single offer needs no «اعمال همه»
    fireEvent.click(screen.getByLabelText('افزودن خانم'));
    expect(handleChange).toHaveBeenCalledWith('gender', 'female');
    expect(box.querySelector('li svg')).toBeNull(); // plain, quiet chips: no ＋ mark
    act(() => fireEvent.click(screen.getByTestId('previous-forget')));
    expect(screen.queryByTestId('previous-filters')).toBeNull();
    expect(window.localStorage.getItem('p24:search:previous-filters')).toBeNull();
  });

  it('«اعمال همه» sends every previous choice in one go', () => {
    const items = [
      { name: 'gender', value: 'female', label: 'خانم' },
      { name: 'turn_type', value: 'consult', label: 'ویزیت آنلاین' },
    ];
    window.localStorage.setItem('p24:search:previous-filters', JSON.stringify({ at: Date.now(), items }));
    resetPreviousFilters();
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    fireEvent.click(screen.getByTestId('previous-apply-all'));
    expect(applyMany).toHaveBeenCalledWith(items);
  });

  it('a previous specialty is offered while none is chosen, and goes to its page', () => {
    window.localStorage.setItem('p24:search:previous-filters', JSON.stringify({ at: Date.now(), items: [{ name: 'category', value: 'cardiovascular', label: 'قلب و عروق' }] }));
    resetPreviousFilters();
    mockSelectedCategory = undefined;
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    fireEvent.click(screen.getByLabelText('افزودن قلب و عروق'));
    expect(applyMany).toHaveBeenCalledWith([{ name: 'category', value: 'cardiovascular', label: 'قلب و عروق' }]);
  });

  it('a previous neighbourhood is offered where this search has it, and goes to its page; the first free turn is offered too', () => {
    window.localStorage.setItem('p24:search:previous-filters', JSON.stringify({ at: Date.now(), items: [{ name: 'area', value: 'a3', label: 'سعادت‌آباد' }, { name: 'freeturn', value: 'today', label: 'امروز' }] }));
    resetPreviousFilters();
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    fireEvent.click(screen.getByLabelText('افزودن سعادت‌آباد'));
    expect(applyMany).toHaveBeenCalledWith([{ name: 'area', value: 'a3', label: 'سعادت‌آباد' }]);
    fireEvent.click(screen.getByLabelText('افزودن امروز'));
    expect(handleChange).toHaveBeenCalledWith('freeturn', 'today');
  });

  it('wires the footer buttons', () => {
    const onClose = jest.fn();
    const onRemoveAll = jest.fn();
    render(<MobileFilterSheet onClose={onClose} onRemoveAll={onRemoveAll} view="main" onView={jest.fn()} />);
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
    expect(screen.getByText('خانم')).toBeTruthy();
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

  it('titles the small sheet', () => {
    expect(singleFilterTitle('freeturn')).toBe('اولین نوبت خالی');
    expect(singleFilterTitle('gender', [{ name: 'gender', title: 'جنسیت پزشک' }])).toBe('جنسیت');
  });

  it('sort sheet: shows every backend order with its hint, marks the default, applies and closes', () => {
    const onClose = jest.fn();
    render(<MobileFilterSingle name="sortBy" onClose={onClose} />);
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(screen.queryByText('زودترین نوبت خالی اول')).toBeNull();
    fireEvent.click(screen.getByText('محبوب‌ترین'));
    expect(handleChange).toHaveBeenCalledWith('sortBy', 'clinic_doctor_popular');
    expect(onClose).toHaveBeenCalled();
  });

  it('sort sheet: the sortBy in the URL is the selected one', () => {
    selected = { sortBy: 'clinic_first_freeturn' };
    render(<MobileFilterSingle name="sortBy" onClose={jest.fn()} />);
    expect(screen.getByText('نزدیک‌ترین نوبت').closest('button')?.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('پیش‌فرض').closest('button')?.getAttribute('aria-pressed')).toBe('false');
  });

  it('titles the sort sheet', () => {
    expect(singleFilterTitle('sortBy')).toBe('مرتب‌سازی');
  });

  it('the «تخصص‌ها» row of the full sheet opens the specialty list (another view), nothing expands inline', () => {
    const onView = jest.fn();
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={onView} />);
    fireEvent.click(screen.getAllByText('انتخاب کنید')[0]);
    expect(onView).toHaveBeenCalledWith('category');
    expect(screen.queryByText('قلب و عروق')).toBeNull();
  });

  it('the full sheet lists «تخصص‌ها» before «مرتب‌سازی», like the chips row', () => {
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={jest.fn()} />);
    const specialty = screen.getByText('تخصص‌ها');
    const sort = screen.getByTestId('sort-row');
    expect(specialty.compareDocumentPosition(sort) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('inside the price preview, the insurance row opens the insurance page of the same sheet, never a second sheet', async () => {
    window.localStorage.setItem('visit_price_preview', 'on');
    const onView = jest.fn();
    render(<MobileFilterSheet onClose={jest.fn()} onRemoveAll={jest.fn()} view="main" onView={onView} />);
    await act(async () => {});
    fireEvent.click(screen.getByTestId('search-insurance-row'));
    expect(onView).toHaveBeenCalledWith('insurance');
  });

  it('«هر زمان» keeps the old behaviour: it sets freeturn like every other option', () => {
    render(<MobileFilterSingle name="freeturn" onClose={jest.fn()} />);
    fireEvent.click(screen.getByText('هر زمان'));
    expect(handleChange).toHaveBeenCalledWith('freeturn', 'all');
  });

  it('neighbourhood rows keep their link behaviour', () => {
    const onClose = jest.fn();
    render(<MobileFilterSingle name="area" onClose={onClose} />);
    fireEvent.click(screen.getByText('سعادت‌آباد'));
    expect(goTo).toHaveBeenCalledWith('/s/tehran/dermatology/a3/');
    expect(onClose).toHaveBeenCalled();
  });

  it('a long list (neighbourhoods) has a search box that narrows the rows, Persian/Arabic letters alike', () => {
    render(<MobileFilterSingle name="area" onClose={jest.fn()} />);
    const input = screen.getByTestId('option-search');
    fireEvent.change(input, { target: { value: 'سعادت' } });
    expect(screen.getByText('سعادت‌آباد')).toBeTruthy();
    expect(screen.queryByText('محله 0')).toBeNull();
    fireEvent.change(input, { target: { value: 'زززز' } });
    expect(screen.getByText('موردی پیدا نشد')).toBeTruthy();
  });
});
