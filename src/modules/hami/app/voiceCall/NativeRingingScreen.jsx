/**
 * صفحه‌ی زنگ تماس ورودی داخل WebView اپ پذیرش۲۴ (آدرس: /_/calls/ringing).
 * اپ بالای صفحه‌ی قفل این آدرس را باز می‌کند و با پل P24Call حرف می‌زند:
 *   - اپ وضعیت را می‌فرستد: { state, caller:{name,avatar}, video, title }
 *   - ما دکمه‌ها را می‌فرستیم: answer | decline | hangup | close
 * کوکی ورود در WebView نیست، پس این صفحه هیچ درخواستی به بک‌اند نمی‌زند و به ورود نیاز ندارد.
 * عمداً مستقل از بقیه‌ی اپ است (بدون روتر، بدون Provider) تا فوری باز شود.
 */

import { useEffect, useRef, useState } from "react";
import "./nativeRinging.css";

const STATUS = {
  incoming: "در حال زنگ خوردن…",
  screening: "در حال بررسی تماس…",
  ongoing: "در حال اتصال…",
  ended: "تماس پایان یافت",
  declined: "تماس رد شد",
  missed: "تماس بی‌پاسخ",
};
const AUTO_CLOSE_MS = 2500;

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
      className={`nrs ${video ? "nrs--video" : ""} ${ringing ? "nrs--ringing" : ""}`}
      dir="rtl"
      onPointerDownCapture={() => {
        pressed.current = true;
      }}
    >
      <div className="nrs__top">
        <div className="nrs__kind">{video ? "تماس تصویری پذیرش۲۴" : "تماس صوتی پذیرش۲۴"}</div>
        <h1 className="nrs__name">{name}</h1>
        <div className="nrs__status" role="status" aria-live="polite">
          {STATUS[st] || ""}
        </div>
      </div>
      <div className="nrs__avatar-wrap">
        <span className="nrs__pulse" />
        <span className="nrs__pulse" />
        <span className="nrs__pulse" />
        <div className="nrs__avatar">
          {photo ? <img src={photo} alt="" onError={(e) => e.currentTarget.remove()} /> : name.replace(/^دکتر\s+/, "").charAt(0)}
        </div>
      </div>
      <div className="nrs__spacer" />
      {(ringing || st === "declined") && (
        <div className={`nrs__actions ${st === "declined" ? "nrs__actions--frozen" : ""}`}>
          <button type="button" className="nrs__act nrs__act--decline" onClick={() => send("decline")}>
            <span className="nrs__circle">
              <PhoneIcon hangup />
            </span>
            رد تماس
          </button>
          <button type="button" className="nrs__act nrs__act--answer" onClick={() => send("answer")}>
            <span className="nrs__circle">
              <PhoneIcon video={video} />
            </span>
            پاسخ
          </button>
        </div>
      )}
      {(st === "ongoing" || st === "ended") && (
        <div className="nrs__actions">
          <button type="button" className="nrs__act nrs__act--decline" onClick={() => send("hangup")}>
            <span className="nrs__circle">
              <PhoneIcon hangup />
            </span>
            پایان
          </button>
        </div>
      )}
      {ringing && (
        <p className="nrs__consent">
          {video ? "با پاسخ دادن، ضبط تصویر و صدای این تماس را می‌پذیرید." : "با پاسخ دادن، ضبط این تماس را می‌پذیرید."}
        </p>
      )}
      {st === "missed" && (
        <div className="nrs__actions">
          <button type="button" className="nrs__act" onClick={() => send("close")}>
            <span className="nrs__circle nrs__circle--plain">✕</span>
            بستن
          </button>
        </div>
      )}
    </div>
  );
}
