import { scrubPayload } from './filters';

describe('scrubPayload', () => {
  it('strips query and hash from page url, referer, span name and http url', () => {
    const out = scrubPayload({
      transactions: [
        {
          context: { page: { url: 'https://www.paziresh24.com/s/?text=سردرد#x', referer: 'https://g.com/?q=1' } },
          spans: [
            {
              name: 'GET https://apigw.paziresh24.com/v1/search?text=abc&city=1',
              context: { http: { url: 'https://apigw.paziresh24.com/v1/search?text=abc' } },
            },
          ],
        },
      ],
      errors: [{ context: { page: { url: 'https://www.paziresh24.com/dr/x/?id=9', referer: 'https://a.com/#h' } } }],
    });
    const tx = out.transactions[0];
    expect(tx.context.page).toEqual({ url: 'https://www.paziresh24.com/s/', referer: 'https://g.com/' });
    expect(tx.spans[0].name).toBe('GET https://apigw.paziresh24.com/v1/search');
    expect(tx.spans[0].context.http.url).toBe('https://apigw.paziresh24.com/v1/search');
    expect(out.errors[0].context.page).toEqual({ url: 'https://www.paziresh24.com/dr/x/', referer: 'https://a.com/' });
  });

  it('leaves urls without query untouched', () => {
    const out = scrubPayload({
      transactions: [{ context: { page: { url: 'https://www.paziresh24.com/dr/x' } }, spans: [{ name: 'GET /api/a' }] }],
    });
    expect(out.transactions[0].context.page.url).toBe('https://www.paziresh24.com/dr/x');
    expect(out.transactions[0].spans[0].name).toBe('GET /api/a');
  });
});
