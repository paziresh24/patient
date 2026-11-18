import { act, fireEvent, render, screen } from '@testing-library/react';
import { ChatsNotificationsSheet } from './chatsNotificationsSheet';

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

test('«بعداً» closes it for this visit; the next visit asks again', () => {
  const first = render(<ChatsNotificationsSheet active />);
  act(() => {
    fireEvent.click(screen.getByText('بعداً'));
  });
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  first.rerender(<ChatsNotificationsSheet active={false} />);
  first.rerender(<ChatsNotificationsSheet active />);
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  first.unmount();
  render(<ChatsNotificationsSheet active />);
  expect(screen.getByText(TITLE)).toBeInTheDocument();
  expect(mockEnable).not.toHaveBeenCalled();
});

test('after the app answers, the result sheet shows', () => {
  mockPrompt = { canAsk: false, outcome: 'granted' };
  render(<ChatsNotificationsSheet active />);
  expect(screen.getByText('اعلان‌ها روشن شد')).toBeInTheDocument();
});

test('closing the «still off» result does not ask again in the same visit', () => {
  mockPrompt = { canAsk: true, outcome: 'denied' };
  const view = render(<ChatsNotificationsSheet active />);
  expect(screen.getByText('اعلان‌ها خاموش ماند')).toBeInTheDocument();
  mockPrompt = { canAsk: true, outcome: null };
  view.rerender(<ChatsNotificationsSheet active />);
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
});
