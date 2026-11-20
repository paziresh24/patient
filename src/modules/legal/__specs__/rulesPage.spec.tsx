import { render, screen } from '@testing-library/react';
import RulesPage, { getServerSideProps } from '../../../pages/rules/index';

jest.mock('@/common/components/layouts/layoutWithHeaderAndFooter', () => ({
  LayoutWithHeaderAndFooter: ({ children }: any) => <div data-testid="layout">{children}</div>,
}));
jest.mock('@/common/components/layouts/seo', () => ({ __esModule: true, default: (p: any) => <meta data-testid="seo" data-noindex={String(!!p.noIndex)} /> }));
jest.mock('@/common/components/notFound/NotFoundContent', () => ({ __esModule: true, default: () => <p>not-found-page</p> }));
jest.mock('@/modules/legal/views/rules', () => ({ __esModule: true, default: () => <p>rules-page</p> }));
jest.mock('@/modules/smart404/Smart404Gate', () => ({ Smart404Gate: ({ children }: any) => <>{children}</> }));

const go = (search: string) => window.history.pushState({}, '', `/rules/${search}`);

beforeEach(() => {
  window.localStorage.clear();
  go('');
});

describe('/rules/ private preview', () => {
  it('without the flag shows the site 404 page, not the rules', () => {
    render(<RulesPage />);
    expect(screen.getByText('not-found-page')).toBeTruthy();
    expect(screen.queryByText('rules-page')).toBeNull();
  });

  it('?rules_preview=1 shows the rules page with noindex, and remembers it', () => {
    go('?rules_preview=1');
    const first = render(<RulesPage />);
    expect(screen.getByText('rules-page')).toBeTruthy();
    expect(screen.getByTestId('seo').getAttribute('data-noindex')).toBe('true');
    first.unmount();
    go('');
    render(<RulesPage />);
    expect(screen.getByText('rules-page')).toBeTruthy();
  });

  it('?rules_preview=0 turns it off again', () => {
    window.localStorage.setItem('p24_rules_preview', '1');
    go('?rules_preview=0');
    render(<RulesPage />);
    expect(screen.getByText('not-found-page')).toBeTruthy();
  });

  it('getServerSideProps answers 404 with no props, whatever the query', async () => {
    const res: any = { statusCode: 200 };
    const out = await (getServerSideProps as any)({ res, query: { rules_preview: '1' } });
    expect(res.statusCode).toBe(404);
    expect(out).toEqual({ props: {} });
  });
});
