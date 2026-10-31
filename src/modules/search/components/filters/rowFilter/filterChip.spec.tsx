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

import { FilterChip } from './index';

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

  it('removing an active filter still works from the ✕ button', () => {
    render(<FilterChip name="online" title="فقط پزشکان آنلاین" isActive removable />);
    fireEvent.click(screen.getByRole('button', { name: 'حذف فقط پزشکان آنلاین' }));
    expect(removeFilter).toHaveBeenCalledWith('online');
  });
});
