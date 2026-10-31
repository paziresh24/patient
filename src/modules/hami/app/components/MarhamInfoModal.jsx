import { useEffect } from "react";
import Modal from "@/common/components/atom/modal";
import { SettingsButton } from "@/common/components/settings/settingsList";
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
        <p className="m-0 whitespace-pre-wrap break-words text-[15px] leading-7 text-[#222]">{MARHAM_TICKET_CONTEXT}</p>
        <a
          href={MARHAM_DOCTOR_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex h-12 w-full items-center justify-center rounded-[12px] bg-green-600 text-[15px] font-medium text-white no-underline active:opacity-85"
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
        <p className="m-0 whitespace-pre-wrap break-words text-[15px] leading-7 text-[#222]">{MARHAM_LIST_GUEST_INFO}</p>
        <SettingsButton className="mt-4 !bg-green-600" onClick={onClose}>
          متوجه شدم
        </SettingsButton>
      </div>
    </Modal>
  );
}
