import { platformNotificationUrl, SHIRAZE_LAUNCHER_URL } from './links';

describe('platformNotificationUrl', () => {
  it('keeps in-app paths, anchors and paziresh24.com links', () => {
    expect(platformNotificationUrl(null)).toBeNull();
    expect(platformNotificationUrl('  ')).toBeNull();
    expect(platformNotificationUrl('/dashboard/appointments')).toBe('/dashboard/appointments');
    expect(platformNotificationUrl('#feed')).toBe('#feed');
    expect(platformNotificationUrl('https://www.paziresh24.com/_/apps/x/')).toBe('https://www.paziresh24.com/_/apps/x/');
    expect(platformNotificationUrl('https://providers.paziresh24.com/app/')).toBe('https://providers.paziresh24.com/app/');
  });

  it('sends every shiraze.app link to the in-platform launcher', () => {
    for (const url of ['https://shiraze.app/', 'https://shiraze.app/panel?x=1', 'http://www.shiraze.app', 'https://SHIRAZE.APP/y']) {
      expect(platformNotificationUrl(url)).toBe(SHIRAZE_LAUNCHER_URL);
    }
  });

  it('drops anything that leaves paziresh24.com', () => {
    for (const url of [
      'https://example.com/',
      'https://paziresh24.com.evil.com/',
      'https://evilpaziresh24.com/',
      'https://paziresh24.com@evil.com/',
      'https://www.paziresh24.com:8443/',
      'http://www.paziresh24.com/',
      '//evil.com/x',
      '/\\evil.com',
      'javascript:alert(1)',
      'shiraze.app',
    ]) {
      expect(platformNotificationUrl(url)).toBeNull();
    }
  });
});
