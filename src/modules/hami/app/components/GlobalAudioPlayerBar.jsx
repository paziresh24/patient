import { useEffect, useCallback, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAudioPlayer, useSmoothPlaybackTime } from "../context/AudioPlayerContext";
import { usePointerSeek } from "../utils/usePointerSeek";
import UserAvatar from "./UserAvatar";
import { formatMessageDisplayTime } from "../utils/persianDate";
import classNames from "@/common/utils/classNames";
import { betaDockPlayerEnabled } from "../utils/betaDockPlayer";

const BTN_BASE =
  "inline-flex cursor-pointer touch-manipulation select-none appearance-none items-center justify-center rounded-full border-none bg-transparent p-0 [-webkit-tap-highlight-color:transparent] transition-[background-color,transform] duration-150";
const SPINNER_CLASS =
  "block h-4 w-4 animate-[spin_0.7s_linear_infinite] rounded-full border-2 border-primary/25 border-t-primary";

const VALID_SPEEDS = [0.5, 1, 1.5, 2];

function formatTime(seconds) {
  if (seconds == null || Number.isNaN(seconds) || !Number.isFinite(seconds)) return "0:00";
  const mins = Math.floor(Number(seconds) / 60);
  const secs = Math.floor(Number(seconds) % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function GlobalAudioPlayerBar({ className = "" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    nowPlaying,
    playback,
    playbackSpeed,
    setPlaybackSpeed,
    stopPlayback,
    togglePlayPause,
    seekPlayback,
  } = useAudioPlayer() || {};

  const progressTrackRef = useRef(null);

  const cycleSpeed = useCallback(() => {
    const idx = VALID_SPEEDS.indexOf(playbackSpeed);
    const next = VALID_SPEEDS[(idx + 1) % VALID_SPEEDS.length];
    setPlaybackSpeed?.(next);
  }, [playbackSpeed, setPlaybackSpeed]);

  const handleOpenChat = useCallback(() => {
    if (!nowPlaying?.ticketId) return;
    const target = `/chats/${nowPlaying.ticketId}`;
    if (location.pathname !== target) {
      navigate(target);
    }
  }, [nowPlaying?.ticketId, location.pathname, navigate]);

  // زدن اسم، به خود همان پیام صوتی در گفتگویش می‌برد (پخش قطع نمی‌شود)
  const handleOpenMessage = useCallback(() => {
    if (!nowPlaying?.ticketId) return;
    const base = `/chats/${nowPlaying.ticketId}`;
    if (nowPlaying.messageId == null) {
      if (location.pathname !== base) navigate(base);
      return;
    }
    navigate(`${base}?m=${encodeURIComponent(nowPlaying.messageId)}`);
    // صفحه‌ی گفتگو بعد از باز شدن، جای اسکرول ذخیره‌شده را برمی‌گرداند. چند لحظه پیام را وسط نگه می‌داریم.
    const mid = String(nowPlaying.messageId);
    let tries = 0;
    const keep = () => {
      const el = document.querySelector(`[data-message-id="${CSS.escape(mid)}"]`);
      if (el) el.scrollIntoView({ block: "center" });
      tries += 1;
      if (tries < 12) window.setTimeout(keep, 200);
    };
    window.setTimeout(keep, 150);
  }, [nowPlaying?.ticketId, nowPlaying?.messageId, location.pathname, navigate]);

  const senderName = nowPlaying?.senderName || nowPlaying?.title || "پیام صوتی";
  const sentAtLabel = formatMessageDisplayTime(nowPlaying?.messageCreatedAt);

  useEffect(() => {
    if (!nowPlaying?.url || typeof navigator === "undefined" || !navigator.mediaSession) return undefined;

    navigator.mediaSession.metadata = new MediaMetadata({
      title: senderName,
      artist: sentAtLabel || "حامی",
    });

    const onPlay = () => togglePlayPause?.();
    const onPause = () => togglePlayPause?.();

    navigator.mediaSession.setActionHandler("play", onPlay);
    navigator.mediaSession.setActionHandler("pause", onPause);

    return () => {
      try {
        navigator.mediaSession.setActionHandler("play", null);
        navigator.mediaSession.setActionHandler("pause", null);
      } catch {
        // ignore
      }
    };
  }, [nowPlaying?.url, senderName, sentAtLabel, togglePlayPause]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.mediaSession || !nowPlaying?.url) return;
    navigator.mediaSession.playbackState = playback?.isPlaying ? "playing" : "paused";
  }, [nowPlaying?.url, playback?.isPlaying]);

  const hasTrack = !!nowPlaying?.url;
  const playing = !!playback?.isPlaying && hasTrack;
  const duration = playback?.duration ?? 0;
  const smoothCurrentTime = useSmoothPlaybackTime(hasTrack, playing);
  const liveProgressRatio =
    duration > 0 ? Math.min(1, Math.max(0, smoothCurrentTime / duration)) : 0;

  const { scrubRatio, seekPointerProps } = usePointerSeek({
    enabled: hasTrack && duration > 0 && typeof seekPlayback === "function",
    onSeek: seekPlayback,
    elementRef: progressTrackRef,
  });

  // نوار نازکِ پخش‌کننده‌ی چسبیده: از راست پر می‌شود، پس کلیک و کشیدن هم راست‌به‌چپ
  const dockTrackRef = useRef(null);
  const { scrubRatio: dockScrubRatio, seekPointerProps: dockSeekProps } = usePointerSeek({
    enabled: hasTrack && duration > 0 && typeof seekPlayback === "function",
    onSeek: seekPlayback,
    elementRef: dockTrackRef,
    rtl: true,
  });
  const dockRatio = dockScrubRatio ?? liveProgressRatio;
  const dockTime = dockScrubRatio != null && duration > 0 ? dockScrubRatio * duration : smoothCurrentTime;
  const handleDockSeekKey = useCallback(
    (e) => {
      if (!(duration > 0) || typeof seekPlayback !== "function") return;
      // راست‌به‌چپ: چپ یعنی جلو
      const step = { ArrowLeft: 5, ArrowUp: 5, ArrowRight: -5, ArrowDown: -5 }[e.key];
      if (step == null) return;
      e.preventDefault();
      e.stopPropagation();
      seekPlayback(Math.min(1, Math.max(0, (smoothCurrentTime + step) / duration)));
    },
    [duration, seekPlayback, smoothCurrentTime]
  );

  const progressRatio = scrubRatio ?? liveProgressRatio;
  const displayTime =
    scrubRatio != null && duration > 0
      ? scrubRatio * duration
      : playing
        ? smoothCurrentTime
        : duration;

  if (!nowPlaying?.url) return null;

  if (betaDockPlayerEnabled) {
    return (
      <div
        className={classNames(
          "global-audio-dock relative z-[5] box-border flex min-h-10 w-full items-center gap-2 overflow-visible border-b border-slate-900/[0.08] bg-white px-3 py-1",
          "[[data-theme=dark]_&]:border-white/[0.08] [[data-theme=dark]_&]:bg-neutral-900",
          "[.tickets-sidebar__top-overlay_&]:-mx-[10px] [.tickets-sidebar__top-overlay_&]:mt-2 [.tickets-sidebar__top-overlay_&]:mb-0 [.tickets-sidebar__top-overlay_&]:w-[calc(100%+20px)]",
          playing && "global-audio-dock--playing",
          className
        )}
        dir="rtl"
        role="region"
        aria-label="پخش صوتی"
      >
        <button
          type="button"
          className="global-audio-dock__play relative z-[1] inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center text-primary"
          onClick={togglePlayPause}
          disabled={playback?.isLoading}
          aria-label={playback?.isLoading ? "در حال بارگذاری" : playing ? "توقف" : "پخش"}
        >
          {playback?.isLoading ? (
            <span className={SPINNER_CLASS} aria-hidden />
          ) : playing ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className="global-audio-dock__text relative z-[1] flex min-w-0 flex-1 cursor-pointer items-baseline gap-1.5 text-start"
          onClick={handleOpenMessage}
          disabled={!nowPlaying.ticketId}
          title={nowPlaying.ticketId ? "رفتن به همین پیام صوتی" : undefined}
        >
          <span className="global-audio-dock__name overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-semibold text-slate-900 [[data-theme=dark]_&]:text-slate-100">
            {senderName}
          </span>
          <span className="global-audio-dock__time shrink-0 text-[11.5px] tabular-nums text-slate-500">
            · {formatTime(dockTime)} از {formatTime(duration)}
          </span>
        </button>
        <button
          type="button"
          className="global-audio-dock__speed relative z-[1] shrink-0 cursor-pointer rounded-full bg-primary/[0.08] px-2 py-0.5 text-[11.5px] font-semibold text-primary"
          onClick={cycleSpeed}
          title="تغییر سرعت پخش"
          aria-label={`سرعت پخش ${playbackSpeed}x`}
        >
          {playbackSpeed}x
        </button>
        <button
          type="button"
          className="global-audio-dock__close relative z-[1] inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center text-slate-500"
          onClick={stopPlayback}
          aria-label="بستن پخش صوتی"
          title="بستن"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
        <div
          ref={dockTrackRef}
          className={classNames(
            "global-audio-dock__seek group absolute inset-x-0 -bottom-3 h-6 cursor-pointer touch-none outline-none",
            dockScrubRatio != null && "global-audio-dock__seek--dragging"
          )}
          role="slider"
          tabIndex={0}
          aria-label="جای پخش پیام صوتی"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration || 0)}
          aria-valuenow={Math.round(dockTime || 0)}
          aria-valuetext={`${formatTime(dockTime)} از ${formatTime(duration)}`}
          onKeyDown={handleDockSeekKey}
          {...dockSeekProps}
        >
          <span
            className="global-audio-dock__progress pointer-events-none absolute inset-x-0 top-2.5 h-0.5 origin-right bg-primary transition-[height,top] duration-100 group-hover:top-[9.5px] group-hover:h-[3px] group-focus-visible:top-[9.5px] group-focus-visible:h-[3px] [.global-audio-dock__seek--dragging_&]:top-[9.5px] [.global-audio-dock__seek--dragging_&]:h-[3px]"
            style={{ transform: `scaleX(${dockRatio})` }}
            aria-hidden
          />
          <span
            className="global-audio-dock__thumb pointer-events-none absolute top-1.5 -mr-[5px] h-2.5 w-2.5 rounded-full bg-primary opacity-0 transition-opacity duration-100 group-hover:opacity-100 group-focus-visible:opacity-100 [.global-audio-dock__seek--dragging_&]:opacity-100"
            style={{ right: `${dockRatio * 100}%` }}
            aria-hidden
          />
        </div>
      </div>
    );
  }

  const isListBar = typeof className === "string" && className.includes("global-audio-player-bar--list");

  return (
    <div
      className={classNames(
        "global-audio-player-bar box-border mx-[10px] mb-2 flex w-[calc(100%-20px)] max-w-[calc(100%-20px)] items-center gap-[10px] rounded-[18px] border border-slate-900/[0.08] bg-white/95 py-[9px] ps-2 pe-[10px] shadow-card backdrop-blur-[18px]",
        "animate-[global-audio-player-bar-in_0.24s_ease-out]",
        "[[data-theme=dark]_&]:border-white/10 [[data-theme=dark]_&]:bg-slate-900/90",
        playing && "global-audio-player-bar--playing border-primary/20 [[data-theme=dark]_&]:border-blue-400/30",
        isListBar &&
          "[.chats-list-page_&]:sticky [.chats-list-page_&]:top-0 [.chats-list-page_&]:z-[12] [.chats-list-page_&]:mt-0 [.chats-list-page_&]:mb-1.5 [.chats-list-page_&]:w-full [.chats-list-page_&]:max-w-full [.chats-list-page_&]:rounded-t-none",
        className
      )}
      dir="rtl"
      role="region"
      aria-label="پخش صوتی"
    >
      <button
        type="button"
        className="global-audio-player-bar__identity flex min-w-0 max-w-[min(52vw,168px)] flex-[0_1_auto] cursor-pointer items-center gap-[10px] p-0 text-start text-inherit disabled:cursor-default min-[421px]:max-w-[min(46vw,200px)]"
        onClick={handleOpenChat}
        title={nowPlaying.ticketId ? "رفتن به گفتگو" : undefined}
        disabled={!nowPlaying.ticketId}
      >
        <span className="relative shrink-0">
          <UserAvatar
            remoteId={nowPlaying.senderRemoteId}
            fullName={senderName}
            avatarUrl={nowPlaying.senderAvatarUrl}
            className="global-audio-player-bar__avatar rounded-full shadow-[0_2px_8px_rgba(15,23,42,0.12)]"
            style={{ width: 38, height: 38, fontSize: 14 }}
          />
          {playing ? (
            <span
              className="pointer-events-none absolute -inset-[3px] animate-[global-audio-player-bar-ring_1.4s_ease-out_infinite] rounded-full border-2 border-primary/45"
              aria-hidden
            />
          ) : null}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5 overflow-hidden">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-bold leading-tight text-slate-900 [[data-theme=dark]_&]:text-slate-100">
              {senderName}
            </span>
            {playing ? (
              <span
                className="inline-flex h-3 shrink-0 items-end gap-0.5 [&>span]:block [&>span]:w-0.5 [&>span]:animate-[global-audio-player-bar-eq_0.9s_ease-in-out_infinite] [&>span]:rounded-full [&>span]:bg-primary [&>span:nth-child(1)]:h-1.5 [&>span:nth-child(2)]:h-2.5 [&>span:nth-child(2)]:[animation-delay:0.15s] [&>span:nth-child(3)]:h-[7px] [&>span:nth-child(3)]:[animation-delay:0.3s]"
                aria-hidden
              >
                <span />
                <span />
                <span />
              </span>
            ) : null}
          </span>
          {sentAtLabel ? (
            <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[11px] leading-[1.3] text-slate-500 [[data-theme=dark]_&]:text-slate-400">
              {sentAtLabel}
            </span>
          ) : null}
        </span>
      </button>

      <div className="flex min-w-[72px] flex-[1_1_auto] flex-col items-stretch justify-center gap-[5px] pt-0.5" dir="ltr">
        <div
          ref={progressTrackRef}
          className="relative -my-0.5 h-2 w-full cursor-pointer touch-none overflow-hidden rounded-full bg-primary/[0.14]"
          role="slider"
          aria-label="پیشرفت پخش"
          aria-valuemin={0}
          aria-valuemax={duration || 0}
          aria-valuenow={Math.round(displayTime)}
          {...seekPointerProps}
        >
          <div
            className="global-audio-player-bar__progress-fill h-full w-full origin-left rounded-[inherit] bg-gradient-to-r from-blue-400 to-primary shadow-[0_0_8px_rgba(56,97,251,0.35)] will-change-transform"
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>
        <span className="min-w-8 self-end text-right text-[11px] font-semibold tabular-nums text-slate-500 [[data-theme=dark]_&]:text-slate-400">
          {formatTime(displayTime)}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          className={classNames(BTN_BASE, "min-w-[34px] h-8 px-1.5 text-[11px] font-extrabold tracking-[-0.02em] text-primary hover:bg-primary/[0.14]")}
          onClick={cycleSpeed}
          title="تغییر سرعت پخش"
          aria-label={`سرعت پخش ${playbackSpeed}x`}
        >
          {playbackSpeed}x
        </button>
        <button
          type="button"
          className={classNames(
            "global-audio-player-bar__play",
            BTN_BASE,
            "h-9 w-9 min-[421px]:h-10 min-[421px]:w-10 bg-gradient-to-br text-primary shadow-[0_4px_14px_rgba(56,97,251,0.2)] hover:bg-primary/[0.14] active:scale-[0.96] disabled:cursor-wait disabled:opacity-60",
            playing ? "from-primary/[0.28] to-primary/[0.16]" : "from-primary/[0.18] to-primary/10"
          )}
          onClick={togglePlayPause}
          disabled={playback?.isLoading}
          aria-label={playback?.isLoading ? "در حال بارگذاری" : playing ? "توقف" : "پخش"}
        >
          {playback?.isLoading ? (
            <span className={SPINNER_CLASS} aria-hidden />
          ) : playing ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className={classNames(
            BTN_BASE,
            "h-8 w-8 text-slate-500 hover:bg-slate-900/[0.06] hover:text-neutral-900 [[data-theme=dark]_&]:hover:bg-white/[0.08] [[data-theme=dark]_&]:hover:text-slate-200"
          )}
          onClick={stopPlayback}
          aria-label="بستن پخش صوتی"
          title="بستن"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </div>
  );
}
