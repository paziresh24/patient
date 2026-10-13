import { shouldRenderAppSplash } from './appSplash';

describe('shouldRenderAppSplash', () => {
  it('renders only for app builds with the matching native splash', () => {
    expect(shouldRenderAppSplash('/apphome', { application: 'true', version_code: '9100' })).toBe(true);
    expect(shouldRenderAppSplash('/apphome', { application: 'true', version_code: '9002' })).toBe(false);
    expect(shouldRenderAppSplash('/apphome', { application: 'true' })).toBe(false);
    expect(shouldRenderAppSplash('/', { application: 'true', version_code: '9100' })).toBe(false);
  });
});
