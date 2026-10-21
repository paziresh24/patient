import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AppointmentSmsSection } from './AppointmentSms';

const mockSave = jest.fn();
const mockDelete = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockUpgrade = jest.fn();
let mockQuery: Record<string, string> = {};

const rules = [{ receivers: 'patient', events: 'delete-book', channels: 'sms', content: '<p>نوبت شما لغو شد</p>', objectofcontent: '["refid"]' }];

jest.mock('next/router', () => ({
  useRouter: () => ({ query: mockQuery, push: mockPush, back: mockBack }),
}));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {} }));
jest.mock('@/common/components/layouts/appBar', () => ({ title }: { title: string }) => <h1>{title}</h1>);
jest.mock('../../../../lib/plus/plusClient', () => ({ requirePlusUpgrade: () => mockUpgrade() }));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (selector: (state: unknown) => unknown) => selector({ info: { id: 7, name: 'علی', family: 'رضایی' } }),
}));
jest.mock('../../apis/appointmentNotifications', () => ({
  ...jest.requireActual('../../apis/appointmentNotifications'),
  getSmsRules: () => Promise.resolve(rules),
  getSmsCatalog: () =>
    Promise.resolve({
      events: [
        { name: 'submit-book', Title: 'ثبت نوبت' },
        { name: 'remind-book', Title: 'یادآور نوبت' },
      ],
      receivers: [
        { name: 'patient', Title: 'بیمار' },
        { name: 'assistant', Title: 'منشی' },
      ],
    }),
  saveSmsRule: (input: unknown) => {
    mockSave(input);
    return Promise.resolve();
  },
  deleteSmsRule: (rule: unknown) => {
    mockDelete(rule);
    return Promise.resolve();
  },
}));

const renderSection = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AppointmentSmsSection />
    </QueryClientProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockQuery = {};
  mockUpgrade.mockResolvedValue(true);
});

test('lists the doctor’s rules and opens the editor through the URL', async () => {
  renderSection();
  expect(await screen.findByText('لغو نوبت، پیامک به بیمار')).toBeInTheDocument();
  expect(screen.getByText('نوبت شما لغو شد')).toBeInTheDocument();
  fireEvent.click(screen.getByText('پیامک خودکار جدید'));
  expect(mockPush).toHaveBeenCalledWith({ query: { sms: 'new' } }, undefined, { shallow: true, scroll: false });
});

test('a new rule passes the Plus gate and saves event, receiver, text and attachments', async () => {
  mockQuery = { sms: 'new' };
  renderSection();
  fireEvent.click(await screen.findByText('یادآور نوبت'));
  expect(screen.getByText('یادآور نوبت فقط برای بیمار فرستاده می‌شود.')).toBeInTheDocument();
  expect(screen.queryByText('منشی')).not.toBeInTheDocument();
  expect(screen.getByDisplayValue('یادآوری نوبت')).toBeInTheDocument();
  fireEvent.click(screen.getByText('ذخیره'));
  await waitFor(() =>
    expect(mockSave).toHaveBeenCalledWith({
      userId: 7,
      event: 'remind-book',
      receiver: 'patient',
      content: 'یادآوری نوبت',
      tokens: ['patientname', 'booktime'],
    }),
  );
  expect(mockUpgrade).toHaveBeenCalled();
  expect(mockBack).toHaveBeenCalled();
});

test('without Plus nothing is saved', async () => {
  mockQuery = { sms: 'new' };
  mockUpgrade.mockResolvedValue(false);
  renderSection();
  await screen.findByText('چه زمانی؟');
  await waitFor(() => expect(screen.getByText('ذخیره').closest('button')).not.toBeDisabled());
  fireEvent.click(screen.getByText('ذخیره'));
  await waitFor(() => expect(mockUpgrade).toHaveBeenCalled());
  expect(mockSave).not.toHaveBeenCalled();
});

test('editing keeps event and receiver, shows the preview and deletes after a second tap', async () => {
  mockQuery = { sms: '0' };
  renderSection();
  expect(await screen.findByDisplayValue('نوبت شما لغو شد')).toBeInTheDocument();
  expect(screen.queryByText('چه زمانی؟')).not.toBeInTheDocument();
  expect(screen.getByText(/کد پیگیری: \[کدپیگیری\]/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('حذف این پیامک خودکار'));
  expect(mockDelete).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('برای حذف دوباره بزنید'));
  await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(rules[0]));
  expect(mockUpgrade).not.toHaveBeenCalled();
});
