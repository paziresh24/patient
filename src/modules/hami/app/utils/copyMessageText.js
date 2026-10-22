import { getMessageBodyPlainText } from "./formatMessageBody";

/**
 * متن یک یا چند پیام را (همان‌طور که در UI نمایش داده می‌شود) در کلیپ‌بورد کپی می‌کند.
 * @param {Array<{ body?: string, content?: string }>|{ body?: string, content?: string }} messages
 * @returns {Promise<boolean>} موفقیت کپی
 */
export async function copyMessageTextsToClipboard(messages) {
  const list = Array.isArray(messages) ? messages : [messages];
  const text = list
    .map((m) => getMessageBodyPlainText(m?.body ?? m?.content ?? ""))
    .filter((part) => part.length > 0)
    .join("\n");
  if (!text.trim()) return false;

  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }

  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(ta);
  return ok;
}
