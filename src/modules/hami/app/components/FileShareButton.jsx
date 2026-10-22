/**
 * دکمه‌ی «اشتراک» کنار دکمه‌ی «دانلود». onShare خودش فایل را می‌گیرد و به اشتراک می‌گذارد.
 * برای ضبط تماس (confirmRecording) اول پنجره‌ی تأیید می‌آید، چون صدای طرف مقابل هم در فایل است.
 */

import { useEffect, useRef, useState } from "react";
import { Button, Modal } from "@mantine/core";
import { showErrorToast } from "../utils/notifications";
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
    <Modal opened={opened} onClose={onCancel} title="اشتراک ضبط تماس" centered dir="rtl" size="sm">
      <div dir="rtl">
        <p className="file-share-confirm__text">این فایل صدای طرف مقابل را هم دارد. مطمئن هستید؟</p>
        <div className="file-share-confirm__actions">
          <Button variant="default" onClick={onCancel}>
            انصراف
          </Button>
          <Button onClick={onConfirm}>اشتراک</Button>
        </div>
      </div>
    </Modal>
  );
}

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
      showErrorToast(err?.userMessage || "اشتراک فایل انجام نشد.");
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className={`file-share-btn file-share-btn--${variant} ${className}`.trim()}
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
        {busy ? <span className="file-share-btn__spinner" aria-hidden /> : <ShareIcon size={iconSize} />}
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
