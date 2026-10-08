import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { NotificationsSection } from './notificationsSection';

const mockMarkInboxRead = jest.fn();
const mockRecordInboxClick = jest.fn();
const mockOpenSheet = jest.fn();
const mockPush = jest.fn();
let mockSheetOpen = false;

jest.mock('next/router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('@/common/apis/services/notifications/inbox', () => ({
  inboxQueryKey: ['inbox'],
  notificationsApiConfigured: () => true,
  markInboxRead: (id: string) => mockMarkInboxRead(id),
  recordInboxClick: (id: string) => mockRecordInboxClick(id),
}));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (selector: (state: unknown) => unknown) => selector({ info: { id: 'u1' } }),
}));
jest.mock('../store/selectedDate', () => ({
  useSelectedDateStore: (selector: (state: unknown) => unknown) => selector({ selectedDate: '2026-09-24' }),
}));
jest.mock('../hooks/useSheetRoute', () => ({
  useSheetRoute: () => ({ open: mockSheetOpen, openSheet: mockOpenSheet }),
}));
jest.mock('../hooks/doctorHomeSheetLayout', () => ({ useSheetDrawerProps: () => ({}) }));
jest.mock('../utils/analytics', () => ({ sendDoctorHomeEvent: jest.fn() }));
jest.mock('./feedContentSwap', () => ({ FeedStaggerItem: ({ children }: { children: ReactNode }) => <>{children}</> }));
jest.mock('./DsDrawer', () => ({
  DsDrawer: ({ title, children }: { title: string; children: ReactNode }) => (
    <div data-testid="drawer" aria-label={title}>
      {children}
    </div>
  ),
}));

const items = [
  { id: 'n1', title: 'نوبت جدید ثبت شد', description: 'بیمار برای فردا نوبت گرفت', created_at: '2026-09-24T10:00:00Z' },
];

const client = new QueryClient();
const ui = () => (
  <QueryClientProvider client={client}>
    <NotificationsSection items={items} />
  </QueryClientProvider>
);

beforeEach(() => {
  jest.clearAllMocks();
  mockSheetOpen = false;
  mockMarkInboxRead.mockResolvedValue(undefined);
  mockRecordInboxClick.mockResolvedValue(undefined);
});

describe('NotificationsSection', () => {
  it('marks a notification read only after its sheet closes', async () => {
    const { rerender } = render(ui());
    fireEvent.click(screen.getByRole('button', { name: /نوبت جدید ثبت شد/ }));
    expect(mockOpenSheet).toHaveBeenCalledWith({ notification_id: 'n1' });
    // Opening the detail sheet counts as a click right away; read waits for close.
    expect(mockRecordInboxClick).toHaveBeenCalledWith('n1');

    // Route-driven sheet opens on the next render; nothing is marked yet.
    mockSheetOpen = true;
    rerender(ui());
    expect(mockMarkInboxRead).not.toHaveBeenCalled();

    mockSheetOpen = false;
    rerender(ui());
    await waitFor(() => expect(mockMarkInboxRead).toHaveBeenCalledWith('n1'));
    expect(mockMarkInboxRead).toHaveBeenCalledTimes(1);
  });

  it('does not mark anything before the sheet has actually opened', () => {
    const { rerender } = render(ui());
    fireEvent.click(screen.getByRole('button', { name: /نوبت جدید ثبت شد/ }));
    rerender(ui());
    expect(mockMarkInboxRead).not.toHaveBeenCalled();
  });

  it('keeps the open sheet mounted after its item leaves the list', () => {
    const { rerender } = render(ui());
    fireEvent.click(screen.getByRole('button', { name: /نوبت جدید ثبت شد/ }));
    mockSheetOpen = true;
    rerender(
      <QueryClientProvider client={client}>
        <NotificationsSection items={[]} />
      </QueryClientProvider>,
    );
    expect(screen.getByTestId('drawer')).toHaveTextContent('بیمار برای فردا نوبت گرفت');
  });

  it('renders nothing without unread notifications', () => {
    const { container } = render(
      <QueryClientProvider client={client}>
        <NotificationsSection items={[]} />
      </QueryClientProvider>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('opens a linked notification directly and marks it read', async () => {
    const linked = [{ ...items[0], id: 'n2', url: '/dashboard/appointments' }];
    render(
      <QueryClientProvider client={client}>
        <NotificationsSection items={linked} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /نوبت جدید ثبت شد، باز کردن/ }));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/appointments'));
    expect(mockMarkInboxRead).toHaveBeenCalledWith('n2');
    expect(mockRecordInboxClick).toHaveBeenCalledWith('n2');
    expect(mockOpenSheet).not.toHaveBeenCalled();
  });

  it('still follows the link when mark-read fails', async () => {
    mockMarkInboxRead.mockRejectedValue(new Error('offline'));
    const linked = [{ ...items[0], id: 'n3', url: '/dashboard/appointments' }];
    render(
      <QueryClientProvider client={client}>
        <NotificationsSection items={linked} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /باز کردن/ }));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/appointments'));
  });
});
