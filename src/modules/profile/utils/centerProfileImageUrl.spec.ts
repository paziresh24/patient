import {
  displayedCenterProfileImageUrl,
  NO_CENTER_PROFILE_IMAGE,
  resolveCenterProfileImageUrl,
} from '@/modules/profile/utils/centerProfileImageUrl';

const CDN = 'https://cdn.paziresh24.com';

describe('centerProfileImageUrl', () => {
  it('uses the hospital placeholder, never a doctor one', () => {
    expect(NO_CENTER_PROFILE_IMAGE).toBe('https://cdn.paziresh24.com/getImage/p24/search-hospitalclinic/noimage.png');
    expect(NO_CENTER_PROFILE_IMAGE).not.toMatch(/search-(men|women)/);
  });

  describe('displayedCenterProfileImageUrl', () => {
    it('keeps a real centre photo untouched', () => {
      const real = `${CDN}/getImage/p24/search-hospitalclinic/c0212805f91409a5924628818225baf2.jpg`;
      expect(displayedCenterProfileImageUrl(real)).toBe(real);
    });

    it('maps empty / missing to the hospital placeholder', () => {
      expect(displayedCenterProfileImageUrl('')).toBe(NO_CENTER_PROFILE_IMAGE);
      expect(displayedCenterProfileImageUrl(undefined)).toBe(NO_CENTER_PROFILE_IMAGE);
      expect(displayedCenterProfileImageUrl('   ')).toBe(NO_CENTER_PROFILE_IMAGE);
    });

    it('maps any noimage URL (including doctor ones) to the hospital placeholder', () => {
      expect(displayedCenterProfileImageUrl(`${CDN}/getImage/p24/search-hospitalclinic/noimage.png`)).toBe(NO_CENTER_PROFILE_IMAGE);
      expect(displayedCenterProfileImageUrl('https://www.paziresh24.com/api/getImage/p24/search-men/noimage.png')).toBe(
        NO_CENTER_PROFILE_IMAGE,
      );
      expect(displayedCenterProfileImageUrl('/getImage/p24/search-women/noimage.png')).toBe(NO_CENTER_PROFILE_IMAGE);
    });

    it('after a load failure still returns the hospital placeholder (never a doctor)', () => {
      expect(displayedCenterProfileImageUrl(`${CDN}/getImage/p24/search-hospitalclinic/x.jpg`, true)).toBe(NO_CENTER_PROFILE_IMAGE);
    });
  });

  describe('resolveCenterProfileImageUrl (OG / JSON-LD / header)', () => {
    it('prefixes the CDN for relative paths', () => {
      expect(resolveCenterProfileImageUrl('/getImage/p24/search-hospitalclinic/a.jpg', CDN)).toBe(
        `${CDN}/getImage/p24/search-hospitalclinic/a.jpg`,
      );
    });

    it('keeps absolute URLs', () => {
      expect(resolveCenterProfileImageUrl('https://x.test/a.jpg', CDN)).toBe('https://x.test/a.jpg');
    });

    it('falls back to the hospital placeholder when the API gives no image', () => {
      expect(resolveCenterProfileImageUrl(undefined, CDN)).toBe(NO_CENTER_PROFILE_IMAGE);
      expect(resolveCenterProfileImageUrl('', CDN)).toBe(NO_CENTER_PROFILE_IMAGE);
    });

    it('normalises placeholder paths to the single hospital placeholder', () => {
      expect(resolveCenterProfileImageUrl('/getImage/p24/search-hospitalclinic/noimage.png', CDN)).toBe(NO_CENTER_PROFILE_IMAGE);
    });
  });
});
