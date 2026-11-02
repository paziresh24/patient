import { render, screen } from '@testing-library/react';
import AreaNotFound from './index';

jest.mock('next/router', () => ({ useRouter: () => ({ asPath: '/s/tehran/dermatology/evin/' }) }));
jest.mock('@/common/hooks/useCustomize', () => ({ __esModule: true, default: (sel: any) => sel({ customize: {} }) }));
jest.mock('next/head', () => ({ __esModule: true, default: ({ children }: any) => <>{children}</> }));

describe('AreaNotFound (DR-43)', () => {
  it('says what is true and links to the specialty and the city, noindex', () => {
    const { container } = render(<AreaNotFound city="tehran" gexp="dermatology" host="www.paziresh24.com" />);
    // the page is reached for an unknown slug or a thin neighbourhood too: never claim «no doctor here» (review 2026-10-31)
    const h1 = screen.getByRole('heading', { level: 1 }).textContent ?? '';
    expect(h1).toContain('صفحهٔ این محله');
    expect(container.textContent).not.toContain('ثبت نشده');
    expect(screen.getByText('همهٔ پزشکان این تخصص در شهر').getAttribute('href')).toBe('/s/tehran/dermatology/');
    expect(screen.getByText('جستجوی پزشکان شهر').getAttribute('href')).toBe('/s/tehran/');
    expect(container.innerHTML).toContain('<meta name="robots" content="noindex">');
  });
});
