import { getBlockReasonLabel } from "../constants/blockReasons";
import { confirmUnblockUser } from "../api/blockUser";
import { showSuccessToast } from "../utils/notifications";
import "./ChatBlockBanner.css";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function toPersianDigits(value) {
  return String(value ?? "").replace(/\d/g, (d) => PERSIAN_DIGITS[parseInt(d, 10)]);
}

function formatExpiresAt(iso) {
  if (!iso) return "";
  try {
    const formatted = new Intl.DateTimeFormat("fa-IR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
    return toPersianDigits(formatted);
  } catch {
    return "";
  }
}

function formatReasonLine(blockStatus) {
  const label = getBlockReasonLabel(blockStatus.reason_code);
  if (blockStatus.reason_code === "other" && blockStatus.reason_text?.trim()) {
    return `${label}: ${blockStatus.reason_text.trim()}`;
  }
  return label;
}

function BlockBannerIcon() {
  return (
    <div className="chat-block-banner__icon" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
      </svg>
    </div>
  );
}

function buildBannerMessage(blockStatus, otherPersonName) {
  const name = otherPersonName?.trim() || "کاربر مقابل";
  const reasonLine = formatReasonLine(blockStatus);

  if (blockStatus.blocked_by_other) {
    const quotedReason =
      blockStatus.reason_code === "other" && blockStatus.reason_text?.trim()
        ? `«${blockStatus.reason_text.trim()}»`
        : `«${getBlockReasonLabel(blockStatus.reason_code)}»`;
    return {
      primary: `شما توسط ${name} مسدود شده‌اید. دلیل مطرح شده توسط کاربر ${quotedReason}`,
      secondary: null,
      detail: null,
    };
  }

  if (blockStatus.blocked_by_me) {
    const isPermanent = !!blockStatus.is_permanent;
    const expiresLabel = formatExpiresAt(blockStatus.expires_at);
    const primary = isPermanent
      ? `تمام گفتگوهای شما با ${name} به‌صورت دائمی مسدود است.`
      : expiresLabel
        ? `تمام گفتگوهای شما با ${name} تا ${expiresLabel} مسدود است.`
        : `تمام گفتگوهای شما با ${name} مسدود است.`;

    return {
      primary,
      secondary: `دلیل انتخاب‌شده به ${name} نمایش داده می‌شود: ${reasonLine}`,
      detail: isPermanent
        ? "تا لغو مسدودکردن، هیچ‌کدام از شما نمی‌توانید پیام جدید بفرستید."
        : "تا پایان مدت مسدود کردن، هیچ‌کدام از شما نمی‌توانید پیام جدید بفرستید.",
    };
  }

  return {
    primary: "این گفتگو مسدود است و امکان ارسال پیام وجود ندارد.",
    secondary: null,
    detail: null,
  };
}

export default function ChatBlockBanner({
  blockStatus,
  ticketId,
  blockedRemoteId,
  otherPersonName = "",
  onUnblocked,
}) {
  if (!blockStatus?.is_blocked) return null;

  const { primary, secondary, detail } = buildBannerMessage(blockStatus, otherPersonName);

  const handleUnblock = () => {
    confirmUnblockUser({
      ticketId,
      blockedRemoteId,
      onSuccess: () => {
        showSuccessToast("مسدود کردن لغو شد.");
        onUnblocked?.();
      },
    });
  };

  return (
    <div className="chat-block-banner" role="status" dir="rtl">
      <BlockBannerIcon />
      <div className="chat-block-banner__content">
        <p className="chat-block-banner__text chat-block-banner__text--primary">{primary}</p>
        {secondary && <p className="chat-block-banner__text chat-block-banner__text--secondary">{secondary}</p>}
        {detail && <p className="chat-block-banner__text chat-block-banner__text--detail">{detail}</p>}
      </div>
      {blockStatus.blocked_by_me && (
        <button type="button" className="chat-block-banner__unblock" onClick={handleUnblock}>
          لغو مسدود کردن
        </button>
      )}
    </div>
  );
}
