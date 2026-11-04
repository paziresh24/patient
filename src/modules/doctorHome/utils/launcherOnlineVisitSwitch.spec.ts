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
  it('روشن‌کردن همیشه از مسیر گارد لوتولی؛ PATCH قدیمی اصلاً صدا زده نمی‌شود', async () => {
    mockEnableGuarded.mockResolvedValue({ allowed: true, can_booking: '1' });
    await expect(toggleOnlineVisitFromLauncher('uc-1', true)).resolves.toBe(true);
    expect(mockEnableGuarded).toHaveBeenCalledWith('uc-1');
    expect(mockToggle).not.toHaveBeenCalled();
    expect(mockToastSuccess).toHaveBeenCalled();
  });

  it('چت باز بی‌پاسخ (allowed:false) → سوییچ خاموش و دلیل «چت باز» در توست', async () => {
    mockEnableGuarded.mockResolvedValue({ allowed: false, open_count: 2, chats: [{ ticket_id: 1 }, { ticket_id: 2 }] });
    await expect(toggleOnlineVisitFromLauncher('uc-1', true)).resolves.toBe(false);
    expect(mockToastError).toHaveBeenCalledTimes(1);
    expect(String(mockToastError.mock.calls[0][0])).toContain('چت');
    expect(mockToastSuccess).not.toHaveBeenCalled();
  });

  it('قفل پلکان (allowed:false + locked_until) → توست «تا … غیرفعال است»، نه پیام مبهم', async () => {
    const until = new Date(Date.now() + 3 * 3600 * 1000).toISOString();
    mockEnableGuarded.mockResolvedValue({ allowed: false, open_count: 0, chats: [], locked_until: until });
    await expect(toggleOnlineVisitFromLauncher('uc-1', true)).resolves.toBe(false);
    const msg = String(mockToastError.mock.calls[0][0]);
    expect(msg).toContain('غیرفعال است');
    expect(msg).toContain('نقض قوانین ویزیت آنلاین پذیرش۲۴');
    expect(msg).not.toContain('خودکار');
    expect(msg).not.toBe('تغییر وضعیت انجام نشد — دوباره تلاش کنید');
  });

  it('allowed:false بی چت و بی قفل → پیام عمومی', async () => {
    mockEnableGuarded.mockResolvedValue({ allowed: false, open_count: 0, chats: [] });
    await expect(toggleOnlineVisitFromLauncher('uc-1', true)).resolves.toBe(false);
    expect(mockToastError).toHaveBeenCalledWith('تغییر وضعیت انجام نشد — دوباره تلاش کنید');
  });

  it('شکست مسیر گارد → خاموش و دلیل فارسی ۴۰۹ اگر بود', async () => {
    mockEnableGuarded.mockRejectedValue(conflict409());
    await expect(toggleOnlineVisitFromLauncher('uc-1', true)).resolves.toBe(false);
    expect(mockToastError).toHaveBeenCalledWith(DETAIL);
  });

  it('خطای شبکه هنگام روشن‌کردن → خاموش و پیام عمومی', async () => {
    mockEnableGuarded.mockRejectedValue(new Error('network'));
    await expect(toggleOnlineVisitFromLauncher('uc-1', true)).resolves.toBe(false);
    expect(mockToastError).toHaveBeenCalledWith('تغییر وضعیت انجام نشد — دوباره تلاش کنید');
  });

  it('خاموش‌کردن موفق → خاموش (سوییچ قدیمی با وضعیت فعلی ۱)', async () => {
    mockToggle.mockResolvedValue(0);
    await expect(toggleOnlineVisitFromLauncher('uc-1', false)).resolves.toBe(false);
    expect(mockToggle).toHaveBeenCalledWith('uc-1', 1);
    expect(mockEnableGuarded).not.toHaveBeenCalled();
  });

  it('خطا هنگام خاموش‌کردن → روشن می‌ماند', async () => {
    mockToggle.mockRejectedValue(new Error('network'));
    await expect(toggleOnlineVisitFromLauncher('uc-1', false)).resolves.toBe(true);
  });

  it('بدون user_center_id → هیچ فراخوانی، وضعیت قبلی', async () => {
    await expect(toggleOnlineVisitFromLauncher(undefined, true)).resolves.toBe(false);
    expect(mockToggle).not.toHaveBeenCalled();
    expect(mockEnableGuarded).not.toHaveBeenCalled();
  });
});
