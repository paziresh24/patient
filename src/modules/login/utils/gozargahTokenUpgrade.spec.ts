import { resolveGozargahUpgradeUrl, resetGozargahTokenUpgradeStateForTests, upgradeGozargahTokenSilent } from './gozargahTokenUpgrade';

jest.mock('next/config', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const getConfig = jest.requireMock('next/config').default as jest.Mock;

describe('gozargahTokenUpgrade', () => {
  beforeEach(() => {
    resetGozargahTokenUpgradeStateForTests();
    getConfig.mockReset();
  });

  it('uses an absolute apigw URL when publicRuntimeConfig is empty', () => {
    getConfig.mockReturnValue({ publicRuntimeConfig: {} });
    expect(resolveGozargahUpgradeUrl()).toBe('https://apigw.paziresh24.com/gozargah/v1/token/upgrade');
    expect(resolveGozargahUpgradeUrl().startsWith('http')).toBe(true);
    expect(resolveGozargahUpgradeUrl()).not.toContain('undefined');
  });

  it('POSTs to apigw, not a relative /_/undefined/... path', async () => {
    getConfig.mockReturnValue({ publicRuntimeConfig: { API_GATEWAY_BASE_URL: undefined } });
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as unknown as typeof fetch;

    await upgradeGozargahTokenSilent();

    expect(fetchMock).toHaveBeenCalledWith(
      'https://apigw.paziresh24.com/gozargah/v1/token/upgrade',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
  });
});
