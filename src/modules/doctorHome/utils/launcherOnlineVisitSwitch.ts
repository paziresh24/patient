import toast from 'react-hot-toast';
import { enableOnlineVisitGuarded, toggleCanBooking } from '../apis/onlineVisit';
import { formatOvLockUntil, lockedUntilMessage } from './ovLockUntil';

// سوییچ ویزیت آنلاین ویجت لانچر (Plasmic: PlasmicLauncherBlocksWidgetsNelson).
// قبلاً PATCH را می‌زد و پاسخ را دور می‌ریخت: سوییچ optimistic «فعال» می‌ماند حتی وقتی لوتولی
// با ۴۰۹ (چت بازِ بی‌پاسخ) رد کرده بود — تا رفرش (گزارش ۲۰۲۶-۱۰-۲۵). حالا خروجی همیشه
// وضعیت واقعی سرور است و ویجت سوییچ را با آن هم‌تراز می‌کند.

const GENERIC_ERROR = 'تغییر وضعیت انجام نشد — دوباره تلاش کنید';
const ENABLED_TOAST =
  'نوبت‌دهی ویزیت آنلاین در ساعت کاری تعریف شده فعال شد. لطفا در «راس زمان نوبت بیمار» پاسخگو باشید.';
const DISABLED_TOAST =
  'ویزیت آنلاین شما «غیرفعال» شد. در زمانی که قادر به پاسخگویی به بیماران در راس زمان نوبت بیمار هستید وضعیت ویزیت آنلاین خود را «فعال» کنید.';

type HttpErrorLike = { response?: { status?: unknown; data?: unknown } };

/** دلیل فارسی ۴۰۹ لوتولی ({errors:[{detail}]}) — اگر نبود undefined */
const conflictDetail = (err: unknown): string | undefined => {
  const data = typeof err === 'object' && err !== null ? (err as HttpErrorLike).response?.data : undefined;
  const errors = (data as { errors?: unknown } | null | undefined)?.errors;
  const detail = Array.isArray(errors) ? (errors[0] as { detail?: unknown } | null)?.detail : undefined;
  return typeof detail === 'string' && detail.trim() ? detail : undefined;
};

const blockedMessage = (openCount: number) =>
  `فعال‌سازی ویزیت آنلاین ممکن نیست: ${openCount.toLocaleString('fa-IR')} چت باز بی‌پاسخ دارید. ابتدا به چت‌ها پاسخ دهید، سپس دوباره فعال کنید.`;

/**
 * @param checked وضعیتی که پزشک با کلیک خواسته (true = روشن)
 * @returns وضعیت واقعی سرور بعد از این تلاش (برای $state._switch.checked)
 */
export async function toggleOnlineVisitFromLauncher(
  userCenterId: string | undefined | null,
  checked: boolean,
): Promise<boolean> {
  const previous = !checked;
  if (!userCenterId) return previous;

  if (checked) {
    // فعال‌سازی همیشه از مسیر گارد لوتولی (فول‌رول‌اوت ۱۴۰۵/۰۸/۱۲: همهٔ پزشکان ویزیت آنلاین زیر قانون چت بی‌پاسخ‌اند)
    try {
      const res = await enableOnlineVisitGuarded(userCenterId);
      if (res.allowed === false) {
        const lockLabel = res.locked_until ? formatOvLockUntil(res.locked_until) : null;
        const openCount = Number(res.open_count ?? res.chats?.length ?? 0);
        if (lockLabel) toast.error(lockedUntilMessage(lockLabel));
        else toast.error(openCount > 0 ? blockedMessage(openCount) : GENERIC_ERROR);
        return false;
      }
      const next = Number(res.can_booking ?? 1) === 1;
      if (next) toast.success(ENABLED_TOAST);
      else toast.error(GENERIC_ERROR);
      return next;
    } catch (err) {
      toast.error(conflictDetail(err) ?? GENERIC_ERROR);
      return false;
    }
  }

  try {
    // غیرفعال‌سازی: سرویس سوییچ است؛ وضعیت «فعلی» را می‌گیرد و برعکسش می‌کند؛ read-back ملاک است
    const next = (await toggleCanBooking(userCenterId, 1)) === 1;
    toast.success(next ? ENABLED_TOAST : DISABLED_TOAST);
    return next;
  } catch {
    toast.error(GENERIC_ERROR);
    return previous;
  }
}
