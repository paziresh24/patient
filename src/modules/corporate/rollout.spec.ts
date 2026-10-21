import { act, renderHook, waitFor } from '@testing-library/react';
import { createHash, webcrypto } from 'crypto';
import { TextEncoder } from 'util';
import { CORPORATE_MEMBER_PHONE_SHA256, CORPORATE_MEMBER_USER_IDS, normalizeIranMobile, useCorporateMember } from './rollout';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

let mockUser: { isLogin: boolean; info: { id?: string; cell?: string; name?: string } } = { isLogin: false, info: {} };
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (selector: (state: unknown) => unknown) => selector(mockUser),
}));

Object.defineProperty(window, 'crypto', { value: webcrypto, configurable: true });
Object.assign(global, { TextEncoder });

// A test number, added next to the real hash only inside this file.
const TEST_PHONE = '09120000000';
const TEST_ID = 'test-user';
const allowed = CORPORATE_MEMBER_PHONE_SHA256 as string[];
const allowedIds = CORPORATE_MEMBER_USER_IDS as string[];

const settle = () => act(() => new Promise(resolve => setTimeout(resolve, 20)));

describe('corporate rollout', () => {
  it('normalises every common way of writing an Iranian mobile number', () => {
    for (const written of ['09121234567', '+989121234567', '00989121234567', '9121234567', '۰۹۱۲۱۲۳۴۵۶۷', '0912 123 4567']) {
      expect(normalizeIranMobile(written)).toBe('09121234567');
    }
  });

  it('lets exactly one account in', () => {
    expect(CORPORATE_MEMBER_PHONE_SHA256).toHaveLength(1);
    expect(CORPORATE_MEMBER_USER_IDS).toHaveLength(1);
    expect(CORPORATE_MEMBER_PHONE_SHA256).not.toContain(sha(normalizeIranMobile('09121234567')));
  });

  describe('useCorporateMember', () => {
    beforeAll(() => {
      allowed.push(sha(TEST_PHONE));
      allowedIds.push(TEST_ID);
    });
    afterAll(() => {
      allowed.splice(allowed.indexOf(sha(TEST_PHONE)), 1);
      allowedIds.splice(allowedIds.indexOf(TEST_ID), 1);
    });

    it('is null when signed out, even for the allowed number', async () => {
      mockUser = { isLogin: false, info: { id: TEST_ID, cell: TEST_PHONE } };
      const { result } = renderHook(() => useCorporateMember());
      await settle();
      expect(result.current).toBeNull();
    });

    it('is null for any other signed-in account', async () => {
      mockUser = { isLogin: true, info: { id: 'other', cell: '09121234567', name: 'سارا' } };
      const { result } = renderHook(() => useCorporateMember());
      await settle();
      expect(result.current).toBeNull();
    });

    it('is null when the number matches but the user id does not', async () => {
      mockUser = { isLogin: true, info: { id: 'other', cell: TEST_PHONE, name: 'محمد' } };
      const { result } = renderHook(() => useCorporateMember());
      await settle();
      expect(result.current).toBeNull();
    });

    it('is null when the user id matches but the number does not', async () => {
      mockUser = { isLogin: true, info: { id: TEST_ID, cell: '09121234567', name: 'محمد' } };
      const { result } = renderHook(() => useCorporateMember());
      await settle();
      expect(result.current).toBeNull();
    });

    it('gives the plan to the allowed account, however its number is written', async () => {
      mockUser = { isLogin: true, info: { id: TEST_ID, cell: '+98 912 000 0000', name: ' محمد ' } };
      const { result } = renderHook(() => useCorporateMember());
      expect(result.current).toBeNull(); // first render matches the server
      await waitFor(() => expect(result.current).not.toBeNull());
      expect(result.current?.firstName).toBe('محمد');
      expect(result.current?.plan).toMatchObject({ kind: 'quota', remaining: 3 });
    });
  });
});
