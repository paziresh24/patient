/**
 * انتخاب نوع تماس: تماس اینترنتی، تماس تصویری (هر دو داخل پذیرش۲۴) یا تماس امن (تلفنی).
 * تماس امن فقط وقتی هست که برای این گفتگو فعال باشد.
 */

import { useEffect } from "react";
import { createPortal } from "react-dom";
import "./voiceCall.css";

function Option({ title, subtitle, note, suggested, disabled, onClick, icon }) {
  return (
    <button
      type="button"
      className={`vc-choice${suggested ? " vc-choice--suggested" : ""}`}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="vc-choice__icon" aria-hidden>
        {icon}
      </span>
      <span className="vc-choice__body">
        <span className="vc-choice__title">
          {title}
          {suggested && <span className="vc-choice__badge">پیشنهادی</span>}
        </span>
        <span className="vc-choice__subtitle">{subtitle}</span>
        {note && <span className="vc-choice__note">{note}</span>}
      </span>
    </button>
  );
}

const WIFI = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0" />
    <circle cx="12" cy="19.5" r="1" fill="currentColor" />
  </svg>
);

const CAMERA = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m16 10 5-3v10l-5-3" />
    <rect x="2" y="6" width="14" height="12" rx="2" />
  </svg>
);

const SHIELD = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

/**
 * @param {{ inApp: null | { allowed: boolean, reasonText: string }, onInApp: (kind: "voice" | "video") => void, safe: null | { allowed: boolean, reasonText: string }, onSafe: () => void, onClose: () => void }} props
 * inApp=null یعنی تماس اینترنتی برای این گفتگو اصلاً نیست. safe=null یعنی تماس امن اصلاً نیست؛
 * safe.allowed=false یعنی تماس امن هست ولی الان نمی‌شود گرفت (مثلاً گفتگو بسته شده)
 */
export default function VoiceCallChooser({ inApp, onInApp, safe, onSafe, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (typeof document === "undefined") return null;
  const inAppAllowed = !!inApp?.allowed;
  const safeAllowed = !!safe?.allowed;

  return createPortal(
    <div className="vc-overlay vc-overlay--bottom" dir="rtl" onClick={onClose}>
      <div
        className="vc-sheet vc-sheet--bottom"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vc-chooser-title"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="vc-sheet__grip" aria-hidden />
        <h2 id="vc-chooser-title" className="vc-sheet__title">
          چطور تماس بگیرید؟
        </h2>
        <div className="vc-choices">
          {inApp && (
            <Option
              icon={WIFI}
              title="تماس اینترنتی"
              subtitle="داخل پذیرش۲۴، با اینترنت. تماس ضبط می‌شود."
              note={inAppAllowed ? "" : inApp.reasonText}
              suggested={inAppAllowed}
              disabled={!inAppAllowed}
              onClick={() => onInApp("voice")}
            />
          )}
          {inApp && (
            <Option
              icon={CAMERA}
              title="تماس تصویری"
              subtitle="داخل پذیرش۲۴، با تصویر. تصویر و صدا ضبط می‌شود."
              note={inAppAllowed ? "" : inApp.reasonText}
              disabled={!inAppAllowed}
              onClick={() => onInApp("video")}
            />
          )}
          {safe && (
            <Option
              icon={SHIELD}
              title="تماس امن"
              subtitle="تماس تلفنی. شماره‌ی هیچ‌کس دیده نمی‌شود."
              note={safeAllowed ? "" : safe.reasonText}
              suggested={safeAllowed && !inAppAllowed}
              disabled={!safeAllowed}
              onClick={onSafe}
            />
          )}
        </div>
        <button type="button" className="vc-btn vc-sheet__cancel" onClick={onClose}>
          انصراف
        </button>
      </div>
    </div>,
    document.body
  );
}
