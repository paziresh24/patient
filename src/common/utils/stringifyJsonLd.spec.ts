import { stringifyJsonLd } from './stringifyJsonLd';

describe('stringifyJsonLd', () => {
  it('returns empty string for undefined items instead of crashing (search page regression)', () => {
    // JSON.stringify(undefined) is undefined — chaining .replace on it used to
    // blank the whole results page. Seo also skips null slots before calling.
    expect(stringifyJsonLd(undefined)).toBe('');
    expect(stringifyJsonLd(null)).toBe('null');
  });

  it('escapes "<" so a stored "</script>" cannot break out of the ld+json block', () => {
    const out = stringifyJsonLd({ name: '</script><script>alert(origin)</script>' });

    expect(out).not.toContain('</script>');
    expect(out).toContain('\\u003c/script>');
    // semantically identical JSON
    expect(JSON.parse(out)).toEqual({ name: '</script><script>alert(origin)</script>' });
  });

  it('passes ordinary objects through as valid JSON', () => {
    expect(JSON.parse(stringifyJsonLd({ '@type': 'Physician', name: 'دکتر' }))).toEqual({
      '@type': 'Physician',
      name: 'دکتر',
    });
  });
});
