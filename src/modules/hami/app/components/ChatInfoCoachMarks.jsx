import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const KEY = "hami_onboard_chat_info_v1";
const STEPS = [
  { selector: ".chat-header__info-pill", text: "اطلاعات نوبت و کد پیگیری حالا اینجاست، لمس کنید" },
  {
    selector: ".chat-header__btn--voice-call",
    // حامی پیام‌رسان عمومی است: طرف مقابل با اسم خودش، نه با نقش
    text: (otherName) => (otherName ? `تماس با ${otherName} از اینجا` : "تماس از اینجا"),
  },
];

/** راهنمای یک‌باره بعد از حذف نوار اطلاعات پایین صفحه */
export default function ChatInfoCoachMarks({ ready, otherName = "" }) {
  const [step, setStep] = useState(() => {
    try {
      return localStorage.getItem(KEY) ? -1 : 0;
    } catch {
      return -1;
    }
  });
  const [rect, setRect] = useState(null);

  useEffect(() => {
    if (!ready || step < 0) return undefined;
    let tries = 0;
    let timer;
    const find = () => {
      let i = step;
      while (i < STEPS.length && !document.querySelector(STEPS[i].selector)) i += 1;
      if (i >= STEPS.length) {
        if (tries++ < 10) {
          timer = setTimeout(find, 500);
          return;
        }
        finish();
        return;
      }
      if (i !== step) {
        setStep(i);
        return;
      }
      const r = document.querySelector(STEPS[i].selector).getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    timer = setTimeout(find, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, step]);

  function finish() {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // ignore
    }
    setStep(-1);
    setRect(null);
  }

  if (step < 0 || !rect) return null;
  const next = () => {
    setRect(null);
    if (step + 1 >= STEPS.length) finish();
    else setStep(step + 1);
  };
  const below = rect.top + rect.height + 10;
  return createPortal(
    <div className="coach-overlay" onClick={next} role="dialog" aria-label="راهنما" dir="rtl">
      <div
        className="coach-hole"
        style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8 }}
      />
      <div className="coach-bubble" style={{ top: below, left: Math.max(12, Math.min(rect.left, window.innerWidth - 272)) }}>
        <span>
          {typeof STEPS[step].text === "function"
            ? STEPS[step].text(String(otherName || "").trim())
            : STEPS[step].text}
        </span>
        <button type="button" className="coach-bubble__ok">
          {step + 1 >= STEPS.length ? "فهمیدم" : "بعدی"}
        </button>
      </div>
    </div>,
    document.body
  );
}
