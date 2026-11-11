import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Modal from "@/common/components/atom/modal";
import { formatCallDuration } from "./format";
import { fromBrowserPath } from "../utils/hamiPaths";
import { toPersianDigits } from "../utils/persianDate";
import CallScreenShell, { CallHeaderButton, vcBtn } from "./CallScreenShell";
import { ringsNatively } from "./nativeRing";
import cn from "@/common/utils/classNames";
import PhoneIcon from "@/common/components/icons/phone";
import ChevronIcon from "@/common/components/icons/chevron";
import MicIcon from "../icons/MicIcon";
import MicOffIcon from "../icons/MicOffIcon";
import VideoIcon from "../icons/VideoIcon";
import VideoOffIcon from "../icons/VideoOffIcon";
import CameraFlipIcon from "../icons/CameraFlipIcon";
import VolumeIcon from "../icons/VolumeIcon";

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
  const cls = "h-[26px] w-[26px]";
  if (name === "phone") return <PhoneIcon className={cls} aria-hidden />;
  if (name === "hangup") return <PhoneIcon className={cls} style={{ transform: "rotate(135deg)" }} aria-hidden />;
  if (name === "minimize") return <ChevronIcon dir="bottom" className="h-5 w-5" aria-hidden />;
  if (name === "cam") return <VideoIcon className={cls} />;
  if (name === "cam-off") return <VideoOffIcon className={cls} />;
  if (name === "flip") return <CameraFlipIcon className={cls} />;
  if (name === "mic") return <MicIcon className={cls} />;
  if (name === "mic-off") return <MicOffIcon className={cls} />;
  return <VolumeIcon className={cls} />;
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

/**
 * `bare`: the in-call row, like a messenger's: icon-only circles (the label stays for screen readers and as a
 * tooltip). Otherwise a big labelled circle (incoming call: answer / decline).
 */
function RoundButton({ icon, label, onClick, variant = "", pressed, bare = false }) {
  if (bare) {
    return (
      <button
        type="button"
        className={cn(
          "inline-flex size-[54px] flex-none cursor-pointer touch-manipulation items-center justify-center rounded-full border-0 bg-white/15 p-0 text-white backdrop-blur-md transition-colors active:scale-95 aria-pressed:bg-white aria-pressed:text-[#0b1220] [&_svg]:!size-6",
          variant === "danger" && "!bg-[#ff3b30] shadow-[0_6px_18px_rgba(255,59,48,0.45)]"
        )}
        onClick={onClick}
        aria-label={label}
        aria-pressed={pressed}
        title={label}
      >
        <Icon name={icon} />
      </button>
    );
  }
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
          variant === "danger" && "bg-[#ff3b30]",
          variant === "success" && "bg-[#22c35e]"
        )}
      >
        <Icon name={icon} />
      </span>
      <span>{label}</span>
    </button>
  );
}

/** Timer with a small red dot: the call is recorded (said in full in the consent step and the tooltip). */
function RecordedTimer({ startedAt, video }) {
  return (
    <span className="inline-flex items-center gap-1.5" title={video ? "تصویر و صدای این تماس ضبط می‌شود" : "این تماس ضبط می‌شود"}>
      <span className="size-1.5 rounded-full bg-[#ff3b30] motion-safe:animate-pulse" aria-hidden />
      <Timer startedAt={startedAt} />
      <span className="sr-only">{video ? "، تصویر و صدای این تماس ضبط می‌شود" : "، این تماس ضبط می‌شود"}</span>
    </span>
  );
}

/** نوار کوچکِ تماس: نام، زمان، ضبط، قطع صدا و پایان. با زدن روی آن صفحه‌ی تماس باز می‌شود */
function CallBar({ state, name, statusText, onExpand, onToggleMute, onHangUp }) {
  const active = state.phase === "active";
  // تماسی که در زبانه‌ی دیگری است صفحه‌ای این‌جا ندارد: نوار فقط خبر می‌دهد
  const Summary = onExpand ? "button" : "div";
  return (
    <div
      className="pointer-events-auto fixed inset-x-0 top-[calc(env(safe-area-inset-top,0px)+68px)] mx-auto flex w-[min(420px,calc(100vw-24px))] animate-doctor-fade-up items-center gap-1.5 rounded-full bg-[#16233b] p-1.5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.25)] motion-reduce:animate-none [@media(min-width:769px)]:inset-x-auto [@media(min-width:769px)]:bottom-6 [@media(min-width:769px)]:right-6 [@media(min-width:769px)]:top-auto [@media(min-width:769px)]:mx-0 [@media(min-width:769px)]:w-[min(360px,calc(100vw-48px))]"
      role="region" aria-label="تماس در جریان">
      <Summary
        {...(onExpand ? { type: "button", onClick: onExpand, "aria-label": "باز کردن صفحه‌ی تماس" } : {})}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-2 rounded-full border-0 bg-transparent px-2.5 py-1.5 text-start font-[inherit] text-inherit",
          onExpand && "cursor-pointer"
        )}
      >
        <span className="size-2 rounded-full bg-[#e53935] motion-safe:animate-pulse" aria-hidden title="در حال ضبط" />
        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[0.9rem] font-bold">{name}</span>
        <span className="flex-none text-[0.85rem] tabular-nums opacity-80" aria-live="polite">
          {statusText ?? <Timer startedAt={state.startedAt} />}
        </span>
      </Summary>
      {active && (
        <button
          type="button"
          className="relative inline-flex size-9 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-white/15 text-white before:absolute before:-inset-0.5 before:content-[''] aria-pressed:bg-white aria-pressed:text-[#0b1220] [&_svg]:size-[18px]"
          onClick={onToggleMute}
          aria-label={state.muted ? "وصل صدا" : "قطع صدا"}
          aria-pressed={!!state.muted}
        >
          <Icon name={state.muted ? "mic-off" : "mic"} />
        </button>
      )}
      {state.phase !== "ended" && (
        <button type="button" className="relative inline-flex size-9 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-[#e53935] text-white before:absolute before:-inset-0.5 before:content-[''] [&_svg]:size-[18px]" onClick={onHangUp} aria-label="پایان تماس">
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
  onFlipCamera,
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
  if (state.phase === "incoming" && /^\/calls\/room\/?$/.test(fromBrowserPath(window.location.pathname))) return null;
  const roleText = state.peerRole || (state.viewerIsPatient ? "پزشک" : "بیمار");
  const name = state.peerName || (state.direction === "in" ? `تماس از ${roleText}` : roleText);
  const video = (state.call?.kind || state.kind) === "video";
  const callTitle = video ? "تماس تصویری" : "تماس صوتی";
  let content = null;
  /** برگهٔ پرسش (برگشت به تماس، رضایت ضبط، تماس بدون ضبط) — با شیت خود سایت، قابل بستن با کشیدن/بازگشت نیست */
  let dialog = null;

  if (state.phase === "elsewhere") {
    // همین تماس در زبانه‌ی دیگری است. اینجا فقط خبر و دکمه‌ی پایان (پایان برای همه‌ی زبانه‌هاست)
    return createPortal(
      <div className="pointer-events-none fixed z-[10500]" dir="rtl">
        <CallBar
          state={state}
          name={name}
          statusText="تماس در زبانه‌ی دیگری است"
          onExpand={null}
          onToggleMute={onToggleMute}
          onHangUp={onHangUp}
        />
      </div>,
      document.body
    );
  }

  if (state.phase === "rejoin") {
    dialog = {
      name: "voice-call-rejoin",
      title: "تماس هنوز برقرار است",
      body: (
      <div className="text-slate-900" dir="rtl">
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
      ),
    };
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
    dialog = {
      name: "voice-call-consent",
      title: state.direction === "in" ? "پاسخ به تماس" : callTitle,
      body: (
      <div className="text-slate-900" dir="rtl">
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
      ),
    };
  } else if (state.phase === "declined") {
    dialog = {
      name: "voice-call-declined",
      title: "تماس بدون ضبط",
      body: (
      <div className="text-slate-900" dir="rtl">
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
      ),
    };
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
    const recorded = state.phase !== "ended";
    content = (
      <CallScreenShell
        label={callTitle}
        video={video}
        kind={`${callTitle} پذیرش۲۴`}
        showKind={!active}
        name={name}
        status={statusText ?? <RecordedTimer startedAt={state.startedAt} video={video} />}
        photo={state.peerAvatar}
        pulse={state.phase === "outgoing"}
        footnote={recorded && !active ? (video ? "تصویر و صدای این تماس ضبط می‌شود." : "این تماس ضبط می‌شود.") : null}
        startAction={
          state.phase !== "ended" && onMinimize ? (
            <CallHeaderButton label="کوچک کردن" onClick={onMinimize}>
              <Icon name="minimize" />
            </CallHeaderButton>
          ) : null
        }
        top={
          <>
            {video && active && state.remoteVideo && !state.remoteCamOff && (
              <VideoView track={state.remoteVideo} className="absolute inset-0 z-0 size-full" />
            )}
            {video && active && state.localVideo && state.camOn && (
              <div className="absolute start-4 bottom-[calc(max(20px,env(safe-area-inset-bottom))+92px)] z-[3] h-36 w-[104px] overflow-hidden rounded-2xl border border-white/70 shadow-[0_6px_20px_rgba(0,0,0,0.45)] md:h-[132px] md:w-44">
                <VideoView track={state.localVideo} className="size-full" mirror={state.facing !== "environment"} />
                {state.canFlip && onFlipCamera && (
                  <button
                    type="button"
                    className="absolute end-1.5 top-1.5 inline-flex size-8 cursor-pointer items-center justify-center rounded-full border-0 bg-black/45 p-0 text-white backdrop-blur-sm active:bg-black/60 [&_svg]:!size-[18px]"
                    onClick={onFlipCamera}
                    aria-label="چرخاندن دوربین"
                    title="چرخاندن دوربین"
                  >
                    <Icon name="flip" />
                  </button>
                )}
              </div>
            )}
          </>
        }
        headExtra={
          <>
            {state.phase === "outgoing" && <Countdown expiresAt={state.expiresAt} />}
            {active && (state.reconnecting || state.quality === "poor" || state.quality === "lost") && (
              <QualityBars quality={state.reconnecting ? "lost" : state.quality} />
            )}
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
        {state.phase !== "ended" && (
          <div className="flex w-full max-w-[360px] items-center justify-center gap-5">
            {active && state.speakerSupported && (
              <RoundButton bare icon="speaker" label="بلندگو" pressed={!!state.speaker} onClick={onToggleSpeaker} />
            )}
            {active && (
              <RoundButton
                bare
                icon={state.muted ? "mic-off" : "mic"}
                label={state.muted ? "وصل صدا" : "قطع صدا"}
                pressed={!!state.muted}
                onClick={onToggleMute}
              />
            )}
            {active && video && (
              <RoundButton
                bare
                icon={state.camOn ? "cam" : "cam-off"}
                label={state.camOn ? "خاموش کردن دوربین" : "روشن کردن دوربین"}
                pressed={!state.camOn}
                onClick={onToggleCamera}
              />
            )}
            <RoundButton bare icon="hangup" label="پایان تماس" variant="danger" onClick={onHangUp} />
          </div>
        )}
      </CallScreenShell>
    );
  }

  if (dialog) {
    return (
      <Modal isOpen onClose={() => {}} dismissible={false} name={dialog.name} title={dialog.title}>
        {dialog.body}
      </Modal>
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
