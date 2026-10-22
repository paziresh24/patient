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
        "chats-list-skeleton flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col overflow-hidden bg-white pb-1",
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
            "chats-list-skeleton__item box-border flex min-h-14 w-full shrink-0 items-start gap-2.5 overflow-hidden border-b border-slate-100 bg-white px-4 py-[11px]"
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
