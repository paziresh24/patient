import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('next/link', () => ({ children, href, onClick, className }: any) => (
  <a href={href} onClick={onClick} className={className}>
    {children}
  </a>
));
let mockSelected: any;
let mockSelectedSub: any;
const categories = [
  { title: 'پوست و مو', value: 'dermatology', url: '/s/tehran/dermatology/', sub_categories: [{ title: 'بیماریهای پوست', value: 'exp-skin-diseases', url: '/s/tehran/exp-skin-diseases/' }] },
  { title: 'قلب و عروق', value: 'cardiovascular', url: '/s/tehran/cardiovascular/', sub_categories: [{ title: 'قلب کودکان', value: 'exp-kids-heart', url: '/s/tehran/exp-kids-heart/' }] },
];
jest.mock('@/modules/search/hooks/useSearch', () => ({
  useSearch: () => ({
    get selectedCategory() {
      return mockSelected;
    },
    get selectedSubCategory() {
      return mockSelectedSub;
    },
    categories,
  }),
}));

import MobileCategories from './index';

describe('MobileCategories (modern look: one list, sub-specialties open under their row)', () => {
  beforeEach(() => {
    mockSelected = undefined;
    mockSelectedSub = undefined;
  });

  it('lists every specialty; tapping one opens ITS sub-specialties inline while the other specialties stay on screen', () => {
    const onClickSub = jest.fn();
    render(<MobileCategories modern onClickSubCategory={onClickSub} />);
    expect(screen.queryByText('بیماریهای پوست')).toBeNull();
    fireEvent.click(screen.getByText('پوست و مو'));
    expect(screen.getByText('قلب و عروق')).toBeTruthy(); // no second level: nothing to go «back» from
    const sub = screen.getByText('بیماریهای پوست').closest('a') as HTMLAnchorElement;
    expect(sub.getAttribute('href')).toBe('/s/tehran/exp-skin-diseases/');
    fireEvent.click(sub);
    expect(onClickSub).toHaveBeenCalled();
    expect((screen.getByText('همه تخصص های پوست و مو').closest('a') as HTMLAnchorElement).getAttribute('href')).toBe('/s/tehran/dermatology/');
  });

  it('has no «بازگشت به تخصص ها»; opening another specialty folds the one before (one open at a time), a second tap folds', () => {
    render(<MobileCategories modern />);
    fireEvent.click(screen.getByText('پوست و مو'));
    expect(screen.queryByText('بازگشت به تخصص ها')).toBeNull();
    fireEvent.click(screen.getByText('قلب و عروق'));
    expect(screen.queryByText('بیماریهای پوست')).toBeNull();
    expect(screen.getByText('پوست و مو').closest('button')?.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText('قلب کودکان')).toBeTruthy();
    fireEvent.click(screen.getByText('قلب و عروق'));
    expect(screen.queryByText('قلب کودکان')).toBeNull();
  });

  it('the tapped row stays under the finger: the list scrolls back by what the folded specialty above it took', () => {
    const { container } = render(
      <div data-testid="scroller" style={{ overflowY: 'auto' }}>
        <MobileCategories modern />
      </div>,
    );
    const scroller = container.firstElementChild as HTMLElement;
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 2000 });
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 600 });
    scroller.scrollTop = 300;
    fireEvent.click(screen.getByText('پوست و مو'));
    expect(scroller.scrollTop).toBe(300); // nothing above it folded
    const second = screen.getByText('قلب و عروق').closest('button') as HTMLElement;
    // before the tap the row is 400px down the screen; after the fold above it, it would sit at 280px
    const tops = [400, 280];
    second.getBoundingClientRect = () => ({ top: tops.shift() ?? 280 }) as DOMRect;
    fireEvent.click(second);
    expect(scroller.scrollTop).toBe(180);
  });

  it('opens on the chosen specialty, with the chosen sub-specialty marked', () => {
    mockSelected = categories[0];
    mockSelectedSub = categories[0].sub_categories[0];
    render(<MobileCategories modern />);
    expect(screen.getByText('پوست و مو').closest('button')?.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('بیماریهای پوست').closest('a')?.className).toContain('text-primary');
    expect(screen.getByText('قلب و عروق')).toBeTruthy(); // another specialty is one tap away
  });
});
