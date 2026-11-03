import { useRef, useEffect, useState, useMemo, useCallback } from "react";
import { useWavesurfer } from "@wavesurfer/react";
import { useAudioPlayer, useSmoothPlaybackTime } from "../context/AudioPlayerContext";
import { usePointerSeek } from "../utils/usePointerSeek";
import AudioToTextIcon from "./AudioToTextIcon";
import UploadProgressRing from "./UploadProgressRing";
import { useAudioDuration } from "../utils/audioDurationProbe";
import { toast } from "../utils/notifications";
import { toUserMessage } from "../utils/userMessage";
import classNames from "@/common/utils/classNames";
import FileShareButton from "./FileShareButton";
import DownloadIcon from "../icons/DownloadIcon";
import PlayIcon from "../icons/PlayIcon";
import PauseIcon from "../icons/PauseIcon";

const showErrorToast = (message) => {
  if (!message) return;
  toast.error(typeof message === "string" ? toUserMessage(message) : message, { duration: 3500 });
};

/* compact-voice-player stays a class: MessageList.jsx closest() uses it to skip the actions menu */
const PLAYER_ROOT =
  "compact-voice-player relative flex w-full min-w-[210px] max-w-full items-start gap-[11.7px] rounded-none border-0 bg-transparent p-0 shadow-none";
const PLAY_BTN =
  "m-0 box-border flex h-11 w-11 min-w-11 shrink-0 cursor-pointer select-none appearance-none items-center justify-center rounded-full border-0 bg-primary p-0 text-white shadow-none transition [-webkit-tap-highlight-color:transparent] [touch-action:manipulation] enabled:hover:bg-primary/90 enabled:active:scale-[0.94] disabled:cursor-wait disabled:opacity-70";
const PLAY_SPINNER =
  "inline-block h-3 w-3 animate-[spin_0.6s_linear_infinite] rounded-full border-2 border-white/40 border-t-white";
const TRACK = "voice-track mt-1.5 flex min-w-[56px] flex-[1_1_56px] flex-col items-stretch gap-[7px] md:min-w-[72px] md:basis-[72px]";
const WAVE_WRAPPER = "relative h-4 min-h-4 w-full min-w-0 flex-none overflow-hidden rounded";
const PLACEHOLDER_BARS_BOX =
  "absolute inset-0 box-border flex h-full min-h-4 items-center justify-start gap-px overflow-hidden rounded p-0";
const PLACEHOLDER_BAR = "min-h-[2px] w-[2px] shrink-0 rounded-[1px] bg-blue-500/35";
const TIME_INFO =
  "voice-time-info shrink-0 text-left text-[13px] font-normal leading-4 text-slate-400 [.message-item--owner_&]:text-blue-500";
const INLINE_ACTIONS = "inline-flex shrink-0 items-center gap-1 self-start";
const ACTION_BTN =
  // Telegram: a small tinted rounded square next to the waveform
  "relative inline-flex h-6 w-[30px] min-w-[30px] cursor-pointer items-center justify-center gap-0 rounded-[8px] border-0 bg-primary/10 p-0 font-[inherit] text-primary transition-colors enabled:hover:bg-primary/15 enabled:active:bg-primary/20 disabled:cursor-progress disabled:bg-transparent [&_svg]:shrink-0";
const ACTION_SPINNER =
  "absolute inset-0 animate-[spin_1.2s_linear_infinite] rounded-full border-[1.5px] border-dashed border-primary";
const GLYPH = "inline-flex items-center gap-px font-bold leading-none";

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
      className={ACTION_BTN}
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
      {busy ? <span className={ACTION_SPINNER} aria-hidden /> : null}
      <DownloadIcon className="h-4 w-4" />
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
      className={classNames(PLAYER_ROOT, isUploading && "waveform-player-modern--uploading [&_.voice-time-display]:font-semibold [&_.voice-time-display]:text-primary", className)}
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
          className={classNames(
            PLAY_BTN,
            isLoading && "disabled:opacity-90"
          )}
          onClick={(e) => {
            e.stopPropagation();
            onPlayPause?.(attachmentKey);
          }}
          disabled={isLoading}
          aria-label={isLoading ? "در حال بارگذاری" : isPlaying ? "توقف" : "پخش"}
        >
          {isLoading ? (
            <span className={PLAY_SPINNER} aria-hidden="true" />
          ) : isPlaying ? (
            <PauseIcon className="h-7 w-7" />
          ) : (
            <PlayIcon className="h-7 w-7" />
          )}
        </button>
      )}

      <div className={classNames(TRACK, isUploading && "voice-track--uploading relative")}>
        <div
          ref={wrapperRef}
          className={classNames(WAVE_WRAPPER, isActive && typeof onSeek === "function" && "cursor-pointer touch-none")}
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
          <div className={PLACEHOLDER_BARS_BOX} aria-hidden="true">
            {placeholderBars.map((h, i) => (
              <span key={i} className={PLACEHOLDER_BAR} style={{ height: `${h}%` }} />
            ))}
          </div>
          {isActive ? (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 w-full origin-left rounded-[4px] bg-blue-500/[0.14] will-change-transform"
              style={{ transform: `scaleX(${progressRatio})` }}
              aria-hidden
            />
          ) : null}
        </div>
        {isUploading ? (
          <span
            className="voice-track__upload-fill pointer-events-none absolute bottom-0 start-0 h-0.5 rounded-full bg-primary transition-[width] duration-150 ease-linear"
            style={{ width: `${uploadPercent}%` }}
            aria-hidden
          />
        ) : null}
        <span className={TIME_INFO} dir="ltr">
          <span className="voice-time-display tabular-nums">{formatTime(displayTimeSec)}</span>
        </span>
      </div>

      {(showAudioToText || typeof onDownload === "function" || typeof onShare === "function") && (
        <div className={INLINE_ACTIONS}>
          {typeof onDownload === "function" && <AudioDownloadButton onDownload={onDownload} />}
          {typeof onShare === "function" && (
            <FileShareButton onShare={onShare} confirmRecording={shareNeedsConfirm} />
          )}
          {showAudioToText && (
          <button
            type="button"
            className={ACTION_BTN}
            onClick={() => onAudioToText?.(attachmentKey)}
            disabled={audioToTextLoading}
            title="تبدیل به متن و افزودن به پیام"
            aria-label="تبدیل به متن"
          >
            {audioToTextLoading ? (
              <>
                <span className={ACTION_SPINNER} aria-hidden />
                <span className={GLYPH} aria-hidden>آ</span>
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
    height: 16,
    barWidth: 2,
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
      const barWidth = 2;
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
      className={classNames(PLAYER_ROOT, className)}
      dir="ltr"
    >
      <button
        type="button"
        className={classNames(PLAY_BTN, isLoading && "disabled:opacity-90")}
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
          <span className={PLAY_SPINNER} aria-hidden="true" />
        ) : playing ? (
          <PauseIcon className="h-7 w-7" />
        ) : (
          <PlayIcon className="h-7 w-7" />
        )}
      </button>

      <div className={TRACK}>
        <div ref={wrapperRef} className={WAVE_WRAPPER}>
          <div ref={containerRef} className="h-full min-h-[22px] w-full overflow-hidden rounded" />
          {isPlaceholder && (
            <div className={PLACEHOLDER_BARS_BOX} aria-hidden="true">
              {placeholderBars.map((h, i) => (
                <span key={i} className={PLACEHOLDER_BAR} style={{ height: `${h}%` }} />
              ))}
            </div>
          )}
        </div>
        <span className={TIME_INFO} dir="ltr">
          {isPlaceholder || isLoading ? (
            <span className="tabular-nums text-slate-400">—:——</span>
          ) : (
            <span className="voice-time-display tabular-nums">{formatTime(displayTimeSec)}</span>
          )}
        </span>
      </div>

      {(showAudioToText || typeof onDownload === "function" || typeof onShare === "function") && (
        <div className={INLINE_ACTIONS}>
          {typeof onDownload === "function" && <AudioDownloadButton onDownload={onDownload} />}
          {typeof onShare === "function" && (
            <FileShareButton onShare={onShare} confirmRecording={shareNeedsConfirm} />
          )}
          {showAudioToText && (
          <button
            type="button"
            className={ACTION_BTN}
            onClick={() => onAudioToText?.(attachmentKey)}
            disabled={audioToTextLoading}
            title="تبدیل به متن و افزودن به پیام"
            aria-label="تبدیل به متن"
          >
            {audioToTextLoading ? (
              <>
                <span className={ACTION_SPINNER} aria-hidden />
                <span className={GLYPH} aria-hidden>آ</span>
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
