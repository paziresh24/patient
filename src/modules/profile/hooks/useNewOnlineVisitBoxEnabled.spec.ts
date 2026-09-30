import { useNewOnlineVisitBoxEnabled } from './useNewOnlineVisitBoxEnabled';

describe('useNewOnlineVisitBoxEnabled', () => {
  it('is always on once a slug exists (flag new_onlinevisit_box removed)', () => {
    expect(useNewOnlineVisitBoxEnabled('dr-a')).toBe(true);
    expect(useNewOnlineVisitBoxEnabled('')).toBe(false);
    expect(useNewOnlineVisitBoxEnabled(null)).toBe(false);
    expect(useNewOnlineVisitBoxEnabled(undefined)).toBe(false);
  });
});
