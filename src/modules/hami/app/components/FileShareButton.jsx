/**
 * دکمه‌ی «اشتراک» کنار دکمه‌ی «دانلود». onShare خودش فایل را می‌گیرد و به اشتراک می‌گذارد.
 * برای ضبط تماس (confirmRecording) اول پنجره‌ی تأیید می‌آید، چون صدای طرف مقابل هم در فایل است.
 */

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import Modal from "@/common/components/atom/modal";
import Button from "@/common/components/atom/button";
import classNames from "@/common/utils/classNames";
import { toUserMessage } from "../utils/userMessage";
// فقط قاعده‌های مشترک با MessageAttachments و ImageGallery (file-actions-row، file-download-pill، gallery-share-button)
import "./FileShareButton.css";

export function ShareIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="18" cy="5" r="2.5" stroke="currentColor" strokeWidth="2" />
      <circle cx="6" cy="12" r="2.5" stroke="currentColor" strokeWidth="2" />
      <circle cx="18" cy="19" r="2.5" stroke="currentColor" strokeWidth="2" />
      <path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function RecordingShareConfirm({ opened, onConfirm, onCancel }) {
  return (
    <Modal isOpen={opened} onClose={onCancel} title="اشتراک ضبط تماس" bindHistory={false}>
      <div dir="rtl">
        <p className="file-share-confirm__text mb-4 mt-0 leading-[1.8]">این فایل صدای طرف مقابل را هم دارد. مطمئن هستید؟</p>
        <div className="file-share-confirm__actions flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            انصراف
          </Button>
          <Button size="sm" onClick={onConfirm}>
            اشتراک
          </Button>
        </div>
      </div>
    </Modal>
  );
}

const VARIANT_CLASS = {
  icon: "h-7 w-7 min-w-7 rounded-full p-0",
  pill: "h-7 rounded-full px-[10px] text-xs font-semibold",
  overlay:
    "h-10 w-10 rounded-full border-2 border-white/30 bg-black/55 text-white shadow-[0_2px_12px_rgba(0,0,0,0.5)] enabled:hover:bg-black/70",
};

/**
 * @param {{
 *   onShare: () => Promise<unknown>,
 *   confirmRecording?: boolean,
 *   className?: string,
 *   variant?: "icon" | "pill" | "overlay",
 *   iconSize?: number,
 *   disabled?: boolean,
 * }} props
 */
export default function FileShareButton({
  onShare,
  confirmRecording = false,
  className = "",
  variant = "icon",
  iconSize = 15,
  disabled = false,
}) {
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onShare();
    } catch (err) {
      toast.error(toUserMessage(err?.userMessage || "اشتراک فایل انجام نشد."));
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className={classNames(
          "file-share-btn file-share-btn--" + variant,
          "inline-flex cursor-pointer items-center justify-center gap-1 border-none font-[inherit] transition-[background,color,opacity] duration-150 disabled:cursor-not-allowed disabled:opacity-60",
          variant !== "overlay" && "bg-primary/10 text-primary enabled:hover:bg-primary/20",
          VARIANT_CLASS[variant] ?? VARIANT_CLASS.icon,
          className
        )}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (busy || disabled) return;
          if (confirmRecording) setConfirmOpen(true);
          else run();
        }}
        disabled={busy || disabled}
        aria-busy={busy || undefined}
        title="اشتراک"
        aria-label={busy ? "در حال آماده‌سازی اشتراک" : "اشتراک"}
      >
        {busy ? <span className="file-share-btn__spinner inline-block h-3 w-3 animate-[spin_0.7s_linear_infinite] rounded-full border-2 border-current border-t-transparent" aria-hidden /> : <ShareIcon size={iconSize} />}
        {variant === "pill" && <span>اشتراک</span>}
      </button>
      {confirmRecording && (
        <RecordingShareConfirm
          opened={confirmOpen}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => {
            setConfirmOpen(false);
            run();
          }}
        />
      )}
    </>
  );
}
