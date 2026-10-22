import cn from "@/common/utils/classNames";

const DEFAULT_COUNT = 6;
const SKEL = "skeleton-shimmer bg-slate-200";
// عرض برچسب: آیتم‌های ۲ و ۴ باریک/پهن‌ترند
const LABEL_W = ["w-[52px]", "w-11", "w-[52px]", "w-[58px]"];

export default function StoriesStripSkeleton({ count = DEFAULT_COUNT, animate = true }) {
  return (
    <div
      className={cn(
        "stories-strip stories-strip--skeleton pointer-events-none m-0 w-full shrink-0 bg-transparent pb-1.5",
        animate && "motion-fade-in"
      )}
      dir="rtl"
      role="status"
      aria-busy="true"
      aria-label="در حال بارگذاری استوری‌ها"
    >
      <div className="stories-strip-inner flex gap-2.5 overflow-x-hidden border-b border-black/[0.06] bg-white px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="box-border flex w-16 min-w-16 shrink-0 flex-col items-center gap-1 p-[5px]">
            <div
              className="inline-grid shrink-0 place-items-center rounded-full border border-white/60 p-[3px] leading-[0] shadow-[0_1px_4px_rgba(15,23,42,0.04),inset_0_1px_0_rgba(255,255,255,0.72)] [background:linear-gradient(145deg,rgba(255,255,255,0.86),rgba(248,250,253,0.72))]"
              aria-hidden
            >
              <div className={cn(SKEL, "block h-12 w-12 shrink-0 rounded-full")} />
            </div>
            <div className={cn(SKEL, "h-2.5 rounded-md", LABEL_W[i] || LABEL_W[0])} />
          </div>
        ))}
      </div>
    </div>
  );
}
