jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: jest.fn() }));

import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { renderHook } from '@testing-library/react';
import { DABBEH_ROLLOUT_SLUGS, useDabbehOnProfile, useDabbehTester } from './rollout';

const loggedInAs = (id?: string) =>
  (useUserInfoStore as unknown as jest.Mock).mockImplementation((select: (state: any) => unknown) =>
    select({ isLogin: !!id, info: id ? { id } : {} }),
  );

describe('dabbeh rollout', () => {
  beforeEach(() => window.localStorage.clear());

  it('shows the queue to every visitor of the rollout profile, after mount, and nowhere else', () => {
    loggedInAs(undefined);
    expect(renderHook(() => useDabbehOnProfile(DABBEH_ROLLOUT_SLUGS[0])).result.current).toBe(true);
    expect(renderHook(() => useDabbehOnProfile(encodeURIComponent(DABBEH_ROLLOUT_SLUGS[0]))).result.current).toBe(true);
    expect(renderHook(() => useDabbehOnProfile('دکتر-عبدالمجید-طاهری-0')).result.current).toBe(false);
  });

  it('keeps the test tools from ordinary visitors', () => {
    loggedInAs('7');
    expect(renderHook(() => useDabbehTester('125')).result.current).toBe(false);
    expect(window.localStorage.getItem('dabbeh-opt-in')).toBeNull();
  });

  it('recognises the owner by account and remembers the device for pages that do not know the doctor', () => {
    loggedInAs('125');
    expect(renderHook(() => useDabbehTester('125')).result.current).toBe(true);
    expect(window.localStorage.getItem('dabbeh-opt-in')).toBe('1');
    // My Turns with a seat from before the seat carried the doctor's id
    expect(renderHook(() => useDabbehTester(undefined)).result.current).toBe(true);
  });
});
