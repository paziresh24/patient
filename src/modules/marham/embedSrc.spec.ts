import { buildMarhamEmbedSrc, marhamShellHrefFromEmbed, MARHAM_ORIGIN } from './embedSrc';

describe('buildMarhamEmbedSrc', () => {
  it('opens the Marham home', () => {
    expect(buildMarhamEmbedSrc(undefined, {})).toBe(`${MARHAM_ORIGIN}/?embed=1`);
  });

  it('keeps a Marham page and its query', () => {
    expect(buildMarhamEmbedSrc(['patient'], { ref: 'p24' })).toBe(
      `${MARHAM_ORIGIN}/patient?ref=p24&embed=1`,
    );
  });

  it('does not leave the Marham site', () => {
    const src = buildMarhamEmbedSrc(['..', 'evil.com'], {});
    expect(new URL(src).origin).toBe(MARHAM_ORIGIN);
  });
});

describe('marhamShellHrefFromEmbed', () => {
  it('keeps the shell on the same page', () => {
    expect(marhamShellHrefFromEmbed('/patient', 'ref=p24&embed=1')).toBe('/marham/patient/?ref=p24');
  });

  it('rejects a path that leaves the site', () => {
    expect(marhamShellHrefFromEmbed('//evil.com', '')).toBeNull();
    expect(marhamShellHrefFromEmbed('/../patient', '')).toBeNull();
  });
});
