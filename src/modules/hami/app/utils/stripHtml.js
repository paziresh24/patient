/**
 * Strip HTML tags and return plain text suitable for notifications and previews.
 * @param {unknown} value
 * @returns {string}
 */
export function stripHtml(value) {
  if (value == null) return "";
  const html = String(value);
  if (!html) return "";

  if (typeof document !== "undefined") {
    const div = document.createElement("div");
    div.innerHTML = html;
    return (div.textContent || div.innerText || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/p>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}
