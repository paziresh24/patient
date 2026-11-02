/**
 * Scroll (or run any callback) while the mobile keyboard animates and after it settles.
 * Uses Visual Viewport resize/scroll instead of arbitrary setTimeout chains.
 */
export function scrollWhenKeyboardSettles(callback) {
  if (typeof window === "undefined" || typeof callback !== "function") return undefined;

  callback();

  const vv = window.visualViewport;
  if (!vv) {
    requestAnimationFrame(() => requestAnimationFrame(callback));
    return undefined;
  }

  const onChange = () => callback();
  vv.addEventListener("resize", onChange, { passive: true });
  vv.addEventListener("scroll", onChange, { passive: true });
  requestAnimationFrame(() => requestAnimationFrame(callback));

  const timeout = setTimeout(() => {
    callback();
    vv.removeEventListener("resize", onChange);
    vv.removeEventListener("scroll", onChange);
  }, 400);

  return () => {
    clearTimeout(timeout);
    vv.removeEventListener("resize", onChange);
    vv.removeEventListener("scroll", onChange);
  };
}

export function isMobileViewport() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 768px)").matches;
}

export function isIOSDevice() {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent);
}

/** جلوگیری از فوکus رفتن به دکمه (تا کیبورد iOS بسته نشود) */
export function preventControlFocusSteal(event) {
  event.preventDefault();
}

export function focusElementKeepingKeyboard(element, options = {}) {
  if (!element) return;
  const { delay = 0 } = options;
  const run = () => {
    try {
      element.focus({ preventScroll: true });
      if (typeof element.selectionStart === "number") {
        const len = element.value?.length ?? 0;
        element.setSelectionRange(len, len);
      }
    } catch {
      element.focus();
    }
  };
  if (delay > 0) {
    setTimeout(run, delay);
    return;
  }
  run();
  if (isMobileViewport()) {
    requestAnimationFrame(() => requestAnimationFrame(run));
  }
}

/** بعد از ارسال پیام، فوکus textarea را روی موبایل (به‌ویژه iOS) حفظ کن */
export function scheduleComposeFocus(inputRef) {
  const el = inputRef?.current;
  if (!el) return;
  focusElementKeepingKeyboard(el);
  if (!isMobileViewport()) return;
  focusElementKeepingKeyboard(el, { delay: 50 });
  if (isIOSDevice()) {
    focusElementKeepingKeyboard(el, { delay: 120 });
  }
}
