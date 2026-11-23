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

  it('no leftovers of the finished A/Bs (!647/!803)', () => {
    const html = renderToString(<ConsultBanner />);
    expect(html).not.toContain('data-consult-bar');
    expect(html).not.toContain('consult-banner-full');
  });
  it('the v2 A/B (owner 2026-11-23, «نباید شیفت بخوره»): today’s bar is the visible default, the new one is in the HTML hidden, and an inline script picks before the first paint', () => {
    const html = renderToString(<ConsultBanner />);
    expect(html.indexOf('class="consult-v1-slot"')).toBeLessThan(html.indexOf('class="consult-v2-slot"'));
    expect(html).toContain('.consult-v2-slot{display:none}');
    expect(html).toContain('data-testid="consult-banner-v2"');
    expect(html).toMatch(/<script>\(function\(\)\{try\{var q=new URLSearchParams/);
  });

  it('ignores the A/B env vars while they are still set in gitops: the same HTML as without them', () => {
    const plain = renderToString(<ConsultBanner />);
    mockEnv = abEnv;
    expect(renderToString(<ConsultBanner />)).toBe(plain);
  });
});

describe('no-category bar on the server: the photos + button bar for everyone (owner 2026-11-12)', () => {
  // the env of the finished A/B (!818), possibly still set in gitops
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
      result: [
        {
          _id: 'a',
          type: 'doctor',
          title: 'دکتر الف',
          image: 'https://pic.paziresh24.com/api/image/1',
          actions: [{ title: 'ویزیت آنلاین' }],
        },
      ],
    },
  };
  afterEach(() => {
    mockEnv = {};
    mockLive = heartLive;
  });

  it('one bar with the online doctor photo and the button, and no A/B machinery', () => {
    mockLive = noCategory;
    const html = renderToString(<ConsultBanner />);
    expect(html.match(/data-testid="consult-banner"/g)).toHaveLength(1);
    expect(html).toContain('همین الان با پزشک متخصص');
    expect(html).toContain('گفت‌وگو با پزشک');
    expect(html).toContain('src="https://pic.paziresh24.com/api/image/1"');
    expect(html).not.toContain('consult-banner-rich');
    expect(html).not.toContain('data-consult-bar-nocat');
  });

  it('ignores the leftover CONSULT_BAR_NOCAT_* env: the same HTML as without it', () => {
    mockLive = noCategory;
    const plain = renderToString(<ConsultBanner />);
    mockEnv = nocatEnv;
    expect(renderToString(<ConsultBanner />)).toBe(plain);
  });

  it('specialty pages: the same HTML with and without that env', () => {
    const plain = renderToString(<ConsultBanner />);
    mockEnv = nocatEnv;
    expect(renderToString(<ConsultBanner />)).toBe(plain);
  });
});
