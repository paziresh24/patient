import { CONSULT_BANNER_MAX_AGE } from './useConsultBannerDismiss';

describe('useConsultBannerDismiss', () => {
  it('remembers the close for exactly 60 days', () => {
    expect(CONSULT_BANNER_MAX_AGE).toBe(60 * 24 * 60 * 60);
  });
});
