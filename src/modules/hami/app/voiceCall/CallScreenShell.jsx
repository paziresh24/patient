/**
 * Shared look of every full-screen call stage: ringing in the app, the room behind «answer» and the in-call screen.
 * Same gradient, name, status line, avatar and round buttons everywhere, so the call feels like one screen
 * (NativeRingingScreen keeps its own markup because it must stay standalone, but uses the same numbers).
 */
import { useEffect, useState } from "react";
import { safeAvatarUrl } from "./callAvatar";
import cn from "@/common/utils/classNames";

/** Buttons shared by the call sheets (light card) and the call screens (dark gradient). */
export function vcBtn({ primary = false, onScreen = false, className } = {}) {
  return cn(
    "min-h-11 cursor-pointer rounded-xl border bg-transparent px-3 font-[inherit] text-inherit",
    onScreen ? "flex-none border-white/35 text-white" : "flex-1 border-slate-300",
    primary && !onScreen && "border-primary bg-primary text-white",
    primary && onScreen && "border-white bg-white font-bold text-[#1c2f78]",
    className
  );
}

export function CallAvatar({ name, photo, pulse, hidden }) {
  const [broken, setBroken] = useState(false);
  const src = !broken ? safeAvatarUrl(photo) : "";
  const initial = String(name || "").replace(/^دکتر\s+/, "").charAt(0);
  return (
    <div className={cn("relative size-[136px] flex-none", hidden && "hidden")} aria-hidden>
      {pulse &&
        ["", "[animation-delay:0.7s]", "[animation-delay:1.4s]"].map((delay, i) => (
          <span
            key={i}
            className={cn(
              "absolute inset-0 rounded-full border-2 border-white/25 motion-safe:animate-[ping_2.2s_ease-out_infinite]",
              delay
            )}
          />
        ))}
      <div className="relative z-[1] grid size-full place-items-center overflow-hidden rounded-full bg-[linear-gradient(135deg,#5b82ff,#3861fb)] text-5xl font-bold shadow-[0_10px_40px_rgba(0,0,0,0.45)] ring-4 ring-white/10">
        {src ? <img className="size-full object-cover" src={src} alt="" onError={() => setBroken(true)} /> : initial}
      </div>
    </div>
  );
}

/** رنگ نوار وضعیت گوشی (theme-color) هم‌رنگ صفحهٔ تماس، و برگشت رنگ قبلی بعد از آن */
export function useCallThemeColor(color) {
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    let meta = document.querySelector('meta[name="theme-color"]');
    const created = !meta;
    if (created) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      document.head.appendChild(meta);
    }
    const before = meta.getAttribute("content");
    meta.setAttribute("content", color);
    return () => {
      if (created) meta.remove();
      else if (before != null) meta.setAttribute("content", before);
    };
  }, [color]);
}

/** Darkest and lightest stops of the call background; the status bar takes the top one. */
const CALL_TOP = "#24357f";

/**
 * Layout (like a messenger's call screen): a slim header (start action, name + status, end action), the photo in
 * the middle, and one row of round buttons at the bottom on a darker band. A video call draws its videos in `top`
 * behind everything; the header and the buttons then sit on soft shadows instead of the band.
 */
export default function CallScreenShell({
  kind,
  name,
  status,
  photo,
  pulse = false,
  top = null,
  headExtra = null,
  middle = null,
  footnote = null,
  video = false,
  label,
  startAction = null,
  endAction = null,
  showKind = true,
  children,
}) {
  useCallThemeColor(video ? "#000000" : CALL_TOP);
  return (
    <div
      className={cn(
        "fixed inset-0 flex select-none flex-col items-center justify-start overflow-hidden text-center font-[family-name:IRANSansXV,Tahoma,sans-serif] text-white [-webkit-tap-highlight-color:transparent]",
        video ? "bg-black" : "bg-[linear-gradient(180deg,#24357f_0%,#17255d_48%,#0b1431_100%)]"
      )}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      {top}
      {video && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-36 bg-gradient-to-b from-black/55 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-44 bg-gradient-to-t from-black/60 to-transparent" />
        </>
      )}
      <header className="relative z-[2] grid w-full grid-cols-[48px_1fr_48px] items-start gap-2 px-3 pt-[max(12px,env(safe-area-inset-top))]">
        <div className="flex justify-start">{startAction}</div>
        <div className={cn("flex min-w-0 flex-col items-center gap-0.5 pt-1", video && "[text-shadow:0_1px_3px_rgba(0,0,0,0.6)]")}>
          {kind && showKind ? <p className="m-0 text-xs text-white/60">{kind}</p> : null}
          <p className="m-0 max-w-full truncate text-[17px] font-bold leading-7">{name}</p>
          <div className="m-0 min-h-5 text-[13px] tabular-nums text-white/75" role="status" aria-live="polite">
            {status}
          </div>
          {headExtra}
        </div>
        <div className="flex justify-end">{endAction}</div>
      </header>
      <div className="relative z-[2] flex w-full flex-1 flex-col items-center justify-center gap-5 px-5">
        <CallAvatar name={name} photo={photo} pulse={pulse} hidden={video} />
        {middle}
      </div>
      <div
        className={cn(
          "relative z-[2] flex w-full flex-col items-center gap-2 px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-5",
          !video && "rounded-t-[28px] bg-black/20"
        )}
      >
        {children}
        {footnote ? <p className="m-0 text-center text-[11px] text-white/55">{footnote}</p> : null}
      </div>
    </div>
  );
}

/** A small round button for the header (minimize, back). */
export function CallHeaderButton({ label, onClick, children }) {
  return (
    <button
      type="button"
      className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full border-0 bg-white/15 text-white backdrop-blur-sm active:bg-white/25"
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}
