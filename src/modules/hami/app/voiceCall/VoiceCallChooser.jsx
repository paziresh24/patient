/**
 * انتخاب نوع تماس: تماس اینترنتی، تماس تصویری (هر دو داخل پذیرش۲۴) یا تماس امن (تلفنی).
 * تماس امن فقط وقتی هست که برای این گفتگو فعال باشد.
 */

import { useEffect } from "react";
import { createPortal } from "react-dom";
import cn from "@/common/utils/classNames";
import { vcBtn } from "./CallScreenShell";
import WifiIcon from "@/common/components/icons/wifi";
import SecuritySafeIcon from "@/common/components/icons/securitySafe";
import VideoIcon from "../icons/VideoIcon";

function Option({ title, subtitle, note, suggested, disabled, onClick, icon }) {
  return (
    <button
      type="button"
      className={cn(
        "flex w-full cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-transparent p-3.5 text-start font-[inherit] text-inherit disabled:cursor-not-allowed disabled:opacity-55",
        suggested && "border-primary bg-primary/5"
      )}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="inline-flex size-10 flex-none items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden>
        {icon}
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="inline-flex items-center gap-2 font-bold">
          {title}
          {suggested && <span className="rounded-full bg-primary px-2 py-px text-[0.72rem] font-semibold text-white">پیشنهادی</span>}
        </span>
        <span className="text-[0.85rem] leading-[1.7] opacity-75">{subtitle}</span>
        {note && <span className="text-[0.8rem] text-[#c77700]">{note}</span>}
      </span>
    </button>
  );
}

const WIFI = <WifiIcon className="h-6 w-6" />;
const CAMERA = <VideoIcon className="h-6 w-6" />;
const SHIELD = <SecuritySafeIcon className="h-6 w-6" />;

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
    <div className="fixed inset-0 z-[10500] flex items-end justify-center bg-slate-900/55" dir="rtl" onClick={onClose}>
      <div
        className="w-full max-w-[520px] animate-doctor-content-in rounded-t-2xl bg-white px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-2.5 text-slate-900"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vc-chooser-title"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="mx-auto mb-3.5 block h-1 w-10 rounded-full bg-slate-300" aria-hidden />
        <h2 id="vc-chooser-title" className="mx-0 mb-2 mt-0 text-[1.05rem] font-bold">
          چطور تماس بگیرید؟
        </h2>
        <div className="mb-3 mt-1.5 flex flex-col gap-2.5">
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
        <button type="button" className={vcBtn({ className: "w-full flex-none" })} onClick={onClose}>
          انصراف
        </button>
      </div>
    </div>,
    document.body
  );
}
