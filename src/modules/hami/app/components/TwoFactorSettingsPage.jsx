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
import "./TwoFactorSettingsPage.css";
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

  if (loading) {
    return (
      <div className="two-fa-page" dir="rtl">
        <header className="two-fa-page__topbar">
          <button
            type="button"
            className="two-fa-page__topbar-back"
            aria-label="بازگشت"
            onClick={() => navigate(-1)}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="m15 18-6-6 6-6" />
            </svg>
            <span className="two-fa-page__topbar-back-text">بازگشت</span>
          </button>
        </header>
        <div className="two-fa-page__loading">
          <span className="two-fa-page__loading-dot" />
          <span>در حال بارگذاری...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="two-fa-page" dir="rtl">
      <header className="two-fa-page__topbar">
        <button
          type="button"
          className="two-fa-page__topbar-back"
          aria-label="بازگشت"
          onClick={() => navigate(-1)}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span className="two-fa-page__topbar-back-text">بازگشت</span>
        </button>
      </header>

      {error && (
        <div className="two-fa-page__error" role="alert">
          {error}
        </div>
      )}

      <div className="two-fa-page__content">
        <div className="two-fa-page__hero">
          <div className="two-fa-page__hero-glow" aria-hidden />
          <div className="two-fa-page__hero-icon" aria-hidden>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h1 className="two-fa-page__hero-title">احراز هویت دو مرحله‌ای</h1>
          <p className="two-fa-page__hero-lead">
            علاوه بر ورود به حساب، در هر بار ورود به حامی کد یک‌بارمصرف اپ احراز هویت را وارد کنید.
          </p>
        </div>

        {enabled ? (
          <section className="two-fa-page__section two-fa-page__section--enabled">
            <div className="two-fa-page__status-card">
              <div className="two-fa-page__status-icon" aria-hidden>
                <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <div className="two-fa-page__status-badge">فعال</div>
              <p className="two-fa-page__status-text">احراز هویت دو مرحله‌ای برای این حساب روشن است.</p>
            </div>
            {!disablePhase ? (
              <div className="two-fa-page__disable-wrap">
                <button
                  type="button"
                  className="two-fa-page__btn two-fa-page__btn--danger"
                  onClick={handleStartDisable}
                >
                  غیرفعال‌سازی
                </button>
              </div>
            ) : (
              <div className="two-fa-page__code-block">
                <p className="two-fa-page__code-label">کد شش رقمی اپ احراز هویت را وارد کنید</p>
                <TwoFaCodeInput
                  onSubmit={handleConfirmDisable}
                  disabled={disableSubmitting}
                  error={disableCodeError}
                  aria-label="کد برای غیرفعال‌سازی"
                />
                {disableSubmitting && (
                  <p className="two-fa-page__code-hint">در حال بررسی...</p>
                )}
                <button
                  type="button"
                  className="two-fa-page__btn two-fa-page__btn--secondary"
                  onClick={handleCancelDisable}
                  disabled={disableSubmitting}
                >
                  انصراف
                </button>
              </div>
            )}
          </section>
        ) : (
          <section className="two-fa-page__section">
            {!setupPhase && (
              <div className="two-fa-page__enable-wrap">
                <button
                  type="button"
                  className="two-fa-page__btn two-fa-page__btn--primary two-fa-page__btn--cta"
                  onClick={handleStartSetup}
                >
                  فعال‌سازی احراز هویت دو مرحله‌ای
                </button>
              </div>
            )}
            {setupPhase === "loading" && (
              <div className="two-fa-page__loading-inline">
                <span className="two-fa-page__loading-dot" />
                <span>در حال آماده‌سازی...</span>
              </div>
            )}
            {setupPhase === "qr" && (
              <div className="two-fa-page__setup">
                <p className="two-fa-page__setup-desc">
                  با اپلیکیشن احراز هویت (مثل Google Authenticator یا Authy) کد QR زیر را اسکن کنید یا کلید متنی را دستی وارد کنید.
                </p>
                {qrDataUrl && (
                  <div className="two-fa-page__qr-wrap">
                    <img src={qrDataUrl} alt="کد QR ورود دومرحله‌ای" className="two-fa-page__qr" width={200} height={200} />
                  </div>
                )}
                {secretBase32 && (
                  <div className="two-fa-page__secret-wrap">
                    <span className="two-fa-page__secret-label">کلید متنی (در صورت نبود QR):</span>
                    <div className="two-fa-page__secret-row">
                      <code className="two-fa-page__secret">{secretBase32}</code>
                      <button
                        type="button"
                        className="two-fa-page__secret-copy"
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
                      </button>
                    </div>
                  </div>
                )}
                <p className="two-fa-page__code-label">کد شش رقمی نمایش‌داده‌شده در اپ را وارد کنید</p>
                <TwoFaCodeInput
                  onSubmit={handleVerifySetup}
                  disabled={setupSubmitting}
                  error={setupCodeError}
                  aria-label="کد برای فعال‌سازی"
                />
                {setupSubmitting && (
                  <p className="two-fa-page__code-hint">در حال بررسی...</p>
                )}
                <button
                  type="button"
                  className="two-fa-page__btn two-fa-page__btn--secondary"
                  onClick={() => setSetupPhase(null)}
                  disabled={setupSubmitting}
                >
                  انصراف
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
