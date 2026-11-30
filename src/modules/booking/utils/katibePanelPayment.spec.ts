import {
  getFactorPaymentRoutes,
  isPanelDirectPayment,
  isRapidRepeatClick,
  KATIBE_GATEWAY_LINK_FAILED,
  parsePanelServerId,
  withPartnerSite,
} from './katibePanelPayment';

describe('getFactorPaymentRoutes', () => {
  const base = { bookId: 'b9', centerId: 'c7' };

  it('without a server param it keeps the old global routes byte for byte', () => {
    const routes = getFactorPaymentRoutes(base);
    expect(routes.priceUrl).toBe('https://apigw.paziresh24.com/v1/book-price');
    expect(routes.priceParams).toEqual({ book_id: 'b9', center_id: 'c7' });
    expect(routes.splitUrl).toBe('https://apigw.paziresh24.com/payment/v1/split?book_id=b9&center_id=c7');
  });

  it('with server + payload it uses the per-server routes and passes the payload through', () => {
    const routes = getFactorPaymentRoutes({ ...base, server: 's132', payload: 'a.b.c' });
    expect(routes.priceUrl).toBe('https://apigw.paziresh24.com/v1/server/132/book-price');
    expect(routes.priceParams).toEqual({ book_id: 'b9', center_id: 'c7', payload: 'a.b.c' });
    expect(routes.splitUrl).toBe('https://apigw.paziresh24.com/v1/server/132/split?book_id=b9&center_id=c7&payload=a.b.c');
  });

  it('server without payload falls back to the old routes (the panel call would be rejected anyway)', () => {
    expect(getFactorPaymentRoutes({ ...base, server: 's132' }).priceUrl).toBe('https://apigw.paziresh24.com/v1/book-price');
  });

  it('server 1 and malformed servers never use panel-direct routes', () => {
    for (const server of ['s1', '1', 's0', 's01', 'sx', 's132/../x', 's1000000', undefined]) {
      expect(getFactorPaymentRoutes({ ...base, server: server as string, payload: 'p' }).priceUrl).toBe('https://apigw.paziresh24.com/v1/book-price');
    }
  });

  it('url-encodes the payload in the split link', () => {
    expect(getFactorPaymentRoutes({ ...base, server: 's4', payload: 'a b&c' }).splitUrl).toContain('payload=a%20b%26c');
  });
});

describe('parsePanelServerId', () => {
  it('accepts s{n} for n >= 2 only', () => {
    expect(parsePanelServerId('s2')).toBe('2');
    expect(parsePanelServerId(['s132', 's5'])).toBe('132');
    expect(parsePanelServerId('s1')).toBeNull();
  });
});

describe('withPartnerSite', () => {
  const url = 'https://mc.paziresh24.com/payment-callback/sfactor/payment/abc?openInBrowser=1';

  it('adds the origin on a partner site and keeps the existing query', () => {
    const out = new URL(withPartnerSite(url, 'hkc', 'https://nobat.hkc.ir'));
    expect(out.searchParams.get('site')).toBe('https://nobat.hkc.ir');
    expect(out.searchParams.get('openInBrowser')).toBe('1');
  });

  it('does not normalize the path (a factor ref may contain /./)', () => {
    const tricky = 'https://mc.paziresh24.com/factor/payment/$2y$04$ab/./cd.ef?openInBrowser=1';
    expect(withPartnerSite(tricky, 'hkc', 'https://nobat.hkc.ir')).toBe(
      'https://mc.paziresh24.com/factor/payment/$2y$04$ab/./cd.ef?openInBrowser=1&site=https%3A%2F%2Fnobat.hkc.ir'
    );
  });

  it('adds the query mark when the url has none, and keeps a hash last', () => {
    expect(withPartnerSite('https://a.ir/p', 'hkc', 'https://nobat.hkc.ir')).toBe('https://a.ir/p?site=https%3A%2F%2Fnobat.hkc.ir');
    expect(withPartnerSite('https://a.ir/p#x', 'hkc', 'https://nobat.hkc.ir')).toBe('https://a.ir/p?site=https%3A%2F%2Fnobat.hkc.ir#x');
  });

  it('leaves paziresh24.com (no partnerKey) untouched', () => {
    expect(withPartnerSite(url, undefined, 'https://www.paziresh24.com')).toBe(url);
    expect(withPartnerSite(url, '', 'https://www.paziresh24.com')).toBe(url);
  });

  it('leaves non-https origins and unparsable urls untouched', () => {
    expect(withPartnerSite(url, 'hkc', 'http://localhost')).toBe(url);
    expect(withPartnerSite('undefined', 'hkc', 'https://nobat.hkc.ir')).toBe('undefined');
  });
});

describe('isPanelDirectPayment', () => {
  it('is true only with a valid server (not 1) and a payload', () => {
    expect(isPanelDirectPayment({ server: 's132', payload: 'jwt' })).toBe(true);
  });

  it('is false for centers on server 1 and for the old links (no server, no payload, bad server)', () => {
    expect(isPanelDirectPayment({ bookId: 'b', centerId: 'c' })).toBe(false);
    expect(isPanelDirectPayment({ server: 's132' })).toBe(false);
    expect(isPanelDirectPayment({ payload: 'jwt' })).toBe(false);
    expect(isPanelDirectPayment({ server: 's1', payload: 'jwt' })).toBe(false);
    expect(isPanelDirectPayment({ server: 'x9', payload: 'jwt' })).toBe(false);
    expect(isPanelDirectPayment(undefined)).toBe(false);
  });
});

describe('isRapidRepeatClick', () => {
  it('ignores a click inside the window after the previous one', () => {
    expect(isRapidRepeatClick(10_000, 5_000)).toBe(true);
    expect(isRapidRepeatClick(12_999, 5_000)).toBe(true);
  });

  it('lets a click through when the window passed, on the first click and after a reset', () => {
    expect(isRapidRepeatClick(13_000, 5_000)).toBe(false);
    expect(isRapidRepeatClick(10_000, undefined)).toBe(false);
    expect(isRapidRepeatClick(10_000, 0)).toBe(false);
    expect(isRapidRepeatClick(10_000, 'x')).toBe(false);
  });
});

describe('KATIBE_GATEWAY_LINK_FAILED', () => {
  it('tells the patient nothing was charged', () => {
    expect(KATIBE_GATEWAY_LINK_FAILED).toContain('کسر نشده');
  });
});
