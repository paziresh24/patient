import fs from 'fs';
import path from 'path';
import { getSpecialtyIcon } from '@/modules/search/functions/specialtyIcon';
import { getSpecialtyLineIcon } from './specialtyLineIcon';

const slugs = fs
  .readdirSync(path.join(process.cwd(), 'public/specialties'))
  .filter(f => f.endsWith('.webp'))
  .map(f => f.replace(/\.webp$/, ''));

describe('getSpecialtyLineIcon', () => {
  it('every specialty that has a curated picture has an outline icon file too', () => {
    expect(slugs.length).toBeGreaterThan(30);
    for (const slug of slugs) {
      const url = `/s/tehran/${slug}/`;
      expect(getSpecialtyIcon(url)).toBeTruthy();
      const src = getSpecialtyLineIcon(url);
      expect(src).toBe(`/images/specialty-line/${slug}.svg`);
      expect(fs.existsSync(path.join(process.cwd(), 'public', src as string))).toBe(true);
    }
  });

  it('gives nothing for a non-specialty route (the standard glyph is used then)', () => {
    expect(getSpecialtyLineIcon(undefined)).toBeUndefined();
    expect(getSpecialtyLineIcon('/s/tehran/')).toBeUndefined();
    expect(getSpecialtyLineIcon('/dr/someone/')).toBeUndefined();
    expect(getSpecialtyLineIcon('/s/tehran/unknown-group/')).toBeUndefined();
  });
});
