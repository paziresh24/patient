import { useRef, useEffect, useState, useMemo, useCallback } from "react";
import { useWavesurfer } from "@wavesurfer/react";
import { useAudioPlayer, useSmoothPlaybackTime } from "../context/AudioPlayerContext";
import { usePointerSeek } from "../utils/usePointerSeek";
import AudioToTextIcon from "./AudioToTextIcon";
import UploadProgressRing from "./UploadProgressRing";
import { useAudioDuration } from "../utils/audioDurationProbe";
import { showErrorToast } from "../utils/notifications";
import FileShareButton from "./FileShareButton";

const formatTime = (seconds) => {
  if (seconds == null || isNaN(seconds) || !isFinite(seconds)) return "0:00";
  const mins = Math.floor(Number(seconds) / 60);
  const secs = Math.floor(Number(seconds) % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
};

const PLACEHOLDER_HEIGHTS = [
  32, 58, 44, 72, 38, 65, 48, 78, 42, 68, 52, 74, 36, 62, 46, 70, 40, 76, 50, 64, 34, 80, 54, 60,
  38, 72, 48, 66, 42, 75, 56, 70, 44, 62, 52, 78, 36, 68, 46, 74, 40, 64, 58, 72, 34, 76, 50, 66,
  44, 70, 48, 62, 38, 74, 54, 68, 42, 72, 46, 78, 50, 64, 36, 70, 52, 66, 44, 76, 48, 62, 40, 74,
  56, 68, 34, 72, 46, 64, 50, 78, 42, 70, 54, 66, 38, 76, 48, 72, 44, 68, 52, 62, 36, 74, 46, 70,
  40, 78, 58, 64, 42, 72, 50, 66, 44, 76, 48, 74,
];

/**
 * دکمه‌ی دانلود کنار پخش‌کننده. onDownload خودش فایل را می‌گیرد و ذخیره می‌کند،
 * این دکمه فقط حالت «در حال دانلود» و پیام خطا را نشان می‌دهد.
 */
function AudioDownloadButton({ onDownload }) {
  const [busy, setBusy] = useState(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  return (
    <button
      type="button"
      className="voice-audio-to-text-btn voice-audio-to-text-btn--icon voice-download-btn"
      onClick={async (e) => {
        e.stopPropagation();
        if (busy) return;
        setBusy(true);
        try {
          await onDownload();
        } catch (err) {
          showErrorToast(err?.userMessage || "دانلود فایل صوتی انجام نشد.");
        } finally {
          if (mountedRef.current) setBusy(false);
        }
      }}
      disabled={busy}
      aria-busy={busy || undefined}
      title="دانلود"
      aria-label={busy ? "در حال دانلود" : "دانلود"}
    >
      {busy ? <span className="voice-audio-to-text-spinner" aria-hidden /> : null}
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M12 4v11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M7 10l5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5 20h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

function RemoteAudioWaveformPlayer({
  attachmentKey,
  isPlaying,
  isLoading = false,
  currentTime = 0,
  duration = 0,
  durationFallbackSec = 0,
  onPlayPause,
  onSeek,
  showAudioToText = false,
  onAudioToText,
  audioToTextLoading = false,
  className = "",
  isActive = false,
  uploadProgress = null,
  onCancelUpload,
  probeUrl = "",
  onDownload,
  onShare,
  shareNeedsConfirm = false,
}) {
  const wrapperRef = useRef(null);
  // پیش از پخش، طول را از خودِ فایل بخوان تا «۰:۰۰» نشان داده نشود
  const probedDurationSec = useAudioDuration(
    probeUrl,
    !(duration > 0) && !(durationFallbackSec > 0)
  );
  const [placeholderBarCount, setPlaceholderBarCount] = useState(105);
  const smoothCurrentTime = useSmoothPlaybackTime(isActive, isPlaying);
  const displayDurationSec =
    duration > 0 ? duration : durationFallbackSec > 0 ? durationFallbackSec : probedDurationSec;
  const activeTime = isActive ? smoothCurrentTime : 0;
  const liveProgressRatio =
    displayDurationSec > 0 ? Math.min(1, Math.max(0, activeTime / displayDurationSec)) : 0;

  const handleSeek = useCallback(
    (ratio) => {
      if (!isActive) return;
      onSeek?.(ratio);
    },
    [isActive, onSeek]
  );

  const { scrubRatio, seekPointerProps } = usePointerSeek({
    enabled: isActive && displayDurationSec > 0 && typeof onSeek === "function",
    onSeek: handleSeek,
    elementRef: wrapperRef,
  });

  const progressRatio = scrubRatio ?? liveProgressRatio;

  useEffect(() => {
    if (!wrapperRef.current) return;
    const el = wrapperRef.current;
    const updateCount = () => {
      const w = el.offsetWidth || 0;
      setPlaceholderBarCount(Math.max(PLACEHOLDER_HEIGHTS.length, Math.floor(w / 2)));
    };
    updateCount();
    const ro = new ResizeObserver(updateCount);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const placeholderBars = useMemo(
    () =>
      Array.from({ length: placeholderBarCount }, (_, i) => PLACEHOLDER_HEIGHTS[i % PLACEHOLDER_HEIGHTS.length]),
    [placeholderBarCount]
  );

  const displayTimeSec =
    scrubRatio != null && displayDurationSec > 0
      ? scrubRatio * displayDurationSec
      : isActive && isPlaying
        ? smoothCurrentTime
        : displayDurationSec;

  const isUploading = typeof uploadProgress === "number";
  const uploadPercent = isUploading
    ? Math.min(100, Math.max(0, Number(uploadProgress) || 0))
    : 0;

  return (
    <div
      className={`compact-voice-player waveform-player-modern waveform-player-remote ${
        isActive ? "waveform-player-remote--active" : ""
      } ${isUploading ? "waveform-player-modern--uploading" : ""} ${className}`.trim()}
      dir="ltr"
    >
      {isUploading ? (
        <UploadProgressRing
          className="upload-progress-ring--inline upload-progress-ring--voice-slot"
          progress={uploadPercent}
          onCancel={onCancelUpload}
          size={34}
          strokeWidth={2.5}
        />
      ) : (
        <button
          type="button"
          className={`voice-play-btn ${isPlaying ? "playing" : ""} ${isLoading ? "voice-play-btn-loading" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            onPlayPause?.(attachmentKey);
          }}
          disabled={isLoading}
          aria-label={isLoading ? "در حال بارگذاری" : isPlaying ? "توقف" : "پخش"}
        >
          {isLoading ? (
            <span className="voice-play-btn-spinner" aria-hidden="true" />
          ) : isPlaying ? (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>
      )}

      <div className={`voice-track${isUploading ? " voice-track--uploading" : ""}`}>
        <div
          ref={wrapperRef}
          className={`audio-waveform-wrapper${isActive && typeof onSeek === "function" ? " audio-waveform-wrapper--seekable" : ""}`}
          {...(isActive && typeof onSeek === "function" ? seekPointerProps : {})}
          role={isActive && typeof onSeek === "function" ? "slider" : undefined}
          aria-label={isActive && typeof onSeek === "function" ? "پیشرفت پخش" : undefined}
          aria-valuemin={isActive && typeof onSeek === "function" ? 0 : undefined}
          aria-valuemax={isActive && typeof onSeek === "function" ? displayDurationSec : undefined}
          aria-valuenow={
            isActive && typeof onSeek === "function"
              ? Math.round(progressRatio * displayDurationSec)
              : undefined
          }
        >
          <div
            className="audio-waveform-placeholder audio-waveform-placeholder-bars"
            aria-hidden="true"
          >
            {placeholderBars.map((h, i) => (
              <span key={i} className="audio-waveform-placeholder-bar" style={{ height: `${h}%` }} />
            ))}
          </div>
          {isActive ? (
            <div
              className="waveform-player-remote__progress"
              style={{ transform: `scaleX(${progressRatio})` }}
              aria-hidden
            />
          ) : null}
        </div>
        {isUploading ? (
          <span
            className="voice-track__upload-fill"
            style={{ width: `${uploadPercent}%` }}
            aria-hidden
          />
        ) : null}
      </div>

      <span className="voice-time-info" dir="ltr">
        <span className="voice-time-display">{formatTime(displayTimeSec)}</span>
      </span>

      {(showAudioToText || typeof onDownload === "function" || typeof onShare === "function") && (
        <div className="voice-inline-actions">
          {typeof onDownload === "function" && <AudioDownloadButton onDownload={onDownload} />}
          {typeof onShare === "function" && (
            <FileShareButton onShare={onShare} confirmRecording={shareNeedsConfirm} />
          )}
          {showAudioToText && (
          <button
            type="button"
            className="voice-audio-to-text-btn voice-audio-to-text-btn--icon"
            onClick={() => onAudioToText?.(attachmentKey)}
            disabled={audioToTextLoading}
            title="تبدیل به متن و افزودن به پیام"
            aria-label="تبدیل به متن"
          >
            {audioToTextLoading ? (
              <>
                <span className="voice-audio-to-text-spinner" aria-hidden />
                <span className="audio-to-text-glyph" aria-hidden>آ</span>
              </>
            ) : (
              <AudioToTextIcon size={15} />
            )}
          </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function AudioWaveformPlayer({
  attachmentKey,
  url,
  isPlaying,
  onPlayPause,
  onReady,
  onError,
  onEnded,
  onPause,
  durationFallbackSec = 0,
  showAudioToText = false,
  onAudioToText,
  audioToTextLoading = false,
  className = "",
  remotePlayback = false,
  isActive = false,
  externalCurrentTime = 0,
  externalDuration = 0,
  externalIsLoading = false,
  uploadProgress = null,
  onCancelUpload,
  probeUrl = "",
  onDownload,
  onShare,
  shareNeedsConfirm = false,
}) {
  const { seekPlayback } = useAudioPlayer() || {};

  if (remotePlayback) {
    return (
      <RemoteAudioWaveformPlayer
        attachmentKey={attachmentKey}
        isPlaying={isPlaying}
        isLoading={externalIsLoading}
        currentTime={externalCurrentTime}
        duration={externalDuration}
        durationFallbackSec={durationFallbackSec}
        onPlayPause={onPlayPause}
        onSeek={isActive ? seekPlayback : undefined}
        showAudioToText={showAudioToText}
        onAudioToText={onAudioToText}
        audioToTextLoading={audioToTextLoading}
        className={className}
        isActive={isActive}
        uploadProgress={uploadProgress}
        onCancelUpload={onCancelUpload}
        probeUrl={probeUrl}
        onDownload={onDownload}
        onShare={onShare}
        shareNeedsConfirm={shareNeedsConfirm}
      />
    );
  }

  const containerRef = useRef(null);
  const wrapperRef = useRef(null);
  const [durationSec, setDurationSec] = useState(0);
  const [placeholderBarCount, setPlaceholderBarCount] = useState(105);

  const { wavesurfer, isReady, isPlaying: wsPlaying, currentTime } = useWavesurfer({
    container: containerRef,
    url: url || undefined,
    waveColor: "rgba(59, 130, 246, 0.35)",
    progressColor: "var(--color-primary, #3b82f6)",
    cursorColor: "var(--color-primary, #3b82f6)",
    cursorWidth: 1,
    height: 22,
    barWidth: 1,
    barGap: 1,
    barRadius: 1,
    normalize: true,
    interact: true,
  });

  const isPlaceholder = !url;
  const isLoading = url && !isReady;

  useEffect(() => {
    if (isReady && wavesurfer) {
      const d = wavesurfer.getDuration();
      if (typeof d === "number" && !Number.isNaN(d)) {
        setDurationSec(d);
      }
      onReady?.(attachmentKey, wavesurfer);
      return () => {
        onReady?.(attachmentKey, null);
      };
    }
  }, [isReady, wavesurfer, attachmentKey, onReady]);

  useEffect(() => {
    if (!wavesurfer) return;
    const isAbortError = (e) =>
      e?.name === "AbortError" || (e?.message && String(e.message).toLowerCase().includes("abort"));
    const handleError = (err) => {
      if (isAbortError(err)) return;
      console.error("[AudioWaveformPlayer] خطا در پخش/بارگذاری فایل صوتی", {
        attachmentKey,
        url: url?.substring?.(0, 80) + (url?.length > 80 ? "…" : ""),
        errorMessage: err?.message,
      });
      onError?.(err);
    };
    const handleFinish = () => {
      onEnded?.(attachmentKey);
    };
    const handlePause = () => {
      onPause?.(attachmentKey);
    };
    wavesurfer.on("error", handleError);
    wavesurfer.on("finish", handleFinish);
    wavesurfer.on("pause", handlePause);
    return () => {
      wavesurfer.un("error", handleError);
      wavesurfer.un("finish", handleFinish);
      wavesurfer.un("pause", handlePause);
    };
  }, [wavesurfer, onError, onEnded, onPause, attachmentKey, url]);

  const displayDurationSec = durationSec > 0 ? durationSec : durationFallbackSec;
  const playing = wsPlaying ?? isPlaying;

  const placeholderHeights = useMemo(() => PLACEHOLDER_HEIGHTS, []);

  useEffect(() => {
    if (!wrapperRef.current) return;
    const el = wrapperRef.current;
    const updateCount = () => {
      const w = el.offsetWidth || 0;
      const barWidth = 1;
      const gap = 1;
      const count = Math.max(placeholderHeights.length, Math.floor(w / (barWidth + gap)));
      setPlaceholderBarCount(count);
      if (wavesurfer && typeof wavesurfer.resize === "function") {
        try {
          wavesurfer.resize();
        } catch {
          // ignore resize while unmounting
        }
      }
    };
    updateCount();
    const ro = new ResizeObserver(updateCount);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isPlaceholder, placeholderHeights.length, wavesurfer]);

  const placeholderBars = useMemo(() => {
    return Array.from({ length: placeholderBarCount }, (_, i) => placeholderHeights[i % placeholderHeights.length]);
  }, [placeholderBarCount, placeholderHeights]);

  const displayTimeSec =
    !isPlaceholder && !isLoading && playing
      ? currentTime ?? 0
      : displayDurationSec;

  return (
    <div
      className={`compact-voice-player waveform-player-modern ${
        isPlaceholder ? "waveform-player-placeholder" : ""
      } ${className}`.trim()}
      dir="ltr"
    >
      <button
        type="button"
        className={`voice-play-btn ${playing ? "playing" : ""} ${
          isLoading ? "voice-play-btn-loading" : ""
        }`}
        onClick={(e) => {
          e.stopPropagation();
          onPlayPause?.(attachmentKey);
        }}
        disabled={isLoading}
        aria-label={
          isLoading ? "در حال بارگذاری" : playing ? "توقف" : isPlaceholder ? "پخش (بارگذاری فایل)" : "پخش"
        }
      >
        {isLoading ? (
          <span className="voice-play-btn-spinner" aria-hidden="true" />
        ) : playing ? (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <rect x="6" y="4" width="4" height="16" rx="1" />
            <rect x="14" y="4" width="4" height="16" rx="1" />
          </svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d="M8 5v14l11-7z" />
          </svg>
        )}
      </button>

      <div className="voice-track">
        <div ref={wrapperRef} className="audio-waveform-wrapper">
          <div ref={containerRef} className="audio-waveform-container" />
          {isPlaceholder && (
            <div
              className="audio-waveform-placeholder audio-waveform-placeholder-bars"
              aria-hidden="true"
            >
              {placeholderBars.map((h, i) => (
                <span key={i} className="audio-waveform-placeholder-bar" style={{ height: `${h}%` }} />
              ))}
            </div>
          )}
        </div>
      </div>

      <span className="voice-time-info" dir="ltr">
        {isPlaceholder || isLoading ? (
          <span className="voice-time-placeholder">—:——</span>
        ) : (
          <span className="voice-time-display">{formatTime(displayTimeSec)}</span>
        )}
      </span>

      {(showAudioToText || typeof onDownload === "function" || typeof onShare === "function") && (
        <div className="voice-inline-actions">
          {typeof onDownload === "function" && <AudioDownloadButton onDownload={onDownload} />}
          {typeof onShare === "function" && (
            <FileShareButton onShare={onShare} confirmRecording={shareNeedsConfirm} />
          )}
          {showAudioToText && (
          <button
            type="button"
            className="voice-audio-to-text-btn voice-audio-to-text-btn--icon"
            onClick={() => onAudioToText?.(attachmentKey)}
            disabled={audioToTextLoading}
            title="تبدیل به متن و افزودن به پیام"
            aria-label="تبدیل به متن"
          >
            {audioToTextLoading ? (
              <>
                <span className="voice-audio-to-text-spinner" aria-hidden />
                <span className="audio-to-text-glyph" aria-hidden>آ</span>
              </>
            ) : (
              <AudioToTextIcon size={15} />
            )}
          </button>
          )}
        </div>
      )}
    </div>
  );
}
