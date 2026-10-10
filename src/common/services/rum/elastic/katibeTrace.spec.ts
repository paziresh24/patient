const TRACE = '0af7651916cd43dd8448eb211c80319c';
const TX = 'b7ad6b7169203331';

const load = () => {
  let mods: { trace: typeof import('./katibeTrace'); registry: typeof import('./registry') };
  jest.isolateModules(() => {
    mods = { trace: require('./katibeTrace'), registry: require('./registry') };
  });
  return mods!;
};

const agentWith = (current?: object) =>
  ({
    getCurrentTransaction: jest.fn(() => current),
    startTransaction: jest.fn(() => ({ id: 'c0ffee0000000001', traceId: 'f'.repeat(32), sampled: false })),
  } as any);

const gw = { baseURL: 'https://apigw.paziresh24.com', method: 'get' };

describe('katibeTraceparent', () => {
  it('leaves non-katibe requests alone', () => {
    const { trace, registry } = load();
    const agent = agentWith({ id: TX, traceId: TRACE, sampled: true });
    registry.setRumAgent(agent);
    expect(trace.katibeTraceparent({ ...gw, url: '/booking/v2/book' })).toBeUndefined();
    expect(trace.katibeTraceparent({ url: 'https://katibe-api.paziresh24.com/katibe/v1/x' })).toBeUndefined();
    expect(trace.katibeTraceparent({ url: 'https://apigw.paziresh24.com.evil.io/katibe/v1/x' })).toBeUndefined();
    expect(agent.getCurrentTransaction).not.toHaveBeenCalled();
  });

  it('does nothing before the agent has started', () => {
    const { trace } = load();
    expect(trace.katibeTraceparent({ ...gw, url: '/katibe/v1/payment-methods/p24' })).toBeUndefined();
  });

  it('uses the current transaction, relative url + baseURL or absolute', () => {
    const { trace, registry } = load();
    registry.setRumAgent(agentWith({ id: TX, traceId: TRACE, sampled: true }));
    expect(trace.katibeTraceparent({ ...gw, url: '/katibe/v1/payment-methods/p24' })).toBe(`00-${TRACE}-${TX}-01`);
    expect(trace.katibeTraceparent({ url: 'https://apigw.paziresh24.com/katibe/v1/payments/9/pay', method: 'post' })).toBe(
      `00-${TRACE}-${TX}-01`,
    );
  });

  it("keeps katibe's 10% sampling for unsampled browser events", () => {
    const { trace, registry } = load();
    registry.setRumAgent(agentWith({ id: TX, traceId: TRACE, sampled: false }));
    const req = { ...gw, url: '/katibe/v1/transactions/balance/p24' };
    expect(trace.katibeTraceparent(req, () => 0.5)).toBe(`00-${TRACE}-${TX}-00`);
    expect(trace.katibeTraceparent(req, () => 0.05)).toBe(`00-${TRACE}-${TX}-01`);
  });

  it('starts a managed http-request transaction when none is running, as the agent would', () => {
    const { trace, registry } = load();
    const agent = agentWith(undefined);
    registry.setRumAgent(agent);
    const header = trace.katibeTraceparent({ ...gw, url: '/katibe/v1/payment-methods/p24?amount=1&tz=x' }, () => 0.9);
    expect(agent.startTransaction).toHaveBeenCalledWith('GET https://apigw.paziresh24.com/katibe/v1/payment-methods/p24', 'http-request', {
      managed: true,
    });
    expect(header).toBe(`00-${'f'.repeat(32)}-c0ffee0000000001-00`);
  });

  it('never sends a malformed header and never throws', () => {
    const { trace, registry } = load();
    registry.setRumAgent(agentWith({ id: 'short', traceId: TRACE, sampled: true }));
    const req = { ...gw, url: '/katibe/v1/x' };
    expect(trace.katibeTraceparent(req)).toBeUndefined();
    const broken = load();
    broken.registry.setRumAgent({
      getCurrentTransaction: () => {
        throw new Error('boom');
      },
    } as any);
    expect(() => broken.trace.katibeTraceparent(req)).not.toThrow();
    expect(broken.trace.katibeTraceparent(req)).toBeUndefined();
  });
});
