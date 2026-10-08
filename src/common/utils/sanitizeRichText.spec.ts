import { sanitizeRichText } from './sanitizeRichText';

describe('sanitizeRichText', () => {
  it('strips the live payload shape stored in production (img onerror)', () => {
    const out = sanitizeRichText('<p><img src="x" alt="" /><img src=x onerror=alert(origin)></p>');

    expect(out).not.toContain('onerror');
    expect(out).toContain('<img src="x"');
    expect(out).toContain('<p>');
  });

  it.each([
    ['<script>alert(1)</script>', '<script'],
    ['<svg onload="window.p=1"></svg>', 'onload'],
    ['<a href="javascript:window.p=1">x</a>', 'javascript:'],
    ['<iframe src="data:text/html,<script>window.p=1</script>"></iframe>', '<iframe'],
    ['<img src=x onerror="window.__xss_proof=document.domain">', 'onerror'],
  ])('strips active content: %s', (payload, forbidden) => {
    expect(sanitizeRichText(payload)).not.toContain(forbidden);
  });

  it('keeps legitimate rich text the panel editor produces', () => {
    const bio = '<p>سلام <strong>دکتر</strong></p><ul><li>عضو سازمان نظام پزشکی</li></ul><h3>ساعات کاری</h3>';

    const out = sanitizeRichText(bio);

    expect(out).toContain('<strong>دکتر</strong>');
    expect(out).toContain('<li>عضو سازمان نظام پزشکی</li>');
    expect(out).toContain('<h3>ساعات کاری</h3>');
  });

  it('handles null and empty input', () => {
    expect(sanitizeRichText(null)).toBe('');
    expect(sanitizeRichText('')).toBe('');
  });
});
