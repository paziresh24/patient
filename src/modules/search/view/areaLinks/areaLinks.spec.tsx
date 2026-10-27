import { render, screen } from '@testing-library/react';
import AreaLinks, { AreaTopRow } from './index';
import { areaPageResponse, parentPageResponse } from '../../__fixtures__/areaPages';

let mockAsPath = '/s/tehran/dermatology/';
let mockSearch: any;
let mockApp = false;
jest.mock('next/router', () => ({ useRouter: () => ({ asPath: mockAsPath }) }));
jest.mock('../../hooks/useSearch', () => ({ useSearch: () => mockSearch }));
jest.mock('@/common/hooks/useIsNewAppShell', () => ({ __esModule: true, default: () => mockApp }));

const html = (ui: React.ReactElement) => render(ui).container.innerHTML;
const asSearch = (r: any) => ({ seoInfo: r.seo_info, area: r.area, areaLinks: r.area ? undefined : r.area_links });

describe('AreaLinks (DR-43)', () => {
  beforeEach(() => {
    mockApp = false;
  });

  it('parent listing: heading and crawlable <a href> links, counts in Persian digits', () => {
    mockAsPath = '/s/tehran/dermatology/';
    mockSearch = asSearch(parentPageResponse);
    const out = html(<AreaTopRow />);
    expect(out).toContain('data-testid="area-links"');
    expect(out).toContain('href="/s/tehran/dermatology/vanak/"');
    expect(out).toContain('href="/s/tehran/dermatology/saadat-abad/"');
    expect(out).toContain('۱۲');
    expect(out).not.toContain('OpenStreetMap');
  });

  it('paginated / filtered variants of the parent do not repeat the block', () => {
    mockAsPath = '/s/tehran/dermatology/?page=2';
    mockSearch = asSearch(parentPageResponse);
    expect(html(<AreaTopRow />)).toBe('');
  });

  it('area page: a removable chip names the neighbourhood and its × goes to the whole specialty', () => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    mockSearch = asSearch(areaPageResponse);
    render(<AreaTopRow />);
    const chip = screen.getByTestId('area-chip').querySelector('a')!;
    expect(chip.getAttribute('href')).toBe('/s/tehran/dermatology/');
    expect(chip.textContent).toContain('سعادت‌آباد');
    expect(chip.textContent).toContain('×');
    expect(chip.getAttribute('aria-label')).toContain('حذف محلهٔ سعادت‌آباد');
    expect(chip.className).toContain('min-h-[44px]');
  });

  it('the chip × keeps the visitor\'s filters and drops only the area (and page, and tracking)', () => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/?freeturn=today&sortBy=x&utm_source=g&page=2';
    mockSearch = asSearch(areaPageResponse);
    render(<AreaTopRow />);
    expect(screen.getByTestId('area-chip').querySelector('a')!.getAttribute('href')).toBe('/s/tehran/dermatology/?freeturn=today&sortBy=x');
  });

  it('the parent row stays for tracking parameters and hides for real filters', () => {
    mockSearch = asSearch(parentPageResponse);
    mockAsPath = '/s/tehran/dermatology/?utm_source=g&version_code=402&fbclid=x';
    expect(html(<AreaTopRow />)).toContain('data-testid="area-links"');
    mockAsPath = '/s/tehran/dermatology/?utm_source=g&freeturn=today';
    expect(html(<AreaTopRow />)).toBe('');
    mockAsPath = '/s/tehran/dermatology/?text=a';
    expect(html(<AreaTopRow />)).toBe('');
  });

  it('parent chips are ≥44px tall and the row scrolls sideways', () => {
    mockAsPath = '/s/tehran/dermatology/';
    mockSearch = asSearch(parentPageResponse);
    render(<AreaTopRow />);
    const links = screen.getByTestId('area-links').querySelectorAll('a');
    expect(links.length).toBe(2);
    links.forEach(a => expect(a.className).toContain('min-h-[44px]'));
    expect(screen.getByTestId('area-links').querySelector('ul')!.className).toContain('overflow-x-auto');
  });

  it('the top row is empty on an unrelated page', () => {
    mockAsPath = '/s/tehran/dermatology/';
    mockSearch = { seoInfo: parentPageResponse.seo_info, area: undefined, areaLinks: undefined };
    expect(html(<AreaTopRow />)).toBe('');
  });

  it('area page: link up to the whole city + the OSM credit', () => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    mockSearch = asSearch(areaPageResponse);
    render(<AreaLinks />);
    const up = screen.getByText('همهٔ پزشکان پوست و مو تهران');
    expect(up.getAttribute('href')).toBe('/s/tehran/dermatology/');
    expect(screen.getByText(/OpenStreetMap contributors/)).toBeTruthy();
  });

  it('area page: the city is not said twice when the CMS crumb already ends with it', () => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    const crumbs = areaPageResponse.seo_info.jsonld.map((c, i) => (i === 2 ? { ...c, name: 'پوست و مو در تهران' } : c));
    mockSearch = { ...asSearch(areaPageResponse), seoInfo: { ...areaPageResponse.seo_info, jsonld: crumbs } };
    render(<AreaLinks />);
    expect(screen.getByText('همهٔ پزشکان پوست و مو در تهران')).toBeTruthy();
  });

  it('inert without area / area_links, and with an empty or invalid list', () => {
    mockAsPath = '/s/tehran/dermatology/';
    mockSearch = { seoInfo: parentPageResponse.seo_info, area: undefined, areaLinks: undefined };
    expect(html(<AreaLinks />)).toBe('');
    expect(html(<AreaTopRow />)).toBe('');
    mockSearch = { ...mockSearch, areaLinks: [] };
    expect(html(<AreaTopRow />)).toBe('');
    mockSearch = { ...mockSearch, areaLinks: [{ slug: 'BAD SLUG', name_fa: 'x', count: 3 }] };
    expect(html(<AreaTopRow />)).toBe('');
  });

  it('the top row renders nothing inside the installed app shell', () => {
    mockApp = true;
    mockAsPath = '/s/tehran/dermatology/';
    mockSearch = asSearch(parentPageResponse);
    expect(html(<AreaTopRow />)).toBe('');
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    mockSearch = asSearch(areaPageResponse);
    expect(html(<AreaTopRow />)).toBe('');
  });

  it('parent row keeps a screen-reader/crawler heading with the specialty and city', () => {
    mockAsPath = '/s/tehran/dermatology/';
    mockSearch = asSearch(parentPageResponse);
    render(<AreaTopRow />);
    const h = screen.getByText('پوست و مو در محله‌های تهران');
    expect(h.tagName).toBe('H2');
    expect(h.className).toContain('sr-only');
  });

  it('the SEO footer renders nothing inside the installed app shell', () => {
    mockApp = true;
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    mockSearch = asSearch(areaPageResponse);
    expect(html(<AreaLinks />)).toBe('');
  });
});
