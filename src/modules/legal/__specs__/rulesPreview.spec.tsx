import { render, screen } from '@testing-library/react';
import RulesPreview from '../views/rulesPreview';

jest.mock('@/common/components/layouts/layoutWithHeaderAndFooter', () => ({
  LayoutWithHeaderAndFooter: ({ children }: any) => <div>{children}</div>,
}));
jest.mock('@/common/components/layouts/seo', () => ({ __esModule: true, default: (p: any) => <meta data-testid="seo" data-noindex={String(!!p.noIndex)} /> }));

describe('rules preview page', () => {
  it('is noindex until approved and shows the patients and providers sections', () => {
    render(<RulesPreview />);
    expect(screen.getByTestId('seo').getAttribute('data-noindex')).toBe('true');
    expect(screen.getByText('برای بیماران')).toBeTruthy();
    expect(screen.getByText('برای پزشکان و مراکز درمانی')).toBeTruthy();
  });

  it('a malformed #fragment does not break the page', () => {
    window.history.pushState({}, '', '/rules/#%E0');
    render(<RulesPreview />);
    expect(screen.getByText('برای بیماران')).toBeTruthy();
  });
});
