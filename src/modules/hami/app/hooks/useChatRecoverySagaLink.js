import { useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { isChatRecoverySagaUrl, runChatRecoverySaga } from "../utils/chatRecoverySaga";
import { chatRecoveryInplaceLinksEnabled } from "../utils/chatRecoverySagaConfig";
import { showErrorToast, showSuccessToast } from "../utils/notifications";

/**
 * روی کلیک لینک‌های saga بازیابی گفتگو (جایگزینی پزشک و مشابه)، به‌جای ناوبری/تب
 * جدید، همان‌جا fetch می‌زند و نتیجه را با toast اعلام می‌کند.
 * خروجی: handleClick(event, href) → true اگر این لینک را گرفته (preventDefault شده)، وگرنه false
 * (یعنی لینک‌های غیر-saga دست‌نخورده می‌مانند و رفتار native خودشان ادامه پیدا می‌کند).
 */
export function useChatRecoverySagaLink() {
  const navigate = useNavigate();
  const pendingHrefsRef = useRef(new Set());

  return useCallback(
    (event, href) => {
      if (!chatRecoveryInplaceLinksEnabled) return false;
      if (!isChatRecoverySagaUrl(href)) return false;

      event.preventDefault();
      event.stopPropagation();

      if (pendingHrefsRef.current.has(href)) return true;
      pendingHrefsRef.current.add(href);

      showSuccessToast("در حال انجام درخواست؛ نتیجه را همین‌جا اعلام می‌کنیم…");

      runChatRecoverySaga(href)
        .then(({ json, redirectUrl }) => {
          if (json?.message) showSuccessToast(json.message);
          if (redirectUrl) {
            try {
              const target = new URL(redirectUrl, window.location.origin);
              if (target.origin === window.location.origin) {
                navigate(`${target.pathname}${target.search}${target.hash}`);
              }
            } catch {
              // redirect_url نامعتبر — نادیده گرفته می‌شود، نتیجه از قبل با toast اعلام شده
            }
          }
        })
        .catch((error) => {
          showErrorToast(
            error?.payload?.message ||
              "در انجام درخواست مشکلی پیش آمد. ممکن است هنوز در حال انجام باشد؛ وضعیت گفتگو را بررسی کنید."
          );
        })
        .finally(() => {
          pendingHrefsRef.current.delete(href);
        });

      return true;
    },
    [navigate]
  );
}
