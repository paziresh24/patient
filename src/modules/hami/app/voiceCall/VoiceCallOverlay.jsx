import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatCallDuration } from "./format";
import { toPersianDigits } from "../utils/persianDate";
import CallScreenShell, { vcBtn } from "./CallScreenShell";
import { ringsNatively } from "./nativeRing";
import cn from "@/common/utils/classNames";

const CONSENT_TEXT = "این تماس برای پیگیری کیفیت ضبط می‌شود.";
const VIDEO_CONSENT_TEXT = "تصویر و صدای این تماس برای پیگیری کیفیت ضبط می‌شود.";

const QUALITY_LABEL = {
  excellent: "اتصال عالی",
  good: "اتصال خوب",
  poor: "اتصال ضعیف",
  lost: "اتصال قطع است",
  unknown: "در حال سنجش اتصال",
};

function Icon({ name }) {
  const common = {
    width: 26,
    height: 26,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };
  if (name === "phone") {
    return (
      <svg {...common}>
        <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
      </svg>
    );
  }
  if (name === "hangup") {
    return (
      <svg {...common} style={{ transform: "rotate(135deg)" }}>
        <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
      </svg>
    );
  }
  if (name === "minimize") {
    return (
      <svg {...common}>
        <path d="m6 9 6 6 6-6" />
      </svg>
    );
  }
  if (name === "cam") {
    return (
      <svg {...common}>
        <path d="m16 10 5-3v10l-5-3" />
        <rect x="2" y="6" width="14" height="12" rx="2" />
      </svg>
    );
  }
  if (name === "cam-off") {
    return (
      <svg {...common}>
        <path d="M2 2l20 20M16 16v.5A1.5 1.5 0 0 1 14.5 18H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2m4 0h4.5A1.5 1.5 0 0 1 16 7.5V10l5-3v10" />
      </svg>
    );
  }
  if (name === "mic") {
    return (
      <svg {...common}>
        <path d="M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3Z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3" />
      </svg>
    );
  }
  if (name === "mic-off") {
    return (
      <svg {...common}>
        <path d="M2 2l20 20M9 9v3a3 3 0 0 0 5.1 2.1M15 9.3V5a3 3 0 0 0-5.9-.6" />
        <path d="M17 16.9A7 7 0 0 1 5 12v-2m14 0v2c0 .8-.1 1.5-.4 2.2M12 19v3" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M11 5 6 9H2v6h4l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />
    </svg>
  );
}

/** یک تراکِ تصویری از LiveKit را در یک <video> نشان می‌دهد */
function VideoView({ track, className, mirror }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !track) return undefined;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);
  return (
    <video
      ref={ref}
      className={cn("bg-[#111] object-cover", className, mirror && "-scale-x-100")}
      autoPlay
      playsInline
      muted
    />
  );
}

function QualityBars({ quality }) {
  const level = { excellent: 3, good: 2, poor: 1, lost: 0 }[quality] ?? 2;
  return (
    <span className="inline-flex items-center gap-1.5 text-[0.8rem] opacity-85" title={QUALITY_LABEL[quality] || ""}>
      <span className="inline-flex h-3 items-end gap-0.5" dir="ltr" aria-hidden>
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className={cn(
              "w-[3px] rounded-[1px] bg-white/30",
              n === 1 && "h-1",
              n === 2 && "h-2",
              n === 3 && "h-3",
              n <= level && (quality === "poor" ? "bg-amber-400" : "bg-green-500")
            )}
          />
        ))}
      </span>
      <span>{QUALITY_LABEL[quality] || ""}</span>
    </span>
  );
}

function Timer({ startedAt }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return <span className="tabular-nums">{formatCallDuration((now - (startedAt || now)) / 1000)}</span>;
}

/** شمارش معکوس تا پایان زنگ */
function Countdown({ expiresAt }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  if (!expiresAt) return null;
  const left = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  return <p className="m-0 text-[0.8rem] opacity-60">{toPersianDigits(left)} ثانیه</p>;
}

function RoundButton({ icon, label, onClick, variant = "", pressed }) {
  return (
    <button
      type="button"
      className="group flex cursor-pointer touch-manipulation flex-col items-center gap-2.5 border-0 bg-transparent p-0 font-[inherit] text-sm text-white/90"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
    >
      <span
        className={cn(
          "flex size-[72px] items-center justify-center rounded-full bg-white/15 group-aria-pressed:bg-white group-aria-pressed:text-[#0b1220]",
          variant === "danger" && "bg-[#e5383b]",
          variant === "success" && "bg-[#22c35e]"
        )}
      >
        <Icon name={icon} />
      </span>
      <span>{label}</span>
    </button>
  );
}

/** نوار کوچکِ تماس: نام، زمان، ضبط، قطع صدا و پایان. با زدن روی آن صفحه‌ی تماس باز می‌شود */
function CallBar({ state, name, statusText, onExpand, onToggleMute, onHangUp }) {
  const active = state.phase === "active";
  return (
    <div
      className="pointer-events-auto fixed inset-x-0 top-[calc(env(safe-area-inset-top,0px)+68px)] mx-auto flex w-[min(420px,calc(100vw-24px))] animate-doctor-fade-up items-center gap-1.5 rounded-full bg-[#16233b] p-1.5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.25)] motion-reduce:animate-none min-[769px]:inset-x-auto min-[769px]:bottom-6 min-[769px]:right-6 min-[769px]:top-auto min-[769px]:mx-0 min-[769px]:w-[min(360px,calc(100vw-48px))]"
      role="region" aria-label="تماس در جریان">
      <button type="button" className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-full border-0 bg-transparent px-2.5 py-1.5 text-start font-[inherit] text-inherit" onClick={onExpand} aria-label="باز کردن صفحه‌ی تماس">
        <span className="size-2 rounded-full bg-[#e53935] motion-safe:animate-pulse" aria-hidden title="در حال ضبط" />
        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[0.9rem] font-bold">{name}</span>
        <span className="flex-none text-[0.85rem] tabular-nums opacity-80" aria-live="polite">
          {statusText ?? <Timer startedAt={state.startedAt} />}
        </span>
      </button>
      {active && (
        <button
          type="button"
          className="inline-flex size-9 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-white/15 text-white aria-pressed:bg-white aria-pressed:text-[#0b1220] [&_svg]:size-[18px]"
          onClick={onToggleMute}
          aria-label={state.muted ? "وصل صدا" : "قطع صدا"}
          aria-pressed={!!state.muted}
        >
          <Icon name={state.muted ? "mic-off" : "mic"} />
        </button>
      )}
      {state.phase !== "ended" && (
        <button type="button" className="inline-flex size-9 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-[#e53935] text-white [&_svg]:size-[18px]" onClick={onHangUp} aria-label="پایان تماس">
          <Icon name="hangup" />
        </button>
      )}
    </div>
  );
}

export default function VoiceCallOverlay({
  state,
  onAcceptConsent,
  onDeclineConsent,
  onAnswer,
  onReject,
  onHangUp,
  onRejoin,
  onToggleMute,
  onToggleCamera,
  onToggleSpeaker,
  onResumeAudio,
  onUseSafeCall,
  onClose,
  onMinimize,
  onExpand,
}) {
  if (!state || state.phase === "idle" || typeof document === "undefined") return null;
  // اپ اندروید زنگ را خودش نشان می‌دهد؛ صفحهٔ بازمانده از تماس قبلی نباید زنگ دوم بسازد
  if (state.phase === "incoming" && ringsNatively(state.call)) return null;
  // صفحهٔ اتاق (دکمهٔ «پاسخ» اپ) خودش «در حال اتصال» را زیر این لایه می‌کشد؛ لایهٔ زنگ نباید لحظه‌ای جلوی آن پدیدار شود
  if (state.phase === "incoming" && /^\/calls\/room\/?$/.test(window.location.pathname)) return null;
  const roleText = state.peerRole || (state.viewerIsPatient ? "پزشک" : "بیمار");
  const name = state.peerName || (state.direction === "in" ? `تماس از ${roleText}` : roleText);
  const video = (state.call?.kind || state.kind) === "video";
  const callTitle = video ? "تماس تصویری" : "تماس صوتی";
  let content = null;

  if (state.phase === "elsewhere") {
    // همین تماس در زبانه‌ی دیگری است. اینجا فقط خبر و دکمه‌ی پایان (پایان برای همه‌ی زبانه‌هاست)
    return createPortal(
      <div className="pointer-events-none fixed z-[10500]" dir="rtl">
        <CallBar
          state={state}
          name={name}
          statusText="تماس در زبانه‌ی دیگری است"
          onExpand={() => {}}
          onToggleMute={onToggleMute}
          onHangUp={onHangUp}
        />
      </div>,
      document.body
    );
  }

  if (state.phase === "rejoin") {
    content = (
      <div className="w-full max-w-[380px] rounded-[18px] bg-white p-5 text-slate-900 shadow-[0_12px_40px_rgba(0,0,0,0.25)]" role="dialog" aria-modal="true" aria-labelledby="vc-rejoin-title">
        <h2 id="vc-rejoin-title" className="mx-0 mb-2 mt-0 text-[1.05rem] font-bold">تماس هنوز برقرار است</h2>
        <p className="mx-0 mb-[18px] mt-0 leading-[1.8]">{name}</p>
        <div className="flex gap-2">
          <button type="button" className={vcBtn({ primary: true })} onClick={onRejoin}>
            برگشت به تماس
          </button>
          <button type="button" className={vcBtn()} onClick={onHangUp}>
            پایان تماس
          </button>
        </div>
      </div>
    );
  } else if (state.phase === "consent" && state.autoAnswer) {
    content = (
      <CallScreenShell
        label={callTitle}
        kind={`${callTitle} پذیرش۲۴`}
        name={name}
        status="در حال اتصال…"
        photo={state.peerAvatar}
        video={video}
      >
        <div className="relative z-[2] mb-6 flex w-full max-w-[360px] justify-center gap-7">
          <RoundButton icon="hangup" label="پایان" variant="danger" onClick={onDeclineConsent} />
        </div>
      </CallScreenShell>
    );
  } else if (state.phase === "consent") {
    content = (
      <div className="w-full max-w-[380px] rounded-[18px] bg-white p-5 text-slate-900 shadow-[0_12px_40px_rgba(0,0,0,0.25)]" role="dialog" aria-modal="true" aria-labelledby="vc-consent-title">
        <h2 id="vc-consent-title" className="mx-0 mb-2 mt-0 text-[1.05rem] font-bold">
          {state.direction === "in" ? "پاسخ به تماس" : callTitle}
        </h2>
        <p className="mx-0 mb-[18px] mt-0 leading-[1.8]">{video ? VIDEO_CONSENT_TEXT : CONSENT_TEXT}</p>
        <div className="flex gap-2">
          <button type="button" className={vcBtn({ primary: true })} onClick={onAcceptConsent} disabled={!!state.busy}>
            قبول دارم
          </button>
          <button type="button" className={vcBtn()} onClick={onDeclineConsent}>
            نه، ممنون
          </button>
        </div>
      </div>
    );
  } else if (state.phase === "declined") {
    content = (
      <div className="w-full max-w-[380px] rounded-[18px] bg-white p-5 text-slate-900 shadow-[0_12px_40px_rgba(0,0,0,0.25)]" role="dialog" aria-modal="true" aria-labelledby="vc-declined-title">
        <h2 id="vc-declined-title" className="mx-0 mb-2 mt-0 text-[1.05rem] font-bold">تماس بدون ضبط</h2>
        <p className="mx-0 mb-[18px] mt-0 leading-[1.8]">می‌توانید از تماس امن استفاده کنید.</p>
        <div className="flex gap-2">
          <button type="button" className={vcBtn({ primary: true })} onClick={onUseSafeCall}>
            تماس امن
          </button>
          <button type="button" className={vcBtn()} onClick={onClose}>
            بستن
          </button>
        </div>
      </div>
    );
  } else if (state.phase === "incoming") {
    content = (
      <CallScreenShell
        label="تماس ورودی"
        kind={`${callTitle} پذیرش۲۴`}
        name={name}
        status="در حال زنگ خوردن…"
        photo={state.peerAvatar}
        pulse
        footnote={video ? "با پاسخ دادن، ضبط تصویر و صدای این تماس را می‌پذیرید." : "با پاسخ دادن، ضبط این تماس را می‌پذیرید."}
      >
        <div className="relative z-[2] mb-6 flex w-full max-w-[360px] justify-center gap-7">
          <RoundButton icon="hangup" label="رد تماس" variant="danger" onClick={onReject} />
          <RoundButton icon="phone" label="پاسخ" variant="success" onClick={onAnswer} />
        </div>
      </CallScreenShell>
    );
  } else {
    const active = state.phase === "active";
    const statusText =
      state.phase === "outgoing"
        ? "در حال زنگ خوردن…"
        : state.phase === "connecting"
          ? "در حال اتصال…"
          : state.phase === "ended"
            ? state.endMessage || "تماس تمام شد"
            : state.reconnecting
              ? "در حال اتصال دوباره…"
              : state.peerAway
                ? "در انتظار طرف مقابل..."
                : null;
    if (state.minimized) {
      return createPortal(
        <div className="pointer-events-none fixed z-[10500]" dir="rtl">
          <CallBar
            state={state}
            name={name}
            statusText={statusText}
            onExpand={onExpand}
            onToggleMute={onToggleMute}
            onHangUp={onHangUp}
          />
        </div>,
        document.body
      );
    }
    content = (
      <CallScreenShell
        label={callTitle}
        video={video}
        kind={`${callTitle} پذیرش۲۴`}
        name={name}
        status={statusText ?? <Timer startedAt={state.startedAt} />}
        photo={state.peerAvatar}
        pulse={state.phase === "outgoing"}
        footnote={state.phase !== "ended" ? (video ? "تصویر و صدای این تماس ضبط می‌شود." : "این تماس ضبط می‌شود.") : null}
        top={
          <>
            {video && active && state.remoteVideo && !state.remoteCamOff && (
              <VideoView track={state.remoteVideo} className="absolute inset-0 z-0 size-full" />
            )}
            {video && active && state.localVideo && state.camOn && (
              <VideoView track={state.localVideo} className="absolute bottom-[calc(120px+env(safe-area-inset-bottom))] z-[1] h-32 w-24 rounded-xl border-2 border-white/80 shadow-[0_2px_10px_rgba(0,0,0,0.4)] md:h-[120px] md:w-40 end-4" mirror />
            )}
            {state.phase !== "ended" && onMinimize && (
              <button type="button" className="absolute end-3 top-[max(10px,env(safe-area-inset-top))] z-[2] inline-flex size-10 cursor-pointer items-center justify-center rounded-full border-0 bg-white/10 text-white" onClick={onMinimize} aria-label="کوچک کردن" title="کوچک کردن">
                <Icon name="minimize" />
              </button>
            )}
          </>
        }
        headExtra={
          <>
            {state.phase === "outgoing" && <Countdown expiresAt={state.expiresAt} />}
            {active && <QualityBars quality={state.reconnecting ? "lost" : state.quality} />}
          </>
        }
        middle={
          <>
            {active && state.reconnecting && (
              <div className="rounded-xl bg-[rgba(255,179,0,0.15)] px-3.5 py-2 text-[0.9rem] text-[#ffd180]" role="status">
                اتصال ضعیف شد. داریم دوباره وصل می‌کنیم.
              </div>
            )}
            {active && state.audioBlocked && (
              <button type="button" className={vcBtn({ primary: true, onScreen: true, className: "px-[18px]" })} onClick={onResumeAudio}>
                پخش صدای طرف مقابل
              </button>
            )}
          </>
        }
      >
        <div className="relative z-[2] mb-6 flex w-full max-w-[360px] justify-center gap-7">
          {active && (
            <RoundButton
              icon={state.muted ? "mic-off" : "mic"}
              label={state.muted ? "وصل صدا" : "قطع صدا"}
              pressed={!!state.muted}
              onClick={onToggleMute}
            />
          )}
          {active && video && (
            <RoundButton
              icon={state.camOn ? "cam" : "cam-off"}
              label={state.camOn ? "خاموش کردن دوربین" : "روشن کردن دوربین"}
              pressed={!state.camOn}
              onClick={onToggleCamera}
            />
          )}
          {state.phase !== "ended" && (
            <RoundButton icon="hangup" label="پایان" variant="danger" onClick={onHangUp} />
          )}
          {active && state.speakerSupported && (
            <RoundButton
              icon="speaker"
              label="بلندگو"
              pressed={!!state.speaker}
              onClick={onToggleSpeaker}
            />
          )}
        </div>
      </CallScreenShell>
    );
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[10500] flex items-center justify-center bg-[rgba(10,14,22,0.55)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-[max(16px,env(safe-area-inset-top))]"
      dir="rtl"
    >
      {content}
    </div>,
    document.body
  );
}
