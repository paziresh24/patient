import { allow } from './rateLimit';

describe('allow', () => {
  it('lets calls through up to the limit, then refuses', () => {
    const results = Array.from({ length: 4 }, () => allow('k-limit', 3));
    expect(results).toEqual([true, true, true, false]);
  });
  it('counts keys separately', () => {
    expect(allow('k-a', 1)).toBe(true);
    expect(allow('k-b', 1)).toBe(true);
    expect(allow('k-a', 1)).toBe(false);
  });
});
