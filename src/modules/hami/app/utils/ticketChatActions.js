import { toBrowserPath } from "./hamiPaths";
import { getApiUrl, isApiSuccessResponse, normalizeApiUserMessage } from "../api/client";
import { openConfirmModal, showAlert, modals } from "./modals";
import { showSuccessToast } from "./notifications";
import { getFloatingNavInset } from "@/common/components/layouts/bottomNavigation/floatingBottomNavigation";

/** Toasts of the chats list: the site's default corner covers its tabs, so bottom-center above the nav. */
export function listToastOptions() {
  return {
    position: "bottom-center",
    style: {
      direction: "rtl",
      fontSize: "0.8125rem",
      fontWeight: 600,
      lineHeight: 1.45,
      borderRadius: 16,
      marginBottom: getFloatingNavInset(),
    },
  };
}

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
        title: title || "گفت‌وگو",
        text: title || "گفت‌وگو",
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
    title: "بستن گفت‌وگو",
    children:
      "پس از بستن، این گفت‌وگو برای شما بسته می‌شود و کاربر دیگر نمی‌تواند از طریق این گفت‌وگو ادامه دهد. مطمئن هستید؟",
    labels: { confirm: "بستن گفت‌وگو", cancel: "انصراف" },
    confirmProps: { color: "red" },
    closeOnConfirm: false,
    // نپذیرفتن هم پایان کار است، وگرنه منو روی «در حال بستن…» می‌ماند
    onCancel: () => onFinally?.(),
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
            normalizeApiUserMessage(data?.message) || "گفت‌وگو با موفقیت بسته شد."
          );
          // the dialog takes its history entry back first, or leaving the chat races with it
          window.setTimeout(() => onSuccess?.(), 80);
        } else {
          const errMsg =
            normalizeApiUserMessage(data?.message) || "بستن گفت‌وگو انجام نشد. لطفاً دوباره تلاش کنید.";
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
    title: "حذف گفت‌وگو",
    children:
      "این گفت‌وگو به طور کامل حذف می‌شود و امکان بازیابی آن یا ساخت مجدد گفت‌وگو وجود ندارد. آیا مطمئن هستید؟",
    labels: { confirm: "حذف", cancel: "انصراف" },
    confirmProps: { color: "red" },
    closeOnConfirm: false,
    onCancel: () => onFinally?.(),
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
            normalizeApiUserMessage(data?.message) || "گفت‌وگو با موفقیت حذف شد."
          );
          // the dialog takes its history entry back first, or leaving the chat races with it
          window.setTimeout(() => onSuccess?.(), 80);
        } else {
          const errMsg =
            normalizeApiUserMessage(data?.message) || "حذف گفت‌وگو انجام نشد. لطفاً دوباره تلاش کنید.";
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

export function refreshTicketsList(detail) {
  window.dispatchEvent(new CustomEvent("ticketsListRefresh", { detail }));
}
