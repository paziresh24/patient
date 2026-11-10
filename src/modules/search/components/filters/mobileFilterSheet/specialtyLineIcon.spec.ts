import { getSpecialtyIcon } from '@/modules/search/functions/specialtyIcon';
import { getSpecialtyGlyph } from './specialtyLineIcon';

const slugs = [
  'orthopedics', 'obstetrics-gynecology', 'ophthalmology', 'gastroenterology', 'urology', 'endocrinology', 'cardiovascular', 'internal', 'dental-oral', 'dermatology',
  'surgery', 'pediatrics', 'psychiatry', 'pulmonology', 'otorhinolaryngology', 'anesthesia-and-intensive-care', 'oncology', 'laboratory-and-imaging', 'general-practitioner', 'nutrition',
  'psychology', 'genetics', 'emergency-medicine', 'palliative-care', 'infectious', 'neurology', 'traditional-medicine', 'rehabilitation', 'corona-virus', 'pharmacology',
  'sexual-health', 'beauty', 'allergies', 'diabetes', 'imaging',
];

describe('getSpecialtyGlyph', () => {
  it('has an outline glyph for every specialty that has a curated picture', () => {
    for (const slug of slugs) {
      const url = `/s/tehran/${slug}/`;
      expect(getSpecialtyIcon(url)).toBeTruthy();
      expect(getSpecialtyGlyph(url)).toBeTruthy();
    }
  });

  it('gives nothing for a non-specialty route (the standard glyph is used then)', () => {
    expect(getSpecialtyGlyph(undefined)).toBeUndefined();
    expect(getSpecialtyGlyph('/s/tehran/')).toBeUndefined();
    expect(getSpecialtyGlyph('/dr/someone/')).toBeUndefined();
    expect(getSpecialtyGlyph('/s/tehran/unknown-group/')).toBeUndefined();
  });
});
