import "../../components/skeleton/Skeleton.css";
import "./ChatPageSkeleton.css";

/** @typedef {{ side: "other" | "owner"; w: string; lines: number; avatar?: boolean; sender?: boolean; grouped?: boolean }} SkeletonMessage */

/** @type {SkeletonMessage[]} */
const MESSAGES = [
  { side: "other", w: "44%", lines: 1, avatar: true, sender: true },
  { side: "other", w: "78%", lines: 3, avatar: true, sender: true },
  { side: "owner", w: "46%", lines: 2 },
  { side: "other", w: "64%", lines: 2, avatar: true, sender: true },
  { side: "other", w: "36%", lines: 1, grouped: true },
  { side: "other", w: "28%", lines: 1, grouped: true },
  { side: "owner", w: "50%", lines: 1 },
];

function SkeletonBubble({ msg }) {
  const isOther = msg.side === "other";
  const showAvatar = isOther && msg.avatar;
  const showSpacer = isOther && msg.grouped;

  return (
    <div
      className={[
        "chat-page-skeleton__message",
        isOther ? "chat-page-skeleton__message--other" : "chat-page-skeleton__message--owner",
        msg.grouped ? "chat-page-skeleton__message--grouped" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        className="chat-page-skeleton__bubble"
        style={{ maxWidth: msg.w }}
      >
        {isOther && msg.sender && (
          <div className="skeleton-block chat-page-skeleton__sender" />
        )}
        <div className="chat-page-skeleton__lines">
          {Array.from({ length: msg.lines }, (_, li) => (
            <div
              key={li}
              className="skeleton-block chat-page-skeleton__line"
              style={{ width: li === msg.lines - 1 ? "68%" : "100%" }}
            />
          ))}
        </div>
        <div className="chat-page-skeleton__footer">
          {isOther && (
            <>
              <div className="skeleton-block chat-page-skeleton__footer-icon" />
              <div className="skeleton-block chat-page-skeleton__footer-icon chat-page-skeleton__footer-icon--menu" />
            </>
          )}
          <div className="skeleton-block chat-page-skeleton__footer-time" />
          <div
            className={[
              "skeleton-block chat-page-skeleton__footer-ticks",
              !isOther ? "chat-page-skeleton__footer-ticks--double" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          />
        </div>
      </div>
      {showAvatar && <div className="skeleton-block chat-page-skeleton__avatar" />}
      {showSpacer && <div className="chat-page-skeleton__avatar-spacer" aria-hidden />}
    </div>
  );
}

export function ChatHeaderSkeleton() {
  return (
    <header className="chat-page-skeleton__header">
      <div className="chat-page-skeleton__header-user">
        <div className="skeleton-block chat-page-skeleton__header-avatar" />
        <div className="chat-page-skeleton__header-names">
          <div className="skeleton-block chat-page-skeleton__header-name" />
          <div className="skeleton-block chat-page-skeleton__header-sub" />
        </div>
      </div>
      <div className="chat-page-skeleton__header-title" aria-hidden>
        <div className="skeleton-block chat-page-skeleton__header-title-line" />
      </div>
      <div className="chat-page-skeleton__header-actions">
        <div className="skeleton-block chat-page-skeleton__icon-btn" />
        <div className="skeleton-block chat-page-skeleton__icon-btn" />
      </div>
    </header>
  );
}

export function ChatComposeSkeleton() {
  return (
    <div className="chat-page-skeleton__compose">
      <div className="chat-page-skeleton__reply-box">
        <div className="chat-page-skeleton__reply-row">
          <div className="skeleton-block chat-page-skeleton__reply-btn chat-page-skeleton__reply-btn--menu" />
          <div className="skeleton-block chat-page-skeleton__reply-btn" />
          <div className="skeleton-block chat-page-skeleton__reply-input" />
          <div className="skeleton-block chat-page-skeleton__reply-btn chat-page-skeleton__reply-btn--mic" />
        </div>
      </div>
    </div>
  );
}

/** Message-area skeleton only — aligns to bottom like a real chat thread. */
export function ChatMessagesSkeleton() {
  return (
    <div className="chat-page-skeleton__list-inner" aria-hidden>
      <div className="chat-page-skeleton__group">
        {MESSAGES.map((msg, i) => (
          <SkeletonBubble key={i} msg={msg} />
        ))}
      </div>
    </div>
  );
}

export default function ChatPageSkeleton() {
  return (
    <div
      className="chat-page chat-page-skeleton"
      dir="rtl"
      role="status"
      aria-busy="true"
      aria-label="در حال بارگذاری گفتگو"
      style={{
        "--top-overlay-height": "72px",
        "--compose-height": "72px",
      }}
    >
      <div className="chat-page-skeleton__top-overlay">
        <ChatHeaderSkeleton />
      </div>
      <div className="chat-page-skeleton__body">
        <div className="chat-page-skeleton__list">
          <ChatMessagesSkeleton />
        </div>
        <div className="skeleton-block chat-page-skeleton__scroll-fab" aria-hidden />
        <ChatComposeSkeleton />
      </div>
    </div>
  );
}
