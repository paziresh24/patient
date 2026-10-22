import "./Skeleton.css";
import "../StoriesStrip.css";

const DEFAULT_COUNT = 6;

export default function StoriesStripSkeleton({ count = DEFAULT_COUNT, animate = true }) {
  return (
    <div
      className={`stories-strip stories-strip--skeleton${animate ? " motion-fade-in" : ""}`}
      dir="rtl"
      role="status"
      aria-busy="true"
      aria-label="در حال بارگذاری استوری‌ها"
    >
      <div className="stories-strip-inner">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="stories-strip-skeleton-item">
            <div className="stories-strip-skeleton-ring" aria-hidden>
              <div className="skeleton-block stories-strip-skeleton-avatar" />
            </div>
            <div className="skeleton-block stories-strip-skeleton-label" />
          </div>
        ))}
      </div>
    </div>
  );
}
