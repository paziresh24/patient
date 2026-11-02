/**
 * سوییچ ویزیت آنلاین ویجت لانچر (Plasmic) — بعد از هر پاسخ، سوییچ باید وضعیت واقعی سرور را
 * نشان دهد، نه optimistic «فعال» (باگ ۲۰۲۶-۱۰-۲۵: بعد از ۴۰۹ گارد، سوییچ تا رفرش روشن می‌ماند).
 */
const mockToggle = jest.fn();
const mockEnableGuarded = jest.fn();
const mockToastSuccess = jest.fn();
const mockToastError = jest.fn();

jest.mock('../apis/onlineVisit', () => ({
  toggleCanBooking: (...args: unknown[]) => mockToggle(...args),
  enableOnlineVisitGuarded: (...args: unknown[]) => mockEnableGuarded(...args),
}));

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: (...a: unknown[]) => mockToastSuccess(...a), error: (...a: unknown[]) => mockToastError(...a) },
}));

import { toggleOnlineVisitFromLauncher } from './launcherOnlineVisitSwitch';

const DETAIL = 'فعال‌سازی ویزیت آنلاین ممکن نیست: 2 چت باز بی‌پاسخ دارید. ابتدا به چت‌ها پاسخ دهید، سپس دوباره فعال کنید.';
const conflict409 = (detail: string = DETAIL) =>
  Object.assign(new Error('409'), {
    isAxiosError: true,
    response: { status: 409, data: { errors: [{ status: '409', title: 'Conflict', detail }] } },
  });

beforeEach(() => {
  [mockToggle, mockEnableGuarded, mockToastSuccess, mockToastError].forEach(m => m.mockReset());
});

describe('toggleOnlineVisitFromLauncher', () => {
  it('موفق → وضعیت read-back سرور برمی‌گردد (روشن)', async () => {
    mockToggle.mockResolvedValue(1);
    await expect(toggleOnlineVisitFromLauncher('uc-1', true)).resolves.toBe(true);
    expect(mockToggle).toHaveBeenCalledWith('uc-1', 0);
    expect(mockToastSuccess).toHaveBeenCalled();
  });

  it('موفق در خاموش‌کردن → خاموش', async () => {
    mockToggle.mockResolvedValue(0);
    await expect(toggleOnlineVisitFromLauncher('uc-1', false)).resolves.toBe(false);
    expect(mockToggle).toHaveBeenCalledWith('uc-1', 1);
  });

  it('۴۰۹ گارد + مسیر گارد allowed:false → سوییچ خاموش و دلیل «چت باز» در توست', async () => {
    mockToggle.mockRejectedValue(conflict409());
    mockEnableGuarded.mockResolvedValue({ allowed: false, open_count: 2, chats: [{ ticket_id: 1 }, { ticket_id: 2 }] });

    await expect(toggleOnlineVisitFromLauncher('uc-1', true)).resolves.toBe(false);
    expect(mockEnableGuarded).toHaveBeenCalledWith('uc-1');
    expect(mockToastError).toHaveBeenCalledTimes(1);
    expect(String(mockToastError.mock.calls[0][0])).toContain('چت');
    expect(mockToastSuccess).not.toHaveBeenCalled();
  });

  it('۴۰۹ و چت‌ها در این فاصله جواب گرفتند (allowed:true) → روشن با read-back', async () => {
    mockToggle.mockRejectedValue(conflict409());
    mockEnableGuarded.mockResolvedValue({ allowed: true, can_booking: '1' });

    await expect(toggleOnlineVisitFromLauncher('uc-1', true)).resolves.toBe(true);
    expect(mockToastSuccess).toHaveBeenCalled();
  });

  it('۴۰۹ و شکست مسیر گارد → خاموش و دلیل فارسی ۴۰۹', async () => {
    mockToggle.mockRejectedValue(conflict409());
    mockEnableGuarded.mockRejectedValue(new Error('network'));

    await expect(toggleOnlineVisitFromLauncher('uc-1', true)).resolves.toBe(false);
    expect(mockToastError).toHaveBeenCalledWith(DETAIL);
  });

  it('خطای دیگر (۵۰۰) هنگام روشن‌کردن → به وضعیت قبلی (خاموش) برمی‌گردد', async () => {
    mockToggle.mockRejectedValue(Object.assign(new Error('500'), { response: { status: 500 } }));
    await expect(toggleOnlineVisitFromLauncher('uc-1', true)).resolves.toBe(false);
    expect(mockEnableGuarded).not.toHaveBeenCalled();
    expect(mockToastError).toHaveBeenCalledWith('تغییر وضعیت انجام نشد — دوباره تلاش کنید');
  });

  it('خطای دیگر هنگام خاموش‌کردن → روشن می‌ماند', async () => {
    mockToggle.mockRejectedValue(new Error('network'));
    await expect(toggleOnlineVisitFromLauncher('uc-1', false)).resolves.toBe(true);
  });

  it('بدون user_center_id → هیچ فراخوانی، وضعیت قبلی', async () => {
    await expect(toggleOnlineVisitFromLauncher(undefined, true)).resolves.toBe(false);
    expect(mockToggle).not.toHaveBeenCalled();
  });
});
