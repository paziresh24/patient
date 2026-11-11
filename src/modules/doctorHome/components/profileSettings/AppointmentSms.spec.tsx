import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AppointmentSmsSection } from './AppointmentSms';
import { resetSmsSync } from '../../utils/smsSync';

const mockSave = jest.fn();
const mockDelete = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
let mockQuery: Record<string, string> = {};
let mockRulesNow: unknown[] | null = null;
const mockRequirePlus = jest.fn();
let mockGateFlag: boolean | undefined;
let mockPro: unknown = null;

const rules = [
  { receivers: 'patient', events: 'delete-book', channels: 'sms', content: '<p>نوبت شما لغو شد</p>', objectofcontent: '["refid"]' },
];

jest.mock('../../../../lib/plus/plusClient', () => ({ SMS_PRICE_TOMAN: 150, SMS_GIFT_CREDIT_TOMAN: 200000, SMS_GIFT_LINE: '۲۰۰ هزار تومان شارژ رایگان پیامک', activatePlus: () => mockRequirePlus(), requirePlusUpgrade: () => mockRequirePlus(), fetchMyPlusSubscription: () => Promise.resolve(mockPro) }));
jest.mock('@growthbook/growthbook-react', () => ({
  useFeatureValue: (_key: string, fallback: unknown) => (mockGateFlag === undefined ? fallback : mockGateFlag),
}));
jest.mock('../../utils/settingsSyncHandlers', () => ({ syncSecretaryNumber: jest.fn() }));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: mockQuery, push: mockPush, back: mockBack }),
}));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {} }));
jest.mock('@/common/components/layouts/appBar', () => ({ title, actionButton }: { title: string; actionButton?: React.ReactNode }) => (
  <header>
    <h1>{title}</h1>
    {actionButton}
  </header>
));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (selector: (state: unknown) => unknown) => selector({ info: { id: 7, name: 'علی', family: 'رضایی' } }),
}));
jest.mock('../../apis/appointmentNotifications', () => ({
  ...jest.requireActual('../../apis/appointmentNotifications'),
  getSmsRules: () => Promise.resolve(mockRulesNow ?? rules),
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
  mockRulesNow = null;
  mockGateFlag = undefined;
  mockPro = null;
  mockRequirePlus.mockResolvedValue(true);
  resetSmsSync();
});

test('groups the messages by who receives them, with one switch per event', async () => {
  renderSection();
  expect(await screen.findByText('پیامک نوبت به بیمار')).toBeInTheDocument();
  expect(screen.getByText('پیامک نوبت به منشی')).toBeInTheDocument();
  expect(screen.getByText('پیامک نوبت به خودتان')).toBeInTheDocument();
  expect(screen.getByText('نوبت شما لغو شد')).toBeInTheDocument();
  expect(screen.getByLabelText('لغو نوبت، پیامک نوبت به بیمار')).toBeChecked();
  expect(screen.getByLabelText('ثبت نوبت، پیامک نوبت به بیمار')).not.toBeChecked();
  expect(screen.getAllByText('پیش از نوبت، پیامک یادآوری برود برای')).toHaveLength(1); // a reminder goes to the patient only
});

test('a row opens the editor through the URL: the rule it has, or a new one for that event and receiver', async () => {
  renderSection();
  fireEvent.click(await screen.findByText('نوبت شما لغو شد'));
  expect(mockPush).toHaveBeenCalledWith({ query: { sms: '0' } }, undefined, { shallow: true, scroll: false });
  fireEvent.click(screen.getByLabelText('ثبت نوبت، پیامک نوبت به منشی').closest('[role="button"]') as HTMLElement);
  expect(mockPush).toHaveBeenCalledWith({ query: { sms: 'new:submit-book:assistant' } }, undefined, { shallow: true, scroll: false });
});

test('switching a message on saves its default text; off deletes it', async () => {
  renderSection();
  fireEvent.click(await screen.findByLabelText('ثبت نوبت، پیامک نوبت به منشی'));
  await waitFor(() =>
    expect(mockSave).toHaveBeenCalledWith({
      userId: 7,
      event: 'submit-book',
      receiver: 'assistant',
      content: 'یک نوبت جدید ثبت شد',
      tokens: ['patientname', 'booktime'],
    }),
  );
  fireEvent.click(screen.getByLabelText('لغو نوبت، پیامک نوبت به بیمار'));
  await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(rules[0]), { timeout: 6000 });
});

test('switching a message on shows no price note (the SMS is free for the doctor now)', async () => {
  renderSection();
  fireEvent.click(await screen.findByLabelText('ثبت نوبت، پیامک نوبت به منشی'));
  await waitFor(() => expect(mockSave).toHaveBeenCalled());
  expect(screen.queryByText(/هزینهٔ هر پیامک/)).not.toBeInTheDocument();
  expect(screen.queryByText(/تومان/)).not.toBeInTheDocument();
  expect(screen.queryByText('پیامک فعال شد')).not.toBeInTheDocument();
});

test('a new rule saves event, receiver, text and attachments', async () => {
  mockQuery = { sms: 'new' };
  renderSection();
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(await within(dialog).findByText('یادآور نوبت'));
  expect(within(dialog).getByText('یادآور نوبت فقط برای بیمار فرستاده می‌شود.')).toBeInTheDocument();
  expect(within(dialog).queryByText('منشی')).not.toBeInTheDocument();
  expect(within(dialog).getByDisplayValue('یادآوری نوبت')).toBeInTheDocument();
  fireEvent.click(within(dialog).getByLabelText('ذخیره'));
  await waitFor(() =>
    expect(mockSave).toHaveBeenCalledWith({
      userId: 7,
      event: 'remind-book',
      receiver: 'patient',
      content: 'یادآوری نوبت',
      tokens: ['patientname', 'booktime'],
    }),
  );
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
});

test('editing keeps event and receiver, shows the preview and deletes after a second tap', async () => {
  mockQuery = { sms: '0' };
  renderSection();
  expect(await screen.findByDisplayValue('نوبت شما لغو شد')).toBeInTheDocument();
  expect(screen.queryByText('چه زمانی؟')).not.toBeInTheDocument();
  expect(within(screen.getByRole("dialog")).getByText(/کد پیگیری: \[کدپیگیری\]/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('حذف این پیامک خودکار'));
  expect(mockDelete).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('برای حذف دوباره بزنید'));
  await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(rules[0]), { timeout: 6000 });
});

test('the switch flips at once even while the server is still answering', async () => {
  mockSave.mockReturnValue(new Promise(() => {}));
  renderSection();
  const sw = await screen.findByLabelText('ثبت نوبت، پیامک نوبت به منشی');
  expect(sw).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(sw);
  await waitFor(() => expect(screen.getByLabelText('ثبت نوبت، پیامک نوبت به منشی')).toHaveAttribute('aria-pressed', 'true'));
});

test('deleting closes the editor at once, before the server answers', async () => {
  mockDelete.mockReturnValueOnce(new Promise(() => {}));
  mockQuery = { sms: '0' };
  renderSection();
  expect(await screen.findByDisplayValue('نوبت شما لغو شد')).toBeInTheDocument();
  fireEvent.click(screen.getByText('حذف این پیامک خودکار'));
  fireEvent.click(screen.getByText('برای حذف دوباره بزنید'));
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
});

test('switches already on stay on when the server briefly returns a shorter list after another change', async () => {
  // First read: the secretary and the doctor rules exist; after the next switch the server answers without the doctor's one for a moment.
  const full = [
    { receivers: 'assistant', events: 'submit-book', channels: 'sms', content: 'a' },
    { receivers: 'patient', events: 'submit-book', channels: 'sms', content: 'p' },
  ];
  mockRulesNow = full;
  renderSection();
  const assistant = await screen.findByLabelText('ثبت نوبت، پیامک نوبت به منشی');
  expect(assistant).toHaveAttribute('aria-pressed', 'true');
  mockRulesNow = [full[1]];
  fireEvent.click(await screen.findByLabelText('یادآور نوبت، پیامک نوبت به بیمار'));
  await waitFor(() => expect(mockSave).toHaveBeenCalled());
  // The save settles, the list is read again and comes back without the secretary's rule.
  await new Promise(resolve => setTimeout(resolve, 500));
  expect(screen.getByLabelText('ثبت نوبت، پیامک نوبت به منشی')).toHaveAttribute('aria-pressed', 'true');
});

describe('Plus gate on switching an SMS on', () => {
  const chip = () => screen.findByLabelText('ثبت نوبت، پیامک نوبت به منشی');

  test('without Plus (paywall closed) the switch stays off and nothing is saved', async () => {
    mockRequirePlus.mockResolvedValue(false);
    renderSection();
    fireEvent.click(await chip());
    await waitFor(() => expect(mockRequirePlus).toHaveBeenCalledTimes(1));
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(mockSave).not.toHaveBeenCalled();
    expect(screen.getByLabelText('ثبت نوبت، پیامک نوبت به منشی')).toHaveAttribute('aria-pressed', 'false');
  });

  test('after taking Plus in the paywall the message is switched on and saved', async () => {
    renderSection();
    fireEvent.click(await chip());
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ event: 'submit-book', receiver: 'assistant' })));
  });

  test('once the doctor has Plus the paywall is not asked again on the next switch', async () => {
    renderSection();
    fireEvent.click(await chip());
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByLabelText('ثبت نوبت، پیامک نوبت به بیمار'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
    expect(mockRequirePlus).toHaveBeenCalledTimes(1);
  });

  test('switching a message OFF is never gated', async () => {
    mockRequirePlus.mockResolvedValue(false);
    renderSection();
    fireEvent.click(await screen.findByLabelText('لغو نوبت، پیامک نوبت به بیمار'));
    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(rules[0]), { timeout: 6000 });
    expect(mockRequirePlus).not.toHaveBeenCalled();
  });

  test('a new message from the editor needs Plus; closing the paywall keeps the editor open', async () => {
    mockRequirePlus.mockResolvedValue(false);
    mockQuery = { sms: 'new' };
    renderSection();
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(await within(dialog).findByText('یادآور نوبت'));
    fireEvent.click(within(dialog).getByLabelText('ذخیره'));
    await waitFor(() => expect(mockRequirePlus).toHaveBeenCalledTimes(1));
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(mockSave).not.toHaveBeenCalled();
    expect(mockBack).not.toHaveBeenCalled();
  });

  test('changing the text of a message that is already on does not ask for Plus', async () => {
    mockRequirePlus.mockResolvedValue(false);
    mockQuery = { sms: '0' };
    renderSection();
    const text = await screen.findByDisplayValue('نوبت شما لغو شد');
    fireEvent.change(text, { target: { value: 'نوبت شما لغو شد، ببخشید' } });
    fireEvent.click(screen.getByLabelText('ذخیره'));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(mockRequirePlus).not.toHaveBeenCalled();
  });

  test('if the Plus check fails for any reason the message stays off: no Plus, no SMS', async () => {
    mockRequirePlus.mockRejectedValue(new Error('plus down'));
    renderSection();
    fireEvent.click(await chip());
    await waitFor(() => expect(mockRequirePlus).toHaveBeenCalledTimes(1));
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(mockSave).not.toHaveBeenCalled();
    expect(screen.getByLabelText('ثبت نوبت، پیامک نوبت به منشی')).toHaveAttribute('aria-pressed', 'false');
  });

  test('the GrowthBook switch plus-sms-gate=false turns the gate off', async () => {
    mockGateFlag = false;
    mockRequirePlus.mockResolvedValue(false);
    renderSection();
    fireEvent.click(await chip());
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockRequirePlus).not.toHaveBeenCalled();
  });
});

describe('without Pro', () => {
  beforeEach(() => {
    mockPro = { active: false, subscription: null, features: [], promo_until: 1797885000, plans: [] };
  });

  test('an off chip carries the Pro mark and opens the Pro sheet for that message; nothing is switched on', async () => {
    renderSection();
    expect(await screen.findByText('پرو')).toBeInTheDocument();
    fireEvent.click(await screen.findByLabelText('ثبت نوبت، پیامک نوبت به منشی'));
    expect(await screen.findByRole('button', { name: 'فعال‌سازی اشتراک پرو' })).toBeInTheDocument();
    expect(screen.getByText('۲۰۰ هزار تومان شارژ رایگان پیامک')).toBeInTheDocument();
    expect(screen.queryByText(/۱۵۰ تومان/)).not.toBeInTheDocument();
    expect(mockRequirePlus).not.toHaveBeenCalled();
    expect(mockSave).not.toHaveBeenCalled();
  });
});
