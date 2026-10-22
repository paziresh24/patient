/**
 * ErrorState – نمایش یکپارچه خطا با امکان بازگشت و تلاش مجدد
 */

import { useNavigate } from "react-router-dom";
import { toUserMessage } from "../utils/userMessage";
import "./ErrorState.css";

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
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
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
      className={`error-state${embedded ? " error-state--embedded" : " error-state--page"}`}
      dir="rtl"
      role="alert"
    >
      <div className="error-state__content motion-content-enter">
        <div className="error-state__main">
          <span className="error-state__icon" aria-hidden>
            <AlertIcon />
          </span>
          <div className="error-state__copy">
            <p className="error-state__title">{displayTitle}</p>
            <p className="error-state__message">{displayMessage}</p>
          </div>
        </div>

        {hasActions && (
          <div className="error-state__actions">
            {canRetry && (
              <button
                type="button"
                className="error-state__btn error-state__btn--primary"
                onClick={() => onRetry?.()}
                disabled={retrying}
              >
                {retrying ? (
                  <>
                    <span className="error-state__spinner" aria-hidden />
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
                className="error-state__btn error-state__btn--ghost"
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
