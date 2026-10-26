import handler from './sitemap-areas';

const get = jest.fn();
jest.mock('@/common/apis/client', () => ({ searchClient: { get: (...a: any[]) => get(...a) } }));

const makeRes = () => {
  const res: any = { headers: {} as Record<string, string>, code: 0, body: '' };
  res.setHeader = (k: string, v: string) => (res.headers[k] = v);
  res.status = (c: number) => ((res.code = c), res);
  res.send = (b: string) => ((res.body = b), res);
  return res;
};

describe('/api/sitemap-areas', () => {
  it('serves indexable rows, cached ~6h', async () => {
    get.mockResolvedValueOnce({ data: [{ city: 'tehran', gexp: 'dermatology', area: 'vanak', count: 9, indexable: true }] });
    const res = makeRes();
    await handler({} as any, res);
    expect(res.code).toBe(200);
    expect(res.headers['Content-Type']).toMatch(/application\/xml/);
    expect(res.headers['Cache-Control']).toContain('s-maxage=21600');
    expect(res.body).toContain('/s/tehran/dermatology/vanak/');
    expect(get.mock.calls[0][0]).toBe('/seapi/v1/search/areas-index');
  });

  it('fails open: upstream error → 200 with a valid empty urlset and a short cache', async () => {
    get.mockRejectedValueOnce(new Error('503'));
    const res = makeRes();
    await handler({} as any, res);
    expect(res.code).toBe(200);
    expect(res.headers['Cache-Control']).toContain('s-maxage=300');
    expect(res.body).toContain('<urlset');
    expect(res.body).not.toContain('<url>');
  });
});
