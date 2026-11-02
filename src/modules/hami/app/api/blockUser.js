import { afterTicketLoad } from "../utils/ticketLoadGate";
import { getApiUrl, isApiSuccessResponse, normalizeApiUserMessage } from "./client";
import { openConfirmModal, showAlert, modals } from "../utils/modals";
import { toUserMessage } from "../utils/userMessage";

export const UNBLOCK_CONFIRM_MESSAGE =
  "با لغو مسدود کردن، تمام گفت‌وگوهای مشترک شما دوباره فعال می‌شوند. آیا ادامه می‌دهید؟";

export function confirmUnblockUser({ ticketId, blockedRemoteId, onSuccess, onStart, onSettled }) {
  openConfirmModal({
    title: "لغو مسدود کردن",
    children: UNBLOCK_CONFIRM_MESSAGE,
    labels: { confirm: "لغو مسدود کردن", cancel: "انصراف" },
    confirmProps: { color: "red" },
    closeOnConfirm: false,
    onConfirm: async () => {
      onStart?.();
      try {
        await unblockUser(ticketId, blockedRemoteId);
        modals.closeAll();
        onSuccess?.();
      } catch (err) {
        showAlert({
          title: "خطا",
          message: toUserMessage(err?.message, "لغو مسدود کردن انجام نشد."),
        });
      } finally {
        onSettled?.();
      }
    },
  });
}

export async function fetchBlockStatus(ticketId) {
  await afterTicketLoad(ticketId);
  const res = await fetch(getApiUrl(`/tickets/${ticketId}/block-status`), {
    credentials: "include",
  });
  const data = await res.json().catch(() => ({}));
  if (!isApiSuccessResponse(res, data)) {
    const message = normalizeApiUserMessage(data?.message) || "دریافت وضعیت مسدود کردن ناموفق بود.";
    const err = new Error(message);
    err.code = data?.code;
    throw err;
  }
  return data.data ?? null;
}

export async function blockUser(ticketId, payload) {
  const res = await fetch(getApiUrl(`/tickets/${ticketId}/block-user`), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!isApiSuccessResponse(res, data)) {
    const message = normalizeApiUserMessage(data?.message) || "مسدود کردن انجام نشد.";
    const err = new Error(message);
    err.code = data?.code;
    throw err;
  }
  return data.data ?? null;
}

export async function unblockUser(ticketId, blockedRemoteId) {
  const body = blockedRemoteId != null ? { blocked_remote_id: blockedRemoteId } : {};
  const res = await fetch(getApiUrl(`/tickets/${ticketId}/block-user`), {
    method: "DELETE",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!isApiSuccessResponse(res, data)) {
    const message = normalizeApiUserMessage(data?.message) || "لغو مسدود کردن انجام نشد.";
    const err = new Error(message);
    err.code = data?.code;
    throw err;
  }
  return data.data ?? null;
}
