/**
 * فرم وارد کردن کد TOTP وقتی سرور 403 needTwoFa برمی‌گرداند.
 * شش باکس جدا، خودکار تأیید با تکمیل ۶ رقم.
 */

import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { verifyTotp } from "../api/twoFa";
import { showErrorToast } from "../utils/notifications";
import TwoFaCodeInput from "./TwoFaCodeInput";
import { toUserMessage } from "../utils/userMessage";

export default function TwoFaVerifyForm({ onSuccess }) {
  const [submitting, setSubmitting] = useState(false);
  const [codeError, setCodeError] = useState(false);

  const handleSubmit = async (code) => {
    setCodeError(false);
    setSubmitting(true);
    try {
      await verifyTotp(code);
      if (typeof onSuccess === "function") onSuccess();
      else window.location.reload();
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "کد نامعتبر است."));
      setCodeError(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="two-fa-verify flex min-h-[var(--viewport-height,100dvh)] items-center justify-center bg-[#F2F2F2] p-6"
      dir="rtl"
    >
      <div className="w-full max-w-[400px] rounded-[14px] bg-white px-6 py-8 shadow-card">
        <div
          className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary"
          aria-hidden
        >
          <ShieldCheck className="h-7 w-7" strokeWidth={1.8} />
        </div>
        <h1 className="mb-2 text-center text-[18px] font-semibold text-[#222]">احراز هویت دو مرحله‌ای</h1>
        <p className="mb-6 text-center text-[13.5px] leading-[24px] text-[#767c86]">
          کد شش رقمی نمایش‌داده‌شده در اپ احراز هویت (مثل Google Authenticator) را وارد کنید.
        </p>
        <div className="flex flex-col items-center gap-2">
          <TwoFaCodeInput
            onSubmit={handleSubmit}
            disabled={submitting}
            error={codeError}
            aria-label="کد احراز هویت"
          />
          {submitting && (
            <p className="text-[13px] text-[#767c86]">در حال بررسی...</p>
          )}
        </div>
      </div>
    </div>
  );
}
