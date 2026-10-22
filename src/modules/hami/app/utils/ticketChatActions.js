import { toBrowserPath } from "./hamiPaths";
import { getApiUrl, isApiSuccessResponse, normalizeApiUserMessage } from "../api/client";
import { openConfirmModal, showAlert, modals } from "./modals";
import { showSuccessToast } from "./notifications";

export function getTicketChatUrl(ticketId) {
  if (!ticketId || typeof window === "undefined") return "";
  return `${window.location.origin}${toBrowserPath(`/chats/${ticketId}`)}`;
}

export function openTicketInNewTab(ticketId) {
  const url = getTicketChatUrl(ticketId);
  if (!url) return;
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function shareTicketLink(ticketId, title) {
  if (!ticketId) return;
  const shareUrl = getTicketChatUrl(ticketId);

  if (navigator.share) {
    try {
      await navigator.share({
        title: title || "درخواست پشتیبانی",
        text: title || "درخواست پشتیبانی",
        url: shareUrl,
      });
      return;
    } catch (err) {
      if (err?.name === "AbortError") return;
    }
  }

  try {
    await navigator.clipboard.writeText(shareUrl);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = shareUrl;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } finally {
      document.body.removeChild(ta);
    }
  }
}

export function confirmCloseTicket(ticketId, { onSuccess, onError, onFinally } = {}) {
  if (!ticketId) return;
  openConfirmModal({
    title: "بستن گفتگو",
    children:
      "پس از بستن، این گفتگو برای شما بسته می‌شود و کاربر دیگر نمی‌تواند از طریق این گفتگو ادامه دهد. مطمئن هستید؟",
    labels: { confirm: "بستن گفتگو", cancel: "انصراف" },
    confirmProps: { color: "red" },
    closeOnConfirm: false,
    onConfirm: async () => {
      try {
        const res = await fetch(getApiUrl(`/tickets/${ticketId}`), {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status_id: 5 }),
        });
        const data = await res.json().catch(() => ({}));
        if (isApiSuccessResponse(res, data)) {
          modals.closeAll();
          showSuccessToast(
            normalizeApiUserMessage(data?.message) || "گفتگو با موفقیت بسته شد."
          );
          onSuccess?.();
        } else {
          const errMsg =
            normalizeApiUserMessage(data?.message) || "بستن گفتگو انجام نشد. لطفاً دوباره تلاش کنید.";
          onError?.(errMsg);
          showAlert({ title: "خطا", message: errMsg });
        }
      } catch {
        onError?.("خطا در ارتباط با سرور.");
        showAlert({ title: "خطا", message: "خطا در ارتباط با سرور." });
      } finally {
        onFinally?.();
      }
    },
  });
}

export function confirmDeleteTicket(ticketId, { onSuccess, onError, onFinally } = {}) {
  if (!ticketId) return;
  openConfirmModal({
    title: "حذف گفتگو",
    children:
      "این گفتگو به طور کامل حذف می‌شود و امکان بازیابی آن یا ساخت مجدد گفتگو وجود ندارد. آیا مطمئن هستید؟",
    labels: { confirm: "حذف", cancel: "انصراف" },
    confirmProps: { color: "red" },
    closeOnConfirm: false,
    onConfirm: async () => {
      try {
        const res = await fetch(getApiUrl(`/tickets/${ticketId}`), {
          method: "DELETE",
          credentials: "include",
        });
        const data = await res.json().catch(() => ({}));
        if (isApiSuccessResponse(res, data)) {
          modals.closeAll();
          showSuccessToast(
            normalizeApiUserMessage(data?.message) || "گفتگو با موفقیت حذف شد."
          );
          onSuccess?.();
        } else {
          const errMsg =
            normalizeApiUserMessage(data?.message) || "حذف گفتگو انجام نشد. لطفاً دوباره تلاش کنید.";
          onError?.(errMsg);
          showAlert({ title: "خطا", message: errMsg });
        }
      } catch {
        onError?.("خطا در ارتباط با سرور.");
        showAlert({ title: "خطا", message: "خطا در ارتباط با سرور." });
      } finally {
        onFinally?.();
      }
    },
  });
}

export function refreshTicketsList() {
  window.dispatchEvent(new CustomEvent("ticketsListRefresh"));
}
