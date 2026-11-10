import fs from 'fs';
import path from 'path';
import { getSpecialtyGlyph } from './specialtyLineIcon';

const slugs = fs
  .readdirSync(path.join(process.cwd(), 'public/specialties'))
  .filter(f => f.endsWith('.webp'))
  .map(f => f.replace(/\.webp$/, ''));

describe('getSpecialtyGlyph', () => {
  it('every specialty that has a curated picture has an outline glyph for the chip', () => {
    expect(slugs.length).toBeGreaterThan(30);
    for (const slug of slugs) expect(getSpecialtyGlyph(`/s/tehran/${slug}/`)).toBeTruthy();
  });

  it('the specialties that had a misleading glyph now use the agreed ones', () => {
    const glyph = (slug: string) => getSpecialtyGlyph(`/s/tehran/${slug}/`);
    const distinct = ['orthopedics', 'allergies', 'neurology', 'psychiatry', 'psychology', 'sexual-health', 'corona-virus', 'gastroenterology'].map(glyph);
    expect(new Set(distinct).size).toBe(distinct.length);
  });

  it('gives nothing for a non-specialty route (the standard glyph is used then)', () => {
    expect(getSpecialtyGlyph(undefined)).toBeUndefined();
    expect(getSpecialtyGlyph('/s/tehran/')).toBeUndefined();
    expect(getSpecialtyGlyph('/dr/someone/')).toBeUndefined();
    expect(getSpecialtyGlyph('/s/tehran/unknown-group/')).toBeUndefined();
  });
});
