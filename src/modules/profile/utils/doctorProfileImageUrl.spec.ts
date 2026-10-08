import {
  canPreviewDoctorProfileImage,
  defaultDoctorProfileImageUrl,
  displayedDoctorProfileImageUrl,
  NO_DOCTOR_PROFILE_IMAGE,
  NO_DOCTOR_PROFILE_IMAGE_MEN,
  NO_DOCTOR_PROFILE_IMAGE_WOMEN,
  resolveDoctorProfileImageUrl,
  resolveDoctorProfileLcpImageUrl,
  toDoctorProfileLightboxSrc,
} from '@/modules/profile/utils/doctorProfileImageUrl';

describe('doctorProfileImageUrl', () => {
  it('uses full pic URL for OG', () => {
    expect(resolveDoctorProfileImageUrl({ user_id: '12345' }, null)).toBe(
      'https://pic.paziresh24.com/api/image/12345',
    );
  });

  it('uses thumb pic URL for LCP avatar', () => {
    expect(resolveDoctorProfileLcpImageUrl({ user_id: '12345' }, null)).toBe(
      'https://pic.paziresh24.com/api/image/12345?p=thumb',
    );
  });

  it('falls back to page user id', () => {
    expect(resolveDoctorProfileLcpImageUrl(undefined, '99')).toBe(
      'https://pic.paziresh24.com/api/image/99?p=thumb',
    );
  });

  it('uses men noimage when user id and image are missing', () => {
    expect(resolveDoctorProfileImageUrl({}, null)).toBe(NO_DOCTOR_PROFILE_IMAGE_MEN);
    expect(resolveDoctorProfileLcpImageUrl({ image: '' }, null)).toBe(NO_DOCTOR_PROFILE_IMAGE_MEN);
  });

  it('uses women noimage when gender is female and photo is missing', () => {
    expect(resolveDoctorProfileImageUrl({ gender: 2 }, null)).toBe(NO_DOCTOR_PROFILE_IMAGE_WOMEN);
    expect(defaultDoctorProfileImageUrl(2)).toBe(NO_DOCTOR_PROFILE_IMAGE_WOMEN);
  });

  it('replaces placeholder image fields with the gender default', () => {
    expect(resolveDoctorProfileImageUrl({ image: '/api/getImage/p24/search-men/noimage.png' }, null)).toBe(
      NO_DOCTOR_PROFILE_IMAGE_MEN,
    );
    expect(
      resolveDoctorProfileImageUrl(
        { image: 'https://cdn.paziresh24.com/getImage/p24/search-women/noimage.png', gender: 2 },
        null,
      ),
    ).toBe(NO_DOCTOR_PROFILE_IMAGE_WOMEN);
  });

  it('swaps to the default after a load failure', () => {
    expect(displayedDoctorProfileImageUrl('https://pic.paziresh24.com/api/image/9', 1, true)).toBe(
      NO_DOCTOR_PROFILE_IMAGE_MEN,
    );
    expect(displayedDoctorProfileImageUrl('', 2)).toBe(NO_DOCTOR_PROFILE_IMAGE_WOMEN);
  });

  it('strips thumb query for lightbox', () => {
    expect(toDoctorProfileLightboxSrc('https://pic.paziresh24.com/api/image/12345?p=thumb')).toBe(
      'https://pic.paziresh24.com/api/image/12345',
    );
  });

  it('leaves non-pic URLs unchanged for lightbox', () => {
    expect(toDoctorProfileLightboxSrc('https://cdn.example.com/doc.jpg')).toBe('https://cdn.example.com/doc.jpg');
  });

  it('blocks empty and placeholder images from preview', () => {
    expect(canPreviewDoctorProfileImage('')).toBe(false);
    expect(canPreviewDoctorProfileImage(NO_DOCTOR_PROFILE_IMAGE)).toBe(false);
    expect(canPreviewDoctorProfileImage(NO_DOCTOR_PROFILE_IMAGE_WOMEN)).toBe(false);
    expect(canPreviewDoctorProfileImage('https://pic.paziresh24.com/api/image/1')).toBe(true);
  });
});
