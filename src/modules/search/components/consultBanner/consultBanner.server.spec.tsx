/**
 * @jest-environment node
 */
import { renderToString } from 'react-dom/server';
import ConsultBanner from './consultBanner';

let mockEnv: Record<string, string | undefined> = {};
jest.mock('next/config', () => () => ({ publicRuntimeConfig: mockEnv, serverRuntimeConfig: {} }));

jest.mock('../../hooks/useSearch', () => ({
  useSearch: () => ({ selectedCategory: { title: 'قلب و عروق', value: 'cardiovascular' }, isConsult: false, isInPersonView: false }),
}));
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
