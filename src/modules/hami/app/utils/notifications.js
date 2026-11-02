import toast from "react-hot-toast";
import { toUserMessage } from "./userMessage";

// Same three helpers the messenger always had; the toasts are the site's (react-hot-toast, mounted
// once in the site's provider) instead of Mantine's.
const BASE = {
  position: "bottom-center",
  // above the bottom nav and the composer
  style: { direction: "rtl", fontSize: "0.8125rem", fontWeight: 600, lineHeight: 1.45, borderRadius: 16, marginBottom: "4.5rem" },
};

/** @param {string} message */
export function showErrorToast(message) {
  if (!message) return;
  toast.error(typeof message === "string" ? toUserMessage(message) : message, { ...BASE, duration: 3500 });
}

/** @param {string} message */
export function showSuccessToast(message) {
  if (!message) return;
  toast.success(typeof message === "string" ? toUserMessage(message, "انجام شد.") : message, {
    ...BASE,
    duration: 2500,
  });
}

/** @param {string} message */
export function showWarningToast(message) {
  if (!message) return;
  toast(typeof message === "string" ? toUserMessage(message) : message, {
    ...BASE,
    duration: 3500,
    icon: "⚠️",
  });
}
