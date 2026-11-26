/**
 * Full rollout of «زیرِ هم» (owner 2026-11-24): every /s/* visitor of www gets the design drawn by the server — phone,
 * desktop, logged in or out, doctor — decided from the host only. No user lookup (/v1/auth/me) on the search render,
 * one copy of the HTML (no two-card «dual» copy). Another host keeps today's card.
 */
import { getServerSideProps } from '../../pages/s/[[...params]]';

jest.mock('next/config', () => ({ __esModule: true, default: () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }) }));
jest.mock('uuid', () => ({ v4: () => 'id' }));
const mockSearch = jest.fn();
jest.mock('@/common/apis/services/search/search', () => ({ search: (...a: any[]) => mockSearch(...a) }));
jest.mock('@/common/hoc/withServerUtils', () => ({ withServerUtils: (fn: any) => (ctx: any) => fn(ctx, {}) }));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  const inst: any = (...a: any[]) => mockGet(...a);
  Object.assign(inst, actual, {
    get: (...a: any[]) => mockGet(...a),
    post: (...a: any[]) => mockPost(...a),
    create: actual.create,
    isAxiosError: actual.isAxiosError,
  });
  return { __esModule: true, default: inst, ...inst };
});
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  GrowthBook: class {
    setAttributes() {}
    getAttributes() {
      return {};
    }
    async loadFeatures() {}
    isOn() {
      return false;
    }
    getFeatureValue(_k: string, d: any) {
      return d;
    }
  },
}));

const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36';
const ANDROID_APP = 'Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const ctxOf = (host: string, ua: string, cookies: Record<string, string> = {}, query: Record<string, unknown> = {}) =>
  ({
    query: { params: ['tehran', 'cardiovascular'], ...query },
    resolvedUrl: '/s/tehran/cardiovascular',
    req: { url: '/s/tehran/cardiovascular', headers: { host, 'user-agent': ua }, cookies },
    res: { statusCode: 200, setHeader: () => undefined },
  } as any);

const RESULT = {
  search: {
    total: 1,
    result: [{ _id: 'a1', slug: 'dr-a', url: { destination: '/dr/dr-a/' }, actions: [{ title: 'نوبت‌دهی', url: '/dr/dr-a/' }] }],
  },
};

describe('search page: «زیرِ هم» for everyone on www, from the host only', () => {
  beforeEach(() => {
    mockSearch.mockReset().mockResolvedValue(RESULT);
    mockGet.mockReset().mockResolvedValue({ data: {} });
    mockPost.mockReset().mockResolvedValue({ data: [] });
    jest.spyOn(console, 'dir').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  const authMeCalls = () => mockGet.mock.calls.filter(c => String(c[0]).includes('/v1/auth/me')).length;

  it.each([
    ['phone, logged out', PHONE, {}],
    ['phone, logged in', PHONE, { token: 't' }],
    ['desktop, logged out', DESKTOP, {}],
    ['desktop, logged in', DESKTOP, { token: 't' }],
    ['the Android app', ANDROID_APP, { token: 't' }],
    ['old rollout cookies', PHONE, { dcard_arm: 'control.x', dcard_gb: 'control.abc', dcard_desk: '80', dcard_ring: 'grey.abc' }],
  ])('%s: design2, blue, one copy, no user lookup', async (_name, ua, cookies) => {
    const out: any = await getServerSideProps(ctxOf('www.paziresh24.com', ua, cookies as any));
    expect(out.props.cardSsr).toMatchObject({ arm: 'design2', ring: 'blue', qa: false });
    expect(out.props.cardSsr.dual).toBeUndefined();
    expect(out.props.cardSsr.gb).toBeUndefined();
    expect(out.props.cardSsr.uid).toBeUndefined();
    expect(authMeCalls()).toBe(0);
  });

  it('another host keeps today\'s card (no cardSsr), no user lookup', async () => {
    const out: any = await getServerSideProps(ctxOf('dr.example-center.ir', PHONE, { token: 't' }));
    expect(out.props.cardSsr).toBeUndefined();
    expect(authMeCalls()).toBe(0);
  });

  it('a preview link (?visit_price_preview=1) keeps today\'s card (the URL is the CDN key)', async () => {
    const out: any = await getServerSideProps(ctxOf('www.paziresh24.com', PHONE, {}, { visit_price_preview: '1' }));
    expect(out.props.cardSsr).toBeUndefined();
  });
});
