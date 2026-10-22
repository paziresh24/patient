import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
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
import "./TicketDataTags.css";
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

  if (!open) return null;

  return createPortal(
    <div className="ticket-data-tags__popover-overlay" onClick={onClose} aria-hidden="true">
      <div
        className="ticket-data-tags__popover ticket-data-tags__popover--quick-chat"
        role="dialog"
        aria-label="اطلاعات گفت‌وگوی سریع"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ticket-data-tags__popover-header">
          <span className="ticket-data-tags__popover-title ticket-data-tags__quick-chat-title">
            <QuickChatIcon className="ticket-data-tags__quick-chat-modal-icon" size={17} />
            <span>گفت‌وگوی سریع</span>
          </span>
          <button type="button" className="ticket-data-tags__popover-close" onClick={onClose} aria-label="بستن">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="ticket-data-tags__popover-body">
          <p className="ticket-data-tags__popover-value">{QUICK_CHAT_LIST_GUEST_INFO}</p>
          <button type="button" className="ticket-data-tags__quick-chat-guest-btn" onClick={onClose}>
            متوجه شدم
          </button>
        </div>
      </div>
    </div>,
    document.body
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

  if (!open) return null;

  return createPortal(
    <div className="ticket-data-tags__popover-overlay" onClick={onClose} aria-hidden="true">
      <div
        className="ticket-data-tags__popover ticket-data-tags__popover--quick-chat"
        role="dialog"
        aria-label="اطلاعات گفت‌وگوی سریع"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ticket-data-tags__popover-header">
          <span className="ticket-data-tags__popover-title ticket-data-tags__quick-chat-title">
            <QuickChatIcon className="ticket-data-tags__quick-chat-modal-icon" size={17} />
            <span>گفت‌وگوی سریع</span>
          </span>
          <button type="button" className="ticket-data-tags__popover-close" onClick={onClose} aria-label="بستن">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="ticket-data-tags__popover-body">
          <p className="ticket-data-tags__popover-value">{QUICK_CHAT_TICKET_CONTEXT}</p>
          <p className="ticket-data-tags__popover-value">{QUICK_CHAT_HERO_LEAD}</p>

          {showStatusControls && (
            <div className="ticket-data-tags__quick-chat-status-row">
              <div className="ticket-data-tags__quick-chat-status-copy">
                <strong className="ticket-data-tags__quick-chat-status-label">وضعیت سرویس</strong>
                <p className="ticket-data-tags__quick-chat-status-desc">
                  {quickChatStatusLoading || quickChatStatus == null
                    ? "در حال بررسی..."
                    : quickChatStatus
                      ? QUICK_CHAT_STATUS_ENABLED_DESC
                      : QUICK_CHAT_STATUS_DISABLED_DESC}
                </p>
              </div>
              <span
                className={`ticket-data-tags__quick-chat-status ${
                  quickChatStatusLoading || quickChatStatus == null
                    ? "is-loading"
                    : quickChatStatus
                      ? "is-on"
                      : "is-off"
                }`}
              >
                {quickChatStatusLoading || quickChatStatus == null
                  ? "در حال بررسی"
                  : quickChatStatus
                    ? "فعال"
                    : "غیرفعال"}
              </span>
              <div className="ticket-data-tags__quick-chat-toggle-wrap">
                <button
                  type="button"
                  className={`ticket-data-tags__quick-chat-toggle ${quickChatStatus ? "is-on" : ""}`}
                  onClick={handleToggleQuickChatStatus}
                  disabled={quickChatStatusLoading || quickChatStatusSaving || quickChatStatus == null}
                  aria-pressed={!!quickChatStatus}
                  aria-label="تغییر وضعیت گفت‌وگوی سریع"
                >
                  <span className="ticket-data-tags__quick-chat-toggle-thumb" />
                </button>
                {quickChatStatusSaving && (
                  <span className="ticket-data-tags__quick-chat-toggle-spinner" aria-label="در حال به‌روزرسانی" />
                )}
              </div>
            </div>
          )}

          <p className="ticket-data-tags__quick-chat-note">{QUICK_CHAT_NOTE}</p>

          {quickChatStatusError && (
            <p className="ticket-data-tags__popover-error" style={{ marginTop: 8 }}>
              {quickChatStatusError}
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
