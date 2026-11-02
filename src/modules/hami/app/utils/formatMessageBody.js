import { emojifyHtml } from "./appleEmoji";
import DOMPurify from "dompurify";
import { parseQuickChatParts, stripQuickChatTokensForDisplay } from "./easybookPayment";

function htmlToPlainTextPreservingLines(value) {
  if (value == null) return "";
  const stringValue = String(value);
  if (!stringValue) return "";
  if (!/<[a-z][\s\S]*>/i.test(stringValue)) {
    return stringValue;
  }

  if (typeof document === "undefined") {
    return stringValue
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<\/div>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\n{3,}/g, "\n\n")
      .trimEnd();
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(stringValue, "text/html");

  const extractNodeText = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || "";
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return "";
    }

    const tagName = node.nodeName.toUpperCase();
    if (tagName === "BR") {
      return "\n";
    }
    if (tagName === "IMG") {
      return "";
    }

    const text = Array.from(node.childNodes)
      .map((child) => extractNodeText(child))
      .join("");

    if (tagName === "P" || tagName === "DIV" || tagName === "LI") {
      return `${text}\n`;
    }

    return text;
  };

  return Array.from(doc.body.childNodes)
    .map((node) => extractNodeText(node))
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd();
}

function normalizeQuoteBlockContent(content) {
  return htmlToPlainTextPreservingLines(content)
    .replace(/^[\s\n\r]+|[\s\n\r]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function linkTextForPlainCopy(href, innerHtml) {
  const hrefPlain = String(href || "").trim();
  if (hrefPlain) return hrefPlain;
  return htmlToPlainTextPreservingLines(innerHtml).replace(/\s+/g, " ").trim();
}

/**
 * متن خام پیام را به همان شکلی که در UI دیده می‌شود (بدون HTML) برمی‌گرداند.
 */
export function getMessageBodyPlainText(text) {
  if (text == null) return "";
  const bodyText = String(text);
  if (!bodyText) return "";

  const parts = parseQuickChatParts(bodyText);
  if (parts.some((part) => part.type === "quickchat-action")) {
    return parts
      .map((part) => {
        if (part.type === "quickchat-action") {
          return String(part.label || "").trim() || "انجام عملیات";
        }
        return rawMessageBodySegmentToPlainText(part.text);
      })
      .join("")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  return rawMessageBodySegmentToPlainText(bodyText);
}

function rawMessageBodySegmentToPlainText(text) {
  if (!text) return "";

  let formattedText = stripQuickChatTokensForDisplay(text);

  formattedText = formattedText.replace(
    /@\[([^\]]+)\]\(user:\d+\)/g,
    (_m, name) => `@${name}`
  );

  formattedText = formattedText.replace(
    /\[QUOTE_USER\]([\s\S]*?)\[\/QUOTE_USER\]/g,
    (_m, content) => {
      const trimmed = normalizeQuoteBlockContent(content);
      return trimmed ? `کاربر: ${trimmed}` : "";
    }
  );
  formattedText = formattedText.replace(
    /\[QUOTE_AI\]([\s\S]*?)\[\/QUOTE_AI\]/g,
    (_m, content) => {
      const trimmed = normalizeQuoteBlockContent(content);
      return trimmed ? `هوش مصنوعی: ${trimmed}` : "";
    }
  );
  formattedText = formattedText.replace(
    /\[QUOTE_WARNING\]([\s\S]*?)\[\/QUOTE_WARNING\]/g,
    (_m, content) => {
      const trimmed = normalizeQuoteBlockContent(content);
      return trimmed ? `توجه: ${trimmed}` : "";
    }
  );

  formattedText = formattedText.replace(
    /<a\b[^>]*href=(['"]?)([^"'\s>]+)\1[^>]*>([\s\S]*?)<\/a>/gi,
    (_m, _q, href, inner) => linkTextForPlainCopy(href, inner)
  );

  const plain = htmlToPlainTextPreservingLines(formattedText);

  return plain.replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Format message body: links → ticket-link-button, URLs → button, \n → <br>, sanitize.
 * Matches support-messaging-front formatMessageBody for link/button display.
 */
export function formatMessageBody(text) {
  if (!text || typeof text !== "string") return "";
  let formattedText = text;
  // 1) Mentions @[Full Name](user:remote_id) → mention-highlight span
  formattedText = formattedText.replace(
    /@\[([^\]]+)\]\(user:(\d+)\)/g,
    (_m, name, userId) =>
      `<span class="mention-highlight" data-mention-name="${name.replace(/"/g, "&quot;")}" data-mention-user-id="${userId}">@${name}</span>`
  );
  // 2) Conversation quotes [QUOTE_USER], [QUOTE_AI], [QUOTE_WARNING]
  const escapeHtml = (s) =>
    String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  formattedText = formattedText.replace(
    /\[QUOTE_USER\]([\s\S]*?)\[\/QUOTE_USER\]/g,
    (_m, content) => {
      const trimmed = content.replace(/^[\s\n\r]+|[\s\n\r]+$/g, "").replace(/\s+/g, " ").trim();
      const escaped = escapeHtml(trimmed);
      return `<div class="conversation-quote conversation-quote-user"><div class="quote-header"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg><strong>کاربر:</strong></div><div class="quote-content">${escaped}</div></div>`;
    }
  );
  formattedText = formattedText.replace(
    /\[QUOTE_AI\]([\s\S]*?)\[\/QUOTE_AI\]/g,
    (_m, content) => {
      const trimmed = content.replace(/^[\s\n\r]+|[\s\n\r]+$/g, "").replace(/\s+/g, " ").trim();
      const escaped = escapeHtml(trimmed);
      return `<div class="conversation-quote conversation-quote-ai"><div class="quote-header"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M8,9.5A1.5,1.5 0 0,1 9.5,11A1.5,1.5 0 0,1 8,12.5A1.5,1.5 0 0,1 6.5,11A1.5,1.5 0 0,1 8,9.5M16,9.5A1.5,1.5 0 0,1 17.5,11A1.5,1.5 0 0,1 16,12.5A1.5,1.5 0 0,1 14.5,11A1.5,1.5 0 0,1 16,9.5M8.25,15.25L9.66,16.66C10.5,17.5 11.25,17.5 12,17.5C12.75,17.5 13.5,17.5 14.34,16.66L15.75,15.25C16,15 15.5,14.5 15.25,14.75L13.84,16.16C13.3,16.7 12.75,16.7 12,16.7C11.25,16.7 10.7,16.7 10.16,16.16L8.75,14.75C8.5,14.5 8,15 8.25,15.25Z"/></svg><strong>هوش مصنوعی:</strong></div><div class="quote-content">${escaped}</div></div>`;
    }
  );
  formattedText = formattedText.replace(
    /\[QUOTE_WARNING\]([\s\S]*?)\[\/QUOTE_WARNING\]/g,
    (_m, content) => {
      const trimmed = content.replace(/^[\s\n\r]+|[\s\n\r]+$/g, "").replace(/\s+/g, " ").trim();
      const escaped = escapeHtml(trimmed);
      return `<div class="conversation-quote conversation-quote-warning"><div class="quote-header"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg><strong>توجه:</strong></div><div class="quote-content">${escaped}</div></div>`;
    }
  );
  // 2.5) [متن دکمه](https://...) → دکمه با همان متن، تا فرستنده خودش اسم دکمه را بگذارد
  formattedText = formattedText.replace(
    /\[([^\]\n]{1,60})\]\((https?:\/\/[^\s)<>"]+)\)/g,
    (_m, label, url) => `<a href="${url}" class="ticket-link-button">${escapeHtml(label.trim())}</a>`
  );
  // 3) Existing <a href="...">...</a> → ticket-link-button style
  formattedText = formattedText.replace(
    /<a\b[^>]*href=(['"]?)([^"'\s>]+)\1[^>]*>(.*?)<\/a>/gi,
    (_m, _q, href, inner) => {
      const label = inner.trim() === href ? "کلیک کنید" : inner;
      return `<a href="${href}" target="_blank" rel="noopener noreferrer" class="ticket-link-button">${label}</a>`;
    }
  );
  // 4) Raw URLs → ticket-link-button
  formattedText = formattedText.replace(
    /(^|[^"'>])(https?:\/\/[^\s<>"]+)/gi,
    (match, prefix, url) =>
      `${prefix}<a href="${url}" target="_blank" rel="noopener noreferrer" class="ticket-link-button">کلیک کنید</a>`
  );
  // 5) \n → <br />
  formattedText = formattedText.replace(/\n/g, "<br />");
  const clean = DOMPurify.sanitize(formattedText, {
    ALLOWED_TAGS: ["p", "br", "strong", "b", "em", "i", "u", "s", "strike", "span", "div", "a", "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "code", "pre", "hr", "svg", "path", "circle", "line"],
    ALLOWED_ATTR: ["class", "href", "target", "rel", "data-mention-name", "data-mention-user-id", "width", "height", "viewBox", "fill", "stroke", "stroke-width", "d", "cx", "cy", "r", "x1", "y1", "x2", "y2"],
    ALLOW_UNKNOWN_PROTOCOLS: false,
  });
  // after sanitizing: our own emoji images are added to clean text only
  return emojifyHtml(clean);
}

/** Truncate quote content to first line (returns plain text, for places that need text only) */
export function truncateQuoteContent(htmlContent) {
  if (!htmlContent) return "";
  const div = document.createElement("div");
  div.innerHTML = htmlContent;
  const text = (div.textContent || "").replace(/\s+/g, " ").trim();
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const firstLine = lines[0] ?? "";
  const secondLine = lines[1] ?? "";
  const displayLine = firstLine || secondLine;
  const singleLine = displayLine.replace(/\s+/g, " ").trim();
  const hasMore = lines.length > (firstLine ? 1 : 2);
  return hasMore ? `${singleLine}...` : singleLine;
}

/**
 * دکمه‌های لینک (ticket-link-button) را از متن پیام بیرون می‌کشد تا مثل تلگرام زیر پیام نشان داده شوند.
 * ورودی همان خروجی پاک‌شده‌ی formatMessageBody است.
 */
export function extractLinkButtons(html) {
  if (!html || typeof document === "undefined" || !html.includes("ticket-link-button")) {
    return { html, buttons: [] };
  }
  const box = document.createElement("div");
  box.innerHTML = html;
  const buttons = [];
  box.querySelectorAll("a.ticket-link-button").forEach((a) => {
    const href = a.getAttribute("href");
    if (href) buttons.push({ href, label: (a.textContent || "").trim() || "کلیک کنید" });
    a.remove();
  });
  let rest = box.innerHTML.replace(/^(\s|<br\s*\/?>|&nbsp;)+|(\s|<br\s*\/?>|&nbsp;)+$/gi, "");
  return { html: rest, buttons };
}
