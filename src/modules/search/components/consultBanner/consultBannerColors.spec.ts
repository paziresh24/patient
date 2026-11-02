import { CONSULT_BANNER_COLORS as c } from './consultBannerColors';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('consult banner colours (colour-blind safe)', () => {
  it('text reads on the bar at AA (≥ 4.5)', () => {
    expect(contrast(c.text, c.background)).toBeGreaterThanOrEqual(4.5);
  });

  it('the bar edge is visible against the page by luminance, not only by hue (≥ 3)', () => {
    expect(contrast(c.border, c.page)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.border, c.background)).toBeGreaterThanOrEqual(3);
  });

  it('the fill alone could NOT separate the bar from the page — that is why the border exists', () => {
    expect(contrast(c.background, c.page)).toBeLessThan(1.3);
  });
});
