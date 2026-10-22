/**
 * صفحه‌ی زنگ تماس ورودی داخل WebView اپ پذیرش۲۴ (آدرس: /_/calls/ringing).
 * اپ بالای صفحه‌ی قفل این آدرس را باز می‌کند و با پل P24Call حرف می‌زند:
 *   - اپ وضعیت را می‌فرستد: { state, caller:{name,avatar}, video, title }
 *   - ما دکمه‌ها را می‌فرستیم: answer | decline | hangup | close
 * کوکی ورود در WebView نیست، پس این صفحه هیچ درخواستی به بک‌اند نمی‌زند و به ورود نیاز ندارد.
 * عمداً مستقل از بقیه‌ی اپ است (بدون روتر، بدون Provider) تا فوری باز شود.
 */

import { useEffect, useRef, useState } from "react";
import cn from "@/common/utils/classNames";

const STATUS = {
  incoming: "در حال زنگ خوردن…",
  screening: "در حال بررسی تماس…",
  ongoing: "در حال اتصال…",
  ended: "تماس پایان یافت",
  declined: "تماس رد شد",
  missed: "تماس بی‌پاسخ",
};
const AUTO_CLOSE_MS = 2500;
const ACT =
  "group flex cursor-pointer touch-manipulation flex-col items-center gap-2.5 border-0 bg-transparent p-0 font-[inherit] text-sm text-white/90";
const CIRCLE =
  "grid size-[72px] place-items-center rounded-full transition-transform duration-[120ms] group-active:scale-90 [&_svg]:size-7 [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:stroke-[1.9] [&_svg]:[stroke-linecap:round] [&_svg]:[stroke-linejoin:round]";

function PhoneIcon({ video, hangup }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" style={hangup ? { transform: "rotate(135deg)" } : undefined}>
      {video ? (
        <>
          <rect x="3" y="6" width="13" height="12" rx="2" />
          <path d="m16 10 5-3v10l-5-3" />
        </>
      ) : (
        <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
      )}
    </svg>
  );
}

export default function NativeRingingScreen() {
  const bridge = typeof window !== "undefined" ? window.P24Call : undefined;
  const params = new URLSearchParams(window.location.search);
  const [call, setCall] = useState({ state: "incoming", video: params.get("video") === "1", caller: {} });
  // لمسِ «پاسخ» در صفحه‌ی قبلی ممکن است روی همین صفحه بیفتد؛ فقط لمسی که از همین صفحه شروع شده معتبر است
  const pressed = useRef(false);

  // the static first-paint screen from index.html has done its job once React draws the same screen
  // page-level colours (html.nrs-page used to set these from nativeRinging.css)
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prev = [html.style.background, body.style.background, body.style.margin, body.style.overscrollBehavior];
    html.style.background = "#0f1b3d";
    body.style.background = "#0f1b3d";
    body.style.margin = "0";
    body.style.overscrollBehavior = "none";
    return () => {
      [html.style.background, body.style.background, body.style.margin, body.style.overscrollBehavior] = prev;
    };
  }, []);

  useEffect(() => {
    document.getElementById("call-boot")?.remove();
    document.documentElement.classList.remove("call-boot");
  }, []);

  useEffect(() => {
    const paint = (next) => setCall((prev) => ({ ...prev, ...next }));
    const onState = (e) => paint(e.detail || {});
    window.addEventListener("p24callstate", onState);
    if (bridge) {
      bridge.onmessage = (e) => {
        try {
          paint(JSON.parse(e.data));
        } catch {
          // ignore
        }
      };
      bridge.postMessage(JSON.stringify({ action: "getState" }));
    }
    return () => window.removeEventListener("p24callstate", onState);
  }, [bridge]);

  const st = call.state;
  const ringing = st === "incoming" || st === "screening";
  const ended = st === "ended" || st === "declined" || st === "missed";

  useEffect(() => {
    if (!bridge || !ended) return undefined;
    const t = window.setTimeout(() => bridge.postMessage(JSON.stringify({ action: "close" })), AUTO_CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [bridge, ended]);

  const send = (action) => {
    if (!pressed.current) return;
    bridge?.postMessage(JSON.stringify({ action }));
  };

  const name = call.caller?.name || call.title || "تماس پذیرش۲۴";
  const photo = call.caller?.avatar || call.caller?.icon;
  const video = !!call.video;

  return (
    <div
      className={cn(
        "fixed inset-0 flex select-none flex-col items-center px-5 pb-[max(28px,env(safe-area-inset-bottom))] pt-[max(28px,env(safe-area-inset-top))] font-[family-name:IRANSansXV,Tahoma,sans-serif] text-white [-webkit-tap-highlight-color:transparent]",
        video
          ? "bg-[linear-gradient(180deg,rgba(0,0,0,.55),rgba(0,0,0,.05)_30%,rgba(0,0,0,.7)),radial-gradient(90%_60%_at_30%_35%,#5d6f9c_0%,#2c3a63_50%,#141b33_100%)]"
          : "bg-[radial-gradient(120%_70%_at_50%_0%,#3861fb_0%,#1c2f78_48%,#0f1b3d_100%)]"
      )}
      dir="rtl"
      onPointerDownCapture={() => {
        pressed.current = true;
      }}
    >
      <div className="flex flex-col items-center gap-1.5 text-center">
        <div className="text-sm text-white/75">{video ? "تماس تصویری پذیرش۲۴" : "تماس صوتی پذیرش۲۴"}</div>
        <h1 className="mx-0 mb-0 mt-1 text-[28px] font-bold leading-normal">{name}</h1>
        <div className="min-h-6 text-base text-white/80" role="status" aria-live="polite">
          {STATUS[st] || ""}
        </div>
      </div>
      <div className="relative mt-12 size-[132px]">
        {ringing &&
          ["", "[animation-delay:0.7s]", "[animation-delay:1.4s]"].map((delay, i) => (
            <span
              key={i}
              className={cn(
                "absolute inset-0 rounded-full border-2 border-white/35 motion-safe:animate-[ping_2.2s_ease-out_infinite]",
                delay
              )}
            />
          ))}
        <div className="relative z-[1] grid size-full place-items-center overflow-hidden rounded-full bg-[linear-gradient(135deg,#5b82ff,#3861fb)] text-5xl font-bold shadow-[0_8px_30px_rgba(0,0,0,0.35)] [&_img]:size-full [&_img]:object-cover">
          {photo ? <img src={photo} alt="" onError={(e) => e.currentTarget.remove()} /> : name.replace(/^دکتر\s+/, "").charAt(0)}
        </div>
      </div>
      <div className="flex-1" />
      {(ringing || st === "declined") && (
        <div className={cn(
            "mb-6 flex w-full max-w-[360px] items-start justify-around",
            st === "declined" && "pointer-events-none opacity-35"
          )}>
          <button type="button" className={ACT} onClick={() => send("decline")}>
            <span className={cn(CIRCLE, "bg-[#e5383b]")}>
              <PhoneIcon hangup />
            </span>
            رد تماس
          </button>
          <button type="button" className={ACT} onClick={() => send("answer")}>
            <span className={cn(CIRCLE, "bg-[#22c35e] motion-safe:animate-bounce-slow")}>
              <PhoneIcon video={video} />
            </span>
            پاسخ
          </button>
        </div>
      )}
      {(st === "ongoing" || st === "ended") && (
        <div className="mb-6 flex w-full max-w-[360px] items-start justify-around">
          <button type="button" className={ACT} onClick={() => send("hangup")}>
            <span className={cn(CIRCLE, "bg-[#e5383b]")}>
              <PhoneIcon hangup />
            </span>
            پایان
          </button>
        </div>
      )}
      {ringing && (
        <p className="mx-0 mb-2 mt-0 text-center text-xs text-white/65">
          {video ? "با پاسخ دادن، ضبط تصویر و صدای این تماس را می‌پذیرید." : "با پاسخ دادن، ضبط این تماس را می‌پذیرید."}
        </p>
      )}
      {st === "missed" && (
        <div className="mb-6 flex w-full max-w-[360px] items-start justify-around">
          <button type="button" className={ACT} onClick={() => send("close")}>
            <span className={cn(CIRCLE, "bg-white/15 text-2xl")}>✕</span>
            بستن
          </button>
        </div>
      )}
    </div>
  );
}
