import { render } from '@testing-library/react';
import { SearchSeoBox } from './index';
import AreaLinks from '../areaLinks';
import { areaPageResponse } from '../../__fixtures__/areaPages';

// DR-43 follow-up (owner, 2026-10-30): the sibling links live INSIDE the SEO box (people don't see them, crawlers do),
// not as a visible pill row at the bottom of the page.
let mockAsPath = '/s/tehran/dermatology/saadat-abad/';
let mockSearch: any;
let mockApp = false;
jest.mock('next/router', () => ({ useRouter: () => ({ asPath: mockAsPath }) }));
jest.mock('../../hooks/useSearch', () => ({ useSearch: () => mockSearch }));
jest.mock('@/common/hooks/useIsNewAppShell', () => ({ __esModule: true, default: () => mockApp }));
jest.mock('@/common/hooks/useCustomize', () => ({ __esModule: true, default: (sel: any) => sel({ customize: { showSeoBoxs: true } }) }));
jest.mock('@/common/fragment', () => ({ Fragment: () => null }));
jest.mock('@growthbook/growthbook-react', () => ({ useFeatureIsOn: () => false }));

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
const base = { seoInfo: { ...areaPageResponse.seo_info, seo_box: '<p>x</p>' }, area: areaPageResponse.area, filters: areaPageResponse.filters, footers: [{ title: 'قبلی', items: [{ name: 'a', url: '/s/a/' }] }] };
// next/link adds the trailing slash from next.config (trailingSlash:true) only in the real build; compare without it
const ssr = () => render(<SearchSeoBox />).container.innerHTML.replace(/href="([^"]+?)\/"/g, 'href="$1"');

describe('area sibling links inside the SEO box', () => {
  beforeEach(() => {
    mockApp = false;
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    mockSearch = { ...base, areaRelated: related };
  });

  it('server-renders both groups as plain <a href> inside the SEO box, after the existing footer groups', () => {
    const out = ssr();
    for (const h of ['/s/tehran/dermatology/darya/', '/s/tehran/dermatology/vanak/', '/s/tehran/cardiology/saadat-abad/', '/s/tehran/dentistry/saadat-abad/']) {
      expect(out).toContain(`href="${h.replace(/\/$/, '')}"`);
    }
    expect(out).toContain('محله‌های هم‌جوار');
    expect(out).toContain('تخصص‌های دیگر در سعادت‌آباد');
    expect(out.indexOf('قبلی')).toBeLessThan(out.indexOf('محله‌های هم‌جوار'));
  });

  it('keeps the existing footer groups', () => {
    expect(ssr()).toContain('href="/s/a"');
  });

  it('caps each group at 8 and drops non-listing targets', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ slug: `a${i}`, name_fa: `محله${i}`, href: `/s/tehran/dermatology/a${i}/` }));
    mockSearch = { ...base, areaRelated: { nearby: [...many, { slug: 'x', name_fa: 'بد', href: 'https://evil.example/' }], specialties: [] } };
    const out = ssr();
    expect(out).not.toContain('evil.example');
    expect(out.match(/href="\/s\/tehran\/dermatology\/a\d+"/g)).toHaveLength(8);
  });

  it('not on filtered/paged variants, not in the app shell, not without area, not without related', () => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/?freeturn=today';
    expect(ssr()).not.toContain('هم‌جوار');
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    mockSearch = { ...base, area: undefined, areaRelated: related };
    expect(ssr()).not.toContain('هم‌جوار');
    mockSearch = { ...base, areaRelated: undefined };
    expect(ssr()).not.toContain('هم‌جوار');
    mockSearch = { ...base, areaRelated: related };
    mockApp = true;
    expect(ssr()).toBe('');
  });

  it('the visible chip blocks are gone from the bottom-of-page component', () => {
    const { container } = render(<AreaLinks />);
    expect(container.innerHTML).not.toContain('area-nearby');
    expect(container.innerHTML).not.toContain('area-other-specialties');
    expect(container.innerHTML).not.toContain('/s/tehran/cardiology/saadat-abad/');
    expect(container.innerHTML).not.toContain('min-h-[44px]');
  });
});
