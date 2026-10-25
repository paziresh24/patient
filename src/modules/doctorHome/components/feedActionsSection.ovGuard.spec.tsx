/**
 * گارد سوییچ ویزیت آنلاین خانهٔ دکتر — قرینهٔ تست مسیریابی نلسون‌فرانت
 * (OnlineVisitToggle.guardRouting.test.tsx): فقط پزشکانِ فلگ‌خورده
 * (dr_ov_booking_guard — پیایلوت امیرحسین بیگی 3313319) به مسیر لوتولی می‌روند؛
 * بقیه همان PATCH قدیمی n8n (canbookingon&off) را با وضعیت فعلی می‌زنند (عین نلسون).
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';

let mockFeatureOn = false;

const mockToggleLegacy = jest.fn();
const mockFutureCountLegacy = jest.fn();
const mockDeleteLegacy = jest.fn();
const mockEnableGuarded = jest.fn();
const mockDisableGuarded = jest.fn();
const mockDeleteGuarded = jest.fn();
const mockSetStatus = jest.fn();

// کش وضعیت (useQuery واقعی) — setQueryData باید رندر دوباره بدهد
let mockCanBooking: number | undefined = 0;
const mockStatusListeners = new Set<() => void>();

jest.mock('@growthbook/growthbook-react', () => ({
  useFeatureIsOn: (flag: string) => mockFeatureOn && flag === 'dr_ov_booking_guard',
}));

jest.mock('../apis/onlineVisit', () => {
  const { useEffect, useReducer } = jest.requireActual('react');
  return {
    useOnlineVisitStatus: () => {
      const [, rerender] = useReducer((n: number) => n + 1, 0);
      useEffect(() => {
        mockStatusListeners.add(rerender);
        return () => {
          mockStatusListeners.delete(rerender);
        };
      }, []);
      return { data: mockCanBooking, isLoading: false };
    },
    useSetOnlineVisitStatus: () => (userCenterId: string, canBooking: number) => {
      mockSetStatus(userCenterId, canBooking);
      mockCanBooking = canBooking;
      mockStatusListeners.forEach(listener => listener());
    },
    toggleCanBooking: (...args: unknown[]) => mockToggleLegacy(...args),
    getOnlineVisitCountAfterDeactivation: (...args: unknown[]) => mockFutureCountLegacy(...args),
    deleteBooksAfterDeactiveOnlineVisit: (...args: unknown[]) => mockDeleteLegacy(...args),
    enableOnlineVisitGuarded: (...args: unknown[]) => mockEnableGuarded(...args),
    disableOnlineVisitGuarded: (...args: unknown[]) => mockDisableGuarded(...args),
    deleteBooksAfterDeactiveOnlineVisitGuarded: (...args: unknown[]) => mockDeleteGuarded(...args),
  };
});

jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (selector: (state: unknown) => unknown) =>
    selector({
      info: {
        id: '3313319',
        provider: { job_title: 'پزشک', slug: 'amirhossein-beigi', centers: [{ id: '5532', user_center_id: 'uc-online-1' }] },
      },
    }),
}));

jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), pathname: '/_', asPath: '/_', events: { on: jest.fn(), off: jest.fn() } }),
}));

// زنجیرهٔ designSystem → DsDateStrip → apis/holidays → common/apis/client.ts → getConfig()
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));

jest.mock('../utils/analytics', () => ({ sendDoctorHomeEvent: jest.fn() }));

// شیت گارد دیگر DsDrawer نیست — پورتال عین نلسون‌فرانت است (role=dialog)؛
// مک DsDrawer فقط برای بقیهٔ شیت‌های منو می‌ماند که در تست بسته‌اند.
jest.mock('./DsDrawer', () => ({
  DsDrawer: ({ open, children }: { open?: boolean; children: React.ReactNode }) =>
    open ? <div data-testid="ds-drawer-host">{children}</div> : null,
}));

jest.mock('@/common/components/atom/modal', () => ({
  __esModule: true,
  default: ({ isOpen, children }: { isOpen: boolean; children: React.ReactNode }) =>
    isOpen ? <div data-testid="ov-future-modal">{children}</div> : null,
}));

import { sendDoctorHomeEvent } from '../utils/analytics';
import { FeedActionsSection } from './feedActionsSection';

const ONLINE_SWITCH_LABEL = 'فعال‌سازی نوبت‌دهی آنلاین';

const getSwitch = () => screen.getByRole('checkbox', { name: ONLINE_SWITCH_LABEL }) as HTMLInputElement;

/** ترکِ قابل‌مشاهدهٔ سوییچ — input مخفی React-controlled است ولی چیزی که کاربر
 * می‌بیند label است؛ ادعای ظاهر باید روی همین باشد (باگ سوییچِ روشنِ دروغین ۲۰۲۶-۱۰-۱۳) */
const getSwitchTrack = () => getSwitch().nextElementSibling as HTMLLabelElement;
const switchLooksOn = () => {
  const track = getSwitchTrack();
  return track.className.includes('!bg-primary') || Boolean(track.firstElementChild?.className.includes('translate-x-4'));
};

beforeAll(() => {
  // Switch → haptics → isPWA زنجیرهٔ matchMedia را بدون گارد صدا می‌زند
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: jest.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });
});

beforeEach(() => {
  mockFeatureOn = false;
  mockCanBooking = 0;
  jest.clearAllMocks();
  [mockToggleLegacy, mockFutureCountLegacy, mockDeleteLegacy, mockEnableGuarded, mockDisableGuarded, mockDeleteGuarded].forEach(
    mock => mock.mockReset(),
  );
});

const setServicesActive = (active: boolean) => {
  mockCanBooking = active ? 1 : 0;
};

describe('FeedActionsSection — مسیر گارد لوتولی فقط با فلگ dr_ov_booking_guard', () => {
  it('فلگ روشن + کلیک فعال‌سازی → اندپوینت گارد لوتولی، نه PATCH قدیمی n8n', async () => {
    mockFeatureOn = true;
    setServicesActive(false);
    mockEnableGuarded.mockResolvedValue({ allowed: true, can_booking: '1', verified: true });

    render(<FeedActionsSection />);
    expect(getSwitch().checked).toBe(false);

    fireEvent.click(getSwitch());

    await waitFor(() => {
      expect(mockEnableGuarded).toHaveBeenCalledWith('uc-online-1');
    });
    expect(mockToggleLegacy).not.toHaveBeenCalled();
    // read-back سرور ملاک است — نه optimistic
    await waitFor(() => {
      expect(getSwitch().checked).toBe(true);
    });
    expect(switchLooksOn()).toBe(true);
    expect(mockSetStatus).toHaveBeenCalledWith('uc-online-1', 1);
  });

  it('خطای سرویس در فعال‌سازی → سوییچ تغییر نمی‌کند و قفل هم نمی‌ماند', async () => {
    mockFeatureOn = true;
    setServicesActive(false);
    mockEnableGuarded.mockRejectedValue(new Error('network down'));

    render(<FeedActionsSection />);
    fireEvent.click(getSwitch());

    await waitFor(() => {
      expect(mockEnableGuarded).toHaveBeenCalledWith('uc-online-1');
    });
    await waitFor(() => {
      expect(screen.getByText('ساعات کاری، مرخصی، تعرفه')).toBeInTheDocument();
    });
    expect(getSwitch().checked).toBe(false);
    expect(getSwitch()).not.toBeDisabled();
  });

  it('چت بازِ بی‌پاسخ → allowed:false → سوییچ خاموش می‌ماند و شیت چت‌ها باز می‌شود', async () => {
    mockFeatureOn = true;
    mockEnableGuarded.mockResolvedValue({
      allowed: false,
      open_count: 2,
      chats: [
        { ticket_id: 11, book_id: 'b-11', patient_name: 'سحر حسینیان', hours_overdue: 7.7, chat_url: 'https://hami.paziresh24.com/tickets/11' },
        { ticket_id: 12, patient_name: null, hours_overdue: 30, chat_url: 'https://hami.paziresh24.com/tickets/12' },
      ],
    });

    render(<FeedActionsSection />);
    fireEvent.click(getSwitch());

    // شیت پورتال عین نلسون: role=dialog + هندل + هدر با آیکون هشدار و ×
    const sheet = await screen.findByRole('dialog', { name: 'فعال‌سازی ویزیت آنلاین ممکن نیست' });
    expect(sheet.querySelector('.ov-guard-sheet-handle')).not.toBeNull();
    expect(sheet.querySelector('.online-visit-guard-title-icon')).not.toBeNull();
    expect(sheet).toHaveTextContent('این چت‌ها بیش از ۲ ساعت بی‌پاسخ مانده است');
    expect(getSwitch().checked).toBe(false);
    // ظاهر قابل‌مشاهده هم باید خاموش بماند — اینپوت مخفی false است ولی
    // سوییچِ روشنِ دروغین دقیقاً همین‌جا رخ می‌داد (گزارش مالک ۲۰۲۶-۱۰-۱۳)
    expect(switchLooksOn()).toBe(false);

    expect(screen.getByRole('link', { name: /رفتن به چت — سحر حسینیان/ })).toHaveAttribute(
      'href',
      'https://hami.paziresh24.com/tickets/11',
    );
    expect(screen.getByRole('link', { name: /رفتن به چت — بدون نام/ })).toBeInTheDocument();

    expect(sendDoctorHomeEvent).toHaveBeenCalledWith(
      '3313319',
      'online_visit_guard_blocked',
      expect.objectContaining({ open_count: 2, chats_count: 2, linked_count: 1 }),
    );
    expect(sendDoctorHomeEvent).toHaveBeenCalledWith(
      '3313319',
      'online_visit_toggle',
      expect.objectContaining({ blocked_by_guard: true, is_on: false }),
    );

    // کلیک روی چت → ایونت بدون PII؛ بستن با × شیت → ایونت close
    fireEvent.click(screen.getByRole('link', { name: /رفتن به چت — سحر حسینیان/ }));
    expect(sendDoctorHomeEvent).toHaveBeenCalledWith(
      '3313319',
      'online_visit_guard_chat_click',
      expect.objectContaining({ ticket_id: 11, linked: true, open_count: 2 }),
    );

    // بستن با backdrop و با × هدر — هر دو مسیر خروج، همان ایونت close
    const closeBtn = sheet.querySelector<HTMLButtonElement>('.ov-guard-sheet-close');
    fireEvent.click(closeBtn!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // سناریوی عینی گزارش مالک: «شیت را بستم و سوییچ هنوز روشن است» — نباید باشد
    expect(getSwitch().checked).toBe(false);
    expect(switchLooksOn()).toBe(false);
    expect(sendDoctorHomeEvent).toHaveBeenCalledWith(
      '3313319',
      'online_visit_guard_sheet_close',
      expect.objectContaining({ open_count: 2, chats_count: 2 }),
    );

    // مسیر backdrop: دوباره بلاک می‌کنیم و با کلیک روی پس‌زمینه می‌بندیم
    fireEvent.click(getSwitch());
    await screen.findByRole('dialog', { name: 'فعال‌سازی ویزیت آنلاین ممکن نیست' });
    const backdrop = document.querySelector<HTMLButtonElement>('.ov-guard-sheet-backdrop');
    fireEvent.click(backdrop!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('غیرفعال‌سازی گارددار با نوبت آینده → مودال شمارش؛ لغو → اندپوینت لغوی لوتولی', async () => {
    mockFeatureOn = true;
    setServicesActive(true);
    mockDisableGuarded.mockResolvedValue({ allowed: true, can_booking: 0, future_count: 3 });
    mockDeleteGuarded.mockResolvedValue({});

    render(<FeedActionsSection />);
    expect(getSwitch().checked).toBe(true);

    fireEvent.click(getSwitch());

    await waitFor(() => {
      expect(mockDisableGuarded).toHaveBeenCalledWith('uc-online-1');
    });
    await waitFor(() => {
      expect(getSwitch().checked).toBe(false);
    });

    const modal = await screen.findByTestId('ov-future-modal');
    expect(modal).toHaveTextContent('۳ نوبت');
    expect(modal).toHaveTextContent('آیا مایل به لغو این نوبت‌ها هستید؟');

    fireEvent.click(screen.getByRole('button', { name: 'لغو نوبت' }));

    await waitFor(() => {
      expect(mockDeleteGuarded).toHaveBeenCalledWith('uc-online-1');
    });
    await waitFor(() => {
      expect(screen.queryByTestId('ov-future-modal')).not.toBeInTheDocument();
    });
  });

  it('فلگ خاموش → مسیر قدیمی n8n با وضعیت «فعلی» (عین نلسون)؛ read-back سرور ملاک است', async () => {
    mockFeatureOn = false;
    setServicesActive(false);
    mockToggleLegacy.mockResolvedValue(1);

    render(<FeedActionsSection />);
    fireEvent.click(getSwitch());

    await waitFor(() => {
      expect(mockToggleLegacy).toHaveBeenCalledWith('uc-online-1', 0);
    });
    await waitFor(() => {
      expect(getSwitch().checked).toBe(true);
    });
    expect(mockFutureCountLegacy).not.toHaveBeenCalled();
    expect(mockEnableGuarded).not.toHaveBeenCalled();
    expect(mockDisableGuarded).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('فلگ خاموش + غیرفعال‌سازی → اول شمارش نوبت‌های آینده، بعد سوییچ؛ لغو → اندپوینت قدیمی', async () => {
    mockFeatureOn = false;
    setServicesActive(true);
    mockFutureCountLegacy.mockResolvedValue(2);
    mockToggleLegacy.mockResolvedValue(0);
    mockDeleteLegacy.mockResolvedValue({});

    render(<FeedActionsSection />);
    fireEvent.click(getSwitch());

    await waitFor(() => {
      expect(mockToggleLegacy).toHaveBeenCalledWith('uc-online-1', 1);
    });
    expect(mockFutureCountLegacy).toHaveBeenCalledWith('uc-online-1');
    await waitFor(() => {
      expect(getSwitch().checked).toBe(false);
    });

    const modal = await screen.findByTestId('ov-future-modal');
    expect(modal).toHaveTextContent('۲ نوبت');
    fireEvent.click(screen.getByRole('button', { name: 'لغو نوبت' }));
    await waitFor(() => {
      expect(mockDeleteLegacy).toHaveBeenCalledWith('uc-online-1');
    });
    expect(mockDeleteGuarded).not.toHaveBeenCalled();
  });

  it('فلگ خاموش + خطای شمارش نوبت‌ها → سوییچ اصلاً صدا زده نمی‌شود', async () => {
    mockFeatureOn = false;
    setServicesActive(true);
    mockFutureCountLegacy.mockRejectedValue(new Error('down'));

    render(<FeedActionsSection />);
    fireEvent.click(getSwitch());

    await waitFor(() => {
      expect(mockFutureCountLegacy).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(getSwitch()).not.toBeDisabled();
    });
    expect(mockToggleLegacy).not.toHaveBeenCalled();
    expect(getSwitch().checked).toBe(true);
  });
});

/** ۴۰۹ مسیر قدیمی لوتولی (پزشکِ پیایلوتِ بی‌فلگ با چت باز) — شکل واقعی بدنهٔ خطای لوتولی */
const legacyConflict409 = () =>
  Object.assign(new Error('Request failed with status code 409'), {
    isAxiosError: true,
    response: {
      status: 409,
      data: {
        errors: [
          {
            status: '409',
            title: 'Conflict',
            detail: 'فعال‌سازی ویزیت آنلاین ممکن نیست: 1 چت باز بی‌پاسخ دارید. ابتدا به چت‌ها پاسخ دهید، سپس دوباره فعال کنید.',
          },
        ],
      },
    },
  });

describe('FeedActionsSection — ۴۰۹ مسیر قدیمی = شیت چت‌ها، نه توست عمومی (تصمیم مالک ۲۰۲۶-۱۰-۲۵)', () => {
  it('فلگ خاموش + ۴۰۹ هنگام فعال‌سازی → همان مسیر گارد صدا زده می‌شود و شیت چت‌ها باز می‌شود', async () => {
    setServicesActive(false);
    mockToggleLegacy.mockRejectedValue(legacyConflict409());
    mockEnableGuarded.mockResolvedValue({
      allowed: false,
      open_count: 1,
      chats: [{ ticket_id: 21, book_id: 'b-21', patient_name: 'مریم نادری', hours_overdue: 3.2, chat_url: 'https://hami.paziresh24.com/tickets/21' }],
    });

    render(<FeedActionsSection />);
    fireEvent.click(getSwitch());

    const sheet = await screen.findByRole('dialog', { name: 'فعال‌سازی ویزیت آنلاین ممکن نیست' });
    expect(mockToggleLegacy).toHaveBeenCalledWith('uc-online-1', 0);
    expect(mockEnableGuarded).toHaveBeenCalledWith('uc-online-1');
    expect(sheet).toHaveTextContent('مریم نادری');
    expect(getSwitch().checked).toBe(false);
    expect(switchLooksOn()).toBe(false);
    expect(mockSetStatus).not.toHaveBeenCalled();
  });

  it('فلگ خاموش + ۴۰۹ و پاسخ‌داده‌شدن چت‌ها در این فاصله → مسیر گارد روشن می‌کند و read-back ملاک است', async () => {
    setServicesActive(false);
    mockToggleLegacy.mockRejectedValue(legacyConflict409());
    mockEnableGuarded.mockResolvedValue({ allowed: true, can_booking: '1', verified: true });

    render(<FeedActionsSection />);
    fireEvent.click(getSwitch());

    await waitFor(() => {
      expect(getSwitch().checked).toBe(true);
    });
    expect(mockSetStatus).toHaveBeenCalledWith('uc-online-1', 1);
    expect(screen.queryByRole('dialog', { name: 'فعال‌سازی ویزیت آنلاین ممکن نیست' })).toBeNull();
  });

  it('فلگ خاموش + ۴۰۹ و شکست مسیر گارد → سوییچ خاموش می‌ماند و قفل نمی‌ماند', async () => {
    setServicesActive(false);
    mockToggleLegacy.mockRejectedValue(legacyConflict409());
    mockEnableGuarded.mockRejectedValue(new Error('network down'));

    render(<FeedActionsSection />);
    fireEvent.click(getSwitch());

    await waitFor(() => {
      expect(mockEnableGuarded).toHaveBeenCalledWith('uc-online-1');
    });
    await waitFor(() => {
      expect(screen.getByText('ساعات کاری، مرخصی، تعرفه')).toBeInTheDocument();
    });
    expect(getSwitch().checked).toBe(false);
    expect(getSwitch()).not.toBeDisabled();
  });

  it('فلگ خاموش + خطای غیر ۴۰۹ (۵۰۰) → مسیر گارد صدا زده نمی‌شود (رفتار قبلی)', async () => {
    setServicesActive(false);
    mockToggleLegacy.mockRejectedValue(
      Object.assign(new Error('500'), { isAxiosError: true, response: { status: 500, data: {} } }),
    );

    render(<FeedActionsSection />);
    fireEvent.click(getSwitch());

    await waitFor(() => {
      expect(mockToggleLegacy).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(screen.getByText('ساعات کاری، مرخصی، تعرفه')).toBeInTheDocument();
    });
    expect(mockEnableGuarded).not.toHaveBeenCalled();
    expect(getSwitch().checked).toBe(false);
  });
});
