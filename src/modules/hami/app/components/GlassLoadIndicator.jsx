import Loading from "@/common/components/atom/loading";
import cn from "@/common/utils/classNames";

const SIZE = { sm: 34, md: 40 };

/** The site's loader, centered in its box. */
export default function GlassLoadIndicator({
  className = "",
  size = "sm",
  block = false,
  label = "در حال بارگذاری",
}) {
  const px = SIZE[size] || SIZE.sm;
  return (
    <div
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-transparent",
        block && "w-full self-stretch justify-center",
        className
      )}
    >
      <Loading title={label} width={px} height={px} className="text-primary" />
    </div>
  );
}
