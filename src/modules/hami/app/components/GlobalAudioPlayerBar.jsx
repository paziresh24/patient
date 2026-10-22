import { useEffect, useCallback, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAudioPlayer, useSmoothPlaybackTime } from "../context/AudioPlayerContext";
import { usePointerSeek } from "../utils/usePointerSeek";
import UserAvatar from "./UserAvatar";
import { formatMessageDisplayTime } from "../utils/persianDate";
import "./GlobalAudioPlayerBar.css";
import { betaDockPlayerEnabled } from "../utils/betaDockPlayer";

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
        className={`global-audio-dock${playing ? " global-audio-dock--playing" : ""} ${className}`.trim()}
        dir="rtl"
        role="region"
        aria-label="پخش صوتی"
      >
        <button
          type="button"
          className="global-audio-dock__play"
          onClick={togglePlayPause}
          disabled={playback?.isLoading}
          aria-label={playback?.isLoading ? "در حال بارگذاری" : playing ? "توقف" : "پخش"}
        >
          {playback?.isLoading ? (
            <span className="global-audio-player-bar__spinner" aria-hidden />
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
          className="global-audio-dock__text"
          onClick={handleOpenMessage}
          disabled={!nowPlaying.ticketId}
          title={nowPlaying.ticketId ? "رفتن به همین پیام صوتی" : undefined}
        >
          <span className="global-audio-dock__name">{senderName}</span>
          <span className="global-audio-dock__time">
            · {formatTime(dockTime)} از {formatTime(duration)}
          </span>
        </button>
        <button
          type="button"
          className="global-audio-dock__speed"
          onClick={cycleSpeed}
          title="تغییر سرعت پخش"
          aria-label={`سرعت پخش ${playbackSpeed}x`}
        >
          {playbackSpeed}x
        </button>
        <button
          type="button"
          className="global-audio-dock__close"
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
          className={`global-audio-dock__seek${dockScrubRatio != null ? " global-audio-dock__seek--dragging" : ""}`}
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
          <span className="global-audio-dock__progress" style={{ transform: `scaleX(${dockRatio})` }} aria-hidden />
          <span className="global-audio-dock__thumb" style={{ right: `${dockRatio * 100}%` }} aria-hidden />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`global-audio-player-bar${playing ? " global-audio-player-bar--playing" : ""} ${className}`.trim()}
      dir="rtl"
      role="region"
      aria-label="پخش صوتی"
    >
      <button
        type="button"
        className="global-audio-player-bar__identity"
        onClick={handleOpenChat}
        title={nowPlaying.ticketId ? "رفتن به گفتگو" : undefined}
        disabled={!nowPlaying.ticketId}
      >
        <span className="global-audio-player-bar__avatar-wrap">
          <UserAvatar
            remoteId={nowPlaying.senderRemoteId}
            fullName={senderName}
            avatarUrl={nowPlaying.senderAvatarUrl}
            className="global-audio-player-bar__avatar"
            style={{ width: 38, height: 38, fontSize: 14 }}
          />
          {playing ? (
            <span className="global-audio-player-bar__live-ring" aria-hidden />
          ) : null}
        </span>
        <span className="global-audio-player-bar__identity-text">
          <span className="global-audio-player-bar__sender-row">
            <span className="global-audio-player-bar__sender-name">{senderName}</span>
            {playing ? (
              <span className="global-audio-player-bar__live-bars" aria-hidden>
                <span />
                <span />
                <span />
              </span>
            ) : null}
          </span>
          {sentAtLabel ? (
            <span className="global-audio-player-bar__sent-at">{sentAtLabel}</span>
          ) : null}
        </span>
      </button>

      <div className="global-audio-player-bar__playback" dir="ltr">
        <div
          ref={progressTrackRef}
          className="global-audio-player-bar__progress-track global-audio-player-bar__progress-track--seekable"
          role="slider"
          aria-label="پیشرفت پخش"
          aria-valuemin={0}
          aria-valuemax={duration || 0}
          aria-valuenow={Math.round(displayTime)}
          {...seekPointerProps}
        >
          <div
            className="global-audio-player-bar__progress-fill"
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>
        <span className="global-audio-player-bar__time">{formatTime(displayTime)}</span>
      </div>

      <div className="global-audio-player-bar__controls">
        <button
          type="button"
          className="global-audio-player-bar__speed"
          onClick={cycleSpeed}
          title="تغییر سرعت پخش"
          aria-label={`سرعت پخش ${playbackSpeed}x`}
        >
          {playbackSpeed}x
        </button>
        <button
          type="button"
          className={`global-audio-player-bar__play${playing ? " global-audio-player-bar__play--playing" : ""}`}
          onClick={togglePlayPause}
          disabled={playback?.isLoading}
          aria-label={playback?.isLoading ? "در حال بارگذاری" : playing ? "توقف" : "پخش"}
        >
          {playback?.isLoading ? (
            <span className="global-audio-player-bar__spinner" aria-hidden />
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
          className="global-audio-player-bar__close"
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
