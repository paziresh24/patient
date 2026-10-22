import classNames from "@/common/utils/classNames";
import QuickChatIcon from "./QuickChatIcon";

const DARK = "[[data-theme=dark]_&]:";

const BASE =
  "inline-flex shrink-0 cursor-pointer items-center rounded-full border transition-[transform,box-shadow,border-color,background] duration-[120ms] ease-in-out active:scale-[0.98]";

// pill = داخل هدر، float/compose = pill شیشه‌ای
const SIZE = {
  pill: "gap-1 px-[7px] py-0.5 min-[501px]:gap-[5px] min-[501px]:px-2.5 min-[501px]:py-[3px] min-[769px]:gap-1 min-[769px]:py-0.5",
  glass: "gap-[5px] px-[11px] py-[5px]",
};

const TEXT_SIZE = {
  pill: "text-[10px] min-[501px]:text-[11px] min-[769px]:text-[10px]",
  glass: "text-[10px]",
};

const TONE = {
  quick: {
    pill:
      "border-[rgba(56,97,251,0.24)] [background:linear-gradient(135deg,#eff6ff_0%,rgba(219,234,254,0.98)_100%)] text-primary shadow-[0_0_0_1px_rgba(255,255,255,0.95),0_1px_5px_rgba(56,97,251,0.14)] hover:border-[rgba(56,97,251,0.38)] hover:shadow-[0_0_0_1px_rgba(255,255,255,0.95),0_2px_8px_rgba(56,97,251,0.18)] " +
      `${DARK}border-[rgba(56,97,251,0.28)] ${DARK}[background:linear-gradient(135deg,rgba(15,30,70,0.98)_0%,rgba(20,40,90,0.96)_100%)] ${DARK}text-[#93c5fd] ${DARK}shadow-[0_0_0_1px_rgba(15,23,42,0.92),0_1px_5px_rgba(0,0,0,0.22)]`,
    glass:
      "border-[rgba(56,97,251,0.28)] [background:linear-gradient(145deg,rgba(239,246,255,0.88),rgba(219,234,254,0.72))] text-primary shadow-[0_2px_10px_rgba(56,97,251,0.12),inset_0_1px_0_rgba(255,255,255,0.72)] hover:border-[rgba(56,97,251,0.4)] hover:shadow-[0_3px_12px_rgba(56,97,251,0.16),inset_0_1px_0_rgba(255,255,255,0.78)] " +
      `${DARK}border-white/[0.12] ${DARK}[background:linear-gradient(145deg,rgba(15,30,70,0.82),rgba(20,40,90,0.68))] ${DARK}text-[#93c5fd] ${DARK}shadow-[0_2px_10px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.08)]`,
  },
  marham: {
    pill:
      "border-[rgba(22,163,74,0.24)] [background:linear-gradient(135deg,#f0fdf4_0%,rgba(220,252,231,0.98)_100%)] text-[#15803d] shadow-[0_0_0_1px_rgba(255,255,255,0.95),0_1px_5px_rgba(22,163,74,0.14)] hover:border-[rgba(22,163,74,0.38)] hover:shadow-[0_0_0_1px_rgba(255,255,255,0.95),0_2px_8px_rgba(22,163,74,0.18)] " +
      `${DARK}border-[rgba(34,197,94,0.28)] ${DARK}[background:linear-gradient(135deg,rgba(7,41,24,0.98)_0%,rgba(11,56,35,0.96)_100%)] ${DARK}text-[#bbf7d0] ${DARK}shadow-[0_0_0_1px_rgba(15,23,42,0.92),0_1px_5px_rgba(0,0,0,0.22)]`,
    glass:
      "border-[rgba(22,163,74,0.28)] [background:linear-gradient(145deg,rgba(240,253,244,0.88),rgba(220,252,231,0.72))] text-[#15803d] shadow-[0_2px_10px_rgba(22,163,74,0.12),inset_0_1px_0_rgba(255,255,255,0.72)] hover:border-[rgba(22,163,74,0.4)] hover:shadow-[0_3px_12px_rgba(22,163,74,0.16),inset_0_1px_0_rgba(255,255,255,0.78)] " +
      `${DARK}border-white/[0.12] ${DARK}[background:linear-gradient(145deg,rgba(7,41,24,0.82),rgba(11,56,35,0.68))] ${DARK}text-[#bbf7d0] ${DARK}shadow-[0_2px_10px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.08)]`,
  },
};

function badgeClass(tone, variant) {
  const glass = variant === "float" || variant === "compose";
  const key = glass ? "glass" : "pill";
  return classNames(BASE, SIZE[key], TONE[tone][key]);
}

function textClass(variant) {
  const key = variant === "float" || variant === "compose" ? "glass" : "pill";
  return classNames("whitespace-nowrap font-bold leading-[1.2] tracking-[-0.01em]", TEXT_SIZE[key]);
}

/** نوار badgeهای موبایل — داخل top-overlay، زیر هدر */
export function ChatPageIndicatorsFloat({ children }) {
  if (!children) return null;
  return (
    <div className="pointer-events-none relative z-[1] hidden w-full flex-wrap items-center justify-start gap-1.5 px-2.5 pb-2 max-[768px]:flex [&_.easybook-paid-badge]:pointer-events-auto [&_[data-indicator]]:pointer-events-auto">
      {children}
    </div>
  );
}

// کلاس‌های chat-page-indicator--* فقط برای قاعده‌های سراسری beta-flat و لیست گفتگو نگه داشته شده‌اند
export function QuickChatIndicatorBadge({ onClick, variant = "pill" }) {
  return (
    <button
      type="button"
      className={classNames("chat-page-indicator--quick-chat", badgeClass("quick", variant))}
      data-indicator="quick-chat"
      onClick={onClick}
      aria-label="گفت‌وگوی سریع — نمایش اطلاعات"
      title="گفت‌وگوی سریع"
    >
      <QuickChatIcon className="shrink-0 leading-[0]" size={12} />
      <span data-indicator-text className={textClass(variant)}>
        گفتگوی سریع
      </span>
    </button>
  );
}

export function MarhamIndicatorBadge({ onClick, variant = "pill" }) {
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
      <span data-indicator-text className={textClass(variant)}>
        مَرهَم
      </span>
    </button>
  );
}
