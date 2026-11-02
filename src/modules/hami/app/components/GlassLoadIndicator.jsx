import Loading from "@/common/components/atom/loading";
import cn from "@/common/utils/classNames";

/** The site's loader, centered in its box. */
export default function GlassLoadIndicator({
  className = "",
  block = false,
  label = "در حال بارگذاری",
}) {
  return (
    <div
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-transparent",
        block && "w-full self-stretch justify-center",
        className
      )}
    >
      <Loading title={label} />
    </div>
  );
}
