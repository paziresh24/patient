const mockInit = jest.fn(() => ({ addFilter: jest.fn() }));
let mockConfig: Record<string, string> = {};

jest.mock('@elastic/apm-rum', () => ({ init: mockInit }));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: mockConfig }));

const setHost = (host: string) => {
  Object.defineProperty(window, 'location', { value: { hostname: host }, writable: true });
};

const load = () => {
  let mod: typeof import('./init');
  jest.isolateModules(() => {
    mod = require('./init');
  });
  return mod!;
};

describe('initElasticRum', () => {
  beforeEach(() => {
    mockInit.mockClear();
    mockConfig = { ELASTIC_APM_RUM_SERVER_URL: 'https://rum-apm.paziresh24.com', ELASTIC_APM_RUM_SAMPLE_RATE: '0.02' };
    setHost('www.paziresh24.com');
  });

  it('does not init with an empty server url', () => {
    mockConfig.ELASTIC_APM_RUM_SERVER_URL = '';
    expect(load().initElasticRum('/')).toBeUndefined();
    expect(mockInit).not.toHaveBeenCalled();
  });

  it.each(['patient.p24cloud.ir', 'localhost', 'paziresh24.com.evil.io'])('does not init on %s', host => {
    setHost(host);
    expect(load().initElasticRum('/')).toBeUndefined();
    expect(mockInit).not.toHaveBeenCalled();
  });

  it.each(['www.paziresh24.com', 'paziresh24.com'])('inits once on %s with the route pattern', host => {
    setHost(host);
    const mod = load();
    const apm = mod.initElasticRum('/dr/[slug]');
    expect(apm).toBeDefined();
    expect(mod.initElasticRum('/other')).toBe(apm);
    expect(mockInit).toHaveBeenCalledTimes(1);
    expect(mockInit).toHaveBeenCalledWith(
      expect.objectContaining({ pageLoadTransactionName: '/dr/[slug]', transactionSampleRate: 0.02 }),
    );
  });
});
