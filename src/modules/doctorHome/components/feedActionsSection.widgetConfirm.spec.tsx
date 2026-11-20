/**
 * The online-visit widget's question (/_/?sheets=online-visit&set=on|off): it runs the very switch of doctor home.
 * (Setup copied from feedActionsSection.ovGuard.spec.tsx.)
 * فول‌رول‌اوت ۱۴۰۵/۰۸/۱۲: فلگ dr_ov_booking_guard حذف شد؛ فعال‌سازی/غیرفعال‌سازی
 * برای همهٔ پزشکان همیشه از مسیر گارد لوتولی می‌رود (PATCH قدیمی n8n دیگر نیست).
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';

const mockEnableGuarded = jest.fn();
const mockDisableGuarded = jest.fn();
const mockDeleteGuarded = jest.fn();
const mockSetStatus = jest.fn();

// کش وضعیت (useQuery واقعی) — setQueryData باید رندر دوباره بدهد
let mockCanBooking: number | undefined = 0;
const mockStatusListeners = new Set<() => void>();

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

let mockQuery: Record<string, string> = {};
jest.mock('next/router', () => ({
  useRouter: () => ({ query: mockQuery, isReady: true, push: jest.fn(), replace: jest.fn(), pathname: '/_', asPath: '/_', events: { on: jest.fn(), off: jest.fn() } }),
}));

// زنجیرهٔ designSystem → DsDateStrip → apis/holidays → common/apis/client.ts → getConfig()
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));

jest.mock('../utils/analytics', () => ({ sendDoctorHomeEvent: jest.fn() }));

// شیت گارد دیگر DsDrawer نیست — پورتال عین نلسون‌فرانت است (role=dialog)؛
// مک DsDrawer فقط برای بقیهٔ شیت‌های منو می‌ماند که در تست بسته‌اند.
jest.mock('./DsDrawer', () => ({
  DsDrawer: ({ open, title, children }: { open?: boolean; title?: string; children: React.ReactNode }) =>
    open ? (
      <div data-testid="ds-drawer-host">
        <h2>{title}</h2>
        {children}
      </div>
    ) : null,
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
  mockCanBooking = 0;
  jest.clearAllMocks();
  [mockEnableGuarded, mockDisableGuarded, mockDeleteGuarded].forEach(mock => mock.mockReset());
});

const setServicesActive = (active: boolean) => {
  mockCanBooking = active ? 1 : 0;
};


const openFromWidget = (set: string) => {
  mockQuery = { sheets: 'online-visit', set };
  window.history.replaceState({}, '', `/_/?sheets=online-visit&set=${set}`);
};

describe('FeedActionsSection — the online-visit widget question', () => {
  // a sheet closed in one test stays «just closed» for a moment (useSheetRoute): each test starts a minute later
  const realNow = Date.now.bind(Date);
  let shift = 0;
  beforeEach(() => {
    shift += 60_000;
    jest.spyOn(Date, 'now').mockImplementation(() => realNow() + shift);
  });
  afterEach(() => {
    mockQuery = {};
    window.history.replaceState({}, '', '/');
  });

  it('set=on: asks «روشن شود؟»; انصراف changes nothing', async () => {
    setServicesActive(false);
    openFromWidget('on');
    render(<FeedActionsSection />);
    expect(await screen.findByText('ویزیت آنلاین روشن شود؟')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'انصراف' }));
    expect(mockEnableGuarded).not.toHaveBeenCalled();
    expect(mockDisableGuarded).not.toHaveBeenCalled();
  });

  it('set=on → «روشن‌کردن» runs the guarded enable, and its chats sheet when blocked', async () => {
    setServicesActive(false);
    mockEnableGuarded.mockResolvedValue({ allowed: false, open_count: 2, chats: [] });
    openFromWidget('on');
    render(<FeedActionsSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'روشن‌کردن' }));
    await waitFor(() => expect(mockEnableGuarded).toHaveBeenCalledWith('uc-online-1'));
    expect(await screen.findByRole('dialog', { name: 'فعال‌سازی ویزیت آنلاین ممکن نیست' })).toBeTruthy();
  });

  it('set=off → «خاموش‌کردن» runs the guarded disable, then the future-books question', async () => {
    setServicesActive(true);
    mockDisableGuarded.mockResolvedValue({ can_booking: 0, future_count: 3 });
    openFromWidget('off');
    render(<FeedActionsSection />);
    expect(await screen.findByText('ویزیت آنلاین خاموش شود؟')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'خاموش‌کردن' }));
    await waitFor(() => expect(mockDisableGuarded).toHaveBeenCalledWith('uc-online-1'));
    expect(await screen.findByTestId('ov-future-modal')).toBeTruthy();
  });

  it('already in the asked state: says so, no action button', async () => {
    setServicesActive(true);
    openFromWidget('on');
    render(<FeedActionsSection />);
    expect(await screen.findByText('ویزیت آنلاین روشن است')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'روشن‌کردن' })).toBeNull();
  });
});
