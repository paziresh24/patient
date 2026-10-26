/**
 * ری‌اکشنِ اطلاعیه‌ها: هر بیننده (نه فقط owner/assignee مثل فیدبکِ پیام‌های تیکت) می‌تواند
 * یک ایموجی بزند. دوباره زدن همان ایموجی حذفش می‌کند، زدن ایموجی دیگر جایگزینش می‌کند.
 * انتخابگرِ ایموجی همان نوارِ ری‌اکشنِ منوی پیام‌های چت است. اینجا فقط شمارش‌ها (مثل کانال
 * تلگرام، زیر متن و داخل همان حباب، با همان ایموجیِ اپلِ ری‌اکشنِ پیام‌ها) است.
 */
import classNames from "@/common/utils/classNames";
import { EMPTY_REACTIONS } from "../api/announcements";
import AppleEmoji from "./AppleEmoji";
import { FEEDBACK_EMOJIS } from "./MessageFeedback";

export default function AnnouncementReactions({ reactions, onReact, disabled = false }) {
  const summary = reactions || EMPTY_REACTIONS;
  const chips = FEEDBACK_EMOJIS.map((e) => ({ ...e, count: Number(summary.counts?.[e.key]) || 0 }))
    .filter((e) => e.count > 0)
    .sort((a, b) => b.count - a.count);
  if (chips.length === 0) return null;

  return (
    <div className="mb-0.5 mt-1 flex flex-wrap gap-1" role="group" aria-label="ری‌اکشن‌ها">
      {chips.map(({ key, emoji, label, count }) => {
        const mine = summary.viewer_reaction === key;
        return (
          <button
            key={key}
            type="button"
            className={classNames(
              "inline-flex h-[26px] cursor-pointer items-center gap-1 rounded-full border border-transparent px-[9px] text-[12px] font-semibold transition-colors [font-family:inherit] disabled:cursor-not-allowed",
              mine ? "bg-primary text-white" : "bg-primary/[0.08] text-primary hover:bg-primary/[0.14]"
            )}
            onClick={(e) => {
              e.stopPropagation();
              onReact?.(key);
            }}
            disabled={disabled}
            title={label}
            aria-label={`${label}: ${count.toLocaleString("fa-IR")}`}
            aria-pressed={mine}
          >
            <span className="flex text-[14px] leading-none" aria-hidden>
              <AppleEmoji emoji={emoji} size={16} />
            </span>
            <span>{count.toLocaleString("fa-IR")}</span>
          </button>
        );
      })}
    </div>
  );
}
