import { browserVisitDeps, buildVisitBody, sendVisitBeacon, VISITS_PATH } from './visitBeacon';

const OWNER = '09621846-6899-11f1-a747-005056903a9e';
const BASE = 'https://drprofile.paziresh24.com';

describe('buildVisitBody', () => {
  it('builds the urlencoded body the profile-api endpoint expects', () => {
    const body = buildVisitBody({ ownerId: OWNER, serverId: '132', type: 'doctor' })!;
    const p = new URLSearchParams(body);
    expect(Object.fromEntries(p)).toEqual({ owner_id: OWNER, server_id: '132', type: 'doctor', gateway: 'web' });
  });
  it('accepts numeric ids and the center type', () => {
    const p = new URLSearchParams(buildVisitBody({ ownerId: 5532, serverId: 1, type: 'center' })!);
    expect(p.get('owner_id')).toBe('5532');
    expect(p.get('type')).toBe('center');
  });
  it.each([
    [{ ownerId: undefined, serverId: '1', type: 'doctor' }],
    [{ ownerId: null, serverId: '1', type: 'doctor' }],
    [{ ownerId: '', serverId: '1', type: 'doctor' }],
    [{ ownerId: OWNER, serverId: undefined, type: 'doctor' }],
    [{ ownerId: OWNER, serverId: '0', type: 'doctor' }],
    [{ ownerId: OWNER, serverId: '-3', type: 'doctor' }],
    [{ ownerId: OWNER, serverId: '1.5', type: 'doctor' }],
    [{ ownerId: OWNER, serverId: 'null', type: 'doctor' }],
    [{ ownerId: 'null', serverId: 'null', type: 'doctor' }],
    [{ ownerId: "a'--", serverId: '1', type: 'doctor' }],
    [{ ownerId: 'a|b', serverId: '1', type: 'doctor' }],
    [{ ownerId: 'a'.repeat(37), serverId: '1', type: 'doctor' }],
    [{ ownerId: OWNER, serverId: '1', type: 'admin' as any }],
  ])('refuses to send garbage (%j)', (params: any) => {
    expect(buildVisitBody(params)).toBeNull();
  });
});

describe('sendVisitBeacon', () => {
  const params = { ownerId: OWNER, serverId: '132', type: 'doctor' as const };

  it('uses sendBeacon with a urlencoded Blob (CORS-safelisted, no preflight)', async () => {
    const sendBeacon = jest.fn().mockReturnValue(true);
    const fetchFn = jest.fn();
    expect(sendVisitBeacon(params, { baseUrl: BASE, sendBeacon, fetchFn })).toBe(true);
    const [url, blob] = sendBeacon.mock.calls[0];
    expect(url).toBe(`${BASE}${VISITS_PATH}`);
    expect(blob).toBeInstanceOf(Blob);
    expect((blob as Blob).type).toBe('application/x-www-form-urlencoded');
    const text = await new Promise<string>(resolve => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.readAsText(blob as Blob);
    });
    expect(text).toContain(`owner_id=${OWNER}`);
    expect(fetchFn).not.toHaveBeenCalled();
  });
  it('falls back to a keepalive no-cors fetch when sendBeacon is missing or refuses', () => {
    const fetchFn = jest.fn().mockResolvedValue(undefined);
    expect(sendVisitBeacon(params, { baseUrl: BASE, fetchFn })).toBe(true);
    const sendBeacon = jest.fn().mockReturnValue(false);
    expect(sendVisitBeacon(params, { baseUrl: BASE, sendBeacon, fetchFn })).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe(`${BASE}${VISITS_PATH}`);
    expect(init).toMatchObject({ method: 'POST', keepalive: true, mode: 'no-cors', credentials: 'omit' });
  });
  it('does not touch the network for invalid ids', () => {
    const sendBeacon = jest.fn();
    const fetchFn = jest.fn();
    expect(sendVisitBeacon({ ownerId: undefined, serverId: '1', type: 'doctor' }, { baseUrl: BASE, sendBeacon, fetchFn })).toBe(false);
    expect(sendBeacon).not.toHaveBeenCalled();
    expect(fetchFn).not.toHaveBeenCalled();
  });
  it('never throws: broken sendBeacon, rejected fetch, no transport at all', async () => {
    expect(() => sendVisitBeacon(params, { baseUrl: BASE, sendBeacon: () => { throw new Error('boom'); } })).not.toThrow();
    const fetchFn = jest.fn().mockRejectedValue(new Error('offline'));
    expect(sendVisitBeacon(params, { baseUrl: BASE, fetchFn })).toBe(true);
    await Promise.resolve();
    expect(sendVisitBeacon(params, { baseUrl: BASE })).toBe(false);
  });
  it('a synchronous fetch error is swallowed too', () => {
    const fetchFn = jest.fn(() => { throw new Error('sync'); });
    expect(() => sendVisitBeacon(params, { baseUrl: BASE, fetchFn })).not.toThrow();
  });
  it('trims trailing slashes of the base url', () => {
    const sendBeacon = jest.fn().mockReturnValue(true);
    sendVisitBeacon(params, { baseUrl: `${BASE}//`, sendBeacon });
    expect(sendBeacon.mock.calls[0][0]).toBe(`${BASE}${VISITS_PATH}`);
  });
  it('is called once per page view by callers: two calls are two requests (dedup is the server job)', () => {
    const sendBeacon = jest.fn().mockReturnValue(true);
    sendVisitBeacon(params, { baseUrl: BASE, sendBeacon });
    sendVisitBeacon(params, { baseUrl: BASE, sendBeacon });
    expect(sendBeacon).toHaveBeenCalledTimes(2);
  });
});

describe('browserVisitDeps', () => {
  it('wires navigator.sendBeacon and fetch when present', () => {
    const d = browserVisitDeps(BASE);
    expect(d.baseUrl).toBe(BASE);
    expect(typeof d.fetchFn === 'function' || d.fetchFn === undefined).toBe(true);
  });

  it("gateway 'app' is sent as app; anything else falls back to web", () => {
    const body = (g: unknown) =>
      Object.fromEntries(new URLSearchParams(buildVisitBody({ ownerId: OWNER, serverId: 132, type: 'doctor', gateway: g as never })!));
    expect(body('app').gateway).toBe('app');
    expect(body('web').gateway).toBe('web');
    expect(body(undefined).gateway).toBe('web');
    expect(body('tell').gateway).toBe('web');
    expect(body('fake').gateway).toBe('web');
  });
});
