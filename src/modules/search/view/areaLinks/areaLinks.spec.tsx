import { render, screen } from '@testing-library/react';
import AreaLinks from './index';
import { areaPageResponse, parentPageResponse } from '../../__fixtures__/areaPages';

let mockAsPath = '/s/tehran/dermatology/';
let mockSearch: any;
let mockApp = false;
jest.mock('next/router', () => ({ useRouter: () => ({ asPath: mockAsPath }) }));
jest.mock('../../hooks/useSearch', () => ({ useSearch: () => mockSearch }));
jest.mock('@/common/hooks/useIsNewAppShell', () => ({ __esModule: true, default: () => mockApp }));

const html = (ui: React.ReactElement) => render(ui).container.innerHTML;
const asSearch = (r: any) => ({ seoInfo: r.seo_info, area: r.area, filters: r.filters, areaRelated: r.area_related });

describe('AreaLinks — bottom of the page, nothing above the results (DR-43)', () => {
  beforeEach(() => {
    mockApp = false;
  });

  it('parent listing: heading and crawlable <a href> links ≥44px, counts in Persian digits', () => {
    mockAsPath = '/s/tehran/dermatology/';
    mockSearch = asSearch(parentPageResponse);
    const out = html(<AreaLinks />);
    expect(out).toContain('data-testid="area-links"');
    expect(out).toContain('پوست و مو در محله‌های تهران');
    expect(out).toContain('href="/s/tehran/dermatology/vanak/"');
    expect(out).toContain('href="/s/tehran/dermatology/saadat-abad/"');
    expect(out).toContain('۱۲');
    expect(out).toContain('min-h-[44px]');
    expect(out).not.toContain('OpenStreetMap');
  });

  it('the links carry no tracking parameters even when the API echoes them in the filter hrefs', () => {
    mockAsPath = '/s/tehran/dermatology/?utm_source=g';
    const items = parentPageResponse.filters[0].items.map(i => ({ ...i, href: `${i.href}?utm_source=g` }));
    mockSearch = { ...asSearch(parentPageResponse), filters: [{ ...parentPageResponse.filters[0], items }] };
    const out = html(<AreaLinks />);
    expect(out).toContain('href="/s/tehran/dermatology/vanak/"');
    expect(out).not.toContain('utm_source');
  });

  it('shown for tracking parameters, hidden for real filters / page variants', () => {
    mockSearch = asSearch(parentPageResponse);
    mockAsPath = '/s/tehran/dermatology/?utm_source=g&version_code=402&fbclid=x';
    expect(html(<AreaLinks />)).toContain('data-testid="area-links"');
    for (const q of ['?utm_source=g&freeturn=today', '?text=a', '?page=2']) {
      mockAsPath = '/s/tehran/dermatology/' + q;
      expect(html(<AreaLinks />)).toBe('');
    }
  });

  it('area page: link up + the OSM credit, and NO neighbourhood chip or button of its own in the page body', () => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    mockSearch = asSearch(areaPageResponse);
    const { container } = render(<AreaLinks />);
    expect(screen.getByText('همهٔ پزشکان پوست و مو تهران').getAttribute('href')).toBe('/s/tehran/dermatology/');
    expect(screen.getByText(/OpenStreetMap contributors/)).toBeTruthy();
    expect(container.querySelector('[data-testid=area-chip]')).toBeNull();
  });

  it('area page: the city is not said twice when the CMS crumb already ends with it', () => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    const crumbs = areaPageResponse.seo_info.jsonld.map((c, i) => (i === 2 ? { ...c, name: 'پوست و مو در تهران' } : c));
    mockSearch = { ...asSearch(areaPageResponse), seoInfo: { ...areaPageResponse.seo_info, jsonld: crumbs } };
    render(<AreaLinks />);
    expect(screen.getByText('همهٔ پزشکان پوست و مو در تهران')).toBeTruthy();
  });

  it('inert without area / area filter group, and with an empty or invalid list', () => {
    mockAsPath = '/s/tehran/dermatology/';
    mockSearch = { seoInfo: parentPageResponse.seo_info, area: undefined, filters: undefined };
    expect(html(<AreaLinks />)).toBe('');
    mockSearch = { ...mockSearch, filters: [{ name: 'area', items: [] }] };
    expect(html(<AreaLinks />)).toBe('');
    mockSearch = { ...mockSearch, filters: [{ name: 'area', items: [{ value: 'BAD SLUG', title: 'x', count: 3, href: '/s/a/b/c/' }] }] };
    expect(html(<AreaLinks />)).toBe('');
  });

  it('renders nothing inside the installed app shell', () => {
    mockApp = true;
    mockAsPath = '/s/tehran/dermatology/';
    mockSearch = asSearch(parentPageResponse);
    expect(html(<AreaLinks />)).toBe('');
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    mockSearch = asSearch(areaPageResponse);
    expect(html(<AreaLinks />)).toBe('');
  });

  describe('area page: sibling links (DR-43 internal linking)', () => {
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
    const withRelated = (r: any) => ({ ...asSearch(areaPageResponse), areaRelated: r });
    beforeEach(() => {
      mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    });

    it('prints both blocks as plain crawlable anchors with the neighbourhood name in the heading', () => {
      mockSearch = withRelated(related);
      const out = html(<AreaLinks />);
      expect(out).toContain('محله‌های هم‌جوار');
      expect(out).toContain('href="/s/tehran/dermatology/darya/"');
      expect(out).toContain('>دریا<');
      expect(out).toContain('تخصص‌های دیگر در سعادت‌آباد');
      expect(out).toContain('href="/s/tehran/cardiology/saadat-abad/"');
      expect(out).toContain('>دندانپزشکی<');
    });

    it('no counts, no ranking words, no tracking attributes', () => {
      mockSearch = withRelated(related);
      const out = html(<AreaLinks />);
      expect(out).not.toMatch(/data-(track|event)|onclick/i);
      expect(out).not.toMatch(/بهترین|رتبه|امتیاز/);
    });

    it('omits a block that has no links, and everything when absent', () => {
      mockSearch = withRelated({ nearby: [], specialties: related.specialties });
      let out = html(<AreaLinks />);
      expect(out).not.toContain('محله‌های هم‌جوار');
      expect(out).toContain('تخصص‌های دیگر');
      mockSearch = withRelated(undefined);
      out = html(<AreaLinks />);
      expect(out).not.toContain('هم‌جوار');
      expect(out).not.toContain('تخصص‌های دیگر');
    });

    it('drops links that are not listing pages (off-site, odd paths, bad slugs) and caps each block at 8', () => {
      const many = Array.from({ length: 12 }, (_, i) => ({ slug: `a${i}`, name_fa: `محله${i}`, href: `/s/tehran/dermatology/a${i}/` }));
      mockSearch = withRelated({
        nearby: [...many, { slug: 'x', name_fa: 'بد', href: 'https://evil.example/' }, { slug: 'y', name_fa: 'بد۲', href: '/dr/someone/' }],
        specialties: [],
      });
      const out = html(<AreaLinks />);
      expect(out).not.toContain('evil.example');
      expect(out).not.toContain('/dr/someone/');
      expect(out.match(/href="\/s\/tehran\/dermatology\/a\d+\/"/g)).toHaveLength(8);
    });

    it('not shown on filtered / paged variants (they are noindex) nor in the app shell', () => {
      mockSearch = withRelated(related);
      mockAsPath = '/s/tehran/dermatology/saadat-abad/?freeturn=today';
      expect(html(<AreaLinks />)).not.toContain('هم‌جوار');
      mockAsPath = '/s/tehran/dermatology/saadat-abad/';
      mockApp = true;
      expect(html(<AreaLinks />)).toBe('');
    });
  });
});
