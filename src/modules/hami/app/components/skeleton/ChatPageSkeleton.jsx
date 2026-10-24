import cn from "@/common/utils/classNames";
import "./ChatPageSkeleton.css";

/** @typedef {{ side: "other" | "owner"; w: string; lines: number; avatar?: boolean; sender?: boolean; grouped?: boolean }} SkeletonMessage */

const SKEL = "skeleton-shimmer bg-slate-200";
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
  // private chat: no avatars next to bubbles (same as the real thread)
  const showAvatar = false;
  const showSpacer = false;

  return (
    <div className={cn("flex w-full items-end gap-2", msg.grouped ? "mt-0.5" : "mt-2", isOther ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "flex w-fit min-w-0 max-w-[80%] flex-col gap-1.5 rounded-[18px] px-2.5 pb-1.5 pt-2 shadow-[0_1px_1.5px_rgba(0,0,0,0.1)]",
          isOther ? "rounded-ee-[4px] bg-white" : "rounded-es-[4px] bg-[#effdde]"
        )}
        style={{ maxWidth: msg.w }}
      >
        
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
    <header className="flex min-w-0 shrink-0 items-center gap-2 px-2 pb-1 pt-[calc(8px+env(safe-area-inset-top,0px))]">
      <div className="size-12 shrink-0 rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.16)]" aria-hidden />
      <div className="flex h-12 w-[190px] items-center gap-2.5 rounded-full bg-white pe-5 ps-1 shadow-[0_1px_4px_rgba(0,0,0,0.16)]">
        <div className={cn(SKEL, "h-10 w-10 shrink-0 rounded-full")} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className={cn(SKEL, "h-3.5 w-[100px] rounded-md")} />
          <div className={cn(SKEL, "h-2.5 w-14 rounded")} />
        </div>
      </div>
      <div className="flex-1" />
      <div className="size-12 shrink-0 rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.16)]" aria-hidden />
    </header>
  );
}


export function ChatComposeSkeleton() {
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-0 z-20 shrink-0 bg-transparent px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1",
        "[&>*]:pointer-events-auto [&>*]:relative"
      )}
    >
      <div className="flex flex-row items-end gap-2">
        <div className="flex h-12 flex-1 items-center gap-2 rounded-[24px] bg-white pe-3 ps-4 shadow-[0_1px_4px_rgba(0,0,0,0.16)]">
          <div className={cn(SKEL, "h-3 w-14 rounded")} />
          <div className="flex-1" />
          <div className={cn(SKEL, ROUND_BTN, "h-6 w-6 shrink-0")} />
        </div>
        <div className="size-12 shrink-0 rounded-full bg-primary/80 shadow-[0_1px_4px_rgba(0,0,0,0.16)]" aria-hidden />
      </div>
    </div>
  );
}

/** Message-area skeleton only — aligns to bottom like a real chat thread. */
export function ChatMessagesSkeleton() {
  return (
    <div className="flex min-h-full flex-col justify-end gap-1 px-2.5" aria-hidden>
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
