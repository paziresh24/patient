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

describe('ConsultBanner on the server (DR-08 §۱۸ — it is an LCP candidate)', () => {
  it('is in the server-rendered HTML with the marker the e2e SSR guard looks for', () => {
    const html = renderToString(<ConsultBanner />);
    expect(html).toContain('data-testid="consult-banner"');
    expect(html).toContain('گفتگوی فوری با پزشک در ۲ دقیقه');
    // no close button since 2026-11-09 (owner): the bar cannot be hidden
    expect(html).not.toContain('aria-label="بستن"');
  });
});

describe('ConsultBanner on the server during the consult-bar A/B (owner 2026-11-11)', () => {
  afterEach(() => {
    mockEnv = {};
  });

  it('env off: only today’s bar, no old bar, no pre-paint script', () => {
    const html = renderToString(<ConsultBanner />);
    expect(html).not.toContain('consult-banner-full');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('data-consult-bar-variant');
  });

  it('env on: both bars in the shared HTML (the CDN serves one copy to both arms), the CSS that hides one, and the script that picks it before paint', () => {
    mockEnv = { CONSULT_BAR_FULL_PCT: '50', CONSULT_BAR_AB_START: '2026-11-12T10:00:00+03:30', CONSULT_BAR_AB_END: '2026-11-12T11:00:00+03:30' };
    const html = renderToString(<ConsultBanner />);
    expect(html).toContain('data-testid="consult-banner"');
    expect(html).toContain('data-testid="consult-banner-full"');
    expect(html).toContain('همین الان با پزشک متخصص');
    expect(html).toContain('<script');
    expect(html).toContain('data-consult-bar');
    // the old bar is hidden unless the browser put this page in the full arm: no flash of it for anyone else
    expect(html).toMatch(/html:not\(\[data-consult-bar=full\]\) \[data-consult-bar-variant=full\]\{display:none!important\}/);
    // the script comes before both bars, so the arm is set before they are painted
    expect(html.indexOf('<script')).toBeLessThan(html.indexOf('consult-banner-full'));
  });
});
