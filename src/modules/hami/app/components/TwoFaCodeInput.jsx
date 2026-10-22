/**
 * ورودی کد ۶ رقمی: شش باکس جدا، قبول اعداد فارسی/انگلیسی، نرمال به انگلیسی،
 * با پر شدن هر خانه به بعدی می‌رود، با تکمیل ۶ رقم خودکار onSubmit فراخوانی می‌شود.
 */

import { useRef, useEffect, useCallback, useState } from "react";
import classNames from "@/common/utils/classNames";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ENGLISH_DIGITS = "0123456789";

function normalizeToEnglishDigit(char) {
  if (!char) return "";
  const s = String(char);
  if (s >= "0" && s <= "9") return s;
  const idx = PERSIAN_DIGITS.indexOf(s);
  if (idx !== -1) return ENGLISH_DIGITS[idx];
  return "";
}

function normalizeCodeToEnglish(str) {
  return String(str)
    .split("")
    .map(normalizeToEnglishDigit)
    .filter(Boolean)
    .join("")
    .slice(0, 6);
}

export default function TwoFaCodeInput({
  onSubmit,
  disabled = false,
  error = false,
  "aria-label": ariaLabel = "کد شش رقمی",
  className = "",
}) {
  const [digits, setDigits] = useState(() => Array(6).fill(""));
  const inputRefs = useRef([]);
  const lastSubmitted = useRef("");

  const getCode = useCallback(() => digits.join(""), [digits]);

  useEffect(() => {
    const code = getCode();
    if (code.length !== 6 || disabled) return;
    if (code === lastSubmitted.current) return;
    lastSubmitted.current = code;
    if (typeof onSubmit === "function") onSubmit(code);
  }, [digits, getCode, disabled, onSubmit]);

  const setDigit = (index, char) => {
    const en = normalizeToEnglishDigit(char);
    if (en === "" && index < 6) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }
    if (en === "") return;
    setDigits((prev) => {
      const next = [...prev];
      next[index] = en;
      if (index < 5) {
        setTimeout(() => inputRefs.current[index + 1]?.focus(), 0);
      }
      return next;
    });
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      e.preventDefault();
      setDigits((prev) => {
        const next = [...prev];
        next[index - 1] = "";
        return next;
      });
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = (e.clipboardData?.getData("text") || "").trim();
    const normalized = normalizeCodeToEnglish(pasted).slice(0, 6);
    const arr = normalized.split("").concat(Array(6 - normalized.length).fill(""));
    setDigits(arr);
    lastSubmitted.current = "";
    const focusIndex = Math.min(normalized.length, 5);
    setTimeout(() => inputRefs.current[focusIndex]?.focus(), 0);
  };

  const handleInput = (index, e) => {
    const v = e.target.value;
    if (v.length > 1) {
      const normalized = normalizeCodeToEnglish(v).slice(0, 6);
      const arr = normalized.split("").concat(Array(6 - normalized.length).fill(""));
      setDigits(arr);
      lastSubmitted.current = "";
      setTimeout(() => inputRefs.current[Math.min(normalized.length, 5)]?.focus(), 0);
      return;
    }
    setDigit(index, v);
  };

  const prevError = useRef(false);
  useEffect(() => {
    if (error && !prevError.current) {
      lastSubmitted.current = "";
      setDigits(Array(6).fill(""));
      setTimeout(() => inputRefs.current[0]?.focus(), 0);
    }
    prevError.current = !!error;
  }, [error]);

  return (
    <div
      className={classNames("my-2 flex flex-nowrap justify-center gap-1.5 [@media(min-width:381px)]:gap-2", error && "two-fa-code-input--error", className)}
      dir="ltr"
      role="group"
      aria-label={ariaLabel}
    >
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <input
          key={i}
          ref={(el) => { inputRefs.current[i] = el; }}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          className={classNames(
            "h-[42px] w-[42px] [@media(min-width:381px)]:h-12 [@media(min-width:381px)]:w-12 rounded-xl border-2 bg-white text-center text-[1.35rem] font-semibold text-[#222] outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-[#a3a3a3] disabled:cursor-not-allowed disabled:opacity-70",
            error
              ? "border-red-500 focus:border-red-500 focus:shadow-[0_0_0_3px_rgba(239,68,68,0.2)]"
              : "border-slate-300 focus:border-primary focus:shadow-[0_0_0_3px_rgba(56,97,251,0.25)]"
          )}
          value={digits[i] || ""}
          onChange={(e) => handleInput(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          disabled={disabled}
          aria-label={`رقم ${i + 1}`}
        />
      ))}
    </div>
  );
}

export { normalizeCodeToEnglish };
