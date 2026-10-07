import { CENTERS } from '@/common/types/centers';
import {
  MMDP24_CLINIC_SUPPORT_SLUG,
  normalizeBookingSlug,
  shouldShowMmdpClinicSupport,
} from './mmdpClinicSupport';

describe('shouldShowMmdpClinicSupport', () => {
  it('shows only for the target clinic slug + non-consult center', () => {
    expect(shouldShowMmdpClinicSupport(MMDP24_CLINIC_SUPPORT_SLUG, '408')).toBe(true);
  });

  it('accepts URL-encoded slug', () => {
    expect(shouldShowMmdpClinicSupport(encodeURIComponent(MMDP24_CLINIC_SUPPORT_SLUG), '408')).toBe(true);
  });

  it('hides for other doctors', () => {
    expect(shouldShowMmdpClinicSupport('دکتر-علی-تست-1', '408')).toBe(false);
  });

  it('hides for online visit / consult center', () => {
    expect(shouldShowMmdpClinicSupport(MMDP24_CLINIC_SUPPORT_SLUG, CENTERS.CONSULT)).toBe(false);
  });

  it('hides without center', () => {
    expect(shouldShowMmdpClinicSupport(MMDP24_CLINIC_SUPPORT_SLUG, undefined)).toBe(false);
    expect(shouldShowMmdpClinicSupport(MMDP24_CLINIC_SUPPORT_SLUG, null)).toBe(false);
    expect(shouldShowMmdpClinicSupport(MMDP24_CLINIC_SUPPORT_SLUG, '')).toBe(false);
  });
});

describe('normalizeBookingSlug', () => {
  it('decodes percent-encoding', () => {
    expect(normalizeBookingSlug(encodeURIComponent(MMDP24_CLINIC_SUPPORT_SLUG))).toBe(MMDP24_CLINIC_SUPPORT_SLUG);
  });
});
