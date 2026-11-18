import { act, fireEvent, render, screen } from '@testing-library/react';
import { ASK_AGAIN_MS, ChatsNotificationsSheet, laterIsActive } from './chatsNotificationsSheet';

const mockEnable = jest.fn();
let mockPrompt = { canAsk: true, outcome: null as null | 'granted' | 'denied' };

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {} }));
jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: (pick: (s: unknown) => unknown) => pick({ info: { id: '1' } }) }));
jest.mock('../utils/analytics', () => ({ sendDoctorHomeEvent: jest.fn() }));
jest.mock('../hooks/useNativePushPrompt', () => ({
  useNativePushPrompt: () => ({ ...mockPrompt, enable: mockEnable, dismissOutcome: jest.fn() }),
}));
jest.mock('./DsDrawer', () => ({
  DsDrawer: ({ open, children }: { open?: boolean; children: React.ReactNode }) => (open ? <div role="dialog">{children}</div> : null),
}));

const TITLE = 'پیام‌های تازه را همان لحظه ببینید';

beforeEach(() => {
  mockEnable.mockClear();
  mockPrompt = { canAsk: true, outcome: null };
  window.localStorage.clear();
});

test('on the chat list, without notifications, the sheet asks and its button turns them on', () => {
  render(<ChatsNotificationsSheet active />);
  expect(screen.getByText(TITLE)).toBeInTheDocument();
  fireEvent.click(screen.getByText('روشن کردن اعلان'));
  expect(mockEnable).toHaveBeenCalled();
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
});

test('inside an open chat it waits for the list', () => {
  const { rerender } = render(<ChatsNotificationsSheet active={false} />);
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  rerender(<ChatsNotificationsSheet active />);
  expect(screen.getByText(TITLE)).toBeInTheDocument();
});

test('notifications already on, or no app support: nothing is shown', () => {
  mockPrompt = { canAsk: false, outcome: null };
  render(<ChatsNotificationsSheet active />);
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
});

test('«بعداً» keeps it away for a week, also after a remount', () => {
  const first = render(<ChatsNotificationsSheet active />);
  act(() => {
    fireEvent.click(screen.getByText('بعداً'));
  });
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  first.unmount();
  render(<ChatsNotificationsSheet active />);
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  expect(mockEnable).not.toHaveBeenCalled();
});

test('the week is counted from «بعداً»', () => {
  const now = 1_800_000_000_000;
  expect(laterIsActive(now, String(now - 1000))).toBe(true);
  expect(laterIsActive(now, String(now - ASK_AGAIN_MS))).toBe(false);
  expect(laterIsActive(now, null)).toBe(false);
  expect(laterIsActive(now, 'x')).toBe(false);
});

test('after the app answers, the result sheet shows', () => {
  mockPrompt = { canAsk: false, outcome: 'granted' };
  render(<ChatsNotificationsSheet active />);
  expect(screen.getByText('اعلان‌ها روشن شد')).toBeInTheDocument();
});
