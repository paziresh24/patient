import { pickDoctorAvatarUrl } from './pickDoctorAvatarUrl';

const CDN = 'https://cdn.paziresh24.com';
const LEGACY = '/getImage/p24/search-women/9dcea5b218a3a0101129a52d63c27d24.jpg';
const PIC = 'https://pic.paziresh24.com/api/image/11820107';

describe('pickDoctorAvatarUrl', () => {
  it('uses the user_id photo even when a legacy image is cached (profile → factor, no reload)', () => {
    expect(pickDoctorAvatarUrl({ userId: 11820107, image: LEGACY, userIdSettled: true, cdnBaseUrl: CDN })).toBe(`${PIC}?p=thumb`);
  });

  it('gives the same photo with an empty cache (after a reload)', () => {
    expect(pickDoctorAvatarUrl({ userId: '11820107', image: undefined, userIdSettled: true, cdnBaseUrl: CDN })).toBe(`${PIC}?p=thumb`);
  });

  it('never shows the legacy photo while the user_id is still loading', () => {
    expect(pickDoctorAvatarUrl({ image: LEGACY, userIdSettled: false, cdnBaseUrl: CDN })).toBeUndefined();
  });

  it('shows a cached pic URL (seeded from the search card) while the user_id is loading', () => {
    expect(pickDoctorAvatarUrl({ image: PIC, userIdSettled: false, cdnBaseUrl: CDN })).toBe(PIC);
  });

  it('falls back to the API image only after the user_id lookup finished without an id', () => {
    expect(pickDoctorAvatarUrl({ image: LEGACY, userIdSettled: true, cdnBaseUrl: CDN })).toBe(`${CDN}${LEGACY}`);
  });

  it('returns nothing when there is no user_id and no image', () => {
    expect(pickDoctorAvatarUrl({ image: '', userIdSettled: true, cdnBaseUrl: CDN })).toBeUndefined();
    expect(pickDoctorAvatarUrl({ userIdSettled: true, cdnBaseUrl: CDN })).toBeUndefined();
  });

  it('treats user_id 0 / empty as unknown', () => {
    expect(pickDoctorAvatarUrl({ userId: '', image: LEGACY, userIdSettled: false })).toBeUndefined();
  });
});
