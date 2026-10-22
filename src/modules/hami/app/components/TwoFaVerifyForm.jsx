/**
 * فرم وارد کردن کد TOTP وقتی سرور 403 needTwoFa برمی‌گرداند.
 * شش باکس جدا، خودکار تأیید با تکمیل ۶ رقم.
 */

import { useState } from "react";
import { verifyTotp } from "../api/twoFa";
import { showErrorToast } from "../utils/notifications";
import TwoFaCodeInput from "./TwoFaCodeInput";
import "./TwoFaVerifyForm.css";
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
    <div className="two-fa-verify" dir="rtl">
      <div className="two-fa-verify__card">
        <div className="two-fa-verify__icon" aria-hidden>
          <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z" fill="currentColor"/>
          </svg>
        </div>
        <h1 className="two-fa-verify__title">احراز هویت دو مرحله‌ای</h1>
        <p className="two-fa-verify__desc">
          کد شش رقمی نمایش‌داده‌شده در اپ احراز هویت (مثل Google Authenticator) را وارد کنید.
        </p>
        <div className="two-fa-verify__form">
          <TwoFaCodeInput
            onSubmit={handleSubmit}
            disabled={submitting}
            error={codeError}
            aria-label="کد احراز هویت"
          />
          {submitting && (
            <p className="two-fa-verify__hint">در حال بررسی...</p>
          )}
        </div>
      </div>
    </div>
  );
}
