jest.mock('next/config', () => () => ({
  publicRuntimeConfig: { CDN_BASE_URL: 'https://cdn.paziresh24.com' },
  serverRuntimeConfig: {},
}));

// eslint-disable-next-line import/first
import { buildDoctorAvatarSources } from './inviteDoctorAvatar';

describe('invite doctor avatar sources', () => {
  it('falls back to the image the API returned when the pic photo fails (pic answers 404 for some users)', () => {
    expect(buildDoctorAvatarSources('/getImage/p24/search-men/f2bf417f2e38435f538eacb3068e0a20.png', '3477399')).toEqual([
      'https://pic.paziresh24.com/api/image/3477399',
      'https://cdn.paziresh24.com/getImage/p24/search-men/f2bf417f2e38435f538eacb3068e0a20.png',
    ]);
  });

  it('never tries an image URL with no file name', () => {
    expect(buildDoctorAvatarSources('/getImage/p24/search-men/', '3477399')).toEqual(['https://pic.paziresh24.com/api/image/3477399']);
    expect(buildDoctorAvatarSources('/getImage/p24/search-men/')).toEqual([]);
  });
});
