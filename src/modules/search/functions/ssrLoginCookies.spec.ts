const mockSearch = jest.fn();
jest.mock('@/common/apis/services/search/search', () => ({ search: (...args: unknown[]) => mockSearch(...args) }));

import { GetServerSidePropsContext } from 'next';
import { withCSR } from '@/common/hoc/withCsr';
import {
  SSR_LOGIN_COOKIE_SEARCH_TIMEOUT_MS,
  buildSsrLoginCookieHeaders,
  isSsrLoginCookieForwardingEnabled,
  searchForSsr,
} from './ssrLoginCookies';

const WWW = 'www.paziresh24.com';
const ORIGIN = 'https://www.paziresh24.com';

describe('isSsrLoginCookieForwardingEnabled', () => {
  it('is off unless the env value is exactly "true"', () => {
    for (const value of [undefined, null, '', 'false', '0', '1', 'TRUE', 'on', ' true', true]) {
      expect(isSsrLoginCookieForwardingEnabled(value)).toBe(false);
    }
    expect(isSsrLoginCookieForwardingEnabled('true')).toBe(true);
  });
});

describe('buildSsrLoginCookieHeaders', () => {
  const on = (cookieHeader: unknown, ...host: unknown[]) =>
    buildSsrLoginCookieHeaders({ enabled: true, host: host.length ? host[0] : WWW, cookieHeader });

  it('flag off: nothing is forwarded, even on www with every login cookie', () => {
    expect(
      buildSsrLoginCookieHeaders({ enabled: false, host: WWW, cookieHeader: 'token=a; gozargah_token=b; gozargah-token=c' }),
    ).toBeNull();
  });

  it.each([
    ['apex', 'paziresh24.com'],
    ['second site', 'yazd-front.paziresh24.com'],
    ['platform host', 'patient.p24cloud.ir'],
    ['old main host', 'p24-patient.darkube.app'],
    ['partner host', 'doctor.example-hospital.ir'],
    ['host with port', 'www.paziresh24.com:443'],
    ['upper-case', 'WWW.PAZIRESH24.COM'],
    ['trailing dot', 'www.paziresh24.com.'],
    ['suffix look-alike', 'www.paziresh24.com.evil.example'],
    ['prefix look-alike', 'evil-www.paziresh24.com'],
    ['padded', ' www.paziresh24.com'],
    ['empty', ''],
    ['missing', undefined],
    ['not a string', ['www.paziresh24.com']],
  ])('flag on, %s host: nothing is forwarded', (_name, host) => {
    expect(on('token=a', host)).toBeNull();
  });

  it.each([
    ['a partner', 'doctor.example-hospital.ir'],
    ['the apex', 'paziresh24.com'],
    ['a list', 'www.paziresh24.com, doctor.example-hospital.ir'],
    ['upper-case', 'WWW.PAZIRESH24.COM'],
    ['not a string', ['www.paziresh24.com']],
  ])('flag on, www, but the brand header names %s: nothing is forwarded', (_name, brandHost) => {
    expect(buildSsrLoginCookieHeaders({ enabled: true, host: WWW, brandHost, cookieHeader: 'token=a' })).toBeNull();
  });

  it('a brand header naming www cannot open the gate for another host', () => {
    expect(
      buildSsrLoginCookieHeaders({ enabled: true, host: 'yazd-front.paziresh24.com', brandHost: WWW, cookieHeader: 'token=a' }),
    ).toBeNull();
  });

  it.each([undefined, '', WWW])('flag on, www, brand header %p: forwards', brandHost => {
    expect(buildSsrLoginCookieHeaders({ enabled: true, host: WWW, brandHost, cookieHeader: 'token=a' })).toEqual({
      Cookie: 'token=a',
      Origin: ORIGIN,
    });
  });

  it.each([
    ['no cookie header', undefined],
    ['empty cookie header', ''],
    ['only unrelated cookies', 'terminal_id=t1; _ga=GA1.2.3; certificate=abc'],
    ['login cookies with empty values', 'token=; gozargah_token=; gozargah-token='],
    ['names that only look like login cookies', 'xtoken=a; token2=b; Token=c; TOKEN=d; gozargah_token_old=e; my-gozargah-token=f'],
  ])('flag on, www, %s: nothing is forwarded', (_name, cookieHeader) => {
    expect(on(cookieHeader)).toBeNull();
  });

  it.each(['token', 'gozargah_token', 'gozargah-token'])('forwards %s alone, with its own name and raw value', name => {
    expect(on(`${name}=abc.DEF-123`)).toEqual({ Cookie: `${name}=abc.DEF-123`, Origin: ORIGIN });
  });

  it('forwards all three, and only those three, among unrelated cookies', () => {
    expect(on('_ga=GA1; gozargah-token=c3; terminal_id=t1; token=a1; certificate=zzz; gozargah_token=b2; p24_session=s')).toEqual({
      Cookie: 'token=a1; gozargah_token=b2; gozargah-token=c3',
      Origin: ORIGIN,
    });
  });

  it('adds exactly Cookie and Origin — never Authorization', () => {
    expect(Object.keys(on('token=a1') as object).sort()).toEqual(['Cookie', 'Origin']);
  });

  it('keeps a value containing "=" whole and does not decode it', () => {
    expect(on('token=eyJhbGciOi.payload==; other=1')).toEqual({ Cookie: 'token=eyJhbGciOi.payload==', Origin: ORIGIN });
    expect(on('token=a%20b%3D')).toEqual({ Cookie: 'token=a%20b%3D', Origin: ORIGIN });
  });

  it('survives a malformed cookie header', () => {
    expect(on(';;; =novalue; token ; ; garbage;token=good;=;gozargah_token')).toEqual({ Cookie: 'token=good', Origin: ORIGIN });
    expect(on('   ;  ;')).toBeNull();
    expect(on('token')).toBeNull();
    expect(on(42)).toBeNull();
    expect(on({ token: 'a' })).toBeNull();
  });

  it('tolerates spacing around pairs and a header split into several lines', () => {
    expect(on('  token = a1 ;gozargah_token=b2')).toEqual({ Cookie: 'token=a1; gozargah_token=b2', Origin: ORIGIN });
    expect(on(['_ga=1; token=a1', 'gozargah-token=c3'])).toEqual({ Cookie: 'token=a1; gozargah-token=c3', Origin: ORIGIN });
  });

  it('drops a login cookie whose value could not travel safely in a header', () => {
    expect(on('token=a b; gozargah_token=ok')).toEqual({ Cookie: 'gozargah_token=ok', Origin: ORIGIN });
    expect(on('token=a\r\nX-Injected: 1')).toBeNull();
    expect(on('token=a,b')).toBeNull();
    expect(on('token=توکن')).toBeNull();
  });

  it('duplicate name with the same value is sent once', () => {
    expect(on('token=a1; token=a1')).toEqual({ Cookie: 'token=a1', Origin: ORIGIN });
  });

  it('duplicate name with different values: that identity is ambiguous, so nothing at all is forwarded', () => {
    expect(on('token=a1; token=b2')).toBeNull();
    expect(on('token=a1; gozargah_token=b2; gozargah_token=other')).toBeNull();
  });
});

describe('searchForSsr', () => {
  const params = { route: 'tehran/dentist', query: { text: 'x', page: '2' } };
  const personalHeaders = { Cookie: 'token=a1', Origin: ORIGIN };
  let consoleSpy: jest.SpyInstance[];

  beforeEach(() => {
    mockSearch.mockReset();
    consoleSpy = (['log', 'info', 'warn', 'error', 'dir'] as const).map(method =>
      jest.spyOn(console, method).mockImplementation(() => undefined),
    );
  });
  afterEach(() => consoleSpy.forEach(spy => spy.mockRestore()));

  it('without personal headers it makes exactly the call the page made before: same object, no headers, no timeout', async () => {
    mockSearch.mockResolvedValueOnce({ search: { result: ['anon'] } });
    const data = await searchForSsr(params, null);
    expect(data).toEqual({ search: { result: ['anon'] } });
    expect(mockSearch).toHaveBeenCalledTimes(1);
    expect(mockSearch.mock.calls[0]).toHaveLength(1);
    expect(mockSearch.mock.calls[0][0]).toBe(params);
    expect(Object.keys(mockSearch.mock.calls[0][0])).toEqual(['route', 'query']);
  });

  it('with personal headers it makes one call carrying them and the short timeout', async () => {
    mockSearch.mockResolvedValueOnce({ personalization: { applied: true } });
    const data = await searchForSsr(params, personalHeaders);
    expect(data).toEqual({ personalization: { applied: true } });
    expect(mockSearch).toHaveBeenCalledTimes(1);
    expect(mockSearch.mock.calls[0][0]).toStrictEqual({ ...params, headers: personalHeaders, timeout: SSR_LOGIN_COOKIE_SEARCH_TIMEOUT_MS });
    expect(SSR_LOGIN_COOKIE_SEARCH_TIMEOUT_MS).toBe(3000);
  });

  it.each([
    ['times out', Object.assign(new Error('timeout of 3000ms exceeded'), { code: 'ETIMEDOUT', isAxiosError: true })],
    ['answers 500', Object.assign(new Error('Request failed'), { isAxiosError: true, response: { status: 500 } })],
    ['answers 401', Object.assign(new Error('Request failed'), { isAxiosError: true, response: { status: 401 } })],
    ['answers 404', Object.assign(new Error('Request failed'), { isAxiosError: true, response: { status: 404 } })],
    ['rejects with a non-error', 'boom'],
  ])('personal call %s: falls back to exactly the anonymous call and returns its answer', async (_name, failure) => {
    mockSearch.mockRejectedValueOnce(failure).mockResolvedValueOnce({ search: { result: ['anon'] } });
    const data = await searchForSsr(params, personalHeaders);
    expect(data).toEqual({ search: { result: ['anon'] } });
    expect(mockSearch).toHaveBeenCalledTimes(2);
    expect(mockSearch.mock.calls[1]).toHaveLength(1);
    expect(mockSearch.mock.calls[1][0]).toBe(params);
  });

  it('when the anonymous fallback fails too, the page gets the anonymous error (the one an anonymous visitor would get)', async () => {
    const personalError = Object.assign(new Error('personal'), { config: { headers: personalHeaders } });
    const anonymousError = new Error('anonymous');
    mockSearch.mockRejectedValueOnce(personalError).mockRejectedValueOnce(anonymousError);
    await expect(searchForSsr(params, personalHeaders)).rejects.toBe(anonymousError);
    expect(mockSearch).toHaveBeenCalledTimes(2);
  });

  it('never writes the cookie value to the console', async () => {
    const secret = 'S3CRET-token-value';
    const headers = { Cookie: `token=${secret}`, Origin: ORIGIN };
    mockSearch.mockRejectedValueOnce(Object.assign(new Error('personal'), { config: { headers } })).mockResolvedValueOnce({ ok: true });
    await searchForSsr(params, headers);
    const printed = JSON.stringify(consoleSpy.map(spy => spy.mock.calls));
    expect(printed).not.toContain(secret);
  });

  it('says that it fell back — with the error code and status only, so a failing personal call can be seen', async () => {
    const secret = 'S3CRET-token-value';
    const headers = { Cookie: `token=${secret}`, Origin: ORIGIN };
    const error = Object.assign(new Error(`timeout near ${secret}`), { code: 'ECONNABORTED', response: { status: 504 }, config: { headers } });
    mockSearch.mockRejectedValueOnce(error).mockResolvedValueOnce({ ok: true });
    await searchForSsr(params, headers);
    const printed = JSON.stringify(consoleSpy.map(spy => spy.mock.calls));
    expect(printed).toContain('anonymous fallback');
    expect(printed).toContain('ECONNABORTED');
    expect(printed).toContain('504');
    expect(printed).not.toContain(secret);
  });
});

describe('client navigation (/_next/data) never reaches the forwarding code', () => {
  it('withCSR answers constant props without running the page loader, even for a logged-in www request', async () => {
    mockSearch.mockReset();
    const loader = jest.fn();
    const setHeader = jest.fn();
    const ctx = {
      req: {
        url: '/_next/data/build-id/s/tehran/dentist.json?text=x',
        headers: { host: WWW, cookie: 'token=a1; gozargah_token=b2' },
      },
      res: { setHeader },
    } as unknown as GetServerSidePropsContext;

    expect(await withCSR(loader)(ctx)).toEqual({ props: {} });
    expect(loader).not.toHaveBeenCalled();
    expect(mockSearch).not.toHaveBeenCalled();
  });
});
