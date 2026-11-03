import { useRef, useEffect, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { fixMojibake } from "../utils/fixMojibake";
import { fetchAttachmentBlob } from "../utils/fetchAttachmentBlob";
import { toast } from "../utils/notifications";
import { toUserMessage } from "../utils/userMessage";
import classNames from "@/common/utils/classNames";
import { shareOrDownloadBlob } from "../utils/fileShare";
import FileShareButton from "./FileShareButton";
import CloseIcon from "@/common/components/icons/close";
import ChevronIcon from "@/common/components/icons/chevron";
import ThreeDotsIcon from "@/common/components/icons/threeDots";
import DownloadIcon from "../icons/DownloadIcon";
import PlayIcon from "../icons/PlayIcon";
import PauseIcon from "../icons/PauseIcon";
import VideoIcon from "../icons/VideoIcon";
import VolumeIcon from "../icons/VolumeIcon";
import VolumeMutedIcon from "../icons/VolumeMutedIcon";

const showErrorToast = (message) => {
  if (!message) return;
  toast.error(typeof message === "string" ? toUserMessage(message) : message, { duration: 3500 });
};

const TOOL_BTN =
  "fixed z-[10002] flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-black/50 text-white transition-[background-color,opacity] duration-200 enabled:hover:bg-black/60 enabled:active:bg-black/70 disabled:cursor-not-allowed disabled:opacity-45";
const NAV_BTN =
  "motion-interactive fixed top-1/2 z-[10001] flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/50 text-white transition-[background-color,opacity] duration-200 enabled:hover:bg-black/60 enabled:active:bg-black/70 disabled:cursor-not-allowed disabled:opacity-50 md:h-[50px] md:w-[50px]";
const TOP_POS = "top-[calc(12px+env(safe-area-inset-top,0px))] [html.app-native-shell_&]:top-[calc(18px+env(safe-area-inset-top,0px)+36px)]";
const PLAYER_ICON_BTN =
  "flex h-9 w-9 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-white transition-colors duration-[180ms] hover:bg-white/15 active:bg-white/20";

const OVERLAY_CLOSE_MS = 220;
const CONTROLS_HIDE_MS = 2800;

function formatVideoTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

function getDownloadFilename(attachment) {
  let filename = attachment?.name || attachment?.filename || "video";
  const candidateUrl = attachment?.url || attachment?.name;
  try {
    if (candidateUrl && typeof candidateUrl === "string" && candidateUrl.startsWith("http")) {
      const urlObj = new URL(candidateUrl);
      const urlFilename = urlObj.pathname.split("/").pop();
      if (urlFilename?.includes(".")) filename = urlFilename;
    }
  } catch {
    // ignore
  }
  if (filename.startsWith("http")) {
    try {
      filename = decodeURIComponent(new URL(filename).pathname.split("/").pop() || filename);
    } catch {
      // keep original
    }
  } else {
    try {
      filename = decodeURIComponent(filename);
    } catch {
      // keep original
    }
  }
  return fixMojibake(filename) || "video";
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export default function VideoModal({
  videos,
  currentIndex,
  onClose,
  onNext,
  onPrev,
  onOpenMessageActions,
}) {
  const videoRef = useRef(null);
  const overlayRef = useRef(null);
  const progressRef = useRef(null);
  const closeTimerRef = useRef(null);
  const controlsTimerRef = useRef(null);
  const currentVideo = videos[currentIndex];
  const src = currentVideo?.url || currentVideo?.name;

  const [overlayPhase, setOverlayPhase] = useState("entering");
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showControls, setShowControls] = useState(true);
  const [isDownloading, setIsDownloading] = useState(false);

  const canOpenMessageActions =
    typeof onOpenMessageActions === "function" &&
    currentVideo &&
    (currentVideo._messageId != null || currentVideo._messageKey != null);

  const requestClose = useCallback(() => {
    if (overlayPhase === "closing") return;
    videoRef.current?.pause();
    setOverlayPhase("closing");
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, OVERLAY_CLOSE_MS);
  }, [overlayPhase, onClose]);

  useEffect(() => {
    const frameId = requestAnimationFrame(() => setOverlayPhase("open"));
    return () => cancelAnimationFrame(frameId);
  }, []);

  useEffect(
    () => () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      if (controlsTimerRef.current) window.clearTimeout(controlsTimerRef.current);
    },
    []
  );

  const scheduleHideControls = useCallback(() => {
    if (controlsTimerRef.current) window.clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = window.setTimeout(() => {
      setShowControls(false);
    }, CONTROLS_HIDE_MS);
  }, []);

  const revealControls = useCallback(
    (autoHide = true) => {
      setShowControls(true);
      if (autoHide && isPlaying) scheduleHideControls();
    },
    [isPlaying, scheduleHideControls]
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !src) {
      setIsLoading(false);
      setHasError(!src);
      return undefined;
    }

    setIsLoading(true);
    setHasError(false);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setShowControls(true);

    el.load();
    const onCanPlay = () => {
      setIsLoading(false);
      el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      scheduleHideControls();
    };
    const onError = () => {
      setIsLoading(false);
      setHasError(true);
      setIsPlaying(false);
    };

    el.addEventListener("canplay", onCanPlay, { once: true });
    el.addEventListener("error", onError, { once: true });
    return () => {
      el.removeEventListener("canplay", onCanPlay);
      el.removeEventListener("error", onError);
      el.pause();
    };
  }, [currentIndex, src, scheduleHideControls]);

  useEffect(() => {
    overlayRef.current?.focus();
  }, []);

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) requestClose();
  };

  const handleContentClick = (e) => e.stopPropagation();

  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === "Escape") requestClose();
      // در راست‌به‌چپ، بعدی سمت چپ است
      else if (e.key === "ArrowLeft") onNext();
      else if (e.key === "ArrowRight") onPrev();
      else if (e.key === " " || e.key === "k") {
        e.preventDefault();
        const el = videoRef.current;
        if (!el) return;
        if (el.paused) {
          el.play().then(() => setIsPlaying(true)).catch(() => {});
        } else {
          el.pause();
          setIsPlaying(false);
        }
        revealControls(false);
      }
    },
    [requestClose, onNext, onPrev, revealControls]
  );

  const togglePlay = useCallback(
    (e) => {
      e?.stopPropagation();
      const el = videoRef.current;
      if (!el || hasError) return;
      if (el.paused) {
        el.play().then(() => {
          setIsPlaying(true);
          scheduleHideControls();
        }).catch(() => {});
      } else {
        el.pause();
        setIsPlaying(false);
        revealControls(false);
      }
    },
    [hasError, revealControls, scheduleHideControls]
  );

  const toggleMute = useCallback((e) => {
    e?.stopPropagation();
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setIsMuted(el.muted);
    revealControls(false);
  }, [revealControls]);

  const handleTimeUpdate = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    setCurrentTime(el.currentTime);
    if (el.duration && Number.isFinite(el.duration)) {
      setDuration(el.duration);
    }
  }, []);

  const handleLoadedMetadata = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (Number.isFinite(el.duration)) setDuration(el.duration);
  }, []);

  const handleProgressClick = useCallback(
    (e) => {
      e.stopPropagation();
      const el = videoRef.current;
      const bar = progressRef.current;
      if (!el || !bar || !duration) return;
      const rect = bar.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      el.currentTime = ratio * duration;
      setCurrentTime(el.currentTime);
      revealControls(false);
    },
    [duration, revealControls]
  );

  const handlePlayerSurfaceClick = useCallback(
    (e) => {
      if (e.target.closest(".video-player__center-play, .video-player__bottom-bar")) return;

      const el = videoRef.current;
      if (!el || hasError) return;

      if (isPlaying) {
        el.pause();
        setIsPlaying(false);
        revealControls(false);
        if (controlsTimerRef.current) window.clearTimeout(controlsTimerRef.current);
        return;
      }

      el.play()
        .then(() => {
          setIsPlaying(true);
          scheduleHideControls();
        })
        .catch(() => {});
    },
    [hasError, isPlaying, revealControls, scheduleHideControls]
  );

  const handleDownload = useCallback(async () => {
    if (!currentVideo || isDownloading || hasError) return;
    const filename = getDownloadFilename(currentVideo);
    setIsDownloading(true);
    try {
      const blob = await fetchAttachmentBlob(currentVideo);
      triggerBlobDownload(blob, filename);
    } catch {
      showErrorToast("دانلود ویدیو ممکن نبود.");
    } finally {
      setIsDownloading(false);
    }
  }, [currentVideo, isDownloading, hasError]);

  /** اشتراکِ خودِ ویدیو با همان نامِ دانلود. */
  const handleShare = useCallback(async () => {
    if (!currentVideo || hasError) return;
    const blob = await fetchAttachmentBlob(currentVideo);
    await shareOrDownloadBlob(blob, getDownloadFilename(currentVideo));
  }, [currentVideo, hasError]);

  let cleanName = currentVideo?.name || currentVideo?.filename || "ویدیو";
  if (typeof cleanName === "string" && cleanName.startsWith("http")) {
    try {
      const url = new URL(cleanName);
      cleanName = decodeURIComponent(url.pathname.split("/").pop());
    } catch {
      // keep original
    }
  } else {
    try {
      cleanName = decodeURIComponent(cleanName);
    } catch {
      // keep original
    }
  }
  cleanName = fixMojibake(cleanName);

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const content = (
    <div
      ref={overlayRef}
      className={classNames(
        "fixed inset-0 z-[10000] isolate flex cursor-pointer items-center justify-center bg-black/[0.92] p-2 opacity-0 transition-opacity duration-[220ms] md:p-3",
        overlayPhase !== "entering" && "opacity-100",
        overlayPhase === "closing" && "pointer-events-none"
      )}
      onClick={handleBackdropClick}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      role="dialog"
      aria-modal="true"
      aria-label="پخش ویدیو"
    >
      <button
        type="button"
        className={classNames(
          "motion-interactive",
          TOOL_BTN,
          TOP_POS,
          "end-[calc(12px+env(safe-area-inset-right,0px))]"
        )}
        onClick={(e) => {
          e.stopPropagation();
          requestClose();
        }}
        aria-label="بستن"
      >
        <CloseIcon className="h-5 w-5" aria-hidden />
      </button>

      {canOpenMessageActions && (
        <button
          type="button"
          className={classNames(
            "motion-interactive",
            TOOL_BTN,
            TOP_POS,
            "start-[calc(12px+env(safe-area-inset-left,0px))]"
          )}
          onClick={(e) => {
            e.stopPropagation();
            onOpenMessageActions(currentVideo, e);
          }}
          aria-label="گزینه‌های بیشتر"
          title="گزینه‌های بیشتر"
        >
          <ThreeDotsIcon className="h-[18px] w-1.5" />
        </button>
      )}

      <FileShareButton
        variant="overlay"
        iconSize={20}
        className="motion-interactive fixed bottom-[calc(16px+env(safe-area-inset-bottom,0px))] end-[calc(64px+env(safe-area-inset-right,0px))] z-[10002]"
        disabled={isLoading || hasError || !src}
        onShare={handleShare}
      />

      <button
        type="button"
        className={classNames(
          "motion-interactive",
          TOOL_BTN,
          "bottom-[calc(16px+env(safe-area-inset-bottom,0px))] end-[calc(16px+env(safe-area-inset-right,0px))]"
        )}
        onClick={(e) => {
          e.stopPropagation();
          handleDownload();
        }}
        disabled={isLoading || hasError || isDownloading || !src}
        aria-label="دانلود ویدیو"
        title="دانلود"
      >
        {isDownloading ? (
          <span className="h-5 w-5 animate-[spin_0.8s_linear_infinite] rounded-full border-2 border-white/25 border-t-white" aria-hidden />
        ) : (
          <DownloadIcon className="h-5 w-5" />
        )}
      </button>

      {videos.length > 1 && (
        <>
          <button
            type="button"
            className={classNames(NAV_BTN, "start-2.5 md:start-5")}
            onClick={(e) => {
              e.stopPropagation();
              onPrev();
            }}
            disabled={currentIndex <= 0}
            aria-label="ویدیوی قبلی"
          >
            <ChevronIcon dir="right" className="h-4 w-3" aria-hidden />
          </button>
          <button
            type="button"
            className={classNames(NAV_BTN, "end-2.5 md:end-5")}
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            disabled={currentIndex >= videos.length - 1}
            aria-label="ویدیوی بعدی"
          >
            <ChevronIcon dir="left" className="h-4 w-3" aria-hidden />
          </button>
        </>
      )}

      <div className="pointer-events-auto relative z-[2] flex max-h-[min(92dvh,100%)] w-[min(98vw,1200px)] cursor-default items-center justify-center" onClick={handleContentClick}>
        {src && !hasError ? (
          <div
            className="relative max-h-[min(88dvh,100%)] w-full overflow-hidden rounded-2xl bg-black"
            dir="ltr"
            onClick={handlePlayerSurfaceClick}
          >
            <video
              ref={videoRef}
              className="block max-h-[min(88dvh,100%)] w-full bg-black object-contain"
              src={src}
              playsInline
              preload="auto"
              muted={isMuted}
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={handleLoadedMetadata}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onWaiting={() => setIsLoading(true)}
              onPlaying={() => setIsLoading(false)}
              title={cleanName}
            />

            {isLoading && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25" aria-hidden>
                <span className="h-[42px] w-[42px] animate-[spin_0.8s_linear_infinite] rounded-full border-[3px] border-white/20 border-t-white" />
              </div>
            )}

            {!isPlaying && !isLoading && (
              <button
                type="button"
                className="video-player__center-play pointer-events-auto absolute inset-0 z-[4] m-auto flex h-16 w-16 cursor-pointer items-center justify-center rounded-full border-0 bg-black/50 text-white transition duration-[180ms] hover:bg-black/60 active:scale-[0.97] md:h-[72px] md:w-[72px]"
                onClick={togglePlay}
                aria-label="پخش"
              >
                <PlayIcon className="h-8 w-8" />
              </button>
            )}

            <div
              className={classNames(
                "pointer-events-none absolute inset-0 z-[2] flex flex-col justify-end opacity-0 transition-opacity duration-[220ms]",
                showControls && "opacity-100"
              )}
            >
              <div className="video-player__bottom-bar pointer-events-auto relative flex flex-row items-center gap-2 bg-black/50 px-3 pb-[calc(10px+env(safe-area-inset-bottom,0px))] pt-2.5 [direction:ltr] md:gap-2.5 md:px-4">
                <button
                  type="button"
                  className={PLAYER_ICON_BTN}
                  onClick={togglePlay}
                  aria-label={isPlaying ? "توقف" : "پخش"}
                >
                  {isPlaying ? (
                    <PauseIcon className="h-5 w-5" />
                  ) : (
                    <PlayIcon className="h-5 w-5" />
                  )}
                </button>

                <div
                  ref={progressRef}
                  className="flex h-5 min-w-0 flex-auto cursor-pointer items-center"
                  onClick={handleProgressClick}
                  role="slider"
                  aria-label="پیشرفت پخش"
                  aria-valuemin={0}
                  aria-valuemax={duration || 0}
                  aria-valuenow={currentTime}
                  tabIndex={0}
                >
                  <div className="relative h-1 w-full rounded-full bg-white/[0.22]">
                    <div
                      className="absolute inset-y-0 left-0 rounded-[inherit] bg-primary transition-[width] duration-[80ms] ease-linear"
                      style={{ width: `${progressPercent}%` }}
                    />
                    <div
                      className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
                      style={{ left: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                <span className="flex-none whitespace-nowrap text-xs tabular-nums text-white/90 [@media(max-width:768px)]:hidden">
                  {formatVideoTime(currentTime)} / {formatVideoTime(duration)}
                </span>

                <button
                  type="button"
                  className={PLAYER_ICON_BTN}
                  onClick={toggleMute}
                  aria-label={isMuted ? "صدا روشن" : "بی‌صدا"}
                >
                  {isMuted ? (
                    <VolumeMutedIcon className="h-5 w-5" />
                  ) : (
                    <VolumeIcon className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-[220px] min-w-[min(92vw,480px)] flex-col items-center justify-center gap-3 rounded-2xl bg-white/5 p-6">
            <div className="text-white/55" aria-hidden>
              <VideoIcon className="h-12 w-12" />
            </div>
            <span className="text-[15px] text-white/65">ویدیو در دسترس نیست</span>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(content, document.body)
    : content;
}
