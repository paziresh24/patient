jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
import { APP_SPLASH_DOCTOR_HOME_KEY, shouldRenderAppSplash } from './appSplash';
import { DOCTOR_HOME_INLINE_REDIRECT_SCRIPT } from './doctorDeviceCache';

describe('shouldRenderAppSplash', () => {
  it('renders only for app builds with the matching native splash', () => {
    expect(shouldRenderAppSplash('/apphome', { application: 'true', version_code: '9100' })).toBe(true);
    expect(shouldRenderAppSplash('/apphome', { application: 'true', version_code: '9002' })).toBe(false);
    expect(shouldRenderAppSplash('/apphome', { application: 'true' })).toBe(false);
    expect(shouldRenderAppSplash('/', { application: 'true', version_code: '9100' })).toBe(false);
  });
});

describe('doctor device on an app splash launch', () => {
  const run = (search: string) => {
    const replace = jest.fn();
    const win: Record<string, unknown> = {};
    const fn = new Function('window', 'localStorage', 'location', 'document', 'navigator', DOCTOR_HOME_INLINE_REDIRECT_SCRIPT);
    fn(
      Object.assign(win, { matchMedia: () => ({ matches: true }) }),
      { getItem: () => '1' },
      { pathname: '/apphome/', search, hostname: 'localhost', replace },
      { createElement: () => ({}), head: { appendChild: () => undefined } },
      {},
    );
    return { replace, target: win[APP_SPLASH_DOCTOR_HOME_KEY] };
  };

  it('leaves the navigation to the splash for app builds 9100+', () => {
    expect(run('?application=true&version_code=9100')).toEqual({ replace: expect.any(Function), target: '/_/' });
    expect(run('?application=true&version_code=9100').replace).not.toHaveBeenCalled();
  });

  it('still redirects right away otherwise', () => {
    expect(run('?application=true&version_code=9002').replace).toHaveBeenCalledWith('/_/');
    expect(run('').replace).toHaveBeenCalledWith('/_/');
  });
});
