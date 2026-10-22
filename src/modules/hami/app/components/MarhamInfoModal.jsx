import { useEffect } from "react";
import Modal from "@/common/components/atom/modal";
import {
  MARHAM_DOCTOR_URL,
  MARHAM_LIST_GUEST_INFO,
  MARHAM_TICKET_CONTEXT,
} from "../constants/marhamCopy";

const MODAL_TITLE = (
  <span className="inline-flex items-center gap-2 text-green-700">
    <span className="shrink-0 text-[17px] leading-none" aria-hidden>
      ❣
    </span>
    <span>مَرهَم</span>
  </span>
);

function useEscape(open, onClose) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);
}

export function MarhamInfoModal({ open, onClose }) {
  useEscape(open, onClose);

  return (
    <Modal isOpen={!!open} onClose={onClose} title={MODAL_TITLE}>
      <div dir="rtl" role="dialog" aria-label="اطلاعات مَرهَم">
        <p className="m-0 whitespace-pre-wrap break-words text-sm leading-[1.65] text-slate-800">{MARHAM_TICKET_CONTEXT}</p>
        <a
          href={MARHAM_DOCTOR_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex w-full items-center justify-center rounded-[14px] border border-white/20 bg-gradient-to-br from-green-500 to-green-700 px-3.5 py-[11px] text-sm font-bold text-white no-underline shadow-[0_2px_10px_rgba(22,163,74,0.22)] transition hover:brightness-[1.03] active:scale-[0.98]"
        >
          ورود به صفحه مَرهَم
        </a>
      </div>
    </Modal>
  );
}

export function MarhamGuestInfoModal({ open, onClose }) {
  useEscape(open, onClose);

  return (
    <Modal isOpen={!!open} onClose={onClose} title={MODAL_TITLE}>
      <div dir="rtl" role="dialog" aria-label="اطلاعات مَرهَم">
        <p className="m-0 whitespace-pre-wrap break-words text-sm leading-[1.65] text-slate-800">{MARHAM_LIST_GUEST_INFO}</p>
        <button
          type="button"
          className="mt-4 block w-full cursor-pointer rounded-[14px] border border-white/20 bg-gradient-to-br from-green-500 to-green-700 px-3.5 py-[11px] text-sm font-bold text-white shadow-[0_2px_10px_rgba(22,163,74,0.22)] transition hover:brightness-[1.03] active:scale-[0.98]"
          onClick={onClose}
        >
          متوجه شدم
        </button>
      </div>
    </Modal>
  );
}
