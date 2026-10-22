import cn from "@/common/utils/classNames";

const DEFAULT_COUNT = 8;
const SKEL = "skeleton-shimmer bg-slate-200";

// عرض عنوان/پیش‌نمایش به‌ترتیب ردیف (همان nth-child قبلی)
const TITLE_W = ["w-[58%]", "w-[48%]", "w-[72%]", "w-[58%]", "w-[44%]"];
const PREVIEW_W = ["w-[82%]", "w-[65%]", "w-[82%]", "w-[55%]"];

export default function ChatsListSkeleton({ count = DEFAULT_COUNT, animate = true }) {
  return (
    <div
      className={cn(
        "chats-list-skeleton flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-1.5 overflow-hidden bg-transparent pb-1",
        animate && "motion-fade-in"
      )}
      dir="rtl"
      role="status"
      aria-busy="true"
      aria-label="در حال بارگذاری گفتگوها"
    >
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className={cn(
            "chats-list-skeleton__item mx-2.5 box-border flex min-h-14 max-w-[calc(100%-20px)] shrink-0 items-start gap-2.5 overflow-hidden rounded-[18px] border border-black/[0.06] bg-white p-[11px]",
            "shadow-[0_1px_2px_rgba(15,23,42,0.04),0_1px_0_rgba(255,255,255,0.8)]",
            "first:border-slate-900/[0.06] first:shadow-[0_1px_2px_rgba(15,23,42,0.03),0_5px_14px_rgba(15,23,42,0.05)]"
          )}
        >
          <div className={cn(SKEL, "h-[46px] w-[46px] shrink-0 rounded-full")} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex w-full min-w-0 items-center justify-between gap-2 overflow-hidden">
              <div
                className={cn(
                  SKEL,
                  "h-[11px] min-w-0 max-w-[calc(100%-44px)] flex-[1_1_auto] rounded-md",
                  TITLE_W[i] || TITLE_W[0]
                )}
              />
              <div className={cn(SKEL, "h-2.5 w-9 flex-none rounded-md")} />
            </div>
            <div className={cn(SKEL, "h-2.5 max-w-full flex-none self-end rounded-md", PREVIEW_W[i] || PREVIEW_W[0])} />
          </div>
        </div>
      ))}
    </div>
  );
}
