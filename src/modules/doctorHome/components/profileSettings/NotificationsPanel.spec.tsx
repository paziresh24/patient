import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NotificationsPanel } from './NotificationsPanel';

const mockUpdate = jest.fn();
const mockEnable = jest.fn();
let mockPhone = { capable: true, enabled: false, settings: true };

const prefs = {
  push_paused: false,
  quiet_hours: null,
  channels: [
    { id: 'appointments', name: 'نوبت‌ها', description: 'یادآور، تغییر و لغو نوبت', muted: false },
    { id: 'test', name: '', description: '', muted: true },
  ],
  origins: [
    { key: 'khedmat', muted: false },
    { key: 'claude-e2e', muted: false },
  ],
};

jest.mock('@/common/apis/services/notifications/inbox', () => ({
  notificationPreferencesQueryKey: ['notification-preferences'],
  getNotificationPreferences: () => Promise.resolve(prefs),
  updateNotificationPreferences: (patch: unknown) => {
    mockUpdate(patch);
    return Promise.resolve(prefs);
  },
}));
jest.mock('./AppointmentSms', () => ({ AppointmentSmsSection: () => null }));
jest.mock('@/modules/hamdast/apis/appList', () => ({
  useHamdastAppCatalog: () => ({ data: [{ app_key: 'khedmat', title: 'خدمات و تعرفه‌ها', icon: '' }] }),
}));
jest.mock('../../hooks/useNativePushPrompt', () => ({
  useNativePushPrompt: () => ({ outcome: null, enable: mockEnable, dismissOutcome: jest.fn() }),
}));
jest.mock('../../utils/nativePush', () => ({
  isNativePushCapable: () => mockPhone.capable,
  isNativePushEnabled: () => mockPhone.enabled,
  canOpenNativePushSettings: () => mockPhone.settings,
  nativePushSettingsUrl: () => 'p24push://settings',
}));

const renderPanel = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NotificationsPanel />
    </QueryClientProvider>,
  );

beforeEach(() => {
  mockUpdate.mockClear();
  mockEnable.mockClear();
  mockPhone = { capable: true, enabled: false, settings: true };
});

test('shows phone state, named categories and known apps only', async () => {
  renderPanel();
  expect(await screen.findByText('نوبت‌ها')).toBeInTheDocument();
  expect(screen.getByText('خدمات و تعرفه‌ها')).toBeInTheDocument();
  expect(screen.queryByText('claude-e2e')).not.toBeInTheDocument();
  expect(screen.getAllByText('خاموش')).toHaveLength(2); // phone + quiet hours
  expect(screen.getByText('صدا و لرزش')).toBeInTheDocument();
  fireEvent.click(screen.getByText('روشن کردن اعلان‌ها'));
  expect(mockEnable).toHaveBeenCalled();
});

test('toggles send one-item patches to the service', async () => {
  renderPanel();
  await screen.findByText('نوبت‌ها');
  fireEvent.click(screen.getByLabelText('نوبت‌ها'));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith({ channel: { id: 'appointments', muted: true } }));
  fireEvent.click(screen.getByLabelText('خدمات و تعرفه‌ها'));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith({ origin: { key: 'khedmat', muted: true } }));
  fireEvent.click(screen.getByText('توقف همهٔ اعلان‌ها'));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith({ push_paused: true }));
  fireEvent.click(screen.getAllByText('ساعت سکوت')[1]);
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith({ quiet_hours: { start: '23:00', end: '07:00' } }));
});

test('outside the app the phone section is hidden', async () => {
  mockPhone = { capable: false, enabled: false, settings: false };
  renderPanel();
  await screen.findByText('نوبت‌ها');
  expect(screen.queryByText('اعلان‌ها روی این گوشی')).not.toBeInTheDocument();
});
