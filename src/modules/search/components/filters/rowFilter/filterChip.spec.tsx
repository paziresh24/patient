import { fireEvent, render, screen } from '@testing-library/react';

const removeFilter = jest.fn();
jest.mock('@/modules/search/hooks/useFilterChange', () => ({ useFilterChange: () => ({ removeFilter, filters: {}, handleChange: jest.fn() }) }));
jest.mock('@/modules/search/hooks/useSearch', () => ({ useSearch: () => ({}) }));
jest.mock('@/modules/search/hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute: jest.fn() }) }));
jest.mock('@/modules/search/store/search', () => ({ useSearchStore: () => undefined }));
jest.mock('../advancedSearch', () => () => null);
jest.mock('../advancedSearch/sections/radio', () => () => null);
jest.mock('../mobileCategories', () => () => null);
jest.mock('../sort', () => ({ freeturnItems: {} }));

import { FilterChip, freshlyChosenChip, rowLead } from './index';

describe('FilterChip', () => {
  it('has the same 8px radius as the search box and the cards, not a pill', () => {
    render(<FilterChip name="x" title="فیلترها" />);
    const chip = screen.getByText('فیلترها').closest('div.border') as HTMLElement;
    expect(chip.className).toContain('!rounded-lg');
    expect(chip.className).not.toContain('rounded-3xl');
  });

  it('shows the green presence dot only on the online filter', () => {
    const { rerender } = render(<FilterChip name="online" title="فقط پزشکان آنلاین" isActive removable />);
    expect(screen.getByTestId('online-dot')).toBeTruthy();
    rerender(<FilterChip name="gender" title="آقا" />);
    expect(screen.queryByTestId('online-dot')).toBeNull();
  });

  it('redesigned chip: no green dot on «نسخه نویسی آنلاین», still one on the online-doctors filter', () => {
    const { rerender } = render(<FilterChip modern name="prescription" title="نسخه نویسی آنلاین" />);
    expect(screen.queryByTestId('online-dot-modern')).toBeNull();
    rerender(<FilterChip modern name="online" title="فقط پزشکان آنلاین" />);
    expect(screen.getByTestId('online-dot-modern')).toBeTruthy();
  });

  it('removing an active filter still works from the ✕ button', () => {
    render(<FilterChip name="online" title="فقط پزشکان آنلاین" isActive removable />);
    fireEvent.click(screen.getByRole('button', { name: 'حذف فقط پزشکان آنلاین' }));
    expect(removeFilter).toHaveBeenCalledWith('online');
  });

  it('modern look: same content (label, ✕ removes the filter), compact shape', () => {
    const { rerender } = render(<FilterChip modern name="gender" title="جنسیت" />);
    expect(screen.getByText('جنسیت').closest('[role="button"]')?.className).toContain('h-[30px]');
    rerender(<FilterChip modern name="gender" title="آقا" isActive removable />);
    fireEvent.click(screen.getByRole('button', { name: 'حذف آقا' }));
    expect(removeFilter).toHaveBeenCalledWith('gender');
  });

  it('modern chip runs the click handler (also from the keyboard)', () => {
    const handleClick = jest.fn();
    render(<FilterChip modern name="sortBy" title="مرتب سازی" handleClick={handleClick} />);
    fireEvent.click(screen.getByText('مرتب سازی'));
    fireEvent.keyDown(screen.getByText('مرتب سازی').closest('[role="button"]') as HTMLElement, { key: 'Enter' });
    expect(handleClick).toHaveBeenCalledTimes(2);
  });

  it('modern chip looks like a button: own icon, ▾ when it opens a sheet, none for a plain toggle', () => {
    const { container, rerender } = render(<FilterChip modern name="gender" title="جنسیت" opens />);
    expect(container.querySelectorAll('svg').length).toBe(2); // colour-tile glyph + ▾
    rerender(<FilterChip modern name="good_behave_doctor" title="خوش برخورد" />);
    expect(container.querySelectorAll('svg').length).toBe(1); // glyph only, no ▾ for a plain toggle
  });
});

describe('freshlyChosenChip (the row glides to the chip that was just chosen)', () => {
  it('a newly chosen chip is the one to show', () => {
    expect(freshlyChosenChip('|category:قلب|||', '|category:قلب||good_behave_doctor:خوش برخورد|')).toBe('good_behave_doctor');
  });
  it('a changed value of an already chosen chip counts too (another sort)', () => {
    expect(freshlyChosenChip('sortBy:محبوب‌ترین|category:قلب', 'sortBy:نزدیک‌ترین نوبت|category:قلب')).toBe('sortBy');
  });
  it('removing a chip, or no change, moves nothing', () => {
    expect(freshlyChosenChip('gender:خانم|category:قلب', '|category:قلب')).toBeUndefined();
    expect(freshlyChosenChip('|category:قلب', '|category:قلب')).toBeUndefined();
  });
  it('the modern chip carries its filter name for the row to find it', () => {
    const { container } = render(<FilterChip modern name="gender" title="جنسیت" />);
    expect(container.querySelector('[data-filter-chip="gender"]')).toBeTruthy();
  });
});

describe('rowLead (which chip opens the row)', () => {
  it('redesigned look: «تخصص» comes before «مرتب سازی»', () => {
    expect(rowLead(true, 'sortBy', 'category')).toEqual(['category', 'sortBy']);
  });

  it("today's row keeps «مرتب سازی» first", () => {
    expect(rowLead(false, 'sortBy', 'category')).toEqual(['sortBy', 'category']);
  });
});
