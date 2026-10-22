/**
 * TwoFactorSettingsPage – احراز هویت دو مرحله‌ای با TOTP (اپ‌های مثل Google Authenticator).
 */

import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  getTwoFaStatus,
  setupTwoFa,
  verifySetupTwoFa,
  disableTwoFa,
} from "../api/twoFa";
import { showSuccessToast, showErrorToast } from "../utils/notifications";
import TwoFaCodeInput from "./TwoFaCodeInput";
import {
  SettingsPage,
  SettingsCard,
  Note,
  ActionButton,
  TextButton,
  SettingsLoading,
} from "./settings/SettingsShell";
import { toUserMessage } from "../utils/userMessage";

export default function TwoFactorSettingsPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [enabled, setEnabled] = useState(false);

  const [setupPhase, setSetupPhase] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [secretBase32, setSecretBase32] = useState(null);
  const [secretCopied, setSecretCopied] = useState(false);
  const [setupSubmitting, setSetupSubmitting] = useState(false);
  const [setupCodeError, setSetupCodeError] = useState(false);

  const [disablePhase, setDisablePhase] = useState(false);
  const [disableSubmitting, setDisableSubmitting] = useState(false);
  const [disableCodeError, setDisableCodeError] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getTwoFaStatus();
      setEnabled(data.enabled);
      setSetupPhase(null);
      setDisablePhase(false);
    } catch (e) {
      setError(toUserMessage(e?.message, "خطا در بارگذاری وضعیت"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleStartSetup = async () => {
    setError(null);
    setSetupCodeError(false);
    setSetupPhase("loading");
    try {
      const data = await setupTwoFa();
      setQrDataUrl(data.qrDataUrl || null);
      setSecretBase32(data.secretBase32 || "");
      setSetupPhase("qr");
    } catch (e) {
      showErrorToast(toUserMessage(e?.message, "خطا در راه‌اندازی"));
      setSetupPhase(null);
    }
  };

  const handleVerifySetup = async (code) => {
    setSetupCodeError(false);
    setSetupSubmitting(true);
    setError(null);
    try {
      await verifySetupTwoFa(code);
      showSuccessToast("احراز هویت دو مرحله‌ای فعال شد.");
      setSetupPhase(null);
      setQrDataUrl(null);
      setSecretBase32(null);
      loadStatus();
    } catch (e) {
      showErrorToast(toUserMessage(e?.message, "کد نامعتبر است"));
      setSetupCodeError(true);
    } finally {
      setSetupSubmitting(false);
    }
  };

  const handleStartDisable = () => {
    setDisablePhase(true);
    setDisableCodeError(false);
    setError(null);
  };

  const handleCancelDisable = () => {
    setDisablePhase(false);
  };

  const handleConfirmDisable = async (code) => {
    setDisableCodeError(false);
    setDisableSubmitting(true);
    setError(null);
    try {
      await disableTwoFa(code);
      showSuccessToast("احراز هویت دو مرحله‌ای غیرفعال شد.");
      setDisablePhase(false);
      loadStatus();
    } catch (e) {
      showErrorToast(toUserMessage(e?.message, "کد نامعتبر است"));
      setDisableCodeError(true);
    } finally {
      setDisableSubmitting(false);
    }
  };

  const pageProps = {
    title: "احراز هویت دو مرحله‌ای",
    onBack: () => navigate(-1),
    className: "two-fa-page",
  };

  if (loading) {
    return (
      <SettingsPage {...pageProps}>
        <SettingsLoading />
      </SettingsPage>
    );
  }

  const codeLabel = "px-1 text-center text-[13.5px] leading-[24px] text-[#222]";

  return (
    <SettingsPage {...pageProps}>
      {error && (
        <Note tone="error" role="alert">
          {error}
        </Note>
      )}

      <p className="px-1 text-[13px] leading-[22px] text-[#767c86]">
        علاوه بر ورود به حساب، در هر بار ورود به حامی کد یک‌بارمصرف اپ احراز هویت را وارد کنید.
      </p>

      {enabled ? (
        <SettingsCard>
          <div className="flex flex-col items-center gap-2 pt-3 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600" aria-hidden>
              <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-6 w-6">
                <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <div className="rounded-full bg-emerald-50 px-3 py-0.5 text-[12px] font-semibold text-emerald-700">فعال</div>
            <p className="text-[13.5px] leading-[24px] text-[#222]">احراز هویت دو مرحله‌ای برای این حساب روشن است.</p>
          </div>
          {!disablePhase ? (
            <ActionButton variant="plain" className="!text-red-500" onClick={handleStartDisable}>
              غیرفعال‌سازی
            </ActionButton>
          ) : (
            <div className="flex flex-col gap-2">
              <p className={codeLabel}>کد شش رقمی اپ احراز هویت را وارد کنید</p>
              <TwoFaCodeInput
                onSubmit={handleConfirmDisable}
                disabled={disableSubmitting}
                error={disableCodeError}
                aria-label="کد برای غیرفعال‌سازی"
              />
              {disableSubmitting && (
                <p className="text-center text-[13px] text-[#767c86]">در حال بررسی...</p>
              )}
              <ActionButton variant="plain" onClick={handleCancelDisable} disabled={disableSubmitting}>
                انصراف
              </ActionButton>
            </div>
          )}
        </SettingsCard>
      ) : (
        <SettingsCard>
          {!setupPhase && (
            <ActionButton onClick={handleStartSetup}>
              فعال‌سازی احراز هویت دو مرحله‌ای
            </ActionButton>
          )}
          {setupPhase === "loading" && (
            <SettingsLoading>در حال آماده‌سازی...</SettingsLoading>
          )}
          {setupPhase === "qr" && (
            <div className="flex flex-col gap-3">
              <p className="text-[13px] leading-[24px] text-[#767c86]">
                با اپلیکیشن احراز هویت (مثل Google Authenticator یا Authy) کد QR زیر را اسکن کنید یا کلید متنی را دستی وارد کنید.
              </p>
              {qrDataUrl && (
                <div className="flex justify-center">
                  <img src={qrDataUrl} alt="کد QR ورود دومرحله‌ای" className="rounded-xl border border-slate-200 bg-white p-2" width={200} height={200} />
                </div>
              )}
              {secretBase32 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[12.5px] text-[#767c86]">کلید متنی (در صورت نبود QR):</span>
                  <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
                    <code className="min-w-0 flex-1 break-all text-[13px] text-[#222]" dir="ltr">{secretBase32}</code>
                    <TextButton
                      className="shrink-0"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(secretBase32);
                          setSecretCopied(true);
                          showSuccessToast("کلید کپی شد.");
                          setTimeout(() => setSecretCopied(false), 2000);
                        } catch {
                          showErrorToast("کپی انجام نشد.");
                        }
                      }}
                      aria-label="کپی کلید"
                    >
                      {secretCopied ? "کپی شد" : "کپی"}
                    </TextButton>
                  </div>
                </div>
              )}
              <p className={codeLabel}>کد شش رقمی نمایش‌داده‌شده در اپ را وارد کنید</p>
              <TwoFaCodeInput
                onSubmit={handleVerifySetup}
                disabled={setupSubmitting}
                error={setupCodeError}
                aria-label="کد برای فعال‌سازی"
              />
              {setupSubmitting && (
                <p className="text-center text-[13px] text-[#767c86]">در حال بررسی...</p>
              )}
              <ActionButton variant="plain" onClick={() => setSetupPhase(null)} disabled={setupSubmitting}>
                انصراف
              </ActionButton>
            </div>
          )}
        </SettingsCard>
      )}
    </SettingsPage>
  );
}
