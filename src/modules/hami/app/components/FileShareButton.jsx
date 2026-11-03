/**
 * دکمه‌ی «اشتراک» کنار دکمه‌ی «دانلود». onShare خودش فایل را می‌گیرد و به اشتراک می‌گذارد.
 * برای ضبط تماس (confirmRecording) اول پنجره‌ی تأیید می‌آید، چون صدای طرف مقابل هم در فایل است.
 */

import { useEffect, useRef, useState } from "react";
import { toast } from "../utils/notifications";
import Modal from "@/common/components/atom/modal";
import Button from "@/common/components/atom/button";
import classNames from "@/common/utils/classNames";
import SiteShareIcon from "@/common/components/icons/share";
import { toUserMessage } from "../utils/userMessage";
// فقط قاعده‌های مشترک با MessageAttachments (file-actions-row، file-download-pill)
import "./FileShareButton.css";

export function ShareIcon({ size = 15 }) {
  return <SiteShareIcon style={{ width: size, height: size }} aria-hidden />;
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
    "h-10 w-10 rounded-full bg-black/50 text-white enabled:hover:bg-black/60 enabled:active:bg-black/70",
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
          variant !== "overlay" && "bg-slate-100 text-slate-700 enabled:hover:bg-slate-200",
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
