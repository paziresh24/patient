/**
 * Wiring of the search page's error state: the Persian message + Retry button render, the automatic
 * retry hook is switched on from `error.autoRetry`, and no client search request is made.
 */
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SearchPage from '../../pages/s/[[...params]]';

jest.mock('next/config', () => ({ __esModule: true, default: () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }) }));
jest.mock('uuid', () => ({ v4: () => 'id' }));

const mockAutoRetry = jest.fn();
const mockUseSearch = jest.fn();
jest.mock('@/modules/search/hooks/useSearchAutoRetry', () => ({ useSearchAutoRetry: (...a: any[]) => mockAutoRetry(...a) }));
jest.mock('@/modules/search/hooks/useSearch', () => ({
  useSearch: (...a: any[]) => {
    mockUseSearch(...a);
    return { result: [], filters: [], total: 0, isLoading: false, responseData: {}, searchConsultResponseData: {}, selectedFilters: {} };
  },
}));
jest.mock('next/router', () => ({ useRouter: () => ({ asPath: '/s/ir/dr', query: { params: ['ir', 'dr'] }, events: { on() {}, off() {} }, push() {}, replace() {} }) }));

const renderPage = (props: any) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SearchPage {...props} fragmentComponents={{}} />
    </QueryClientProvider>,
  );
const errorProp = (autoRetry: boolean) => ({ statusCode: 503, message: 'خطا در دریافت نتایج. لطفاً دوباره تلاش کنید.', autoRetry });

describe('search page error state wiring', () => {
  beforeEach(() => {
    mockAutoRetry.mockClear();
    mockUseSearch.mockClear();
  });

  it('shows the message and the retry button, switches the auto retry on, and disables the client search', () => {
    renderPage({ error: errorProp(true) });
    expect(screen.getByText('خطا در دریافت نتایج. لطفاً دوباره تلاش کنید.')).toBeTruthy();
    expect(screen.getByText('تلاش مجدد')).toBeTruthy();
    expect(mockAutoRetry).toHaveBeenLastCalledWith(true);
    expect(mockUseSearch).toHaveBeenLastCalledWith({ enabled: false });
  });

  it('auto retry off for a persistent 4xx: hook gets false, message still shown', () => {
    renderPage({ error: errorProp(false) });
    expect(mockAutoRetry).toHaveBeenLastCalledWith(false);
    expect(screen.getByText('تلاش مجدد')).toBeTruthy();
  });
});
