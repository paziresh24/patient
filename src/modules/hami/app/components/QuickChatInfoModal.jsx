import { useCallback, useEffect, useMemo, useState } from "react";
import Modal from "@/common/components/atom/modal";
import classNames from "@/common/utils/classNames";
import { getQuickChatStatus, updateQuickChatStatus } from "../api/quickChat";
import {
  QUICK_CHAT_HERO_LEAD,
  QUICK_CHAT_NOTE,
  QUICK_CHAT_STATUS_DISABLED_DESC,
  QUICK_CHAT_STATUS_ENABLED_DESC,
  QUICK_CHAT_TICKET_CONTEXT,
  QUICK_CHAT_LIST_GUEST_INFO,
} from "../constants/quickChatCopy";
import QuickChatIcon from "./QuickChatIcon";
import { toUserMessage } from "../utils/userMessage";

const MARHAM_SERVICE_ID = 36;

function getTicketServiceId(ticket) {
  return ticket?.service?.id ?? ticket?.service_id ?? null;
}

function canManageQuickChatStatus(ticket, currentUserRemoteId) {
  if (!ticket || Number(ticket?.to_department?.id) !== 9) return false;
  if (Number(getTicketServiceId(ticket)) === MARHAM_SERVICE_ID) return false;
  if (currentUserRemoteId == null || ticket?.assignee?.remote_id == null) return false;
  return Number(ticket.assignee.remote_id) === Number(currentUserRemoteId);
}

const MODAL_TITLE = (
  <span className="inline-flex items-center gap-2 text-primary">
    <QuickChatIcon className="shrink-0" size={17} />
    <span>گفت‌وگوی سریع</span>
  </span>
);
const VALUE_CLS = "m-0 whitespace-pre-wrap break-words text-sm leading-[1.65] text-slate-800";

export function isQuickChatAssigneeViewer(ticket, currentUserRemoteId) {
  return canManageQuickChatStatus(ticket, currentUserRemoteId);
}

export function QuickChatGuestInfoModal({ open, onClose }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <Modal isOpen={!!open} onClose={onClose} title={MODAL_TITLE}>
      <div dir="rtl" role="dialog" aria-label="اطلاعات گفت‌وگوی سریع">
        <p className={VALUE_CLS}>{QUICK_CHAT_LIST_GUEST_INFO}</p>
        <button
          type="button"
          className="mt-4 block w-full cursor-pointer rounded-[14px] border border-white/20 bg-primary px-3.5 py-[11px] text-sm font-bold text-white shadow-[0_2px_10px_rgba(56,97,251,0.22)] transition hover:brightness-[1.03] active:scale-[0.98]"
          onClick={onClose}
        >
          متوجه شدم
        </button>
      </div>
    </Modal>
  );
}

export default function QuickChatInfoModal({ open, onClose, ticket = null, currentUserRemoteId = null }) {
  const showStatusControls = useMemo(
    () => canManageQuickChatStatus(ticket, currentUserRemoteId),
    [ticket, currentUserRemoteId]
  );

  const [quickChatStatus, setQuickChatStatus] = useState(null);
  const [quickChatStatusLoading, setQuickChatStatusLoading] = useState(false);
  const [quickChatStatusSaving, setQuickChatStatusSaving] = useState(false);
  const [quickChatStatusError, setQuickChatStatusError] = useState("");

  const loadQuickChatStatus = useCallback(async () => {
    setQuickChatStatusLoading(true);
    setQuickChatStatusError("");
    try {
      const data = await getQuickChatStatus();
      setQuickChatStatus(!!data.status);
    } catch (e) {
      setQuickChatStatusError(toUserMessage(e?.message, "خطا در دریافت وضعیت گفت‌وگوی سریع"));
    } finally {
      setQuickChatStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setQuickChatStatus(null);
      setQuickChatStatusError("");
      return;
    }
    if (!showStatusControls) return;
    loadQuickChatStatus();
  }, [open, showStatusControls, loadQuickChatStatus]);

  const handleToggleQuickChatStatus = useCallback(async () => {
    if (quickChatStatus == null || quickChatStatusSaving) return;
    setQuickChatStatusSaving(true);
    setQuickChatStatusError("");
    try {
      const res = await updateQuickChatStatus(!quickChatStatus);
      setQuickChatStatus(!!res.status);
    } catch (e) {
      setQuickChatStatusError(toUserMessage(e?.message, "خطا در به‌روزرسانی وضعیت گفت‌وگوی سریع"));
    } finally {
      setQuickChatStatusSaving(false);
    }
  }, [quickChatStatus, quickChatStatusSaving]);

  const statusLoading = quickChatStatusLoading || quickChatStatus == null;

  return (
    <Modal isOpen={!!open} onClose={onClose} title={MODAL_TITLE}>
      <div dir="rtl" role="dialog" aria-label="اطلاعات گفت‌وگوی سریع">
        <p className={VALUE_CLS}>{QUICK_CHAT_TICKET_CONTEXT}</p>
        <p className={classNames(VALUE_CLS, "mt-2.5")}>{QUICK_CHAT_HERO_LEAD}</p>

        {showStatusControls && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 flex-[1_1_160px]">
              <strong className="mb-1 block text-[0.8125rem] font-bold text-slate-900">وضعیت سرویس</strong>
              <p className="m-0 text-[0.8125rem] leading-[1.6] text-slate-600">
                {statusLoading
                  ? "در حال بررسی..."
                  : quickChatStatus
                    ? QUICK_CHAT_STATUS_ENABLED_DESC
                    : QUICK_CHAT_STATUS_DISABLED_DESC}
              </p>
            </div>
            <span
              className={classNames(
                "inline-flex items-center rounded-full border px-2.5 py-[5px] text-xs font-bold",
                statusLoading
                  ? "border-blue-200 bg-blue-100 text-blue-900"
                  : quickChatStatus
                    ? "border-green-300 bg-green-100 text-green-800"
                    : "border-red-200 bg-red-100 text-red-700"
              )}
            >
              {statusLoading ? "در حال بررسی" : quickChatStatus ? "فعال" : "غیرفعال"}
            </span>
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                className={classNames(
                  "h-[34px] w-[58px] cursor-pointer rounded-full border-0 p-1 transition-colors disabled:cursor-not-allowed disabled:opacity-70",
                  quickChatStatus ? "bg-primary" : "bg-slate-300"
                )}
                onClick={handleToggleQuickChatStatus}
                disabled={quickChatStatusLoading || quickChatStatusSaving || quickChatStatus == null}
                aria-pressed={!!quickChatStatus}
                aria-label="تغییر وضعیت گفت‌وگوی سریع"
              >
                <span
                  className={classNames(
                    "block h-[26px] w-[26px] rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.2)] transition-transform",
                    quickChatStatus ? "-translate-x-6" : "translate-x-0"
                  )}
                />
              </button>
              {quickChatStatusSaving && (
                <span
                  className="h-4 w-4 animate-spin rounded-full border-2 border-primary/25 border-t-primary"
                  aria-label="در حال به‌روزرسانی"
                />
              )}
            </div>
          </div>
        )}

        <p className="m-0 mt-3.5 rounded-[14px] border border-blue-300/35 bg-blue-50/60 px-3 py-[11px] text-[0.8125rem] leading-[1.65] text-slate-600">
          {QUICK_CHAT_NOTE}
        </p>

        {quickChatStatusError && (
          <p className="m-0 mt-2 text-[0.8125rem] font-semibold leading-normal text-red-600">{quickChatStatusError}</p>
        )}
      </div>
    </Modal>
  );
}
