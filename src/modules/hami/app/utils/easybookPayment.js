import { ENV } from "../env";
const QUICK_CHAT_TOKEN_REGEX = /@([a-z0-9-]+)\s*(\{[\s\S]*?\})\s*\[([^\]]+)\]/gi;

export const EASYBOOK_ACTION_SLUG = "quickchat-easybook";
export const PAYMENT_LINK_ACTION_SLUG = "payment-link";
export const ONLINE_VISIT_PAID_DEPARTMENT_ID = 6;
export const ONLINE_VISIT_PAID_CATEGORY_ID = 45;
export const ONLINE_VISIT_PAID_SERVICE_ID = 31;
const EASYBOOK_TRIGGER_SLUGS_ENV_KEY = "VITE_EASYBOOK_PAYMENT_TRIGGER_SLUGS";
const DEFAULT_EASYBOOK_TRIGGER_SLUGS = [
  EASYBOOK_ACTION_SLUG,
  PAYMENT_LINK_ACTION_SLUG,
];

function normalizeSlug(value) {
  return String(value || "").trim().toLowerCase();
}

function parseEasybookTriggerSlugsFromEnv() {
  const raw = ENV[EASYBOOK_TRIGGER_SLUGS_ENV_KEY];
  if (!raw || typeof raw !== "string") return [];
  return raw
    .split(",")
    .map((item) => normalizeSlug(item))
    .filter(Boolean);
}

export const EASYBOOK_PAYMENT_TRIGGER_SLUGS = Array.from(
  new Set([
    ...DEFAULT_EASYBOOK_TRIGGER_SLUGS.map((item) => normalizeSlug(item)),
    ...parseEasybookTriggerSlugsFromEnv(),
  ])
);

export function isEasybookPaymentTriggerSlug(slug) {
  const normalized = normalizeSlug(slug);
  if (!normalized) return false;
  return EASYBOOK_PAYMENT_TRIGGER_SLUGS.includes(normalized);
}

function escapeHtmlForQuoteLabel(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * در پیش‌نمایش پاسخ: توکن quickchat (@slug {…} [برچسب]) را با متن دکمه جایگزین می‌کند تا JSON خام دیده نشود.
 * @param {{ htmlLabels?: boolean }} options اگر htmlLabels=true باشد، برچسب داخل span با کلاس quote-quickchat-action-label (برای استایل آبی) قرار می‌گیرد.
 */
export function stripQuickChatTokensForDisplay(text, options = {}) {
  const htmlLabels = options.htmlLabels === true;
  if (text == null) return "";
  const s = typeof text === "string" ? text : String(text);
  QUICK_CHAT_TOKEN_REGEX.lastIndex = 0;
  let out = s.replace(QUICK_CHAT_TOKEN_REGEX, (_m, _slug, _payload, label) => {
    const t = String(label ?? "").trim() || "عملیات";
    if (htmlLabels) {
      return `<span class="quote-quickchat-action-label">${escapeHtmlForQuoteLabel(t)}</span>`;
    }
    return t;
  });
  out = out.replace(/[ \t\f\v]{2,}/g, " ");
  return out.trim();
}

export function parseQuickChatParts(rawBody) {
  const source = (rawBody ?? "").toString();
  if (!source) return [{ type: "text", text: "" }];

  const parts = [];
  let lastIndex = 0;
  QUICK_CHAT_TOKEN_REGEX.lastIndex = 0;
  let match = QUICK_CHAT_TOKEN_REGEX.exec(source);
  while (match) {
    const [fullMatch, actionSlug, payloadText, label] = match;
    const start = match.index;
    if (start > lastIndex) {
      parts.push({ type: "text", text: source.slice(lastIndex, start) });
    }
    let payload = null;
    try {
      payload = JSON.parse(payloadText);
    } catch {
      payload = null;
    }
    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      parts.push({
        type: "quickchat-action",
        actionSlug: String(actionSlug || "").trim(),
        label: String(label || "").trim(),
        payload,
      });
    } else {
      parts.push({ type: "text", text: fullMatch });
    }
    lastIndex = start + fullMatch.length;
    match = QUICK_CHAT_TOKEN_REGEX.exec(source);
  }
  if (lastIndex < source.length) {
    parts.push({ type: "text", text: source.slice(lastIndex) });
  }
  return parts.length ? parts : [{ type: "text", text: source }];
}

export function getTicketDepartmentId(ticket) {
  const rawDepartmentId =
    ticket?.to_department?.id ??
    ticket?.department?.id ??
    ticket?.department_id ??
    ticket?.to_department_id;
  if (rawDepartmentId == null) return null;
  const numericId = Number(rawDepartmentId);
  return Number.isNaN(numericId) ? null : numericId;
}

export function getTicketCategoryId(ticket) {
  const rawCategoryId =
    ticket?.ticket_category?.id ??
    ticket?.category?.id ??
    ticket?.category_id ??
    ticket?.ticket_category_id;
  if (rawCategoryId == null || rawCategoryId === "") return null;
  const numericId = Number(rawCategoryId);
  return Number.isNaN(numericId) ? null : numericId;
}

export function getTicketServiceId(ticket) {
  const rawServiceId =
    ticket?.service?.id ??
    ticket?.service_id ??
    ticket?.to_service?.id;
  if (rawServiceId == null || rawServiceId === "") return null;
  const numericId = Number(rawServiceId);
  return Number.isNaN(numericId) ? null : numericId;
}

/** ویزیت آنلاین پذیرش ۲۴ — نشان «پرداخت شده» */
export function isOnlineVisitPaidTicket(ticket) {
  if (!ticket) return false;
  return (
    getTicketDepartmentId(ticket) === ONLINE_VISIT_PAID_DEPARTMENT_ID &&
    getTicketCategoryId(ticket) === ONLINE_VISIT_PAID_CATEGORY_ID &&
    getTicketServiceId(ticket) === ONLINE_VISIT_PAID_SERVICE_ID
  );
}

export function findLatestEasybookActionPart(messages, quickChatActionsEnabled) {
  if (!quickChatActionsEnabled || !messages?.length) return null;
  const sorted = [...messages].sort((a, b) => {
    if (!a.created_at || !b.created_at) return 0;
    const at = new Date(a.created_at).getTime();
    const bt = new Date(b.created_at).getTime();
    if (Number.isNaN(at) || Number.isNaN(bt)) return 0;
    return at - bt;
  });
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const msg = sorted[i];
    const bodyText = (msg?.body ?? msg?.content ?? "").toString();
    if (!bodyText) continue;
    const parts = parseQuickChatParts(bodyText);
    const easybookPart = parts.find(
      (part) =>
        part?.type === "quickchat-action" &&
        isEasybookPaymentTriggerSlug(part.actionSlug)
    );
    if (easybookPart) return easybookPart;
  }
  return null;
}

export function getEasybookPaymentStatus(messages, ticket, quickChatActionsEnabled) {
  if (isOnlineVisitPaidTicket(ticket)) return "paid";
  const easybookActionPart = findLatestEasybookActionPart(messages, quickChatActionsEnabled);
  if (!easybookActionPart) return null;
  const departmentId = getTicketDepartmentId(ticket);
  if (departmentId === ONLINE_VISIT_PAID_DEPARTMENT_ID) return "paid";
  if (departmentId === 9) return "unpaid";
  return null;
}
