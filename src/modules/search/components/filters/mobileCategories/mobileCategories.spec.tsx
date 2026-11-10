import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('next/link', () => ({ children, href, onClick }: any) => (
  <a href={href} onClick={onClick}>
    {children}
  </a>
));
jest.mock('@/modules/search/hooks/useSearch', () => ({
  useSearch: () => ({
    selectedCategory: undefined,
    selectedSubCategory: undefined,
    categories: [
      { title: 'پوست و مو', value: 'dermatology', url: '/s/tehran/dermatology/', sub_categories: [{ title: 'بیماریهای پوست', value: 'exp-skin-diseases', url: '/s/tehran/exp-skin-diseases/' }] },
      { title: 'قلب و عروق', value: 'cardiovascular', url: '/s/tehran/cardiovascular/', sub_categories: [] },
    ],
  }),
}));

import MobileCategories from './index';

describe('MobileCategories (modern look keeps the old two-step flow)', () => {
  it('lists the specialties; tapping one opens ITS sub-specialties as links (another step, not inline)', () => {
    const onClickSub = jest.fn();
    render(<MobileCategories modern onClickSubCategory={onClickSub} />);
    expect(screen.getByText('قلب و عروق')).toBeTruthy();
    fireEvent.click(screen.getByText('پوست و مو'));
    expect(screen.queryByText('قلب و عروق')).toBeNull();
    const sub = screen.getByText('بیماریهای پوست').closest('a') as HTMLAnchorElement;
    expect(sub.getAttribute('href')).toBe('/s/tehran/exp-skin-diseases/');
    fireEvent.click(sub);
    expect(onClickSub).toHaveBeenCalled();
    expect((screen.getByText('همه تخصص های پوست و مو').closest('a') as HTMLAnchorElement).getAttribute('href')).toBe('/s/tehran/dermatology/');
  });

  it('«بازگشت به تخصص ها» returns to the specialty list', () => {
    render(<MobileCategories modern />);
    fireEvent.click(screen.getByText('پوست و مو'));
    fireEvent.click(screen.getByText('بازگشت به تخصص ها'));
    expect(screen.getByText('قلب و عروق')).toBeTruthy();
  });
});
