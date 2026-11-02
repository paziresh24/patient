import classNames from "@/common/utils/classNames";
import QuickChatIcon from "./QuickChatIcon";

const BASE =
  "inline-flex shrink-0 cursor-pointer items-center rounded-full border transition-[transform,box-shadow,border-color,background] duration-[120ms] ease-in-out active:scale-[0.98]";

// pill = داخل هدر، float/compose = چیپ تخت
const SIZE = {
  pill: "gap-1 px-[7px] py-0.5 [@media(min-width:501px)]:gap-[5px] [@media(min-width:501px)]:px-2.5 [@media(min-width:501px)]:py-[3px] [@media(min-width:769px)]:gap-1 [@media(min-width:769px)]:py-0.5",
  glass: "h-8 gap-1.5 px-3",
};

const TEXT_SIZE = {
  pill: "text-[10px] [@media(min-width:501px)]:text-[11px] [@media(min-width:769px)]:text-[10px]",
  glass: "text-[13px]",
};

const TONE = {
  quick: {
    pill: "border-primary/25 bg-primary/10 text-primary",
    glass: "border-transparent bg-white text-primary shadow-[0_1px_3px_rgba(0,0,0,0.14)]",
  },
  marham: {
    pill: "border-green-600/25 bg-green-50 text-green-700",
    glass: "border-transparent bg-white text-green-700 shadow-[0_1px_3px_rgba(0,0,0,0.14)]",
  },
};

function badgeClass(tone, variant) {
  const glass = variant === "float" || variant === "compose";
  const key = glass ? "glass" : "pill";
  return classNames(BASE, SIZE[key], TONE[tone][key]);
}

function textClass(variant) {
  const key = variant === "float" || variant === "compose" ? "glass" : "pill";
  return classNames("whitespace-nowrap leading-[1.2]", key === "glass" ? "font-medium" : "font-bold tracking-[-0.01em]", TEXT_SIZE[key]);
}

/** نوار badgeهای موبایل — داخل top-overlay، زیر هدر */
export function ChatPageIndicatorsFloat({ children }) {
  if (!children) return null;
  return (
    <div className="pointer-events-none relative z-[1] hidden w-full flex-wrap items-center justify-start gap-1.5 px-2.5 pb-2 [@media(max-width:768px)]:flex [&_.easybook-paid-badge]:pointer-events-auto [&_[data-indicator]]:pointer-events-auto">
      {children}
    </div>
  );
}

// کلاس‌های chat-page-indicator--* فقط برای قاعده‌های سراسری beta-flat و لیست گفت‌وگو نگه داشته شده‌اند
export function QuickChatIndicatorBadge({ onClick, variant = "pill", iconOnly = false }) {
  return (
    <button
      type="button"
      className={classNames("chat-page-indicator--quick-chat", badgeClass("quick", variant))}
      data-indicator="quick-chat"
      onClick={onClick}
      aria-label="گفت‌وگوی سریع — نمایش اطلاعات"
      title="گفت‌وگوی سریع"
    >
      <QuickChatIcon className="shrink-0 leading-[0]" size={variant === "compose" ? 15 : 12} />
      {!iconOnly && (
        <span data-indicator-text className={textClass(variant)}>
          گفت‌وگوی سریع
        </span>
      )}
    </button>
  );
}

export function MarhamIndicatorBadge({ onClick, variant = "pill", iconOnly = false }) {
  return (
    <button
      type="button"
      className={classNames("chat-page-indicator--marham", badgeClass("marham", variant))}
      data-indicator="marham"
      onClick={onClick}
      aria-label="مَرهَم — نمایش اطلاعات"
      title="مَرهَم"
    >
      <span data-indicator-icon className="shrink-0 text-[11px] leading-none" aria-hidden>
        ❣
      </span>
      {!iconOnly && (
        <span data-indicator-text className={textClass(variant)}>
          مَرهَم
        </span>
      )}
    </button>
  );
}
