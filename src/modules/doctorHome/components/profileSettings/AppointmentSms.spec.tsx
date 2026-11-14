import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AppointmentSmsSection } from './AppointmentSms';
import { resetSmsSync } from '../../utils/smsSync';

// the Lottie player needs a canvas, which jsdom has not
jest.mock('./GiftBoxAnimation', () => ({ GiftBoxAnimation: () => null, preloadGiftBox: () => Promise.resolve() }));
jest.mock('./PartyPopperAnimation', () => ({ PartyPopperAnimation: () => null, preloadPartyPopper: () => Promise.resolve() }));

const mockSave = jest.fn();
const mockDelete = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
let mockQuery: Record<string, string> = {};
let mockRulesNow: unknown[] | null = null;
const mockRequirePlus = jest.fn();
const mockHasConsent = jest.fn();
const mockRecordConsent = jest.fn();
let mockGateFlag: boolean | undefined;
let mockPro: unknown = null;

const rules = [
  { receivers: 'patient', events: 'delete-book', channels: 'sms', content: '<p>نوبت شما لغو شد</p>', objectofcontent: '["drname","refid"]' },
];

jest.mock('../../../../lib/plus/plusClient', () => ({ SMS_WALLET_CONSENT: jest.requireActual('../../../../lib/plus/plusClient').SMS_WALLET_CONSENT, SMS_PRICE_TOMAN: 150, SMS_GIFT_CREDIT_TOMAN: 200000, SMS_GIFT_LINE: '۲۰۰ هزار تومان شارژ رایگان پیامک', activatePlus: () => mockRequirePlus(), requirePlusUpgrade: () => mockRequirePlus(), fetchMyPlusSubscription: () => Promise.resolve(mockPro), readCachedPlusSubscription: () => undefined, writeCachedPlusSubscription: () => undefined, hasSmsWalletConsent: () => mockHasConsent(), recordSmsWalletConsent: () => mockRecordConsent() }));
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
  mockHasConsent.mockResolvedValue(true);
  mockRecordConsent.mockResolvedValue(true);
  resetSmsSync();
  // the wallet consent is asked once; the tests below that are not about it start with it given
  window.localStorage.setItem('p24-sms-wallet-consent:7', '1');
});

test('the list has one row per moment with who gets it; its screen shows the text and a switch per person', async () => {
  renderSection();
  expect(await screen.findByText('ثبت نوبت')).toBeInTheDocument();
  expect(screen.getByText('لغو نوبت')).toBeInTheDocument();
  expect(screen.getByText('یادآوری پیش از نوبت')).toBeInTheDocument();
  fireEvent.click(screen.getByText('لغو نوبت'));
  expect(mockPush).toHaveBeenCalledWith({ query: { smsEvent: 'delete-book' } }, undefined, { shallow: true, scroll: false });
});

test('the switch on a row turns that moment on for patient, secretary and doctor, or off for everyone, without leaving the list', async () => {
  renderSection();
  fireEvent.click(await screen.findByLabelText('پیامک ثبت نوبت'));
  for (const receiver of ['patient', 'assistant', 'doctor'])
    // the sync writes one rule at a time, a short pause apart
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ event: 'submit-book', receiver })), { timeout: 8000 });
  expect(screen.getByLabelText('پیامک لغو نوبت')).toBeChecked();
  fireEvent.click(screen.getByLabelText('پیامک لغو نوبت'));
  await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(rules[0]), { timeout: 8000 });
  expect(mockPush).not.toHaveBeenCalled();
}, 30000);

test('without Pro the row switch opens the Pro sheet instead of switching on', async () => {
  mockPro = { active: false, subscription: null, features: [], promo_until: 1797885000, plans: [] };
  renderSection();
  await screen.findByText('یادآوری پیش از نوبت');
  await waitFor(() => expect(screen.getAllByLabelText('امکان پرو').length).toBe(3));
  fireEvent.click(screen.getByLabelText('پیامک ثبت نوبت'));
  expect(await screen.findByRole('button', { name: 'فعال‌سازی اشتراک پرو' })).toBeInTheDocument();
  expect(mockSave).not.toHaveBeenCalled();
});

test('a moment\'s screen: the message as a bubble, a switch per person, a reminder only for the patient', async () => {
  mockQuery = { smsEvent: 'delete-book' };
  renderSection();
  expect((await screen.findAllByText(/نوبت شما لغو شد/)).length).toBeGreaterThan(0);
  expect(screen.getByLabelText('لغو نوبت، پیامک نوبت به بیمار')).toBeChecked();
  expect(screen.getByLabelText('لغو نوبت، پیامک نوبت به منشی')).not.toBeChecked();
  cleanup();
  mockQuery = { smsEvent: 'remind-book' };
  renderSection();
  expect(await screen.findByLabelText('یادآور نوبت، پیامک نوبت به بیمار')).toBeInTheDocument();
  expect(screen.queryByLabelText('یادآور نوبت، پیامک نوبت به منشی')).not.toBeInTheDocument();
});

test('the edit button beside a message that is on opens the editor through the URL', async () => {
  mockQuery = { smsEvent: 'delete-book' };
  renderSection();
  fireEvent.click(await screen.findByLabelText('ویرایش متن پیامک بیمار'));
  expect(mockPush).toHaveBeenCalledWith({ query: { smsEvent: 'delete-book', sms: '0' } }, undefined, { shallow: true, scroll: false });
});

test('switching a message on saves its default text; off deletes it', async () => {
  mockQuery = { smsEvent: 'submit-book' };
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
  cleanup();
  mockQuery = { smsEvent: 'delete-book' };
  renderSection();
  fireEvent.click(await screen.findByLabelText('لغو نوبت، پیامک نوبت به بیمار'));
  await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(rules[0]), { timeout: 6000 });
});

test('switching a message on shows no price note (the SMS is free for the doctor now)', async () => {
  mockQuery = { smsEvent: 'submit-book' };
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
      tokens: ['drname', 'patientname', 'refid', 'booktime'],
    }),
  );
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
});

test('a patient\'s text always carries the doctor\'s name and the tracking code', async () => {
  mockQuery = { smsEvent: 'submit-book' };
  renderSection();
  fireEvent.click(await screen.findByLabelText('ثبت نوبت، پیامک نوبت به بیمار'));
  await waitFor(() =>
    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({ receiver: 'patient', tokens: ['drname', 'patientname', 'refid', 'booktime'] }),
    ),
  );
});

test('a patient\'s text saved earlier without them is resent once with the doctor\'s name and tracking code, keeping its text', async () => {
  mockRulesNow = [{ ...rules[0], objectofcontent: '["refid"]' }];
  renderSection();
  await waitFor(() =>
    expect(mockSave).toHaveBeenCalledWith({
      userId: 7,
      event: 'delete-book',
      receiver: 'patient',
      content: 'نوبت شما لغو شد',
      tokens: ['drname', 'refid'],
    }),
    { timeout: 6000 },
  );
  expect(mockSave).toHaveBeenCalledTimes(1);
});

test('in the editor of a patient\'s text the doctor\'s name and tracking code cannot be switched off', async () => {
  mockQuery = { sms: '0' };
  renderSection();
  await screen.findByDisplayValue('نوبت شما لغو شد');
  const dialog = screen.getByRole('dialog');
  const name = within(dialog).getByLabelText('نام پزشک') as HTMLInputElement;
  const ref = within(dialog).getByLabelText('کد پیگیری') as HTMLInputElement;
  expect(name.checked).toBe(true);
  expect(ref.checked).toBe(true);
  expect(name).toBeDisabled();
  expect(ref).toBeDisabled();
  fireEvent.click(within(dialog).getByText('نام پزشک'));
  expect(name.checked).toBe(true);
  expect(within(dialog).getByText(/نام پزشک و کد پیگیری همیشه برای بیمار فرستاده می‌شود/)).toBeInTheDocument();
  expect(within(dialog).getByText(/نام پزشک: /)).toBeInTheDocument();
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
  mockQuery = { smsEvent: 'submit-book' };
  renderSection();
  const sw = await screen.findByLabelText('ثبت نوبت، پیامک نوبت به منشی');
  expect(sw).not.toBeChecked();
  fireEvent.click(sw);
  await waitFor(() => expect(screen.getByLabelText('ثبت نوبت، پیامک نوبت به منشی')).toBeChecked());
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
  const full = [
    { receivers: 'assistant', events: 'submit-book', channels: 'sms', content: 'a' },
    { receivers: 'patient', events: 'submit-book', channels: 'sms', content: 'p' },
  ];
  mockRulesNow = full;
  mockQuery = { smsEvent: 'submit-book' };
  renderSection();
  expect(await screen.findByLabelText('ثبت نوبت، پیامک نوبت به منشی')).toBeChecked();
  mockRulesNow = [full[1]];
  fireEvent.click(screen.getByLabelText('ثبت نوبت، پیامک نوبت به خودتان'));
  await waitFor(() => expect(mockSave).toHaveBeenCalled());
  await new Promise(resolve => setTimeout(resolve, 500));
  expect(screen.getByLabelText('ثبت نوبت، پیامک نوبت به منشی')).toBeChecked();
});

describe('Plus gate on switching an SMS on', () => {
  const chip = () => screen.findByLabelText('ثبت نوبت، پیامک نوبت به منشی');
  beforeEach(() => {
    mockQuery = { smsEvent: 'submit-book' };
  });

  test('without Plus (paywall closed) the switch stays off and nothing is saved', async () => {
    mockRequirePlus.mockResolvedValue(false);
    renderSection();
    fireEvent.click(await chip());
    await waitFor(() => expect(mockRequirePlus).toHaveBeenCalledTimes(1));
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(mockSave).not.toHaveBeenCalled();
    expect(screen.getByLabelText('ثبت نوبت، پیامک نوبت به منشی')).not.toBeChecked();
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
    mockQuery = { smsEvent: 'delete-book' };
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
    expect(screen.getByLabelText('ثبت نوبت، پیامک نوبت به منشی')).not.toBeChecked();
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

  test('tapping a moment opens its screen even without Pro; its switch opens the Pro sheet; nothing is switched on', async () => {
    renderSection();
    expect((await screen.findAllByLabelText('امکان پرو')).length).toBe(3);
    fireEvent.click(await screen.findByText('ثبت نوبت'));
    expect(mockPush).toHaveBeenCalledWith({ query: { smsEvent: 'submit-book' } }, undefined, { shallow: true, scroll: false });
    fireEvent.click(screen.getByLabelText('پیامک ثبت نوبت'));
    expect(await screen.findByRole('button', { name: 'فعال‌سازی اشتراک پرو' })).toBeInTheDocument();
    expect(screen.getAllByText('این امکان با اشتراک پرو فعال می‌شود.').length).toBeGreaterThan(0);
    expect(screen.getByText('پیامک ثبت و لغو هر نوبت')).toBeInTheDocument();
    expect(screen.queryByText('۲۰۰ هزار تومان شارژ رایگان پیامک')).not.toBeInTheDocument();
    expect(screen.queryByText('همهٔ امکانات پرو')).not.toBeInTheDocument();
    expect(mockRequirePlus).not.toHaveBeenCalled();
    expect(mockSave).not.toHaveBeenCalled();
  });

  const activateFromSheet = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'فعال‌سازی اشتراک پرو' }));
    // after a short wait the gift sheet comes up in its place
    const activate = await screen.findByRole('button', { name: 'دریافت هدیه' }, { timeout: 3000 });
    mockRequirePlus.mockImplementation(async () => {
      mockPro = { ...(mockPro as object), active: true, subscription: { id: 's', state: 'active' } } as typeof mockPro;
      return true;
    });
    fireEvent.click(activate);
    fireEvent.click(await screen.findByRole('button', { name: 'متوجه شدم' }));
  };

  test('once Pro is on, the very message they tapped is switched on, without asking for Pro again', async () => {
    renderSection();
    fireEvent.click(await screen.findByLabelText('پیامک ثبت نوبت'));
    await activateFromSheet();
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ event: 'submit-book', receiver: 'patient' })), {
      timeout: 4000,
    });
    // only the activation itself went through Plus
    expect(mockRequirePlus).toHaveBeenCalledTimes(1);
    // nothing else was switched on with it
    expect(mockSave).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'cancel-book' }));
  }, 15000);

  test('without the wallet agreement yet, the consent sheet comes up first and nothing is sent before they agree', async () => {
    window.localStorage.removeItem('p24-sms-wallet-consent:7');
    mockHasConsent.mockResolvedValue(false);
    renderSection();
    fireEvent.click(await screen.findByLabelText('پیامک ثبت نوبت'));
    await activateFromSheet();
    expect(await screen.findByText('پیامک خودکار نوبت روشن شود؟', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(mockSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'روشن شود' }));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ event: 'submit-book', receiver: 'patient' })));
  }, 15000);
});

describe('wallet consent', () => {
  beforeEach(() => {
    window.localStorage.removeItem('p24-sms-wallet-consent:7');
    mockHasConsent.mockResolvedValue(false);
  });

  test('the first SMS switched on asks that each message is paid from the wallet; nothing is sent before they agree', async () => {
    renderSection();
    fireEvent.click(await screen.findByLabelText('پیامک ثبت نوبت'));
    expect(await screen.findByText('پیامک خودکار نوبت روشن شود؟')).toBeInTheDocument();
    expect(mockSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'روشن شود' }));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ event: 'submit-book', receiver: 'patient' })));
    expect(window.localStorage.getItem('p24-sms-wallet-consent:7')).toBe('1');
    expect(mockRecordConsent).toHaveBeenCalledTimes(1);
  }, 10000);

  test('the sheet shows the very SMS being switched on, not one fixed sample', async () => {
    renderSection();
    fireEvent.click(await screen.findByLabelText('پیامک یادآوری پیش از نوبت'));
    const sheet = (await screen.findByText('پیامک خودکار نوبت روشن شود؟')).closest('[role="dialog"]') as HTMLElement;
    expect(sheet).toHaveTextContent('یادآوری نوبت');
    expect(sheet).not.toHaveTextContent('یک نوبت جدید ثبت شد');
    fireEvent.click(screen.getByRole('button', { name: 'فعلاً نه' }));
    fireEvent.click(await screen.findByLabelText('پیامک ثبت نوبت'));
    await waitFor(() =>
      expect((screen.getByText('پیامک خودکار نوبت روشن شود؟').closest('[role="dialog"]') as HTMLElement).textContent).toContain(
        'نوبت شما با موفقیت ثبت شد',
      ),
    );
  }, 10000);

  test('if Plus does not record the agreement nothing is switched on and the sheet says so', async () => {
    mockRecordConsent.mockResolvedValue(false);
    renderSection();
    fireEvent.click(await screen.findByLabelText('پیامک ثبت نوبت'));
    fireEvent.click(await screen.findByRole('button', { name: 'روشن شود' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('ثبت نشد');
    await new Promise(r => setTimeout(r, 1500));
    expect(mockSave).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('p24-sms-wallet-consent:7')).toBeNull();
  }, 10000);

  test('an agreement already recorded in Plus (another device) is not asked again', async () => {
    mockHasConsent.mockResolvedValue(true);
    renderSection();
    fireEvent.click(await screen.findByLabelText('پیامک ثبت نوبت'));
    await waitFor(() => expect(mockSave).toHaveBeenCalled(), { timeout: 6000 });
    expect(screen.queryByText('پیامک خودکار نوبت روشن شود؟')).not.toBeInTheDocument();
  }, 10000);

  test('an agreement taken back in the Plus panel is asked again, even on a device that remembers it', async () => {
    window.localStorage.setItem('p24-sms-wallet-consent:7', '1');
    renderSection();
    fireEvent.click(await screen.findByLabelText('پیامک ثبت نوبت'));
    expect(await screen.findByText('پیامک خودکار نوبت روشن شود؟')).toBeInTheDocument();
    expect(mockSave).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('p24-sms-wallet-consent:7')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'روشن شود' }));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ event: 'submit-book', receiver: 'patient' })));
    expect(mockRecordConsent).toHaveBeenCalledTimes(1);
  }, 10000);

  test('when Plus cannot be reached, an agreement this device remembers is trusted', async () => {
    window.localStorage.setItem('p24-sms-wallet-consent:7', '1');
    mockHasConsent.mockResolvedValue(null);
    renderSection();
    fireEvent.click(await screen.findByLabelText('پیامک ثبت نوبت'));
    await waitFor(() => expect(mockSave).toHaveBeenCalled(), { timeout: 6000 });
    expect(screen.queryByText('پیامک خودکار نوبت روشن شود؟')).not.toBeInTheDocument();
  }, 10000);

  test('when Plus cannot be reached and this device has no agreement, the doctor is asked', async () => {
    mockHasConsent.mockResolvedValue(null);
    renderSection();
    fireEvent.click(await screen.findByLabelText('پیامک ثبت نوبت'));
    expect(await screen.findByText('پیامک خودکار نوبت روشن شود؟')).toBeInTheDocument();
    expect(mockSave).not.toHaveBeenCalled();
  }, 10000);

  test('«فعلاً نه» keeps everything off and asks again next time', async () => {
    renderSection();
    fireEvent.click(await screen.findByLabelText('پیامک ثبت نوبت'));
    fireEvent.click(await screen.findByRole('button', { name: 'فعلاً نه' }));
    await new Promise(r => setTimeout(r, 1500));
    expect(mockSave).not.toHaveBeenCalled();
    expect(screen.getByLabelText('پیامک ثبت نوبت')).not.toBeChecked();
    expect(window.localStorage.getItem('p24-sms-wallet-consent:7')).toBeNull();
  }, 10000);
});
