import { renderHook } from '@testing-library/react';
import { NATIVE_SUPPORT_PATH, SUPPORT_SITE_URL, useSupportLink } from './supportLink';

let mockUserId: number | string | undefined;
let mockAllowed: unknown;
jest.mock('@growthbook/growthbook-react', () => ({ useFeatureValue: () => mockAllowed }));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (select: (s: unknown) => unknown) => select({ info: { id: mockUserId } }),
}));

describe('useSupportLink', () => {
  it('sends the listed users to the native support, whatever the id is written as', () => {
    mockAllowed = [111, '222'];
    mockUserId = '111';
    expect(renderHook(() => useSupportLink()).result.current).toBe(NATIVE_SUPPORT_PATH);
    mockUserId = 222;
    expect(renderHook(() => useSupportLink()).result.current).toBe(NATIVE_SUPPORT_PATH);
  });

  it('keeps the support site for everyone else, signed out, or when the flag is missing or malformed', () => {
    mockAllowed = [111];
    mockUserId = 999;
    expect(renderHook(() => useSupportLink()).result.current).toBe(SUPPORT_SITE_URL);
    mockUserId = undefined;
    expect(renderHook(() => useSupportLink()).result.current).toBe(SUPPORT_SITE_URL);
    mockAllowed = undefined;
    mockUserId = 111;
    expect(renderHook(() => useSupportLink()).result.current).toBe(SUPPORT_SITE_URL);
    mockAllowed = 'all';
    expect(renderHook(() => useSupportLink()).result.current).toBe(SUPPORT_SITE_URL);
  });
});
