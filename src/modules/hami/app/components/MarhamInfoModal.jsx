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
    <Modal name="marham-info" isOpen={!!open} onClose={onClose} title={MODAL_TITLE}>
      <div dir="rtl" role="dialog" aria-label="اطلاعات مَرهَم">
        <p className="m-0 whitespace-pre-wrap break-words text-sm leading-[1.65] text-slate-800">{MARHAM_TICKET_CONTEXT}</p>
        <a
          href={MARHAM_DOCTOR_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex w-full items-center justify-center rounded-xl border-0 bg-green-600 px-3.5 py-3 text-sm font-medium text-white no-underline transition active:opacity-90"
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
    <Modal name="marham-info" isOpen={!!open} onClose={onClose} title={MODAL_TITLE}>
      <div dir="rtl" role="dialog" aria-label="اطلاعات مَرهَم">
        <p className="m-0 whitespace-pre-wrap break-words text-sm leading-[1.65] text-slate-800">{MARHAM_LIST_GUEST_INFO}</p>
        <button
          type="button"
          className="mt-4 block w-full cursor-pointer rounded-xl border-0 bg-green-600 px-3.5 py-3 text-sm font-medium text-white transition active:opacity-90"
          onClick={onClose}
        >
          متوجه شدم
        </button>
      </div>
    </Modal>
  );
}
