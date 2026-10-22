/**
 * ErrorState – نمایش یکپارچه خطا با امکان بازگشت و تلاش مجدد
 */

import { useNavigate } from "react-router-dom";
import { toUserMessage } from "../utils/userMessage";
import cn from "@/common/utils/classNames";
import ErrorIcon from "@/common/components/icons/error";
import RefreshIcon from "@/common/components/icons/refresh";
import BackIcon from "@/common/components/icons/back";

const BTN = "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-none px-4 py-2.5 font-[inherit] text-sm font-medium cursor-pointer transition duration-150 enabled:active:scale-[0.98] motion-reduce:enabled:active:scale-100";

const MESSAGES = {
  400: "آدرس وارد شده معتبر نیست.",
  403: "شما دسترسی لازم برای مشاهده این درخواست را ندارید.",
  404: "گفتگو یافت نشد.",
  default: "خطا در بارگذاری گفتگو.",
};

const TITLES = {
  400: "آدرس نامعتبر",
  403: "دسترسی ندارید",
  404: "یافت نشد",
  default: "خطا",
};

export default function ErrorState({
  status,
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
  const displayTitle = TITLES[status] ?? TITLES.default;
  const canRetry = showRetry && status !== 403 && status !== 404 && status !== 400 && onRetry;
  const hasActions = canRetry || showBack;

  return (
    <div
      className={cn(
        "box-border flex min-h-0 w-full flex-1 items-center justify-center self-stretch text-slate-900 [@media(max-width:399px)]:px-3.5 [@media(max-width:399px)]:py-5",
        embedded ? "error-state--embedded px-4 py-6" : "error-state--page px-5 py-6"
      )}
      dir="rtl"
      role="alert"
    >
      <div
        className={cn(
          "motion-content-enter flex w-full flex-col gap-3.5 rounded-2xl border border-slate-200 bg-white px-[18px] py-4 [@media(max-width:399px)]:p-3.5",
          embedded ? "max-w-[340px]" : "max-w-[360px]"
        )}
      >
        <div className={cn("flex w-full flex-row gap-3 text-right", embedded ? "items-start" : "items-center")}>
          <span
            className={cn(
              "inline-flex shrink-0 items-center justify-center text-red-500",
              embedded ? "h-10 w-10" : "h-11 w-11"
            )}
            aria-hidden
          >
            <ErrorIcon className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1 pt-0.5 text-right">
            <p className={cn("m-0 mb-[5px] font-medium leading-[1.35] text-slate-900", embedded ? "text-[0.9375rem]" : "text-[1.0625rem]")}>
              {displayTitle}
            </p>
            <p className={cn("m-0 leading-[1.65] text-slate-500", embedded ? "text-[0.8125rem]" : "text-sm")}>{displayMessage}</p>
          </div>
        </div>

        {hasActions && (
          <div className="flex w-full flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 [@media(max-width:399px)]:justify-center">
            {canRetry && (
              <button
                type="button"
                className={cn(
                  BTN,
                  "bg-primary text-white enabled:active:opacity-90 disabled:cursor-not-allowed disabled:opacity-[0.72]"
                )}
                onClick={() => onRetry?.()}
                disabled={retrying}
              >
                {retrying ? (
                  <>
                    <span
                      className="inline-block h-3.5 w-3.5 rounded-full border-2 border-white/35 border-t-white animate-[spin_0.75s_linear_infinite]"
                      aria-hidden
                    />
                    در حال تلاش...
                  </>
                ) : (
                  <>
                    <RefreshIcon className="h-4 w-4" aria-hidden />
                    تلاش مجدد
                  </>
                )}
              </button>
            )}
            {showBack && (
              <button
                type="button"
                className={cn(
                  BTN,
                  "border border-solid border-slate-200 bg-white text-slate-700 enabled:active:bg-slate-50"
                )}
                onClick={() => navigate("/")}
              >
                <BackIcon className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
                بازگشت
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
