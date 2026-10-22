/**
 * ErrorState – نمایش یکپارچه خطا با امکان بازگشت و تلاش مجدد
 */

import { useNavigate } from "react-router-dom";
import { toUserMessage } from "../utils/userMessage";
import cn from "@/common/utils/classNames";

const BTN = "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border-none px-3.5 py-2 font-[inherit] text-[0.8125rem] font-semibold cursor-pointer transition duration-150 enabled:active:scale-[0.98] motion-reduce:enabled:active:scale-100";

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

function AlertIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function RetryIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M1 4v6h6" />
      <path d="M23 20v-6h-6" />
      <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4-4.36 4.36A9 9 0 0 1 3.51 15" />
    </svg>
  );
}

function BackIcon() {
  return (
    <svg className="rtl:-scale-x-100" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M19 12H5" />
      <path d="M12 19l-7-7 7-7" />
    </svg>
  );
}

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
        "box-border flex min-h-0 w-full flex-1 items-center justify-center self-stretch text-slate-800 max-[399px]:px-3.5 max-[399px]:py-5",
        embedded ? "error-state--embedded px-4 py-6" : "error-state--page px-5 py-6"
      )}
      dir="rtl"
      role="alert"
    >
      <div
        className={cn(
          "motion-content-enter flex w-full flex-col gap-3.5 rounded-[var(--app-alert-radius,22px)] border px-[18px] py-4 backdrop-blur-[14px] backdrop-saturate-[1.12] max-[399px]:rounded-2xl max-[399px]:p-3.5",
          "[background:var(--app-alert-error-bg)] [border-color:var(--app-alert-error-border)] [box-shadow:var(--app-alert-error-shadow)]",
          embedded ? "max-w-[340px]" : "max-w-[360px]"
        )}
      >
        <div className={cn("flex w-full flex-row gap-3 text-right", embedded ? "items-start" : "items-center")}>
          <span
            className={cn(
              "inline-flex shrink-0 items-center justify-center rounded-[14px] border border-white/45 bg-white/40 text-[color:var(--app-alert-error-color,#b91c1c)] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-[8px]",
              embedded ? "h-10 w-10" : "h-11 w-11"
            )}
            aria-hidden
          >
            <AlertIcon />
          </span>
          <div className="min-w-0 flex-1 pt-0.5 text-right">
            <p className={cn("m-0 mb-[5px] font-extrabold leading-[1.35] tracking-[-0.01em] text-slate-900", embedded ? "text-[0.9375rem]" : "text-[1.0625rem]")}>
              {displayTitle}
            </p>
            <p className={cn("m-0 leading-[1.65] text-slate-500", embedded ? "text-[0.8125rem]" : "text-sm")}>{displayMessage}</p>
          </div>
        </div>

        {hasActions && (
          <div className="flex w-full flex-wrap items-center justify-end gap-2 border-t border-slate-900/[0.06] pt-3 max-[399px]:justify-center">
            {canRetry && (
              <button
                type="button"
                className={cn(
                  BTN,
                  "bg-primary text-white shadow-[0_2px_10px_rgba(56,97,251,0.22)] enabled:hover:bg-[#547efc] disabled:cursor-not-allowed disabled:opacity-[0.72]"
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
                    <RetryIcon />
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
                  "border border-solid border-white/45 bg-white/35 text-slate-500 backdrop-blur-[8px] hover:border-white/55 hover:bg-white/55 hover:text-slate-800"
                )}
                onClick={() => navigate("/")}
              >
                <BackIcon />
                بازگشت
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
