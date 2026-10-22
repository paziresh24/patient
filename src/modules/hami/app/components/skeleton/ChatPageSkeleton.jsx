import cn from "@/common/utils/classNames";
import "./ChatPageSkeleton.css";

/** @typedef {{ side: "other" | "owner"; w: string; lines: number; avatar?: boolean; sender?: boolean; grouped?: boolean }} SkeletonMessage */

const SKEL = "skeleton-shimmer bg-slate-200";
const GLASS = "border-slate-200 bg-white";
const ROUND_BTN = "rounded-full";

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
    <div className={cn("my-1 flex w-full items-end gap-2", isOther ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "flex w-fit min-w-[min(350px,calc(100vw-80px))] max-w-[70%] flex-col gap-1.5 rounded-2xl px-4 py-3 [@media(max-width:500px)]:min-w-0",
          isOther
            ? "rounded-bl-[6px] bg-white"
            : "rounded-br-[6px] bg-primary/10",
          msg.grouped && "rounded-xl"
        )}
        style={{ maxWidth: msg.w }}
      >
        {isOther && msg.sender && <div className={cn(SKEL, "mb-0.5 h-[11px] w-[72px] rounded")} />}
        <div className="flex flex-col gap-[7px]">
          {Array.from({ length: msg.lines }, (_, li) => (
            <div
              key={li}
              className={cn(SKEL, "h-[11px] rounded")}
              style={{ width: li === msg.lines - 1 ? "68%" : "100%" }}
            />
          ))}
        </div>
        <div className="mt-0.5 flex items-center justify-end gap-1.5">
          {isOther && (
            <>
              <div className={cn(SKEL, "h-3.5 w-3.5 rounded-full")} />
              <div className={cn(SKEL, "h-3.5 w-1 rounded-sm")} />
            </>
          )}
          <div className={cn(SKEL, "h-[9px] w-9 rounded")} />
          <div className={cn(SKEL, "h-[9px] rounded-[3px]", isOther ? "w-3" : "w-[18px]")} />
        </div>
      </div>
      {showAvatar && <div className={cn(SKEL, "h-9 w-9 shrink-0 rounded-full")} />}
      {showSpacer && <div className="h-9 w-9 shrink-0" aria-hidden />}
    </div>
  );
}

export function ChatHeaderSkeleton() {
  return (
    <header className="flex min-w-0 shrink-0 items-center justify-between gap-2.5 h-14 bg-white px-5 pt-[env(safe-area-inset-top,0px)]">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 [@media(min-width:501px)]:max-w-[45%] [@media(min-width:501px)]:flex-[0_1_auto]">
        <div className={cn(SKEL, "h-10 w-10 shrink-0 rounded-full")} />
        <div className={cn("flex min-w-0 flex-1 flex-col gap-1.5 rounded-xl px-3.5 py-[7px]")}>
          <div className={cn(SKEL, "h-3.5 w-[88px] rounded-md")} />
          <div className={cn(SKEL, "h-2.5 w-14 rounded")} />
        </div>
      </div>
      <div className="hidden min-w-0 basis-0 flex-1 items-center justify-center px-3 [@media(min-width:501px)]:flex" aria-hidden>
        <div className={cn(SKEL, "h-[13px] w-[min(220px,100%)] rounded-md")} />
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <div className={cn(SKEL, ROUND_BTN, "h-[38px] w-[38px]")} />
        <div className={cn(SKEL, ROUND_BTN, "h-[38px] w-[38px]")} />
      </div>
    </header>
  );
}

const REPLY_BTN = cn(SKEL, ROUND_BTN, "h-9 w-9 shrink-0 [@media(max-width:500px)]:h-8 [@media(max-width:500px)]:w-8");

export function ChatComposeSkeleton() {
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-0 z-20 shrink-0 bg-transparent px-2.5 pb-[calc(10px+env(safe-area-inset-bottom))]",
        "[&>*]:pointer-events-auto [&>*]:relative"
      )}
    >
      <div className={cn("rounded-3xl border", GLASS)}>
        <div className="flex flex-row items-center gap-1.5 px-3 py-2 [@media(max-width:500px)]:gap-[5px] [@media(max-width:500px)]:px-2 [@media(max-width:500px)]:py-1.5">
          <div className={REPLY_BTN} />
          <div className={REPLY_BTN} />
          <div className={cn(SKEL, "h-[38px] min-w-0 flex-1 rounded-[19px] [@media(max-width:500px)]:h-9")} />
          <div className={REPLY_BTN} />
        </div>
      </div>
    </div>
  );
}

/** Message-area skeleton only — aligns to bottom like a real chat thread. */
export function ChatMessagesSkeleton() {
  return (
    <div className="flex min-h-full flex-col justify-end gap-1" aria-hidden>
      <div className="flex shrink-0 flex-col gap-1">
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
        <div
          className={cn(
            SKEL,
            ROUND_BTN,
            "absolute bottom-[calc(var(--compose-height,120px)+8px)] right-5 z-[2] h-11 w-11 opacity-[0.72] [@media(max-width:500px)]:bottom-[calc(68px+env(safe-area-inset-bottom))] [@media(max-width:500px)]:right-3 [@media(max-width:500px)]:h-10 [@media(max-width:500px)]:w-10"
          )}
          aria-hidden
        />
        <ChatComposeSkeleton />
      </div>
    </div>
  );
}
