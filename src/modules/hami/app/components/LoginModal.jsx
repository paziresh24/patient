/**
 * ورود با شماره موبایل از طریق وب‌سرویس Gozargah
 */
import { useState, useCallback, useRef, useLayoutEffect, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Stack,
  TextInput,
  PasswordInput,
  Button,
  Text,
  Anchor,
  Loader,
} from "@mantine/core";
import {
  gozargahRegister,
  gozargahResetPassword,
  gozargahLogin,
  readHasStaticPassword,
} from "../api/gozargahAuth";
import { normalizeIranianCell, normalizeDigitsToEnglish, formatIranianMobileDisplay } from "../utils/phoneDigits";
import { showSuccessToast, showErrorToast } from "../utils/notifications";
import "./LoginModal.css";

function parseJsonSafe(res) {
  return res
    .clone()
    .json()
    .catch(() => null);
}

async function extractErrorMessageFromResponse(res) {
  try {
    const data = await res.clone().json();
    if (data && typeof data === "object") {
      if (typeof data.message === "string") return data.message;
      if (typeof data.error === "string") return data.error;
      if (data.errors && typeof data.errors[0] === "string") return data.errors[0];
    }
  } catch {
    // ignore
  }
  try {
    const t = await res.clone().text();
    if (t && t.length < 200) return t;
  } catch {
    // ignore
  }
  return null;
}

async function readLoginSuccessMessage(res) {
  const data = await res.clone().json().catch(() => null);
  if (data && typeof data === "object" && typeof data.message === "string") {
    const m = data.message.trim();
    if (m) return m;
  }
  return null;
}

/** متن‌های وب‌سرویس: «می‌باشد» / «می باشد» → «است» */
function normalizeAuthCopy(message) {
  if (message == null || typeof message !== "string") return message;
  return message.replace(/می‌باشد/g, "است").replace(/می باشد/g, "است");
}

const LOGIN_SUCCESS_RELOAD_DELAY_MS = 1400;
const FOCUS_SCROLL_DELAY_MS = 320;

function scrollFocusedFieldIntoView(container) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !container?.contains(active)) return;
  window.requestAnimationFrame(() => {
    active.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}

export default function LoginModal({ opened = true, onSuccess }) {
  const viewportRef = useRef(null);
  const phoneInputRef = useRef(null);
  const passwordInputRef = useRef(null);
  const otpInputRef = useRef(null);
  const credentialLoginInFlightRef = useRef(false);
  const otpLenPrevRef = useRef(0);

  const [step, setStep] = useState("phone");
  const [phoneDisplay, setPhoneDisplay] = useState("");
  const [cellNormalized, setCellNormalized] = useState("");
  const [cellDisplay, setCellDisplay] = useState("");
  const [phoneInvalid, setPhoneInvalid] = useState(false);

  const [hasStaticPassword, setHasStaticPassword] = useState(false);
  const [passwordValue, setPasswordValue] = useState("");
  const [otpValue, setOtpValue] = useState("");

  const [prepLoading, setPrepLoading] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [enteringApp, setEnteringApp] = useState(false);

  const resetCredentialFields = useCallback(() => {
    setPasswordValue("");
    setOtpValue("");
  }, []);

  const handleFieldFocus = useCallback((e) => {
    const container = viewportRef.current;
    if (!container) return;
    window.setTimeout(() => scrollFocusedFieldIntoView(container), FOCUS_SCROLL_DELAY_MS);
    window.setTimeout(() => scrollFocusedFieldIntoView(container), FOCUS_SCROLL_DELAY_MS + 180);
  }, []);

  useEffect(() => {
    if (!opened || typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;

    const onViewportChange = () => {
      scrollFocusedFieldIntoView(viewportRef.current);
    };

    vv.addEventListener("resize", onViewportChange);
    vv.addEventListener("scroll", onViewportChange);
    return () => {
      vv.removeEventListener("resize", onViewportChange);
      vv.removeEventListener("scroll", onViewportChange);
    };
  }, [opened, step]);

  const handlePhoneChange = (e) => {
    const v = e.target.value;
    setPhoneDisplay(v);
    setPhoneInvalid(false);
  };

  const handlePhoneSubmit = async (e) => {
    e.preventDefault();
    const { ok, cell } = normalizeIranianCell(phoneDisplay);
    if (!ok) {
      const msg = "شماره موبایل معتبر وارد کنید.";
      setPhoneInvalid(true);
      showErrorToast(msg);
      return;
    }
    setPhoneInvalid(false);
    setCellNormalized(cell);
    setPrepLoading(true);
    try {
      const regRes = await gozargahRegister(cell);
      const regJson = await parseJsonSafe(regRes);
      let staticFlag = readHasStaticPassword(regJson);

      const resetRes = await gozargahResetPassword(cell);
      const resetJson = await parseJsonSafe(resetRes);
      const fromReset = readHasStaticPassword(resetJson);
      if (fromReset !== undefined) staticFlag = fromReset;
      if (staticFlag === undefined) staticFlag = false;

      setHasStaticPassword(staticFlag);
      resetCredentialFields();
      setCellDisplay(formatIranianMobileDisplay(cell));
      setStep("credential");
    } catch {
      const msg = "ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کنید.";
      showErrorToast(msg);
    } finally {
      setPrepLoading(false);
    }
  };

  const handleOtpChange = (e) => {
    const raw = e.target.value;
    const en = normalizeDigitsToEnglish(raw).replace(/\D/g, "").slice(0, 4);
    setOtpValue(en);
  };

  const submitCredentials = useCallback(async () => {
    if (credentialLoginInFlightRef.current) return;
    const secret = hasStaticPassword ? passwordValue : otpValue;
    if (!secret || (hasStaticPassword ? secret.length < 1 : secret.length !== 4)) {
      const clientMsg = hasStaticPassword
        ? "رمز عبور را وارد کنید."
        : "کد چهار رقمی پیامک‌شده را کامل وارد کنید.";
      showErrorToast(clientMsg);
      return;
    }

    credentialLoginInFlightRef.current = true;
    setLoginLoading(true);
    let holdLoadingUntilNavigation = false;
    try {
      const res = await gozargahLogin(cellNormalized, secret);
      if (res.status === 200) {
        const apiMsg = await readLoginSuccessMessage(res);
        showSuccessToast(normalizeAuthCopy(apiMsg || "ورود با موفقیت انجام شد."));
        holdLoadingUntilNavigation = true;
        setEnteringApp(true);
        window.setTimeout(() => {
          if (typeof onSuccess === "function") onSuccess();
          else window.location.reload();
        }, LOGIN_SUCCESS_RELOAD_DELAY_MS);
        return;
      }
      if (res.status === 400) {
        const detail = await extractErrorMessageFromResponse(res);
        const msg = normalizeAuthCopy(detail || "رمز عبور یا کد تأیید نادرست است؛ دوباره امتحان کنید.");
        showErrorToast(msg);
        if (!hasStaticPassword) {
          setOtpValue("");
          otpLenPrevRef.current = 0;
        }
        return;
      }
      if (res.status >= 500) {
        const detail = await extractErrorMessageFromResponse(res);
        const msg = normalizeAuthCopy(detail || "خطای موقت سرور؛ لطفاً چند دقیقه بعد دوباره تلاش کنید.");
        showErrorToast(msg);
        return;
      }
      const detail = await extractErrorMessageFromResponse(res);
      const msg = normalizeAuthCopy(detail || "ورود ناموفق بود.");
      showErrorToast(msg);
    } catch {
      const msg = "ارتباط با سرور قطع شد. دوباره تلاش کنید.";
      showErrorToast(msg);
    } finally {
      credentialLoginInFlightRef.current = false;
      if (!holdLoadingUntilNavigation) setLoginLoading(false);
    }
  }, [cellNormalized, hasStaticPassword, onSuccess, otpValue, passwordValue]);

  useLayoutEffect(() => {
    if (!opened || step !== "credential" || prepLoading || loginLoading || enteringApp) return;
    const timer = window.setTimeout(() => {
      const node = hasStaticPassword ? passwordInputRef.current : otpInputRef.current;
      if (!node) return;
      try {
        node.focus({ preventScroll: true });
      } catch {
        node.focus();
      }
      scrollFocusedFieldIntoView(viewportRef.current);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [opened, step, hasStaticPassword, prepLoading, loginLoading, enteringApp]);

  useEffect(() => {
    if (step !== "credential" || hasStaticPassword) {
      otpLenPrevRef.current = 0;
      return;
    }
    const prev = otpLenPrevRef.current;
    otpLenPrevRef.current = otpValue.length;
    if (loginLoading || prepLoading || enteringApp) return;
    if (otpValue.length !== 4 || prev >= 4) return;
    const t = window.setTimeout(() => {
      submitCredentials();
    }, 0);
    return () => window.clearTimeout(t);
  }, [enteringApp, hasStaticPassword, loginLoading, otpValue, prepLoading, step, submitCredentials]);

  const handleCredentialSubmit = (e) => {
    e.preventDefault();
    submitCredentials();
  };

  const goEditPhone = () => {
    setStep("phone");
    resetCredentialFields();
  };

  if (!opened) return null;

  return createPortal(
    <div
      className="login-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      aria-busy={enteringApp || undefined}
    >
      <div className="login-modal__backdrop" aria-hidden="true" />
      <div className="login-modal__viewport" ref={viewportRef}>
        <div className="login-modal__card">
          <header className="login-modal__header">
            <div className="login-modal__title-group">
              <div className="login-modal__brand" id="login-modal-title">
                <img
                  src="/hami-logo.svg"
                  alt="حامی"
                  className="login-modal__brand-logo"
                  width={24}
                  height={24}
                  decoding="async"
                />
                <span className="login-modal__brand-text">حامی</span>
                <span className="login-modal__brand-tag">پذیرش ۲۴</span>
              </div>
            </div>
          </header>

          <div className="login-modal__body">
            <div className="login-modal__stage">
              {step === "phone" && (
                <form onSubmit={handlePhoneSubmit}>
                  <Stack gap="lg" className="login-modal__form-stack login-modal__phone-step">
                    <Text size="sm" c="dimmed" className="login-modal__lead">
                      برای ادامه، شماره تلفن همراه خود را وارد کنید.
                    </Text>
                    <TextInput
                      ref={phoneInputRef}
                      label="شماره تلفن همراه"
                      size="lg"
                      placeholder="مثلاً ۰۹۱۲۱۲۳۴۵۶۷۸"
                      value={phoneDisplay}
                      onChange={handlePhoneChange}
                      onFocus={handleFieldFocus}
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      enterKeyHint="next"
                      dir="ltr"
                      disabled={prepLoading}
                      aria-invalid={phoneInvalid}
                      classNames={{
                        input: `login-modal__input-ltr${phoneInvalid ? " login-modal__input--invalid" : ""}`,
                      }}
                    />
                    <Button
                      type="submit"
                      fullWidth
                      loading={prepLoading}
                      size="lg"
                      radius="md"
                      classNames={{ root: "login-modal__primary-btn" }}
                    >
                      ادامه
                    </Button>
                  </Stack>
                </form>
              )}

              {step === "credential" && (
                <form onSubmit={handleCredentialSubmit}>
                  <Stack gap="lg" className="login-modal__form-stack">
                    <div className="login-modal__phone-summary-row">
                      <Text size="sm" c="dimmed" lineClamp={1} className="login-modal__phone-summary">
                        <span dir="ltr">{cellDisplay}</span>
                      </Text>
                      <Anchor
                        component="button"
                        type="button"
                        size="sm"
                        fw={500}
                        c="#3861fb"
                        underline="never"
                        className="login-modal__edit-phone"
                        onClick={goEditPhone}
                        disabled={loginLoading || enteringApp}
                      >
                        ویرایش
                      </Anchor>
                    </div>

                    {hasStaticPassword ? (
                      <div className="login-modal__field-block">
                        <PasswordInput
                          ref={passwordInputRef}
                          label="رمز عبور"
                          description="رمز ثابت این حساب را وارد کنید."
                          size="lg"
                          placeholder="رمز خود را وارد کنید"
                          value={passwordValue}
                          onChange={(e) => {
                            setPasswordValue(e.target.value);
                          }}
                          onFocus={handleFieldFocus}
                          autoComplete="current-password"
                          enterKeyHint="done"
                          disabled={loginLoading || enteringApp}
                          radius="md"
                          classNames={{
                            wrapper: "login-modal__password-ltr",
                            innerInput: "login-modal__input-ltr",
                          }}
                        />
                      </div>
                    ) : (
                      <div className="login-modal__field-block login-modal__field-block--otp">
                        <Text size="sm" fw={600} className="login-modal__field-label">
                          کد پیامک‌شده
                        </Text>
                        <Text size="sm" c="dimmed" className="login-modal__field-hint">
                          کد چهار رقمی ارسال‌شده را وارد کنید.
                        </Text>
                        <div className="login-modal__otp-zone" dir="ltr">
                          <div className="login-modal__otp-shell">
                            <input
                              ref={otpInputRef}
                              className="login-modal__otp-native"
                              type="text"
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              enterKeyHint="done"
                              maxLength={4}
                              value={otpValue}
                              onChange={handleOtpChange}
                              onFocus={handleFieldFocus}
                              disabled={loginLoading || enteringApp}
                              aria-label="کد تأیید چهار رقمی"
                              dir="ltr"
                            />
                            <div className="login-modal__otp-cells" aria-hidden>
                              {[0, 1, 2, 3].map((i) => (
                                <div
                                  key={i}
                                  className={`login-modal__otp-cell ${
                                    otpValue.length === i ? "login-modal__otp-cell--active" : ""
                                  } ${otpValue.length > i ? "login-modal__otp-cell--filled" : ""}`}
                                >
                                  <span dir="ltr">{otpValue[i] ?? "\u00a0"}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <Button
                      type="submit"
                      fullWidth
                      loading={loginLoading || enteringApp}
                      size="lg"
                      radius="md"
                      classNames={{ root: "login-modal__primary-btn" }}
                    >
                      ورود
                    </Button>
                  </Stack>
                </form>
              )}

              {enteringApp && (
                <div className="login-modal__boot-overlay" role="status" aria-live="polite" aria-busy="true">
                  <Loader color="#3861fb" size="md" type="oval" />
                  <Text size="md" fw={600} ta="center" className="login-modal__boot-overlay-text">
                    در حال بارگذاری صفحات…
                  </Text>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
