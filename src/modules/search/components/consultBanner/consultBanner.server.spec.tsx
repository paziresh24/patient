/**
 * @jest-environment node
 */
import { renderToString } from 'react-dom/server';
import ConsultBanner from './consultBanner';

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
    // the close state comes from a cookie that only exists in the browser: the server always renders the bar
    expect(html).toContain('aria-label="بستن"');
  });
});
