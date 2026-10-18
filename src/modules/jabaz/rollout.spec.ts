jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: jest.fn() }));

import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { renderHook } from '@testing-library/react';
import { JABAZ_ROLLOUT_SLUGS, useJabazOnProfile, useJabazTester } from './rollout';

const loggedInAs = (id?: string) =>
  (useUserInfoStore as unknown as jest.Mock).mockImplementation((select: (state: any) => unknown) =>
    select({ isLogin: !!id, info: id ? { id } : {} }),
  );

describe('jabaz rollout', () => {
  beforeEach(() => window.localStorage.clear());

  it('shows the queue to every visitor of the rollout profile, after mount, and nowhere else', () => {
    loggedInAs(undefined);
    expect(renderHook(() => useJabazOnProfile(JABAZ_ROLLOUT_SLUGS[0])).result.current).toBe(true);
    expect(renderHook(() => useJabazOnProfile(encodeURIComponent(JABAZ_ROLLOUT_SLUGS[0]))).result.current).toBe(true);
    expect(renderHook(() => useJabazOnProfile('دکتر-عبدالمجید-طاهری-0')).result.current).toBe(false);
  });

  it('keeps the test tools from ordinary visitors', () => {
    loggedInAs('7');
    expect(renderHook(() => useJabazTester('125')).result.current).toBe(false);
    expect(window.localStorage.getItem('jabaz-opt-in')).toBeNull();
  });

  it('recognises the owner by account and remembers the device for pages that do not know the doctor', () => {
    loggedInAs('125');
    expect(renderHook(() => useJabazTester('125')).result.current).toBe(true);
    expect(window.localStorage.getItem('jabaz-opt-in')).toBe('1');
    // My Turns with a seat from before the seat carried the doctor's id
    expect(renderHook(() => useJabazTester(undefined)).result.current).toBe(true);
  });
});
