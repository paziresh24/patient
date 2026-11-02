/**
 * ErrorState – نمایش یکپارچه خطا با امکان بازگشت و تلاش مجدد
 */

import Loading from "@/common/components/atom/loading";
import { SettingsButton, SettingsSection } from "@/common/components/settings/settingsList";
import { useNavigate } from "../router";
import { toUserMessage } from "../utils/userMessage";
import cn from "@/common/utils/classNames";
import ErrorIcon from "@/common/components/icons/error";
import RefreshIcon from "@/common/components/icons/refresh";
import BackIcon from "@/common/components/icons/back";

const MESSAGES = {
  400: "آدرس وارد شده معتبر نیست.",
  403: "شما دسترسی لازم برای مشاهده این درخواست را ندارید.",
  404: "گفت‌وگو یافت نشد.",
  default: "خطا در بارگذاری گفت‌وگو.",
};

const TITLES = {
  400: "آدرس نامعتبر",
  403: "دسترسی ندارید",
  404: "یافت نشد",
  default: "خطا",
};

export default function ErrorState({
  status,
  title,
  message,
  onRetry,
  retrying = false,
  showRetry = true,
  embedded = false,
  showBack = true,
}) {
  const navigate = useNavigate();
  const usePredefined = status === 400 || status === 403 || status === 404;
  const displayMessage = usePredefined
    ? MESSAGES[status]
    : toUserMessage(message, MESSAGES[status] ?? MESSAGES.default, status === 401 || status >= 500 ? status : undefined);
  const displayTitle = title ?? TITLES[status] ?? TITLES.default;
  const canRetry = showRetry && status !== 403 && status !== 404 && status !== 400 && onRetry;

  return (
    <div
      className={cn(
        "box-border flex min-h-0 w-full flex-1 items-center justify-center self-stretch text-slate-900 [@media(max-width:399px)]:px-3.5 [@media(max-width:399px)]:py-5",
        embedded ? "error-state--embedded px-4 py-6" : "error-state--page px-5 py-6"
      )}
      dir="rtl"
      role="alert"
    >
      <div className={cn("motion-content-enter flex w-full flex-col gap-2.5", embedded ? "max-w-[340px]" : "max-w-[360px]")}>
        <SettingsSection>
          <div className="flex w-full flex-row items-center gap-3 px-[18px] py-3 text-right">
            <span className="inline-flex size-10 shrink-0 items-center justify-center text-red-500" aria-hidden>
              <ErrorIcon className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1 text-right">
              <p className="m-0 mb-1 text-[15px] font-medium leading-[23px] text-[#222]">{displayTitle}</p>
              <p className="m-0 text-[13px] leading-[19px] text-[#767c86]">{displayMessage}</p>
            </div>
          </div>
        </SettingsSection>

        {canRetry && (
          <SettingsButton onClick={() => onRetry?.()} disabled={retrying}>
            {retrying ? (
              <>
                <Loading width={20} height={20} />
                در حال تلاش...
              </>
            ) : (
              <>
                <RefreshIcon className="h-4 w-4" aria-hidden />
                تلاش مجدد
              </>
            )}
          </SettingsButton>
        )}
        {showBack && (
          <SettingsButton variant="plain" onClick={() => navigate("/")}>
            <BackIcon className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
            بازگشت
          </SettingsButton>
        )}
      </div>
    </div>
  );
}
