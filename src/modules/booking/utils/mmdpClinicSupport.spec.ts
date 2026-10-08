import { CENTERS } from '@/common/types/centers';
import {
  MMDP24_CLINIC_SUPPORT_SLUGS,
  normalizeBookingSlug,
  shouldShowMmdpClinicSupport,
} from './mmdpClinicSupport';

describe('shouldShowMmdpClinicSupport', () => {
  it.each([...MMDP24_CLINIC_SUPPORT_SLUGS])('shows for allowlisted clinic slug %s', slug => {
    expect(shouldShowMmdpClinicSupport(slug, '408')).toBe(true);
  });

  it('accepts URL-encoded allowlisted slug', () => {
    expect(shouldShowMmdpClinicSupport(encodeURIComponent(MMDP24_CLINIC_SUPPORT_SLUGS[1]), '408')).toBe(true);
  });

  it('hides for other doctors', () => {
    expect(shouldShowMmdpClinicSupport('دکتر-علی-تست-1', '408')).toBe(false);
  });

  it('hides for online visit / consult center even when allowlisted', () => {
    expect(shouldShowMmdpClinicSupport(MMDP24_CLINIC_SUPPORT_SLUGS[0], CENTERS.CONSULT)).toBe(false);
  });

  it('hides without center', () => {
    expect(shouldShowMmdpClinicSupport(MMDP24_CLINIC_SUPPORT_SLUGS[0], undefined)).toBe(false);
    expect(shouldShowMmdpClinicSupport(MMDP24_CLINIC_SUPPORT_SLUGS[0], null)).toBe(false);
    expect(shouldShowMmdpClinicSupport(MMDP24_CLINIC_SUPPORT_SLUGS[0], '')).toBe(false);
  });
});

describe('normalizeBookingSlug', () => {
  it('decodes percent-encoding', () => {
    expect(normalizeBookingSlug(encodeURIComponent(MMDP24_CLINIC_SUPPORT_SLUGS[0]))).toBe(MMDP24_CLINIC_SUPPORT_SLUGS[0]);
  });
});
