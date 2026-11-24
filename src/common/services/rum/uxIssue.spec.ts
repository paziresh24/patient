import axios from 'axios';
import fs from 'fs';
import path from 'path';
import {
  BOOKING_APIS,
  clearUxIssueContext,
  createUxIssueDetector,
  pickRequestFields,
  resolveApi,
  setUxIssueContext,
  startUxIssueRum,
  timingFields,
  type UxIssuePayload,
} from './uxIssue';

const setup = (overrides: Partial<Parameters<typeof createUxIssueDetector>[0]> = {}) => {
  let clock = 1000;
  const sent: UxIssuePayload[] = [];
  const detector = createUxIssueDetector({
    now: () => clock,
    send: payload => sent.push(payload),
    getConfig: () => ({}),
    getEndpointMap: () => ({}),
    random: () => 0.99,
    getDevice: () => ({ connection: '4g', online: true, user_agent: 'jest', build_id: 'B1', user_id: 77, current_url: 'https://www.paziresh24.com/booking/x/' }),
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

const noMaps = () => ({});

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

beforeEach(() => {
  clearUxIssueContext();
  setUxIssueContext({ step: 'SELECT_USER' });
});

describe('UX issue detector — which call is it', () => {
  it('names a call by its default path', () => {
    expect(resolveApi('https://www.paziresh24.com/api/book', noMaps)?.name).toBe('book');
    expect(resolveApi('/api/getFreeTurn?x=1', noMaps)?.name).toBe('getFreeTurn');
    expect(resolveApi('/user/v1/book/c1/b1', noMaps)?.name).toBe('user_book');
  });

  it('names a call by the GrowthBook-remapped address', () => {
    const maps = (feature: string): Record<string, string> =>
      feature === 'booking:api-endpoints' ? { create_new_booking: 'https://apigw.paziresh24.com/booking/v2/book' } : {};
    expect(resolveApi('https://apigw.paziresh24.com/booking/v2/book', maps)?.name).toBe('book');
  });

  it('ignores calls outside the booking flow', () => {
    expect(resolveApi('https://www.paziresh24.com/api/bookmarks', noMaps)).toBeUndefined();
    expect(resolveApi('/seapi/v1/search', noMaps)).toBeUndefined();
    expect(resolveApi(undefined, noMaps)).toBeUndefined();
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

  it('adds Resource Timing to a slow call so browser time can be told from network time', () => {
    const getTiming = jest.fn((url, startedAt, endedAt) => ({ rt_start_delay: 40, rt_duration: 6000, rt_after: 10, rt_wait: 900 }));
    const { detector, sent, advance } = setup({ getTiming });
    const config = detector.onRequest({ baseURL: 'https://api.paziresh24.com', url: '/user/v1/book/book-9?x=1' });
    advance(7000);
    detector.onResponse({ config, status: 200, headers: {}, data: { status: 1 } });
    expect(getTiming).toHaveBeenCalledWith('https://api.paziresh24.com/user/v1/book/book-9?x=1', 1000, 8000);
    expect(sent[0]).toMatchObject({ event_type: 'slow_api', api: 'user_book', rt_start_delay: 40, rt_duration: 6000, rt_after: 10, rt_wait: 900 });
    expect(JSON.stringify(sent[0])).not.toContain('book-9');
  });

  it('adds Resource Timing to a failed call, and sends the event without it when none is found', () => {
    const { detector, sent, advance } = setup({ getTiming: () => undefined });
    const config = detector.onRequest(bookConfig());
    advance(30000);
    detector.onError({ config, code: 'ECONNABORTED' });
    expect(sent[0]).toMatchObject({ event_type: 'api_failed', reason: 'timeout', duration_ms: 30000 });
    expect(sent[0]).not.toHaveProperty('rt_duration');
  });

  it('turns a Resource Timing entry into rt_* fields and leaves out what the browser hides', () => {
    const hidden = { startTime: 1050, duration: 5000, responseEnd: 6050, domainLookupStart: 0, domainLookupEnd: 0, connectStart: 0, connectEnd: 0, secureConnectionStart: 0, requestStart: 0, responseStart: 0, serverTiming: [], nextHopProtocol: 'h2' };
    expect(timingFields(hidden as any, 1000, 6100)).toEqual({ rt_start_delay: 50, rt_duration: 5000, rt_after: 50, rt_protocol: 'h2' });
    const open = { ...hidden, domainLookupStart: 1050, domainLookupEnd: 1070, connectStart: 1070, connectEnd: 1370, secureConnectionStart: 1190, requestStart: 1370, responseStart: 5370, serverTiming: [{ name: 'total', duration: 282 }] };
    expect(timingFields(open as any, 1000, 6100)).toMatchObject({ rt_dns: 20, rt_connect: 300, rt_tls: 180, rt_wait: 4000, rt_download: 680, rt_edge_total: 282 });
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

describe('UX issue detector — review round 1 (2026-10-01)', () => {
  it('only reports inside the booking flow: no step, no event', () => {
    const { detector, sent, advance } = setup();
    clearUxIssueContext();
    const config = detector.onRequest({ baseURL: 'https://www.paziresh24.com', url: '/api/getFreeTurn' });
    advance(20000);
    detector.onPageHide('page_hidden');
    detector.onResponse({ config, status: 200, headers: {}, data: {} });
    expect(sent).toHaveLength(0);
  });

  it('tags the event with the step the request started in, not the step at answer time', () => {
    const { detector, sent, advance } = setup();
    setUxIssueContext({ step: 'SELECT_TIME', doctor_name: 'دکتر الف' });
    const config = detector.onRequest({ baseURL: 'https://www.paziresh24.com', url: '/api/getFreeTurn' });
    advance(9000);
    clearUxIssueContext();
    setUxIssueContext({ step: 'SELECT_USER', doctor_name: 'دکتر ب' });
    detector.onResponse({ config, status: 200, headers: {}, data: {} });
    expect(sent[0]).toMatchObject({ event_type: 'slow_api', step: 'SELECT_TIME', doctor_name: 'دکتر الف' });
  });

  it('marks the later event of a request that was already reported as left', () => {
    const { detector, sent, advance } = setup();
    const config = detector.onRequest(bookConfig());
    advance(6000);
    detector.onPageHide('page_hidden');
    advance(3000);
    detector.onResponse({ config, status: 200, headers: {}, data: {} });
    expect(sent.map(e => [e.event_type, e.left_reported ?? false])).toEqual([
      ['left_while_waiting', false],
      ['slow_api', true],
    ]);
  });

  it('counts attempts per doctor and service, not for the whole visit', () => {
    const { detector, sent, advance } = setup();
    for (const userCenter of ['uc-1', 'uc-1', 'uc-2']) {
      setUxIssueContext({ step: 'SELECT_TIME', user_center_id: userCenter, service_id: 's-1' });
      const config = detector.onRequest({ baseURL: 'https://www.paziresh24.com', url: '/api/getFreeTurn' });
      advance(9000);
      detector.onResponse({ config, status: 200, headers: {}, data: {} });
    }
    expect(sent.map(e => e.attempt)).toEqual([1, 2, 1]);
  });

  it('forgets requests that never come back, so nothing piles up', () => {
    const { detector, sent, advance } = setup();
    for (let i = 0; i < 300; i++) {
      detector.onRequest(bookConfig());
      advance(1000);
    }
    expect(detector.pendingCount()).toBeLessThanOrEqual(50);
    advance(10 * 60 * 1000);
    detector.onRequest(bookConfig());
    expect(detector.pendingCount()).toBe(1);
    sent.length = 0;
    advance(5000);
    detector.onPageHide('pagehide');
    expect(sent).toHaveLength(1);
  });

  it('never puts ids or a remapped wider path into api_url', () => {
    const wide = (feature: string): Record<string, string> => (feature === 'booking:api-endpoints' ? { user_book: '/user/v1/' } : {});
    expect(resolveApi('/user/v1/centers/5/national-code-confirmation/0012345678', wide)).toBeUndefined();

    const { detector, sent, advance } = setup();
    const config = detector.onRequest({
      baseURL: 'https://apigw.paziresh24.com',
      url: '/user/v1/book/center-1/book-9?pincode=4321',
    });
    advance(9000);
    detector.onResponse({ config, status: 200, headers: {}, data: {} });
    expect(sent[0]).toMatchObject({ api: 'user_book', api_url: 'https://apigw.paziresh24.com/user/v1/book/' });
    expect(JSON.stringify(sent[0])).not.toContain('4321');
    expect(JSON.stringify(sent[0])).not.toContain('book-9');
  });

  it('reads a remap key only from its own GrowthBook feature', () => {
    const maps = (feature: string): Record<string, string> => (feature === 'booking:api-endpoints' ? { list: '/api/somethingElse' } : {});
    expect(resolveApi('/api/somethingElse', maps)).toBeUndefined();
    const own = (feature: string): Record<string, string> => (feature === 'subuser:api-endpoints' ? { list: '/user/v2/sub-users' } : {});
    expect(resolveApi('/user/v2/sub-users', own)?.name).toBe('listSubUser');
  });

  it('gives slot loading a limit above its normal slow tail', () => {
    for (const name of ['getFreeTurn', 'getFreeDays', 'getFreeTurns']) {
      expect(BOOKING_APIS.find(api => api.name === name)?.limitMs).toBe(5000);
    }
  });

  it('covers the other calls of the patient-selection and invoice steps', () => {
    expect(resolveApi('/api/unsuspend', noMaps)?.name).toBe('unsuspend');
    expect(resolveApi('/api/addSubUser', noMaps)?.name).toBe('addSubUser');
    expect(resolveApi('/api/getUserActiveTurnsCount', noMaps)?.name).toBe('getUserActiveTurnsCount');
    expect(resolveApi('https://apigw.paziresh24.com/v1/discount/inquiry', noMaps)?.name).toBe('discount_inquiry');
  });
});

describe('UX issue detector — page address and restarts', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    window.history.pushState({}, '', '/');
  });

  const slow = () =>
    axios.create({
      baseURL: 'https://www.paziresh24.com',
      adapter: config =>
        new Promise(resolve =>
          setTimeout(() => resolve({ data: {}, status: 200, statusText: 'OK', headers: {}, config }), 7000),
        ),
    });
  const flush = async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };
  const start = (client: ReturnType<typeof slow>, sent: UxIssuePayload[]) =>
    startUxIssueRum({ clients: [client], send: p => sent.push(p), getFeature: (_key, fallback) => fallback });

  it('sends the page address without its query string (the receipt page carries an access code there)', async () => {
    window.history.pushState({}, '', '/receipt/c1/b1/?pincode=4321');
    const sent: UxIssuePayload[] = [];
    const client = slow();
    const stop = start(client, sent);
    const call = client.post('/api/book', {});
    await flush();
    jest.advanceTimersByTime(7000);
    await call;
    stop();
    expect(sent).toHaveLength(1);
    expect(sent[0].current_url).toBe(`${window.location.origin}/receipt/c1/b1/`);
    expect(JSON.stringify(sent[0])).not.toContain('4321');
  });

  it('passes a real FormData body through untouched and reports once after a stop and restart', async () => {
    const sent: UxIssuePayload[] = [];
    const client = slow();
    start(client, sent)();
    const stop = start(client, sent);
    const form = new FormData();
    form.append('request_code', 'rc-form');
    form.append('cell', '09120000000');
    const call = client.post('/api/book', form);
    await flush();
    jest.advanceTimersByTime(7000);
    const response = await call;
    stop();
    expect(response.config.data).toBe(form);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ event_type: 'slow_api', request_code: 'rc-form' });
    expect(JSON.stringify(sent[0])).not.toContain('0912');
  });
});

describe('UX issue detector — review round 2 (2026-10-01)', () => {
  it('names the invoice page book-details call by its real address', () => {
    expect(resolveApi('https://api.paziresh24.com/V1/patient/visits', noMaps)?.name).toBe('getBooks');
    expect(resolveApi('/api/getBooks', noMaps)).toBeUndefined();
  });

  it('the invoice page sets its step before the hook that makes its first request', () => {
    // Effects run in declaration order. If the context effect sits below useInvoice, the
    // invoice load (the main wait of this page) starts with no step and is never watched.
    const source = fs.readFileSync(path.join(process.cwd(), 'src/modules/booking/views/factor/wrapper.tsx'), 'utf8');
    const stepAt = source.indexOf("step: 'FACTOR'");
    const invoiceAt = source.indexOf('useInvoice({');
    expect(stepAt).toBeGreaterThan(-1);
    expect(invoiceAt).toBeGreaterThan(-1);
    expect(stepAt).toBeLessThan(invoiceAt);
  });

  it('the receipt page sets its step before the hook that loads the receipt', () => {
    const source = fs.readFileSync(path.join(process.cwd(), 'src/pages/receipt/[centerId]/[bookId].tsx'), 'utf8');
    expect(source.indexOf("step: 'RECEIPT'")).toBeGreaterThan(-1);
    expect(source.indexOf("step: 'RECEIPT'")).toBeLessThan(source.indexOf('useGetReceiptDetails({'));
  });
});

describe('UX issue detector — mounted in the app', () => {
  it('is started from _app through its own component', () => {
    const app = fs.readFileSync(path.join(process.cwd(), 'src/common/components/layouts/fullApp.tsx'), 'utf8');
    expect(app).toContain('<BookingUxIssueRum />');
    const mount = fs.readFileSync(
      path.join(process.cwd(), 'src/common/components/layouts/BookingUxIssueRum.tsx'),
      'utf8',
    );
    expect(mount).toContain('startUxIssueRum(');
    expect(mount).toContain("group: 'UxIssue'");
    expect(mount).toContain('keepalive: true');
  });
});
