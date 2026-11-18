import { renderHook, waitFor } from '@testing-library/react';
import { NEW_APP_SHELL_ATTR } from '@/common/utils/newAppShell';
import { tehranMidnight, tehranToday, useHomeWidgetSync } from './useHomeWidgetSync';

const mockSet = jest.fn((_spec: unknown, _kind?: string) => Promise.resolve());
const mockAllBooks = jest.fn((_p: unknown) => Promise.resolve({ today_count: 4, items: [] as unknown[] }));
const mockBooks = jest.fn((_p: unknown) => Promise.resolve({ data: { data: [] as unknown[] } }));
jest.mock('@/common/apis/services/notifications/inbox', () => ({ setHomeWidget: (s: unknown, k?: string) => mockSet(s, k) }));
jest.mock('@/common/apis/services/hami/chatsUnreadCount', () => ({ getChatsUnreadCount: () => Promise.resolve(2) }));
jest.mock('@/common/apis/services/booking/getBooks', () => ({ getBooks: (p: unknown) => mockBooks(p) }));
jest.mock('../apis/upcomingAppointments', () => ({ getAllBooks: (p: unknown) => mockAllBooks(p) }));

const doctor = { id: '7', provider: { centers: [{ id: 'c1' }] } } as never;
const patient = { id: '8' } as never;

beforeEach(() => {
  localStorage.clear();
  [mockSet, mockAllBooks, mockBooks].forEach(m => m.mockClear());
  document.documentElement.setAttribute(NEW_APP_SHELL_ATTR, '');
});

test('doctor in the app: main (today) and chats widgets are sent, then not again while unchanged', async () => {
  renderHook(() => useHomeWidgetSync(true, doctor));
  await waitFor(() => expect(mockSet).toHaveBeenCalledTimes(2));
  expect(mockAllBooks).toHaveBeenCalledWith({ centers: [{ id: 'c1' }], date: tehranToday() });
  expect(mockSet.mock.calls.map(c => c[1])).toEqual([undefined, 'chats']);
  expect(JSON.stringify(mockSet.mock.calls[0][0])).toContain('امروز ۴ نوبت');
  renderHook(() => useHomeWidgetSync(true, doctor));
  document.dispatchEvent(new Event('visibilitychange'));
  await new Promise(r => setTimeout(r, 20));
  expect(mockSet).toHaveBeenCalledTimes(2);
});

test('patient: only the main widget, from their appointments', async () => {
  renderHook(() => useHomeWidgetSync(true, patient));
  await waitFor(() => expect(mockSet).toHaveBeenCalledTimes(1));
  expect(mockBooks).toHaveBeenCalledWith({ return_type: 'book', page: 1 });
  expect(JSON.stringify(mockSet.mock.calls[0][0])).toContain('نوبت فعالی ندارید');
});

test('another user on the same phone is sent at once', async () => {
  renderHook(() => useHomeWidgetSync(true, doctor));
  await waitFor(() => expect(mockSet).toHaveBeenCalledTimes(2));
  renderHook(() => useHomeWidgetSync(true, patient));
  await waitFor(() => expect(mockSet).toHaveBeenCalledTimes(3));
});

test('outside the app or logged out: nothing', async () => {
  renderHook(() => useHomeWidgetSync(false, doctor));
  document.documentElement.removeAttribute(NEW_APP_SHELL_ATTR);
  renderHook(() => useHomeWidgetSync(true, doctor));
  await new Promise(r => setTimeout(r, 20));
  expect(mockSet).not.toHaveBeenCalled();
});

test('Tehran date, not UTC', () => {
  expect(tehranToday(new Date('2026-11-18T21:00:00Z'))).toBe('2026-11-19');
});

test('Tehran midnight', () => {
  expect(new Date(tehranMidnight(Date.parse('2026-11-18T10:00:00Z'))).toISOString()).toBe('2026-11-18T20:30:00.000Z');
  expect(new Date(tehranMidnight(Date.parse('2026-11-18T21:00:00Z'))).toISOString()).toBe('2026-11-19T20:30:00.000Z');
});
