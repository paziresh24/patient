/**
 * ورود با شماره موبایل از طریق وب‌سرویس Gozargah
 */
import { useState, useCallback, useRef, useLayoutEffect, useEffect } from "react";
import { createPortal } from "react-dom";
import Button from "@/common/components/atom/button";
import TextField from "@/common/components/atom/textField";
import Loading from "@/common/components/atom/loading";
import classNames from "@/common/utils/classNames";
import {
  gozargahRegister,
  gozargahResetPassword,
  gozargahLogin,
  readHasStaticPassword,
} from "../api/gozargahAuth";
import { normalizeIranianCell, normalizeDigitsToEnglish, formatIranianMobileDisplay } from "../utils/phoneDigits";
import { showSuccessToast, showErrorToast } from "../utils/notifications";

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
      className="fixed inset-x-0 z-[10003] box-border overflow-hidden isolate top-[var(--visual-viewport-offset-y,0px)] h-[var(--viewport-height,100dvh)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      aria-busy={enteringApp || undefined}
    >
      <div className="absolute inset-0 z-0 pointer-events-none bg-slate-900/60" aria-hidden="true" />
      <div
        className="relative z-[1] flex h-full min-h-0 w-full flex-col items-stretch justify-end overflow-hidden overscroll-contain md:items-center md:justify-center md:p-6 [.keyboard-visible_&]:overflow-y-auto [.keyboard-visible_&]:overflow-x-hidden"
        ref={viewportRef}
      >
        <div className="relative flex min-h-0 w-full max-h-[min(var(--viewport-height,100dvh),92dvh)] flex-col overflow-hidden rounded-t-xl bg-white shadow-card animate-[doctor-sheet-in_0.32s_cubic-bezier(0.22,1,0.36,1)_both] motion-reduce:animate-none md:max-h-[min(calc(var(--viewport-height,100dvh)-48px),92dvh)] md:w-[28rem] md:max-w-full md:rounded-lg [.keyboard-visible_&]:max-h-none">
          <div className="mx-auto mt-4 h-1 w-11 shrink-0 rounded-full bg-slate-300 md:hidden" aria-hidden="true" />
          <header className="flex shrink-0 justify-center px-5 pb-2 pt-4">
            <div className="inline-flex min-w-0 items-center gap-1.5" id="login-modal-title">
              <img src="/hami-logo.svg" alt="حامی" className="h-6 w-6 shrink-0 rounded-md object-contain" width={24} height={24} decoding="async" />
              <span className="text-sm font-black leading-none text-slate-800">حامی</span>
              <span className="whitespace-nowrap rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-white">پذیرش ۲۴</span>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 [.keyboard-visible_&]:overflow-y-visible">
            <div className="relative min-h-[4rem]">
              {step === "phone" && (
                <form onSubmit={handlePhoneSubmit} className="flex flex-col space-y-5">
                  <p className="m-0 text-center text-sm leading-relaxed text-slate-500 md:text-start [.keyboard-visible_&]:hidden">
                    برای ادامه، شماره تلفن همراه خود را وارد کنید.
                  </p>
                  <TextField
                    ref={phoneInputRef}
                    label="شماره تلفن همراه"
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
                    error={phoneInvalid}
                    className="text-left tabular-nums [unicode-bidi:isolate]"
                  />
                  <Button type="submit" block loading={prepLoading}>
                    ادامه
                  </Button>
                </form>
              )}

              {step === "credential" && (
                <form onSubmit={handleCredentialSubmit} className="flex flex-col space-y-5">
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                    <p className="m-0 line-clamp-1 min-w-0 flex-1 text-sm font-semibold tabular-nums text-slate-700">
                      <span dir="ltr">{cellDisplay}</span>
                    </p>
                    <button
                      type="button"
                      className="shrink-0 rounded-full px-2.5 py-1 text-[13px] font-medium text-primary hover:bg-primary/10 disabled:text-slate-400 disabled:hover:bg-transparent"
                      onClick={goEditPhone}
                      disabled={loginLoading || enteringApp}
                    >
                      ویرایش
                    </button>
                  </div>

                  {hasStaticPassword ? (
                    <TextField
                      ref={passwordInputRef}
                      type="password"
                      label="رمز عبور"
                      helperText="رمز ثابت این حساب را وارد کنید."
                      placeholder="رمز خود را وارد کنید"
                      value={passwordValue}
                      onChange={(e) => {
                        setPasswordValue(e.target.value);
                      }}
                      onFocus={handleFieldFocus}
                      autoComplete="current-password"
                      enterKeyHint="done"
                      disabled={loginLoading || enteringApp}
                      dir="ltr"
                      className="text-left [unicode-bidi:isolate]"
                    />
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      <p className="m-0 text-sm font-semibold text-slate-800">کد پیامک‌شده</p>
                      <p className="m-0 text-sm leading-normal text-slate-500 [.keyboard-visible_&]:hidden">
                        کد چهار رقمی ارسال‌شده را وارد کنید.
                      </p>
                      <div className="w-full [unicode-bidi:isolate]" dir="ltr">
                        <div className="relative mx-auto mt-1 w-full max-w-full md:max-w-[16rem]">
                          <input
                            ref={otpInputRef}
                            className="absolute inset-0 z-[2] h-full w-full cursor-text border-none text-left text-[16px] opacity-0"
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
                          <div className="pointer-events-none relative z-[1] grid grid-cols-4 items-stretch gap-2.5" dir="ltr" aria-hidden>
                            {[0, 1, 2, 3].map((i) => (
                              <div
                                key={i}
                                className={classNames(
                                  "flex min-h-[52px] w-full items-center justify-center rounded-lg border bg-white text-xl font-semibold tabular-nums text-slate-800 transition-colors motion-reduce:transition-none [.keyboard-visible_&]:min-h-[46px]",
                                  otpValue.length === i
                                    ? "border-primary ring-2 ring-primary/20"
                                    : otpValue.length > i
                                      ? "border-primary/40"
                                      : "border-slate-300",
                                )}
                              >
                                <span dir="ltr">{otpValue[i] ?? " "}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <Button type="submit" block loading={loginLoading || enteringApp}>
                    ورود
                  </Button>
                </form>
              )}

              {enteringApp && (
                <div
                  className="absolute inset-0 z-[6] -mx-5 -mt-3 -mb-5 flex flex-col items-center justify-center gap-3.5 bg-white/80 p-5 backdrop-blur-md"
                  role="status"
                  aria-live="polite"
                  aria-busy="true"
                >
                  <Loading className="text-primary" />
                  <p className="m-0 max-w-[16rem] text-center text-base font-semibold leading-normal text-slate-500">
                    در حال بارگذاری صفحات…
                  </p>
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
