import { isSupportMode } from "../support/mode";

export const APP_BASE_TITLE = "پذیرش۲۴";
export const CHATS_LIST_PAGE_TITLE = `${APP_BASE_TITLE} | ${isSupportMode() ? "پشتیبانی" : "پیام‌ها"}`;

export function setDocumentTitle(title) {
  if (typeof document !== "undefined") {
    document.title = title;
  }
}

export function formatChatPageTitle(chatTitle) {
  if (!chatTitle) return APP_BASE_TITLE;
  return `${APP_BASE_TITLE} | ${chatTitle}`;
}
