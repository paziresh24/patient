/**
 * Shared look of every full-screen call stage: ringing in the app, the room behind «answer» and the in-call screen.
 * Same gradient, name, status line, avatar and round buttons everywhere, so the call feels like one screen
 * (NativeRingingScreen keeps its own markup because it must stay standalone, but uses the same numbers).
 */
import { useEffect, useState } from "react";
import { safeAvatarUrl } from "./callAvatar";
import cn from "@/common/utils/classNames";

/**
 * Apple-style "liquid glass" surface for the round call controls: a translucent, blurred, saturated fill with a
 * hairline edge and a soft top highlight, so the buttons read as floating glass over the photo or the video.
 */
export const GLASS =
  "border border-[color:var(--cg-bd)] bg-[var(--cg-bg)] text-[color:var(--cg-fg)] backdrop-blur-2xl backdrop-saturate-[1.8] shadow-[var(--cg-sh)]";

/**
 * Colours of the call surface as CSS variables: light (white page, Paziresh24 blue as the accent) for voice calls,
 * dark over a video. GLASS, the labels and the menu read them, so one component serves both.
 */
const LIGHT_VARS =
  "[--cg-bg:rgba(15,23,42,0.06)] [--cg-bd:rgba(15,23,42,0.06)] [--cg-fg:#0f172a] [--cg-sub:#64748b] [--cg-ring:rgba(56,97,251,0.28)] [--cg-on-bg:#3861fb] [--cg-on-fg:#ffffff] [--cg-menu:rgba(255,255,255,0.86)] [--cg-sh:inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(15,23,42,0.06)]";
const DARK_VARS =
  "[--cg-bg:rgba(255,255,255,0.16)] [--cg-bd:rgba(255,255,255,0.18)] [--cg-fg:#ffffff] [--cg-sub:rgba(255,255,255,0.75)] [--cg-ring:rgba(255,255,255,0.2)] [--cg-on-bg:#ffffff] [--cg-on-fg:#0f172a] [--cg-menu:rgba(15,23,42,0.6)] [--cg-sh:inset_0_1px_0_rgba(255,255,255,0.32),0_8px_24px_rgba(0,0,0,0.22)]";

/** Buttons shared by the call sheets (light card) and the call screens (dark gradient). */
export function vcBtn({ primary = false, onScreen = false, className } = {}) {
  return cn(
    "min-h-11 cursor-pointer rounded-xl border bg-transparent px-3 font-[inherit] text-inherit",
    onScreen ? "flex-none border-[color:var(--cg-bd)] bg-[var(--cg-bg)] text-[color:var(--cg-fg)]" : "flex-1 border-slate-300",
    primary && !onScreen && "border-primary bg-primary text-white",
    primary && onScreen && "border-transparent bg-[var(--cg-on-bg)] font-bold text-[color:var(--cg-on-fg)]",
    className
  );
}

export function CallAvatar({ name, photo, pulse, hidden }) {
  const [broken, setBroken] = useState(false);
  const src = !broken ? safeAvatarUrl(photo) : "";
  const initial = String(name || "").replace(/^دکتر\s+/, "").charAt(0);
  return (
    <div className={cn("relative size-[152px] flex-none", hidden && "hidden")} aria-hidden>
      {pulse &&
        ["", "[animation-delay:0.7s]", "[animation-delay:1.4s]"].map((delay, i) => (
          <span
            key={i}
            className={cn(
              "absolute inset-0 rounded-full border-2 border-[color:var(--cg-ring)] motion-safe:animate-[ping_2.2s_ease-out_infinite]",
              delay
            )}
          />
        ))}
      <div className="relative z-[1] grid size-full place-items-center overflow-hidden rounded-full bg-[linear-gradient(135deg,#6f8cff,#3861fb_55%,#2443c4)] text-[56px] font-semibold text-white shadow-[0_18px_44px_rgba(56,97,251,0.35)] ring-[6px] ring-[#3861fb]/10">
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
const CALL_TOP = "#ffffff";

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
        "fixed inset-0 flex select-none flex-col items-center justify-start overflow-hidden text-center font-[family-name:IRANSansXV,Tahoma,sans-serif] [-webkit-tap-highlight-color:transparent]",
        video ? DARK_VARS : LIGHT_VARS,
        video ? "bg-[#0b1220] text-white" : "bg-[radial-gradient(120%_60%_at_50%_42%,#eef2ff_0%,#f8f9fc_55%,#ffffff_100%)] text-slate-900"
      )}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      {top}
      {video && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-32 bg-gradient-to-b from-black/35 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-56 bg-gradient-to-t from-black/45 to-transparent" />
        </>
      )}
      <header dir="ltr" className="relative z-[2] grid w-full grid-cols-[48px_1fr_48px] items-start gap-2 px-4 pt-[max(14px,env(safe-area-inset-top))]">
        <div className="flex justify-start">{startAction}</div>
        <div dir="rtl" className={cn("flex min-w-0 flex-col items-center gap-0 pt-0.5", video && "[text-shadow:0_1px_3px_rgba(0,0,0,0.55)]")}>
          {kind && showKind ? <p className="m-0 text-xs text-[color:var(--cg-sub)]">{kind}</p> : null}
          <p className="m-0 max-w-full truncate text-[22px] font-semibold leading-8 tracking-tight">{name}</p>
          <div className="m-0 min-h-5 text-[13px] tabular-nums text-[color:var(--cg-sub)]" role="status" aria-live="polite">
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
          "relative z-[2] flex w-full flex-col items-center gap-3 px-4 pb-[max(28px,env(safe-area-inset-bottom))] pt-4"
        )}
      >
        {children}
        {footnote ? <p className="m-0 text-center text-[12px] text-[color:var(--cg-sub)]">{footnote}</p> : null}
      </div>
    </div>
  );
}

/** A small round button for the header (minimize, back). */
export function CallHeaderButton({ label, onClick, children }) {
  return (
    <button
      type="button"
      className={cn(GLASS, "inline-flex size-11 cursor-pointer items-center justify-center rounded-full p-0 transition-transform active:scale-90 [&_svg]:size-5")}
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}
