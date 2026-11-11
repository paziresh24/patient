/**
 * @jest-environment node
 */
import { renderToString } from 'react-dom/server';
import ConsultBanner from './consultBanner';

let mockEnv: Record<string, string | undefined> = {};
jest.mock('next/config', () => () => ({ publicRuntimeConfig: mockEnv, serverRuntimeConfig: {} }));

let mockLive: any = { selectedCategory: { title: 'قلب و عروق', value: 'cardiovascular' }, isConsult: false, isInPersonView: false };
const heartLive = mockLive;
jest.mock('../../hooks/useSearch', () => ({ useSearch: () => mockLive }));
jest.mock('../../hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute: jest.fn() }) }));
jest.mock('@/common/apis/services/search/search', () => ({ useSearch: () => ({ data: undefined, isLoading: false, isSuccess: false }) }));
jest.mock('@/modules/profile/hooks/useDoctorRateDetails', () => ({ doctorSlugFromSearchHit: () => '', useRaviCardRate: () => undefined }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: jest.fn() }) }));
jest.mock('@/common/components/atom/modal', () => () => null);
jest.mock('../card/card', () => () => null);

const now = Date.now();
const abEnv = {
  CONSULT_BAR_FULL_PCT: '50',
  CONSULT_BAR_AB_START: new Date(now - 3_600_000).toISOString(),
  CONSULT_BAR_AB_END: new Date(now + 3_600_000).toISOString(),
};

describe('ConsultBanner on the server (DR-08 §۱۸ — it is an LCP candidate)', () => {
  afterEach(() => {
    mockEnv = {};
  });

  it('is the full (pre-!647) bar in the server-rendered HTML, with the marker the e2e SSR guard looks for (owner 2026-11-11)', () => {
    const html = renderToString(<ConsultBanner />);
    expect(html.match(/data-testid="consult-banner"/g)).toHaveLength(1);
    expect(html).toContain('همین الان با پزشک متخصص');
    expect(html).toContain('گفت‌وگو با پزشک');
    expect(html).toContain('alt="ویزیت آنلاین"');
    // the slim bar of 2026-10-31 is gone
    expect(html).not.toContain('گفتگوی فوری با پزشک در ۲ دقیقه');
    // no close button since 2026-11-09 (owner): the bar cannot be hidden
    expect(html).not.toContain('aria-label="بستن"');
  });

  it('carries no A/B machinery: no pre-paint script, no CSS switch, no arm attributes', () => {
    const html = renderToString(<ConsultBanner />);
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<style');
    expect(html).not.toContain('data-consult-bar');
    expect(html).not.toContain('consult-banner-full');
  });

  it('ignores the A/B env vars while they are still set in gitops: the same HTML as without them', () => {
    const plain = renderToString(<ConsultBanner />);
    mockEnv = abEnv;
    expect(renderToString(<ConsultBanner />)).toBe(plain);
  });
});

describe('no-category consult-bar A/B on the server (owner 2026-11-11)', () => {
  const nocatEnv = {
    CONSULT_BAR_NOCAT_RICH_PCT: '50',
    CONSULT_BAR_NOCAT_AB_START: new Date(now - 3_600_000).toISOString(),
    CONSULT_BAR_NOCAT_AB_END: new Date(now + 3_600_000).toISOString(),
  };
  const noCategory = {
    selectedCategory: undefined,
    isConsult: false,
    isInPersonView: false,
    search: {
      query_id: 'q1',
      result: [{ _id: 'a', type: 'doctor', title: 'دکتر الف', image: 'https://pic.paziresh24.com/api/image/1', actions: [{ title: 'ویزیت آنلاین' }] }],
    },
  };
  afterEach(() => {
    mockEnv = {};
    mockLive = heartLive;
  });

  it('env off: the no-category HTML is today’s one-line bar, nothing else', () => {
    mockLive = noCategory;
    const html = renderToString(<ConsultBanner />);
    expect(html.match(/data-testid="consult-banner"/g)).toHaveLength(1);
    expect(html).not.toContain('consult-banner-rich');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<style');
    expect(html).not.toContain('data-consult-bar-nocat');
  });

  it('env on: both bars, the CSS switch and the pre-paint script before them, the same HTML for every visitor', () => {
    mockEnv = nocatEnv;
    mockLive = noCategory;
    const html = renderToString(<ConsultBanner />);
    expect(html.indexOf('<style')).toBeLessThan(html.indexOf('consult-banner-rich'));
    expect(html.indexOf('<script')).toBeLessThan(html.indexOf('consult-banner-rich'));
    expect(html).toContain('data-consult-bar-nocat-variant="rich"');
    expect(html).toContain('data-consult-bar-nocat-variant="plain"');
    expect(html.match(/data-testid="consult-banner"/g)).toHaveLength(1);
    expect(html).toContain('src="https://pic.paziresh24.com/api/image/1"');
  });

  it('env on: specialty pages are the same HTML as without it', () => {
    const plain = renderToString(<ConsultBanner />);
    mockEnv = nocatEnv;
    expect(renderToString(<ConsultBanner />)).toBe(plain);
  });
});
