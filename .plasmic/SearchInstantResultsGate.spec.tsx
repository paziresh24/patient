import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@plasmicapp/host';
import { PlasmicSearch } from './plasmic/paziresh_24_search/PlasmicSearch';

// بلوکِ «نتایج» (کارتِ پزشک‌ها زیرِ پیشنهادها) با فلگِ `is_instant_search_enabled` کنترل می‌شود و آن فلگ
// برای همه خاموش است. شرطِ قبلی fail-open بود: تا وقتی فلگ‌های GrowthBook نرسیده بودند (پاسخِ ۲MB، اینترنتِ
// کند، درخواستِ شکست‌خورده) بلوک نشان داده می‌شد. این تست همان را در محلِ رندر قفل می‌کند.

let mockScreen: string[] = [];

jest.mock('./plasmic/paziresh_24_search/plasmic', () => ({
  _useGlobalVariants: () => ({ screen: mockScreen }),
}));
jest.mock('./plasmic/paziresh_24_search/PlasmicStyleTokensProvider', () => ({
  _useStyleTokens: () => [],
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ push: jest.fn(), query: {}, asPath: '/', pathname: '/', isReady: true }),
}));
jest.mock('./SearchInput', () => ({ __esModule: true, default: () => <div data-testid="search-input" /> }));
jest.mock('./SearchResultQs', () => ({ __esModule: true, default: () => <div data-testid="qs" /> }));
jest.mock('./SearchResultSimple', () => ({
  __esModule: true,
  default: () => <div data-testid="instant-results" />,
}));
jest.mock('./Dialog', () => ({ __esModule: true, default: () => null }));
jest.mock('./Button', () => ({ __esModule: true, default: () => null }));
jest.mock('./LocationView', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/fragment/components/api-request', () => ({ ApiRequest: () => null }));
jest.mock('@/common/fragment/components/portal', () => ({
  Portal: ({ children }: React.PropsWithChildren) => <div data-testid="portal">{children}</div>,
}));

const TERMS = 'بنیامین';

const mount = (growthbook: unknown) =>
  render(
    <DataProvider name="Growthbook" data={growthbook}>
      <PlasmicSearch isFocus defaultValue={TERMS} selectedCity={{ en_slug: 'ir', name: 'همه شهر ها' }} />
    </DataProvider>,
  );

// `terms` با SideEffectِ خودِ کامپوننت از `defaultValue` پر می‌شود؛ صبر می‌کنیم تا باکس باز و پر باشد.
const waitUntilBoxIsOpen = () => waitFor(() => expect(screen.getAllByTestId('qs').length).toBeGreaterThan(0));

describe.each([
  ['desktop', [] as string[]],
  ['mobile', ['mobileOnly']],
])('instant results block inside the search box — %s', (_name, screenVariant) => {
  beforeEach(() => {
    mockScreen = screenVariant;
  });

  it('stays hidden while the flags have not loaded', async () => {
    mount({ isReady: false, features: undefined });
    await waitUntilBoxIsOpen();
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(screen.queryByTestId('instant-results')).toBeNull();
  });

  it('stays hidden when the flags loaded but this flag is not among them', async () => {
    mount({ isReady: true, features: {} });
    await waitUntilBoxIsOpen();
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(screen.queryByTestId('instant-results')).toBeNull();
  });

  it('stays hidden when the flags loaded and the flag is off', async () => {
    mount({ isReady: true, features: { is_instant_search_enabled: false } });
    await waitUntilBoxIsOpen();
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(screen.queryByTestId('instant-results')).toBeNull();
  });

  it('shows when the flags loaded and the flag is on', async () => {
    mount({ isReady: true, features: { is_instant_search_enabled: true } });
    await waitFor(() => expect(screen.getAllByTestId('instant-results').length).toBeGreaterThan(0));
  });
});
