import { showNotification } from "@mantine/notifications";
import { toUserMessage } from "./userMessage";

/**
 * نمایش toast خطا با Mantine Notifications.
 * @param {string} message - متن پیام خطا
 */
export function showErrorToast(message) {
  if (!message) return;
  showNotification({
    message: typeof message === "string" ? toUserMessage(message) : message,
    autoClose: 3500,
    className: "app-error-toast",
  });
}

/**
 * نمایش toast موفقیت با Mantine Notifications.
 * @param {string} message - متن پیام
 */
export function showSuccessToast(message) {
  if (!message) return;
  showNotification({
    message: typeof message === "string" ? toUserMessage(message, "انجام شد.") : message,
    autoClose: 2500,
    className: "app-success-toast",
  });
}

/**
 * نمایش toast هشدار با پس‌زمینه زرد.
 * @param {string} message - متن پیام
 */
export function showWarningToast(message) {
  if (!message) return;
  showNotification({
    message: typeof message === "string" ? toUserMessage(message) : message,
    autoClose: 3500,
    className: "app-warning-toast",
  });
}
