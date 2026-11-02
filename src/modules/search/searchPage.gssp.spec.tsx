/**
 * getServerSideProps of the search page: how an upstream failure is answered.
 * The page module is heavy, so everything around the search call is mocked.
 */
import { getServerSideProps } from '../../pages/s/[[...params]]';

jest.mock('next/config', () => ({ __esModule: true, default: () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }) }));
jest.mock('uuid', () => ({ v4: () => 'id' }));
const mockSearch = jest.fn();
const mockPlasmic = jest.fn();
jest.mock('@/common/apis/services/search/search', () => ({ search: (...a: any[]) => mockSearch(...a) }));
jest.mock('@/common/hoc/withServerUtils', () => ({ withServerUtils: (fn: any) => (ctx: any) => fn(ctx, {}) }));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  GrowthBook: class {
    setAttributes() {}
    async loadFeatures() {}
    isOn() {
      return false;
    }
    getFeatureValue(_k: string, d: any) {
      return d;
    }
  },
}));

const makeCtx = () => {
  const headers: Record<string, string> = {};
  return {
    headers,
    ctx: {
      query: { params: ['ir', 'dr'] },
      resolvedUrl: '/s/ir/dr',
      req: { url: '/s/ir/dr', headers: { host: 'www.paziresh24.com' } },
      res: { statusCode: 200, setHeader: (k: string, v: string) => (headers[k.toLowerCase()] = v) },
    } as any,
  };
};
const axiosErr = (status?: number, code?: string) => Object.assign(new Error('x'), { isAxiosError: true, code, response: status ? { status } : undefined });
const errorProps = { error: { statusCode: 503, message: 'خطا در دریافت نتایج. لطفاً دوباره تلاش کنید.', autoRetry: true } };

describe('search page getServerSideProps upstream failures', () => {
  beforeEach(() => {
    mockSearch.mockReset();
    mockPlasmic.mockReset();
    jest.spyOn(console, 'dir').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('degraded 200 -> error props + 503 + no-store (not the empty list)', async () => {
    mockSearch.mockResolvedValue({ search: { total: 0, result: [], degraded: true } });
    const { ctx, headers } = makeCtx();
    const out: any = await getServerSideProps(ctx);
    expect(out.props).toMatchObject(errorProps);
    expect(ctx.res.statusCode).toBe(503);
    expect(headers['retry-after']).toBe('120');
    expect(headers['cache-control']).toContain('no-store');
  });

  it.each([[502, undefined], [503, undefined], [undefined, 'ECONNABORTED']])('upstream %s %s -> error props + 503, no throw', async (status, code) => {
    mockSearch.mockRejectedValue(axiosErr(status as any, code as any));
    const { ctx, headers } = makeCtx();
    const out: any = await getServerSideProps(ctx);
    expect(out.props).toMatchObject(errorProps);
    expect(ctx.res.statusCode).toBe(503);
    expect(headers['cache-control']).toContain('no-store');
  });

  it.each([[400], [422]])('upstream %s -> same error state with 503 but no automatic retry', async status => {
    mockSearch.mockRejectedValue(axiosErr(status));
    const { ctx } = makeCtx();
    const out: any = await getServerSideProps(ctx);
    expect(out.props.error).toEqual({ ...errorProps.error, autoRetry: false });
    expect(ctx.res.statusCode).toBe(503);
  });

  it('404 stays notFound', async () => {
    mockSearch.mockRejectedValue(axiosErr(404));
    const { ctx } = makeCtx();
    expect(await getServerSideProps(ctx)).toEqual({ notFound: true });
  });

  it('429 keeps its own message (no auto retry) with 503', async () => {
    mockSearch.mockRejectedValue(axiosErr(429));
    const { ctx } = makeCtx();
    const out: any = await getServerSideProps(ctx);
    expect(out.props.error.statusCode).toBe(429);
    expect(out.props.error.autoRetry).toBeUndefined();
    expect(ctx.res.statusCode).toBe(503);
  });

  it('a real bug (non-axios error) still throws', async () => {
    mockSearch.mockRejectedValue(new TypeError('boom'));
    const { ctx } = makeCtx();
    await expect(getServerSideProps(ctx)).rejects.toThrow(TypeError);
  });

  it('a healthy answer renders normally with 200', async () => {
    mockSearch.mockResolvedValue({ search: { total: 1, result: [{}] } });
    const { ctx } = makeCtx();
    const out: any = await getServerSideProps(ctx);
    expect(out.props.error).toBeUndefined();
    expect(ctx.res.statusCode).toBe(200);
  });
});
