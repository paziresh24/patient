import "./Skeleton.css";
import "./ChatsEmptyPaneSkeleton.css";

/** اسکلتون پنل خالی گفتگو — دسکتاپ split */
export default function ChatsEmptyPaneSkeleton({ animate = false }) {
  return (
    <div
      className={`chats-empty-pane-skeleton${animate ? " motion-fade-in" : ""}`}
      dir="rtl"
      aria-hidden="true"
    >
      <div className="chats-empty-pane-skeleton__content">
        <div className="skeleton-block chats-empty-pane-skeleton__logo" />
        <div className="skeleton-block chats-empty-pane-skeleton__subtitle" />
        <div className="skeleton-block chats-empty-pane-skeleton__hint" />
      </div>
    </div>
  );
}
