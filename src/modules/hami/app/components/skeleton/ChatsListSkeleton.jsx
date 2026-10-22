import "./Skeleton.css";
import "./ChatsListSkeleton.css";

const DEFAULT_COUNT = 8;

export default function ChatsListSkeleton({ count = DEFAULT_COUNT, animate = true }) {
  return (
    <div
      className={`chats-list-skeleton${animate ? " motion-fade-in" : ""}`}
      dir="rtl"
      role="status"
      aria-busy="true"
      aria-label="در حال بارگذاری گفتگوها"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="chats-list-skeleton__item">
          <div className="skeleton-block chats-list-skeleton__avatar" />
          <div className="chats-list-skeleton__content">
            <div className="chats-list-skeleton__header">
              <div className="skeleton-block chats-list-skeleton__title" />
              <div className="skeleton-block chats-list-skeleton__time" />
            </div>
            <div className="skeleton-block chats-list-skeleton__preview" />
          </div>
        </div>
      ))}
    </div>
  );
}
