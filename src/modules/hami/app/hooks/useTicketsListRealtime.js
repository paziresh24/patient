/**
 * Real-time updates for the chats list via WebSocket ticket_list_update events.
 * Handles preview refresh, re-sort, beep, and browser notifications (when not in that chat).
 */

import { useEffect, useRef } from "react";
import { useNavigate } from "../router";
import { subscribeToMessagesRead, subscribeToTicketListUpdates } from "../api/wsShared";
import { playNewMessageBeep } from "../utils/playNewMessageBeep";
import {
  isNotificationSupported,
  showBrowserNotification,
} from "../notifications/browserNotifications";
import {
  buildSenderTitleFromUpdate,
  getMessagePreviewFromUpdate,
} from "../utils/pushNotificationContent";
import { getPazireshAvatarUrl, withPazireshAvatarThumbParam } from "../utils/pazireshAvatarUrl";
import {
  applyTicketListUpdate,
  applyTicketUnreadReset,
  isIncomingListUpdate,
} from "../utils/ticketListUpdate";
import { TICKETS_SEEN_EVENT, patchTicketsSeen } from "../utils/ticketSeenBulk";

const BEEP_THROTTLE_MS = 2000;

export function useTicketsListRealtime({
  setTickets,
  sortTickets,
  currentTicketId = null,
  currentUserRemoteId = null,
  onTicketsChange,
  onUnknownTicket,
  enabled = true,
}) {
  const navigate = useNavigate();
  const sortTicketsRef = useRef(sortTickets);
  const ticketsRef = useRef([]);
  const lastBeepTimeRef = useRef(0);

  useEffect(() => {
    sortTicketsRef.current = sortTickets;
  }, [sortTickets]);

  useEffect(() => {
    if (!enabled || typeof setTickets !== "function") return;

    const unsub = subscribeToTicketListUpdates((update) => {
      if (!update || update.type !== "ticket_list_update") return;

      const isNewIncoming =
        update.event === "new_message" && isIncomingListUpdate(update, currentUserRemoteId);
      const ticketId = Number(update.ticketId);
      const isViewingThisChat =
        currentTicketId != null && Number(currentTicketId) === ticketId;

      setTickets((prev) => {
        const knownTicket = prev.some((t) => Number(t.id) === ticketId);
        const updated = applyTicketListUpdate(prev, update, {
          currentTicketId,
          currentUserRemoteId,
        });
        const sorted =
          typeof sortTicketsRef.current === "function"
            ? sortTicketsRef.current(updated)
            : updated;
        ticketsRef.current = sorted;
        onTicketsChange?.(sorted);
        if (!knownTicket) onUnknownTicket?.(ticketId);
        return sorted;
      });

      if (isNewIncoming && !isViewingThisChat) {
        const now = Date.now();
        if (now - lastBeepTimeRef.current >= BEEP_THROTTLE_MS) {
          lastBeepTimeRef.current = now;
          playNewMessageBeep();
        }

        const isTabHidden =
          typeof document !== "undefined" && document.visibilityState !== "visible";
        if (isTabHidden && isNotificationSupported()) {
          const msg = update.message;
          const senderId = update.sender_remote_id ?? msg?.sender_remote_id ?? msg?.user?.remote_id;
          const ticket =
            ticketsRef.current.find((item) => Number(item.id) === ticketId) || null;
          const title =
            ticket?.title?.trim() || ticket?.subject?.trim() || "پیام جدید";
          const senderName = buildSenderTitleFromUpdate(update);
          const body = getMessagePreviewFromUpdate(update) || "پیام جدید";
          const iconRaw =
            senderId != null
              ? getPazireshAvatarUrl(senderId)
              : msg?.user?.avatar || undefined;
          const icon =
            iconRaw != null ? withPazireshAvatarThumbParam(iconRaw) : undefined;

          showBrowserNotification({
            title,
            body,
            senderName,
            ticketId,
            icon,
            onClick: () => {
              navigate(`/chats/${ticketId}`);
            },
          });
        }
      }
    });

    const unsubRead = subscribeToMessagesRead((payload) => {
      if (!payload?.ticketId) return;
      setTickets((prev) => {
        const updated = applyTicketUnreadReset(prev, payload.ticketId);
        const sorted =
          typeof sortTicketsRef.current === "function"
            ? sortTicketsRef.current(updated)
            : updated;
        onTicketsChange?.(sorted);
        return sorted;
      });
    });

    const onSeenChanged = (e) => {
      const { ticketIds, seen } = e.detail || {};
      if (!Array.isArray(ticketIds) || !ticketIds.length) return;
      setTickets((prev) => {
        const updated = patchTicketsSeen(prev, ticketIds, seen);
        if (updated === prev) return prev;
        onTicketsChange?.(updated);
        return updated;
      });
    };
    window.addEventListener(TICKETS_SEEN_EVENT, onSeenChanged);

    return () => {
      unsub();
      unsubRead();
      window.removeEventListener(TICKETS_SEEN_EVENT, onSeenChanged);
    };
  }, [
    enabled,
    setTickets,
    sortTickets,
    currentTicketId,
    currentUserRemoteId,
    onTicketsChange,
    onUnknownTicket,
    navigate,
  ]);
}
