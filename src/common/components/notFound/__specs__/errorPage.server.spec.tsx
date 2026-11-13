/**
 * @jest-environment node
 */
import { renderToString } from 'react-dom/server';
import CustomErrorComponent from '../../../../pages/_error';
import { isAssetPath } from '../isAssetPath';

jest.mock('next/router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), asPath: '/x/', query: {} }) }));
jest.mock('@/common/components/layouts/layoutWithHeaderAndFooter', () => ({
  LayoutWithHeaderAndFooter: ({ children }: any) => (
    <div data-layout="">
      <header>site header</header>
      {children}
      <footer>site footer</footer>
    </div>
  ),
}));
jest.mock('@/modules/smart404/Smart404Gate', () => ({ Smart404Gate: ({ children }: any) => <>{children}</> }));

describe('_error on the server', () => {
  it('404: the site’s page inside the header and footer, not Next’s bare page', () => {
    const html = renderToString(<CustomErrorComponent statusCode={404} />);
    expect(html).toContain('data-layout');
    expect(html).toContain('صفحه یافت نشد');
    expect(html).toContain('صفحه اصلی');
    expect(html).toContain('بازگشت به صفحه قبل');
    expect(html).not.toContain('تلاش مجدد');
    expect(html).not.toContain('This page could not be found');
  });

  it('500 stays Next’s own error page', () => {
    const html = renderToString(<CustomErrorComponent statusCode={500} />);
    expect(html).not.toContain('data-layout');
    expect(html).toContain('500');
  });

  it('a missing asset or API path keeps the tiny page (no header/footer render for stale chunks and bots)', async () => {
    const props = await CustomErrorComponent.getInitialProps({ res: { statusCode: 404 }, req: { url: '/_next/static/chunks/old.js' } });
    expect(props).toEqual(expect.objectContaining({ statusCode: 404, bare: true }));
    expect(renderToString(<CustomErrorComponent {...props} />)).not.toContain('data-layout');
    const page = await CustomErrorComponent.getInitialProps({ res: { statusCode: 404 }, req: { url: '/dr/x/?a=1' } });
    expect(page.bare).toBe(false);
  });

  it.each([
    ['/_next/data/old/dr/x.json', true],
    ['/api/foo', true],
    ['/wp-login.php', true],
    ['/favicon.ico', true],
    ['/about-us.html', false],
    ['/dr/دکتر-علی-1/', false],
    ['/about-old/', false],
    ['/s/tehran/?text=a.b', false],
  ])('isAssetPath(%s) = %s', (url, expected) => {
    expect(isAssetPath(url)).toBe(expected);
  });
});
