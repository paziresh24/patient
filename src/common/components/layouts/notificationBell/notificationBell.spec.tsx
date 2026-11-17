import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { InboxResponse } from '@/common/apis/services/notifications/inbox';
import NotificationBell from './index';

const mockGetInbox = jest.fn();
const mockMarkInboxRead = jest.fn();
const mockMarkAllInboxRead = jest.fn();
const mockRecordInboxClick = jest.fn();
let mockPartnerKey = '';
const mockPush = jest.fn();
let mockIsLogin = true;

jest.mock('@/common/apis/services/notifications/inbox', () => ({
  inboxQueryKey: ['inbox'],
  getInbox: () => mockGetInbox(),
  markInboxRead: (id: string) => mockMarkInboxRead(id),
  markAllInboxRead: () => mockMarkAllInboxRead(),
  recordInboxClick: (id: string) => mockRecordInboxClick(id),
}));
const mockGetSupportInbox = jest.fn();
const mockMarkSupportInboxRead = jest.fn();
jest.mock('@/common/apis/services/notifications/supportInbox', () => ({
  supportInboxQueryKey: ['support-inbox'],
  getSupportInbox: () => mockGetSupportInbox(),
  markSupportInboxRead: () => mockMarkSupportInboxRead(),
}));
jest.mock('@/common/hooks/useCustomize', () => ({
  __esModule: true,
  default: (selector: (state: unknown) => unknown) => selector({ customize: { partnerKey: mockPartnerKey } }),
}));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (selector: (state: unknown) => unknown) =>
    selector({ info: { id: 'u1', is_doctor: true }, isLogin: mockIsLogin }),
}));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: jest.fn() }) }));
jest.mock('next/router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/common/components/atom/modal', () => ({
  __esModule: true,
  default: ({ isOpen, title, children }: { isOpen: boolean; title: string; children: React.ReactNode }) =>
    isOpen ? (
      <div role="dialog" aria-label={title}>
        {children}
      </div>
    ) : null,
}));

const inbox: InboxResponse = {
  items: [
    { id: 'a', title: 'نوبت جدید ثبت شد', body: 'بیمار برای فردا نوبت گرفت', url: '/dashboard', created_at: '2026-09-24T10:00:00Z', read: false },
    { id: 'b', title: 'پیام قدیمی', body: '', url: null, created_at: '2026-09-23T10:00:00Z', read: true },
  ],
  unread_count: 1,
  next_cursor: null,
};

function renderBell() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotificationBell />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockIsLogin = true;
  mockPartnerKey = '';
  mockMarkAllInboxRead.mockResolvedValue(undefined);
  mockRecordInboxClick.mockResolvedValue(undefined);
  mockGetInbox.mockResolvedValue(inbox);
  mockMarkInboxRead.mockResolvedValue(undefined);
  mockGetSupportInbox.mockResolvedValue([]);
  mockMarkSupportInboxRead.mockResolvedValue(undefined);
});

describe('NotificationBell', () => {
  it('renders nothing for a logged-out user', () => {
    mockIsLogin = false;
    const { container } = renderBell();
    expect(container).toBeEmptyDOMElement();
    expect(mockGetInbox).not.toHaveBeenCalled();
  });

  it('is hidden on partner sites', () => {
    mockPartnerKey = 'some-university';
    const { container } = renderBell();
    expect(container).toBeEmptyDOMElement();
    expect(mockGetInbox).not.toHaveBeenCalled();
  });

  it('shows the unread badge', async () => {
    renderBell();
    expect(screen.getByRole('button', { name: 'اعلان‌ها' })).toBeInTheDocument();
    expect(await screen.findByText('1')).toBeInTheDocument();
  });

  it('caps the badge at +۹۹', async () => {
    mockGetInbox.mockResolvedValue({ ...inbox, unread_count: 150 });
    renderBell();
    expect(await screen.findByText('+۹۹')).toBeInTheDocument();
  });

  it('lists only unread messages by default', async () => {
    renderBell();
    await screen.findByText('1');
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));

    expect(screen.getByRole('dialog', { name: 'اعلان‌ها' })).toBeInTheDocument();
    expect(screen.getByText('نوبت جدید ثبت شد')).toBeInTheDocument();
    expect(screen.getByText('بیمار برای فردا نوبت گرفت')).toBeInTheDocument();
    expect(screen.queryByText('پیام قدیمی')).not.toBeInTheDocument();
  });

  it('reveals read messages under «قبلی» on demand', async () => {
    renderBell();
    await screen.findByText('1');
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
    fireEvent.click(screen.getByRole('button', { name: 'مشاهده‌ی اعلان‌های قبلی' }));

    expect(screen.getByRole('region', { name: 'اعلان‌های قبلی' })).toHaveTextContent('پیام قدیمی');
    expect(screen.getByRole('region', { name: 'اعلان‌های جدید' })).toHaveTextContent('نوبت جدید ثبت شد');
    expect(screen.queryByRole('button', { name: 'مشاهده‌ی اعلان‌های قبلی' })).not.toBeInTheDocument();
  });

  it('hides earlier messages again when reopened', async () => {
    renderBell();
    await screen.findByText('1');
    const bell = screen.getByRole('button', { name: 'اعلان‌ها' });
    fireEvent.click(bell);
    fireEvent.click(screen.getByRole('button', { name: 'مشاهده‌ی اعلان‌های قبلی' }));
    fireEvent.click(bell);

    expect(screen.queryByText('پیام قدیمی')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'مشاهده‌ی اعلان‌های قبلی' })).toBeInTheDocument();
  });

  it('shows the empty state when everything is read', async () => {
    mockGetInbox.mockResolvedValue({ items: [inbox.items[1]], unread_count: 0, next_cursor: null });
    renderBell();
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
    expect(await screen.findByText('اعلان جدیدی ندارید')).toBeInTheDocument();
    expect(screen.queryByText('خواندن همه')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'مشاهده‌ی اعلان‌های قبلی' }));
    expect(screen.getByText('پیام قدیمی')).toBeInTheDocument();
  });

  it('has no «قبلی» button when there is nothing read', async () => {
    mockGetInbox.mockResolvedValue({ items: [], unread_count: 0, next_cursor: null });
    renderBell();
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
    expect(await screen.findByText('اعلان جدیدی ندارید')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'مشاهده‌ی اعلان‌های قبلی' })).not.toBeInTheDocument();
  });

  it('marks an unread item read and navigates to its url', async () => {
    renderBell();
    await screen.findByText('1');
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
    fireEvent.click(screen.getByText('نوبت جدید ثبت شد'));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard'));
    expect(mockMarkInboxRead).toHaveBeenCalledWith('a');
  });

  it('does not re-mark an already read item', async () => {
    renderBell();
    await screen.findByText('1');
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
    fireEvent.click(screen.getByRole('button', { name: 'مشاهده‌ی اعلان‌های قبلی' }));
    fireEvent.click(screen.getByText('پیام قدیمی'));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mockMarkInboxRead).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('still navigates when mark-read fails', async () => {
    mockMarkInboxRead.mockRejectedValue(new Error('offline'));
    renderBell();
    await screen.findByText('1');
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
    fireEvent.click(screen.getByText('نوبت جدید ثبت شد'));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard'));
  });

  it('marks everything read with «خواندن همه» and refetches', async () => {
    renderBell();
    await screen.findByText('1');
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
    fireEvent.click(screen.getByText('خواندن همه'));

    await waitFor(() => expect(mockMarkAllInboxRead).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockGetInbox).toHaveBeenCalledTimes(2));
    expect(mockMarkInboxRead).not.toHaveBeenCalled();
  });

  it('records every click, before navigating', async () => {
    renderBell();
    await screen.findByText('1');
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
    fireEvent.click(screen.getByText('نوبت جدید ثبت شد'));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard'));
    expect(mockRecordInboxClick).toHaveBeenCalledWith('a');
    expect(mockRecordInboxClick.mock.invocationCallOrder[0]).toBeLessThan(mockPush.mock.invocationCallOrder[0]);
  });

  it('records clicks on already read items too', async () => {
    renderBell();
    await screen.findByText('1');
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
    fireEvent.click(screen.getByRole('button', { name: 'مشاهده‌ی اعلان‌های قبلی' }));
    fireEvent.click(screen.getByText('پیام قدیمی'));

    await waitFor(() => expect(mockRecordInboxClick).toHaveBeenCalledWith('b'));
    expect(mockMarkInboxRead).not.toHaveBeenCalled();
  });

  describe('with a cut-off body', () => {
    beforeEach(() => {
      jest.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(100);
      jest.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(40);
    });
    afterEach(() => jest.restoreAllMocks());

    it('opens the full text instead of navigating, then goes on from «مشاهده»', async () => {
      renderBell();
      await screen.findByText('1');
      fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
      fireEvent.click(screen.getByText('نوبت جدید ثبت شد'));

      expect(await screen.findByRole('button', { name: 'مشاهده' })).toBeInTheDocument();
      await waitFor(() => expect(mockMarkInboxRead).toHaveBeenCalledWith('a'));
      expect(mockRecordInboxClick).toHaveBeenCalledTimes(1);
      expect(mockPush).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'مشاهده' }));
      expect(mockPush).toHaveBeenCalledWith('/dashboard');
      expect(mockRecordInboxClick).toHaveBeenCalledTimes(1);
    });

    it('goes back to the list', async () => {
      renderBell();
      await screen.findByText('1');
      fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
      fireEvent.click(screen.getByText('نوبت جدید ثبت شد'));
      fireEvent.click(await screen.findByRole('button', { name: 'بازگشت' }));

      expect(screen.queryByRole('button', { name: 'مشاهده' })).not.toBeInTheDocument();
      expect(screen.getByText('خواندن همه')).toBeInTheDocument();
    });
  });
});

describe('NotificationBell — support category', () => {
  const supportItem = {
    id: 'support:7',
    title: 'پشتیبانی',
    body: 'پاسخ شما ثبت شد',
    url: '/_/support/chats/55/',
    created_at: '2026-09-25T10:00:00Z',
    read: false,
    category: 'support' as const,
  };

  it('counts support among the unread ones and lists it with the site\'s notifications', async () => {
    mockGetSupportInbox.mockResolvedValue([supportItem]);
    renderBell();
    expect(await screen.findByText('2')).toBeInTheDocument(); // 1 site + 1 support
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
    expect(screen.getByText('نوبت جدید ثبت شد')).toBeInTheDocument();
    expect(screen.getByText('پاسخ شما ثبت شد')).toBeInTheDocument();
  });

  it('has a «پشتیبانی» category that shows only support, and says so when it is empty', async () => {
    mockGetSupportInbox.mockResolvedValue([supportItem]);
    renderBell();
    await screen.findByText('2');
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
    fireEvent.click(screen.getByRole('tab', { name: /پشتیبانی/ }));
    expect(screen.getByText('پاسخ شما ثبت شد')).toBeInTheDocument();
    expect(screen.queryByText('نوبت جدید ثبت شد')).not.toBeInTheDocument();
  });

  it('shows the empty support category with its own words', async () => {
    renderBell();
    await screen.findByText('1');
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
    fireEvent.click(screen.getByRole('tab', { name: 'پشتیبانی' }));
    await waitFor(() => expect(screen.getByText(/وقتی پشتیبانی به درخواست‌هایتان پاسخ بدهد/)).toBeInTheDocument());
  });

  it('opens the request and marks support\'s notifications read when one is chosen', async () => {
    mockGetSupportInbox.mockResolvedValue([supportItem]);
    renderBell();
    await screen.findByText('2');
    fireEvent.click(screen.getByRole('button', { name: 'اعلان‌ها' }));
    fireEvent.click(screen.getByText('پاسخ شما ثبت شد'));
    await waitFor(() => expect(mockMarkSupportInboxRead).toHaveBeenCalledTimes(1));
    expect(mockMarkInboxRead).not.toHaveBeenCalled(); // the site's inbox is not touched
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/_/support/chats/55/'));
  });

  it('keeps the site\'s inbox when support is down', async () => {
    mockGetSupportInbox.mockRejectedValue(new Error('down'));
    renderBell();
    expect(await screen.findByText('1')).toBeInTheDocument();
  });
});
