import { render } from '@testing-library/react';
import { SearchSeoBox } from './index';
import { areaPageResponse } from '../../__fixtures__/areaPages';

// DR-43 review (2026-10-31): on www the SEO box is the Plasmic fragment (feature `search_plasmic_seo` on in the browser).
// Its footer items are clickable <div>s (router.push), not links — so anything handed to it as `footer` stops being an
// <a href> once the page hydrates, and Google (which reads the rendered page) loses the links. This spec runs THAT branch:
// the Fragment mock renders its `footer` the way PlasmicSeoBoxInfo does (title + clickable divs, no <a>).
let mockAsPath = '/s/tehran/dermatology/saadat-abad/';
let mockSearch: any;
jest.mock('next/router', () => ({ useRouter: () => ({ asPath: mockAsPath }) }));
jest.mock('../../hooks/useSearch', () => ({ useSearch: () => mockSearch }));
jest.mock('@/common/hooks/useIsNewAppShell', () => ({ __esModule: true, default: () => false }));
jest.mock('@/common/hooks/useCustomize', () => ({ __esModule: true, default: (sel: any) => sel({ customize: { showSeoBoxs: true } }) }));
jest.mock('@growthbook/growthbook-react', () => ({ useFeatureIsOn: (name: string) => name === 'search_plasmic_seo' }));
jest.mock('@/common/fragment', () => ({
  Fragment: ({ props }: any) => (
    <div data-testid="plasmic-seo-box">
      {(props?.footer ?? []).map((group: any) => (
        <div key={group.title}>
          <span>{group.title}</span>
          {group.items.map((item: any) => (
            <div key={item.url} role="button" data-url={item.url}>
              {item.name}
            </div>
          ))}
        </div>
      ))}
    </div>
  ),
}));

const related = {
  nearby: [
    { slug: 'darya', name_fa: 'دریا', href: '/s/tehran/dermatology/darya/' },
    { slug: 'vanak', name_fa: 'ونک', href: '/s/tehran/dermatology/vanak/' },
  ],
  specialties: [
    { slug: 'cardiology', name: 'قلب و عروق', href: '/s/tehran/cardiology/saadat-abad/' },
    { slug: 'dentistry', name: 'دندانپزشکی', href: '/s/tehran/dentistry/saadat-abad/' },
  ],
};
const base = {
  seoInfo: { ...areaPageResponse.seo_info, seo_box: '<p>x</p>' },
  area: areaPageResponse.area,
  filters: areaPageResponse.filters,
  footers: [{ title: 'قبلی', items: [{ name: 'a', url: '/s/a/' }] }],
};
const hrefs = (el: HTMLElement) => Array.from(el.querySelectorAll('a[href]')).map(a => a.getAttribute('href'));

describe('area sibling links with the Plasmic SEO box (the live branch)', () => {
  beforeEach(() => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    mockSearch = { ...base, areaRelated: related };
  });

  it('both groups are real <a href> links, not only Plasmic clickable divs', () => {
    const { container } = render(<SearchSeoBox />);
    expect(hrefs(container)).toEqual(
      expect.arrayContaining(['/s/tehran/dermatology/darya/', '/s/tehran/dermatology/vanak/', '/s/tehran/cardiology/saadat-abad/', '/s/tehran/dentistry/saadat-abad/']),
    );
    expect(container.textContent).toContain('محله‌های هم‌جوار');
    expect(container.textContent).toContain('تخصص‌های دیگر در سعادت‌آباد');
  });

  it('each link appears once in the page (not also as a Plasmic div)', () => {
    const { container } = render(<SearchSeoBox />);
    expect(container.querySelectorAll('[data-url="/s/tehran/dermatology/darya/"]')).toHaveLength(0);
    expect(hrefs(container).filter(h => h === '/s/tehran/dermatology/darya/')).toHaveLength(1);
  });

  it('is not a visible row: the links sit in a closed <details>, no pill styling', () => {
    const { container } = render(<SearchSeoBox />);
    const block = container.querySelector('[data-testid="area-related-links"]') as HTMLDetailsElement;
    expect(block).not.toBeNull();
    expect(block.tagName).toBe('DETAILS');
    expect(block.open).toBe(false);
    expect(block.querySelector('a[href="/s/tehran/cardiology/saadat-abad/"]')).not.toBeNull();
    expect(container.innerHTML).not.toContain('min-h-[44px]');
    expect(container.innerHTML).not.toContain('rounded-full');
  });

  it('the Plasmic box keeps its own footer groups', () => {
    const { container } = render(<SearchSeoBox />);
    expect(container.querySelector('[data-url="/s/a/"]')).not.toBeNull();
  });

  it('not on filtered variants or without related links', () => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/?freeturn=today';
    expect(render(<SearchSeoBox />).container.querySelector('[data-testid="area-related-links"]')).toBeNull();
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    mockSearch = { ...base, areaRelated: undefined };
    expect(render(<SearchSeoBox />).container.querySelector('[data-testid="area-related-links"]')).toBeNull();
  });
});
