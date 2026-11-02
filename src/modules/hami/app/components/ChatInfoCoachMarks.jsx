import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const KEY = "hami_onboard_chat_info_v1";
// ثبتِ «جلوی چشم آمد»؛ KEY (که راهنماهای بعدی به آن تکیه دارند) فقط وقتی راهنما تمام شد یا بار بعد نوشته می‌شود
const SHOWN_KEY = "hami_onboard_chat_info_shown_v1";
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
      if (localStorage.getItem(KEY)) return -1;
      if (localStorage.getItem(SHOWN_KEY)) {
        // دفعه‌ی پیش دیده شد ولی تمام نشد: دیگر نشان نده
        localStorage.setItem(KEY, "1");
        return -1;
      }
      return 0;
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
      // همین که راهنما جلوی چشم آمد دیده‌شده حساب می‌شود؛ وگرنه کسی که پیش از «فهمیدم» از گفت‌وگو بیرون برود (دکمه‌ی برگشت، اعلان) دفعه‌ی بعد دوباره می‌بیندش
      markSeen();
    };
    timer = setTimeout(find, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, step]);

  function markSeen() {
    try {
      localStorage.setItem(SHOWN_KEY, "1");
    } catch {
      // ignore
    }
  }

  function finish() {
    markSeen();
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
  const skip = (e) => {
    e.stopPropagation();
    finish();
  };
  const below = rect.top + rect.height + 10;
  return createPortal(
    <div className="coach-overlay fixed inset-0 z-[10060]" onClick={next} role="dialog" aria-label="راهنما" dir="rtl">
      <div
        className="coach-hole pointer-events-none fixed rounded-[22px] shadow-[0_0_0_9999px_rgba(0,0,0,0.55)] transition-all duration-200"
        style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8 }}
      />
      <div className="coach-bubble fixed flex w-[260px] max-w-[calc(100vw-24px)] flex-col gap-2 rounded-2xl bg-white px-3.5 py-3 text-[13.5px] leading-[1.8] text-slate-900" style={{ top: below, left: Math.max(12, Math.min(rect.left, window.innerWidth - 272)) }}>
        <span>
          {typeof STEPS[step].text === "function"
            ? STEPS[step].text(String(otherName || "").trim())
            : STEPS[step].text}
        </span>
        <div className="coach-bubble__actions flex items-center justify-between self-stretch">
          <button type="button" className="coach-bubble__ok cursor-pointer border-0 bg-transparent font-normal text-primary opacity-75" onClick={skip}>
            رد شدن
          </button>
          <button type="button" className="coach-bubble__ok cursor-pointer border-0 bg-transparent font-medium text-primary">
            {step + 1 >= STEPS.length ? "فهمیدم" : "بعدی"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
