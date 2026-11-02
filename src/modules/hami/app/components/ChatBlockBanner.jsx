import { getBlockReasonLabel } from "../constants/blockReasons";
import BlockIcon from "../icons/BlockIcon";
import { confirmUnblockUser } from "../api/blockUser";
import { showSuccessToast } from "../utils/notifications";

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
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-600 text-white" aria-hidden="true">
      <BlockIcon className="h-6 w-6" />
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
      ? `تمام گفت‌وگوهای شما با ${name} به‌صورت دائمی مسدود است.`
      : expiresLabel
        ? `تمام گفت‌وگوهای شما با ${name} تا ${expiresLabel} مسدود است.`
        : `تمام گفت‌وگوهای شما با ${name} مسدود است.`;

    return {
      primary,
      secondary: `دلیل انتخاب‌شده به ${name} نمایش داده می‌شود: ${reasonLine}`,
      detail: isPermanent
        ? "تا لغو مسدودکردن، هیچ‌کدام از شما نمی‌توانید پیام جدید بفرستید."
        : "تا پایان مدت مسدود کردن، هیچ‌کدام از شما نمی‌توانید پیام جدید بفرستید.",
    };
  }

  return {
    primary: "این گفت‌وگو مسدود است و امکان ارسال پیام وجود ندارد.",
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
    <div className="mx-3 mb-2 flex max-h-[55dvh] items-center justify-between gap-3 overflow-y-auto overscroll-contain rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5" role="status" dir="rtl">
      <BlockBannerIcon />
      <div className="min-w-0 flex-1">
        <p className="m-0 text-sm font-semibold leading-[1.65] text-slate-900">{primary}</p>
        {secondary && <p className="m-0 mt-1.5 text-[0.8125rem] leading-[1.55] text-slate-900">{secondary}</p>}
        {detail && <p className="m-0 mt-1.5 text-[0.78rem] leading-[1.55] text-slate-600">{detail}</p>}
      </div>
      {blockStatus.blocked_by_me && (
        <button type="button" className="shrink-0 cursor-pointer rounded-xl border-0 bg-transparent px-3 py-2 text-[13px] font-medium text-red-600 active:bg-red-500/10" onClick={handleUnblock}>
          لغو مسدود کردن
        </button>
      )}
    </div>
  );
}
