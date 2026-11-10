import { getSafeRedirectUrl } from './appAccess';

describe('getSafeRedirectUrl', () => {
  it('keeps site-relative paths and http(s) urls', () => {
    expect(getSafeRedirectUrl('/_/barg/launcher')).toBe('/_/barg/launcher');
    expect(getSafeRedirectUrl(' https://example.com/a ')).toBe('https://example.com/a');
  });

  it('rejects empty values, protocol-relative urls and non-http schemes', () => {
    expect(getSafeRedirectUrl('')).toBeNull();
    expect(getSafeRedirectUrl(null)).toBeNull();
    expect(getSafeRedirectUrl('//evil.com')).toBeNull();
    expect(getSafeRedirectUrl('javascript:alert(1)')).toBeNull();
  });
});
