import handler from 'src/pages/api/time';

describe('/api/time', () => {
  it('returns the server time in unix seconds and is never cached', () => {
    const headers: Record<string, string> = {};
    let body: any;
    const res: any = {
      setHeader: (k: string, v: string) => (headers[k] = v),
      status: () => res,
      json: (b: any) => (body = b),
    };
    const before = Math.floor(Date.now() / 1000);
    handler({} as any, res);
    expect(headers['Cache-Control']).toContain('no-store');
    expect(body.data.timestamp).toBeGreaterThanOrEqual(before);
    expect(body.data.timestamp).toBeLessThanOrEqual(before + 1);
  });
});
