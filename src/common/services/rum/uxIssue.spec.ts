import axios from 'axios';
import {
  BOOKING_APIS,
  clearUxIssueContext,
  createUxIssueDetector,
  pickRequestFields,
  resolveApi,
  setUxIssueContext,
  startUxIssueRum,
  type UxIssuePayload,
} from './uxIssue';

const setup = (overrides: Partial<Parameters<typeof createUxIssueDetector>[0]> = {}) => {
  let clock = 1000;
  const sent: UxIssuePayload[] = [];
  const detector = createUxIssueDetector({
    now: () => clock,
    send: payload => sent.push(payload),
    getConfig: () => ({}),
    getEndpointMaps: () => ({}),
    random: () => 0.99,
    getDevice: () => ({ connection: '4g', online: true, user_agent: 'jest', build_id: 'B1', user_id: 77 }),
    ...overrides,
  });
  return {
    detector,
    sent,
    advance: (ms: number) => {
      clock += ms;
    },
  };
};

const bookConfig = () => {
  const data = new FormData();
  data.append('request_code', '6abd2f73882a18.18472134');
  data.append('user_center_id', 'uc-1');
  data.append('center_id', '5532');
  data.append('cell', '09120000000');
  data.append('first_name', 'نام');
  data.append('national_code', '0012345678');
  return {
    baseURL: 'https://www.paziresh24.com',
    url: '/api/book',
    headers: { center_id: '5532', server_id: '1', Authorization: 'Bearer secret-token' },
    data,
  };
};

beforeEach(() => clearUxIssueContext());

describe('UX issue detector — which call is it', () => {
  it('names a call by its default path', () => {
    expect(resolveApi('https://www.paziresh24.com/api/book', {})?.name).toBe('book');
    expect(resolveApi('/api/getFreeTurn?x=1', {})?.name).toBe('getFreeTurn');
    expect(resolveApi('/user/v1/book/c1/b1', {})?.name).toBe('user_book');
  });

  it('names a call by the GrowthBook-remapped address', () => {
    const maps = { create_new_booking: 'https://apigw.paziresh24.com/booking/v2/book' };
    expect(resolveApi('https://apigw.paziresh24.com/booking/v2/book', maps)?.name).toBe('book');
  });

  it('ignores calls outside the booking flow', () => {
    expect(resolveApi('https://www.paziresh24.com/api/bookmarks', {})).toBeUndefined();
    expect(resolveApi('/seapi/v1/search', {})).toBeUndefined();
    expect(resolveApi(undefined, {})).toBeUndefined();
  });

  it('has a limit for every tracked call', () => {
    expect(BOOKING_APIS.every(api => api.limitMs > 0)).toBe(true);
  });
});

describe('UX issue detector — request fields', () => {
  it('keeps only the allow-listed debugging keys, never patient data or credentials', () => {
    const fields = pickRequestFields(bookConfig());
    expect(fields).toEqual({
      center_id: '5532',
      server_id: '1',
      request_code: '6abd2f73882a18.18472134',
      user_center_id: 'uc-1',
    });
    const dump = JSON.stringify(fields);
    expect(dump).not.toContain('0912');
    expect(dump).not.toContain('0012345678');
    expect(dump).not.toContain('secret-token');
  });

  it('reads plain objects, JSON strings and query params too', () => {
    expect(pickRequestFields({ url: '/x', data: { book_id: 'b1', cell: '0912' } })).toEqual({ book_id: 'b1' });
    expect(pickRequestFields({ url: '/x', data: JSON.stringify({ service_id: 's1' }) })).toEqual({ service_id: 's1' });
    expect(pickRequestFields({ url: '/x', params: { center_id: 9 } })).toEqual({ center_id: '9' });
    expect(pickRequestFields({ url: '/x', data: '{broken' })).toEqual({});
  });
});

describe('UX issue detector — slow, failed and fine calls', () => {
  it('reports one slow_api with the full debugging set when a booking call passes its limit', () => {
    const { detector, sent, advance } = setup();
    setUxIssueContext({ step: 'FACTOR_PAY', doctor_name: 'دکتر تست', service_id: 'svc-1', has_price: true });
    const config = detector.onRequest(bookConfig());
    advance(15400);
    detector.onResponse({
      config,
      status: 200,
      headers: { 'x-request-id': 'req-9' },
      data: { status: 0, message: 'ارتباط با سیستم نوبت‌دهی این مرکز برقرار نیست', book_info: { id: 'book-1' } },
    });

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      event_type: 'slow_api',
      api: 'book',
      api_url: 'https://www.paziresh24.com/api/book',
      duration_ms: 15400,
      limit_ms: 5000,
      http_status: 200,
      response_status_code: 0,
      response_message_text: 'ارتباط با سیستم نوبت‌دهی این مرکز برقرار نیست',
      message: 'ارتباط با سیستم نوبت‌دهی این مرکز برقرار نیست',
      request_code: '6abd2f73882a18.18472134',
      request_id: 'req-9',
      book_id: 'book-1',
      center_id: '5532',
      server_id: '1',
      user_center_id: 'uc-1',
      service_id: 'svc-1',
      step: 'FACTOR_PAY',
      doctor_name: 'دکتر تست',
      has_price: true,
      attempt: 1,
      connection: '4g',
      online: true,
      build_id: 'B1',
      user_id: 77,
    });
    expect(JSON.stringify(sent[0])).not.toContain('0912');
    expect(JSON.stringify(sent[0])).not.toContain('secret-token');
  });

  it('stays silent for a fast call', () => {
    const { detector, sent, advance } = setup();
    const config = detector.onRequest(bookConfig());
    advance(800);
    detector.onResponse({ config, status: 200, headers: {}, data: { status: 1 } });
    expect(sent).toHaveLength(0);
  });

  it('stays silent for a slow call that is not part of the booking flow', () => {
    const { detector, sent, advance } = setup();
    const config = detector.onRequest({ baseURL: 'https://www.paziresh24.com', url: '/api/bookmarks' });
    advance(30000);
    detector.onResponse({ config, status: 200, headers: {}, data: {} });
    expect(sent).toHaveLength(0);
  });

  it('sends a sampled api_ok so a rate has a denominator', () => {
    const { detector, sent, advance } = setup({ random: () => 0.001 });
    const config = detector.onRequest(bookConfig());
    advance(800);
    detector.onResponse({ config, status: 200, headers: {}, data: { status: 1 } });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ event_type: 'api_ok', api: 'book', duration_ms: 800, sample_rate: 0.02 });
  });

  it('takes limits and switches from remote config', () => {
    const tight = setup({ getConfig: () => ({ limits: { book: 500 } }) });
    let config = tight.detector.onRequest(bookConfig());
    tight.advance(800);
    tight.detector.onResponse({ config, status: 200, headers: {}, data: {} });
    expect(tight.sent[0]).toMatchObject({ event_type: 'slow_api', limit_ms: 500 });

    const off = setup({ getConfig: () => ({ enabled: false }) });
    config = off.detector.onRequest(bookConfig());
    off.advance(60000);
    off.detector.onResponse({ config, status: 200, headers: {}, data: {} });
    off.detector.onPageHide('pagehide');
    expect(off.sent).toHaveLength(0);
  });

  it('counts attempts of the same call on one page', () => {
    const { detector, sent, advance } = setup();
    for (let i = 0; i < 3; i++) {
      const config = detector.onRequest(bookConfig());
      advance(6000);
      detector.onResponse({ config, status: 200, headers: {}, data: {} });
    }
    expect(sent.map(e => e.attempt)).toEqual([1, 2, 3]);
  });

  it('reports api_failed for network errors, timeouts and server errors', () => {
    const { detector, sent, advance } = setup();
    let config = detector.onRequest(bookConfig());
    advance(900);
    detector.onError({ config, code: 'ERR_NETWORK', message: 'Network Error' });
    config = detector.onRequest(bookConfig());
    advance(10000);
    detector.onError({ config, code: 'ETIMEDOUT', message: 'timeout' });
    config = detector.onRequest(bookConfig());
    advance(300);
    detector.onError({ config, response: { status: 502, headers: {}, data: '<html>bad gateway</html>' } });

    expect(sent.map(e => [e.event_type, e.reason, e.http_status])).toEqual([
      ['api_failed', 'network', null],
      ['api_failed', 'timeout', null],
      ['api_failed', 'http_502', 502],
    ]);
    expect(sent[0].duration_ms).toBe(900);
  });

  it('does not report cancelled requests, auth refreshes or ordinary 4xx answers', () => {
    const { detector, sent, advance } = setup();
    for (const error of [
      { code: 'ERR_CANCELED' },
      { response: { status: 401, headers: {}, data: {} } },
      { response: { status: 422, headers: {}, data: { message: 'x' } } },
    ]) {
      const config = detector.onRequest(bookConfig());
      advance(100);
      detector.onError({ config, ...error });
    }
    expect(sent).toHaveLength(0);
  });

  it('trims long server messages and drops the query string from the address', () => {
    const { detector, sent, advance } = setup();
    const config = detector.onRequest({ ...bookConfig(), url: '/api/book?cell=09120000000' });
    advance(9000);
    detector.onResponse({ config, status: 200, headers: {}, data: { message: 'م'.repeat(1000) } });
    expect(sent[0].api_url).toBe('https://www.paziresh24.com/api/book');
    expect(String(sent[0].response_message_text).length).toBe(300);
  });
});

describe('UX issue detector — patient leaves while waiting', () => {
  it('reports left_while_waiting once for a pending booking call', () => {
    const { detector, sent, advance } = setup();
    detector.onRequest(bookConfig());
    advance(11000);
    detector.onPageHide('page_hidden');
    detector.onPageHide('pagehide');

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      event_type: 'left_while_waiting',
      api: 'book',
      waited_ms: 11000,
      leave_reason: 'page_hidden',
      http_status: null,
      request_code: '6abd2f73882a18.18472134',
    });
  });

  it('ignores a call that has only just started, and one that already finished', () => {
    const { detector, sent, advance } = setup();
    detector.onRequest(bookConfig());
    advance(400);
    detector.onPageHide('page_hidden');
    expect(sent).toHaveLength(0);

    const done = setup();
    const config = done.detector.onRequest(bookConfig());
    done.advance(900);
    done.detector.onResponse({ config, status: 200, headers: {}, data: {} });
    done.advance(20000);
    done.detector.onPageHide('pagehide');
    expect(done.sent).toHaveLength(0);
  });
});

describe('UX issue detector — never hurts the request', () => {
  it('returns the config and swallows its own failures', () => {
    const { detector } = setup({
      send: () => {
        throw new Error('splunk down');
      },
      getConfig: () => {
        throw new Error('growthbook down');
      },
    });
    const config = detector.onRequest(bookConfig());
    expect(config.url).toBe('/api/book');
    expect(() => detector.onResponse({ config, status: 200, headers: {}, data: {} })).not.toThrow();
    expect(() => detector.onError({ config, code: 'ERR_NETWORK' })).not.toThrow();
    expect(() => detector.onPageHide('pagehide')).not.toThrow();
    expect(() => detector.onError(undefined as any)).not.toThrow();
  });
});

describe('UX issue detector — wired to a real axios client', () => {
  const flush = async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };
  const slowClient = (delayMs: number) => {
    const client = axios.create({
      baseURL: 'https://www.paziresh24.com',
      adapter: config =>
        new Promise(resolve =>
          setTimeout(() => resolve({ data: { status: 1 }, status: 200, statusText: 'OK', headers: {}, config }), delayMs),
        ),
    });
    // Same habit as clinicClient: an earlier interceptor rebuilds the config object.
    client.interceptors.request.use(config => ({ ...config, meta: { requestStartedAt: 1 } } as any));
    return client;
  };

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('reports a slow booking call, a patient who leaves, and nothing after stop', async () => {
    const sent: UxIssuePayload[] = [];
    const client = slowClient(7000);
    const stop = startUxIssueRum({ clients: [client], send: p => sent.push(p), getFeature: (_key, fallback) => fallback });

    const first = client.post('/api/book', { request_code: 'rc-1', cell: '09120000000' });
    await flush();
    jest.advanceTimersByTime(7000);
    const response = await first;
    expect(response.data).toEqual({ status: 1 });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ event_type: 'slow_api', api: 'book', duration_ms: 7000, request_code: 'rc-1' });

    const second = client.post('/api/book', { request_code: 'rc-2' });
    await flush();
    jest.advanceTimersByTime(4000);
    window.dispatchEvent(new Event('pagehide'));
    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({ event_type: 'left_while_waiting', waited_ms: 4000, request_code: 'rc-2', attempt: 2 });
    jest.advanceTimersByTime(3000);
    await second;

    stop();
    const third = client.post('/api/book', { request_code: 'rc-3' });
    await flush();
    jest.advanceTimersByTime(7000);
    await third;
    window.dispatchEvent(new Event('pagehide'));
    expect(sent.map(e => e.request_code)).toEqual(['rc-1', 'rc-2', 'rc-2']);
    expect(JSON.stringify(sent)).not.toContain('0912');
  });

  it('passes a failed request through unchanged', async () => {
    const sent: UxIssuePayload[] = [];
    const client = axios.create({
      baseURL: 'https://www.paziresh24.com',
      adapter: config => Promise.reject(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK', config })),
    });
    const stop = startUxIssueRum({ clients: [client], send: p => sent.push(p), getFeature: (_key, fallback) => fallback });
    await expect(client.post('/api/book', {})).rejects.toThrow('Network Error');
    expect(sent.map(e => [e.event_type, e.reason])).toEqual([['api_failed', 'network']]);
    stop();
  });
});
