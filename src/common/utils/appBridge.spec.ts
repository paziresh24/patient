import { APP_BRIDGE_INLINE_SCRIPT, askApp, whenAppBridge } from './appBridge';

describe('appBridge', () => {
  afterEach(() => delete (window as any).__p24bridge);

  it('keeps the app channel from the hello and answers a question by id', async () => {
    new Function(APP_BRIDGE_INLINE_SCRIPT)();
    // a fake channel port (jsdom has no MessageChannel): the page posts to the app, the app answers through it
    const listeners: ((m: { data: string }) => void)[] = [];
    const fromPage: string[] = [];
    const port = { addEventListener: (_t: string, f: any) => listeners.push(f), start: () => undefined, postMessage: (m: string) => fromPage.push(m) };
    const appSays = (data: string) => listeners.forEach(f => f({ data }));
    // the app's hello arrives as a source-less message carrying the port
    const hello = new Event('message');
    Object.defineProperties(hello, { data: { value: JSON.stringify({ p24bridge: 1, hello: true, methods: ['status'] }) }, source: { value: null }, ports: { value: [port] } });
    window.dispatchEvent(hello);
    await expect(whenAppBridge(100)).resolves.toBe(true);
    const answer = askApp<{ notif: string }>('status');
    await new Promise(r => setTimeout(r, 10));
    const req = JSON.parse(fromPage[0]);
    expect(req).toMatchObject({ p24bridge: 1, method: 'status' });
    appSays(JSON.stringify({ p24bridge: 1, id: req.id, ok: true, result: { notif: '1' } }));
    await expect(answer).resolves.toEqual({ notif: '1' });
  });

  it('no app channel: whenAppBridge is false and askApp rejects', async () => {
    await expect(whenAppBridge(20)).resolves.toBe(false);
    await expect(askApp('status')).rejects.toThrow();
  });
});
