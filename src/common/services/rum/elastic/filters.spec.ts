import { scrubPayload } from './filters';

const httpUrl = (u: string) =>
  scrubPayload({ transactions: [{ spans: [{ name: 'GET x', context: { http: { url: u } } }] }] }).transactions[0].spans[0]
    .context.http.url;

describe('scrubPayload', () => {
  it('drops query values and hash; keeps known parameter names on our own urls', () => {
    const out = scrubPayload({
      transactions: [
        {
          context: { page: { url: 'https://www.paziresh24.com/s/?text=سردرد#x', referer: 'https://g.com/?q=1' } },
          spans: [
            {
              name: 'GET https://apigw.paziresh24.com/v1/search?text=abc&city=1',
              context: { http: { url: 'https://apigw.paziresh24.com/v1/search?text=abc&city=1' } },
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
    expect(out.errors[0].context.page).toEqual({ url: 'https://www.paziresh24.com/dr/x/', referer: 'https://a.com/' });
  });

  it('tells a semantic (text) search from a plain listing', () => {
    expect(httpUrl('https://apigw.paziresh24.com/seapi/v1/search/ir?text=%D8%B3%D8%B1&ref=search_suggestion_box')).toBe(
      'https://apigw.paziresh24.com/seapi/v1/search/ir?text=&ref=search_suggestion_box',
    );
    expect(httpUrl('https://apigw.paziresh24.com/seapi/v1/search/ir?ref=search_suggestion_box')).toBe(
      'https://apigw.paziresh24.com/seapi/v1/search/ir?ref=search_suggestion_box',
    );
  });

  it('drops an empty text= (a plain listing is not a text search)', () => {
    expect(
      httpUrl('https://apigw.paziresh24.com/seapi/v1/search/ir?turn_type=consult&ref=profile_substitute_doctor&text='),
    ).toBe('https://apigw.paziresh24.com/seapi/v1/search/ir?turn_type=consult&ref=profile_substitute_doctor');
    expect(httpUrl('https://apigw.paziresh24.com/seapi/v1/search/ir?text=+%20')).toBe(
      'https://apigw.paziresh24.com/seapi/v1/search/ir',
    );
    expect(httpUrl('https://www.paziresh24.com/s/?text=&text=abc')).toBe('https://www.paziresh24.com/s/?text=');
  });

  it('drops unknown keys, bare keys and numeric keys (a phone number must never pass)', () => {
    expect(httpUrl('https://www.paziresh24.com/x?09121234567')).toBe('https://www.paziresh24.com/x');
    expect(httpUrl('https://www.paziresh24.com/x?09121234567=1&abc=2&gender=1')).toBe('https://www.paziresh24.com/x');
  });

  it('keeps only allowlisted values; anything else becomes other', () => {
    expect(httpUrl('https://www.paziresh24.com/x?ref=09121234567&page=abc&sortBy=rate&freeturn=1')).toBe(
      'https://www.paziresh24.com/x?ref=other&page=other&sortBy=rate&freeturn=1',
    );
    expect(httpUrl('https://www.paziresh24.com/x?page=12&text=a&text=b')).toBe('https://www.paziresh24.com/x?page=12&text=');
  });

  it('strips the whole query on any other host', () => {
    expect(httpUrl('https://a.com/x?text=1&ref=search_suggestion_box')).toBe('https://a.com/x');
    expect(httpUrl('https://evilpaziresh24.com/x?text=1')).toBe('https://evilpaziresh24.com/x');
    expect(httpUrl('https://paziresh24.com.evil.io/x?text=1')).toBe('https://paziresh24.com.evil.io/x');
  });

  it('leaves urls without query untouched', () => {
    const out = scrubPayload({
      transactions: [{ context: { page: { url: 'https://www.paziresh24.com/dr/x' } }, spans: [{ name: 'GET /api/a' }] }],
    });
    expect(out.transactions[0].context.page.url).toBe('https://www.paziresh24.com/dr/x');
    expect(out.transactions[0].spans[0].name).toBe('GET /api/a');
  });
});
