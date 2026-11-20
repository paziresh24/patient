/**
 * @jest-environment node
 */
import { renderToString } from 'react-dom/server';
import RulesPage from '../../../pages/rules/index';

jest.mock('@/common/components/layouts/layoutWithHeaderAndFooter', () => ({
  LayoutWithHeaderAndFooter: ({ children }: any) => <div>{children}</div>,
}));
jest.mock('@/common/components/layouts/seo', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/components/notFound/NotFoundContent', () => ({ __esModule: true, default: () => <p>not-found-page</p> }));
jest.mock('@/modules/legal/views/rules', () => ({ __esModule: true, default: () => <p>rules-page</p> }));
jest.mock('@/modules/smart404/Smart404Gate', () => ({ Smart404Gate: ({ children }: any) => <>{children}</> }));

describe('/rules/ on the server', () => {
  it('always renders the 404 page; the rules exist only after mount in an opted-in browser', () => {
    const html = renderToString(<RulesPage />);
    expect(html).toContain('not-found-page');
    expect(html).not.toContain('rules-page');
  });
});
