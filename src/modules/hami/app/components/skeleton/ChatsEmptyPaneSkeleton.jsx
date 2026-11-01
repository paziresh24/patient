import cn from "@/common/utils/classNames";

const SKEL = "skeleton-shimmer bg-slate-200";

/** اسکلتون پنل خالی گفت‌وگو — دسکتاپ split */
export default function ChatsEmptyPaneSkeleton({ animate = false }) {
  return (
    <div
      className={cn(
        "chats-empty-pane-skeleton box-border flex h-full min-h-0 items-center justify-center px-6 py-8",
        animate && "motion-fade-in"
      )}
      dir="rtl"
      aria-hidden="true"
    >
      <div className="flex w-full max-w-[280px] flex-col items-center">
        <div className={cn(SKEL, "mb-5 h-24 w-24 rounded-2xl")} />
        <div className={cn(SKEL, "mb-2 h-3.5 w-[196px] rounded-md")} />
        <div className={cn(SKEL, "h-3 w-60 rounded-md opacity-[0.72]")} />
      </div>
    </div>
  );
}
