import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NotificationsPanel } from './NotificationsPanel';

const mockUpdate = jest.fn();
const mockEnable = jest.fn();
let mockPhone = { capable: true, enabled: false, settings: true };

const prefs = {
  push_paused: false,
  quiet_hours: null,
  channels: [],
  origins: [],
};

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {} }));
jest.mock('@/common/apis/services/notifications/inbox', () => ({
  notificationPreferencesQueryKey: ['notification-preferences'],
  getNotificationPreferences: () => Promise.resolve(prefs),
  updateNotificationPreferences: (patch: unknown) => {
    mockUpdate(patch);
    return Promise.resolve(prefs);
  },
}));
jest.mock('../../utils/settingsSyncHandlers', () => ({ syncNotificationPrefs: (patch: unknown) => mockUpdate(patch) }));
jest.mock('./ChatSmsSection', () => ({ ChatSmsSection: () => null }));
jest.mock('./AppointmentSms', () => ({ AppointmentSmsSection: () => null }));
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

test('inside the app without permission the switch is off and turning it on asks Android', async () => {
  renderPanel();
  const receive = await screen.findByLabelText('دریافت اعلان‌ها');
  expect(receive).not.toBeChecked();
  expect(screen.getByText('برای روشن شدن، اجازهٔ اعلان لازم است')).toBeInTheDocument();
  expect(screen.queryByText('صدا و لرزش')).not.toBeInTheDocument();
  fireEvent.click(receive);
  expect(mockEnable).toHaveBeenCalled();
  expect(mockUpdate).not.toHaveBeenCalled();
});

test('with permission the switch is the account pause', async () => {
  mockPhone = { capable: true, enabled: true, settings: true };
  renderPanel();
  const receive = await screen.findByLabelText('دریافت اعلان‌ها');
  expect(receive).toBeChecked();
  expect(screen.getByText('صدا و لرزش')).toBeInTheDocument();
  fireEvent.click(receive);
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith({ push_paused: true }));
  expect(mockEnable).not.toHaveBeenCalled();
});

test('outside the app the switch only pauses and resumes the account', async () => {
  mockPhone = { capable: false, enabled: false, settings: false };
  renderPanel();
  const receive = await screen.findByLabelText('دریافت اعلان‌ها');
  expect(receive).toBeChecked();
  expect(screen.queryByText('صدا و لرزش')).not.toBeInTheDocument();
  fireEvent.click(receive);
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith({ push_paused: true }));
  expect(mockEnable).not.toHaveBeenCalled();
});
