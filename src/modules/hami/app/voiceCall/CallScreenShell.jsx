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
    <div className={cn("relative mt-12 size-[132px] flex-none", hidden && "hidden")} aria-hidden>
      {pulse &&
        ["", "[animation-delay:0.7s]", "[animation-delay:1.4s]"].map((delay, i) => (
          <span
            key={i}
            className={cn(
              "absolute inset-0 rounded-full border-2 border-white/35 motion-safe:animate-[ping_2.2s_ease-out_infinite]",
              delay
            )}
          />
        ))}
      <div className="relative z-[1] grid size-full place-items-center overflow-hidden rounded-full bg-[linear-gradient(135deg,#5b82ff,#3861fb)] text-5xl font-bold shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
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
  children,
}) {
  useCallThemeColor(video ? "#000000" : "#3861fb");
  return (
    <div
      className={cn(
        "fixed inset-0 flex select-none flex-col items-center justify-start px-5 pb-[max(28px,env(safe-area-inset-bottom))] pt-[max(28px,env(safe-area-inset-top))] text-center font-[family-name:IRANSansXV,Tahoma,sans-serif] text-white [-webkit-tap-highlight-color:transparent]",
        video ? "bg-black" : "bg-[radial-gradient(120%_70%_at_50%_0%,#3861fb_0%,#1c2f78_48%,#0f1b3d_100%)]"
      )}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      {top}
      <div className={cn("flex flex-col items-center gap-1.5", video && "relative z-[2] [text-shadow:0_1px_3px_rgba(0,0,0,0.6)]")}>
        {kind ? <p className="m-0 text-sm text-white/75">{kind}</p> : null}
        <p className="mx-0 mb-0 mt-1 break-words text-[28px] font-bold leading-normal">{name}</p>
        <p className="m-0 min-h-6 text-base text-white/80" role="status" aria-live="polite">
          {status}
        </p>
        {headExtra}
      </div>
      <CallAvatar name={name} photo={photo} pulse={pulse} hidden={video} />
      {middle}
      <div className="flex-1" />
      {children}
      {footnote ? <p className="mx-0 mb-0 mt-2 text-center text-xs text-white/65">{footnote}</p> : null}
    </div>
  );
}
