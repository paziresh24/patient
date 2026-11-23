import { renderHook } from '@testing-library/react';
import { NATIVE_SUPPORT_PATH, supportChatPath, supportNewRequestPath, useSupportLink } from './supportLink';

describe('support links', () => {
  it('send everyone to the native support', () => {
    expect(renderHook(() => useSupportLink()).result.current).toBe(NATIVE_SUPPORT_PATH);
    expect(NATIVE_SUPPORT_PATH).toBe('/_/support/chats/');
  });

  it('build the new-request form with the support site query (role, fixed category, pre-filled text)', () => {
    expect(supportNewRequestPath()).toBe('/_/support/chats/new/');
    expect(supportNewRequestPath({ department: 3 })).toBe('/_/support/chats/new/?department=3');
    const q = new URLSearchParams(supportNewRequestPath({ department: 5, category: 25, message: 'لطفا تماس بگیرید' }).split('?')[1]);
    expect([q.get('department'), q.get('category'), q.get('message')]).toEqual(['5', '25', 'لطفا تماس بگیرید']);
  });

  it('opens one request by id', () => {
    expect(supportChatPath(4711)).toBe('/_/support/chats/4711/');
  });
});
