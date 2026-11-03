import { scrubPayload } from './filters';

describe('scrubPayload', () => {
  it('drops query values and hash; keeps parameter names on page and http urls', () => {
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
    expect(tx.context.page).toEqual({ url: 'https://www.paziresh24.com/s/?text=', referer: 'https://g.com/' });
    expect(tx.spans[0].name).toBe('GET https://apigw.paziresh24.com/v1/search');
    expect(tx.spans[0].context.http.url).toBe('https://apigw.paziresh24.com/v1/search?text=');
    expect(out.errors[0].context.page).toEqual({ url: 'https://www.paziresh24.com/dr/x/?id=', referer: 'https://a.com/' });
  });

  it('keeps only fixed-vocabulary values (ref, sortBy, freeturn, page) and drops odd keys', () => {
    const url = (u: string) =>
      scrubPayload({ transactions: [{ spans: [{ name: 'GET x', context: { http: { url: u } } }] }] }).transactions[0].spans[0]
        .context.http.url;
    expect(url('https://apigw.paziresh24.com/seapi/v1/search/ir?text=%D8%B3%D8%B1&ref=search_suggestion_box')).toBe(
      'https://apigw.paziresh24.com/seapi/v1/search/ir?text=&ref=search_suggestion_box',
    );
    expect(url('https://apigw.paziresh24.com/seapi/v1/search/ir?ref=search_suggestion_box')).toBe(
      'https://apigw.paziresh24.com/seapi/v1/search/ir?ref=search_suggestion_box',
    );
    expect(url('https://a.com/x?ref=<b>&page=2&sortBy=clinic_doctor_popular&gender=1')).toBe(
      'https://a.com/x?ref=&page=2&sortBy=clinic_doctor_popular&gender=',
    );
    expect(url('https://a.com/x?سردرد')).toBe('https://a.com/x');
  });

  it('leaves urls without query untouched', () => {
    const out = scrubPayload({
      transactions: [{ context: { page: { url: 'https://www.paziresh24.com/dr/x' } }, spans: [{ name: 'GET /api/a' }] }],
    });
    expect(out.transactions[0].context.page.url).toBe('https://www.paziresh24.com/dr/x');
    expect(out.transactions[0].spans[0].name).toBe('GET /api/a');
  });
});
