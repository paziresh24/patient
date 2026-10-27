import { render } from '@testing-library/react';
import Seo from './seo';

jest.mock('next/router', () => ({ useRouter: () => ({ asPath: '/s/tehran/dermatology/saadat-abad/?page=2' }) }));
jest.mock('@/common/hooks/useCustomize', () => ({ __esModule: true, default: (sel: any) => sel({ customize: {} }) }));
jest.mock('next/head', () => ({ __esModule: true, default: ({ children }: any) => <>{children}</> }));

const markup = (ui: React.ReactElement) => render(ui).container.innerHTML;
const robots = (html: string) => html.match(/<meta name="robots" content="([^"]*)"/)?.[1];

describe('Seo robots', () => {
  it('default, noIndex and the explicit directive', () => {
    expect(robots(markup(<Seo title="t" host="www.paziresh24.com" />))).toBe('index, follow');
    expect(robots(markup(<Seo title="t" noIndex host="www.paziresh24.com" />))).toBe('noindex');
    expect(robots(markup(<Seo title="t" robots="noindex, follow" host="www.paziresh24.com" />))).toBe('noindex, follow');
  });

  it('canonical override wins over the current path', () => {
    const html = markup(<Seo title="t" canonicalUrl="https://www.paziresh24.com/s/tehran/dermatology/saadat-abad/" host="h" />);
    expect(html).toContain('<link rel="canonical" href="https://www.paziresh24.com/s/tehran/dermatology/saadat-abad/">');
  });
});
