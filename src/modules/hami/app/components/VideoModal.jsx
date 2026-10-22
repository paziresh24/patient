import { useRef, useEffect, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { fixMojibake } from "../utils/fixMojibake";
import { fetchAttachmentBlob } from "../utils/fetchAttachmentBlob";
import { showErrorToast } from "../utils/notifications";
import { shareOrDownloadBlob } from "../utils/fileShare";
import FileShareButton from "./FileShareButton";
import "./VideoModal.css";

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
      else if (e.key === "ArrowRight") onNext();
      else if (e.key === "ArrowLeft") onPrev();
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
      className={`video-modal-overlay video-modal-overlay--${overlayPhase}`}
      onClick={handleBackdropClick}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      role="dialog"
      aria-modal="true"
      aria-label="پخش ویدیو"
    >
      <button
        type="button"
        className="video-modal-toolbar-btn video-modal-close motion-interactive"
        onClick={(e) => {
          e.stopPropagation();
          requestClose();
        }}
        aria-label="بستن"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M6 6L18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>

      {canOpenMessageActions && (
        <button
          type="button"
          className="video-modal-toolbar-btn video-modal-more motion-interactive"
          onClick={(e) => {
            e.stopPropagation();
            onOpenMessageActions(currentVideo, e);
          }}
          aria-label="گزینه‌های بیشتر"
          title="گزینه‌های بیشتر"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
            <circle cx="12" cy="5" r="1.75" fill="currentColor" />
            <circle cx="12" cy="12" r="1.75" fill="currentColor" />
            <circle cx="12" cy="19" r="1.75" fill="currentColor" />
          </svg>
        </button>
      )}

      <FileShareButton
        variant="overlay"
        iconSize={20}
        className="video-modal-toolbar-btn video-modal-share motion-interactive"
        disabled={isLoading || hasError || !src}
        onShare={handleShare}
      />

      <button
        type="button"
        className="video-modal-toolbar-btn video-modal-download motion-interactive"
        onClick={(e) => {
          e.stopPropagation();
          handleDownload();
        }}
        disabled={isLoading || hasError || isDownloading || !src}
        aria-label="دانلود ویدیو"
        title="دانلود"
      >
        {isDownloading ? (
          <span className="video-modal-download-spinner" aria-hidden />
        ) : (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M7 10L12 15L17 10"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M12 15V3"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </button>

      {videos.length > 1 && (
        <>
          <button
            type="button"
            className="video-modal-nav prev-button motion-interactive"
            onClick={(e) => {
              e.stopPropagation();
              onPrev();
            }}
            disabled={currentIndex <= 0}
            aria-label="ویدیوی قبلی"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M15 18L9 12L15 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
          <button
            type="button"
            className="video-modal-nav next-button motion-interactive"
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            disabled={currentIndex >= videos.length - 1}
            aria-label="ویدیوی بعدی"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </>
      )}

      <div className="video-modal-stage" onClick={handleContentClick}>
        {src && !hasError ? (
          <div
            className={`video-player${showControls ? " video-player--controls-visible" : ""}`}
            dir="ltr"
            onClick={handlePlayerSurfaceClick}
          >
            <video
              ref={videoRef}
              className="video-player__media"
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
              <div className="video-player__loading" aria-hidden>
                <span className="video-player__spinner" />
              </div>
            )}

            {!isPlaying && !isLoading && (
              <button
                type="button"
                className="video-player__center-play"
                onClick={togglePlay}
                aria-label="پخش"
              >
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path d="M8 5v14l13-7.5L8 5z" fill="currentColor" />
                </svg>
              </button>
            )}

            <div className="video-player__chrome">
              <div className="video-player__top-fade" aria-hidden />
              <div className="video-player__bottom-bar">
                <button
                  type="button"
                  className="video-player__icon-btn"
                  onClick={togglePlay}
                  aria-label={isPlaying ? "توقف" : "پخش"}
                >
                  {isPlaying ? (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                      <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
                      <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
                    </svg>
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                      <path d="M8 5v14l11-7L8 5z" fill="currentColor" />
                    </svg>
                  )}
                </button>

                <div
                  ref={progressRef}
                  className="video-player__progress"
                  onClick={handleProgressClick}
                  role="slider"
                  aria-label="پیشرفت پخش"
                  aria-valuemin={0}
                  aria-valuemax={duration || 0}
                  aria-valuenow={currentTime}
                  tabIndex={0}
                >
                  <div className="video-player__progress-track">
                    <div
                      className="video-player__progress-fill"
                      style={{ width: `${progressPercent}%` }}
                    />
                    <div
                      className="video-player__progress-thumb"
                      style={{ left: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                <span className="video-player__time">
                  {formatVideoTime(currentTime)} / {formatVideoTime(duration)}
                </span>

                <button
                  type="button"
                  className="video-player__icon-btn"
                  onClick={toggleMute}
                  aria-label={isMuted ? "صدا روشن" : "بی‌صدا"}
                >
                  {isMuted ? (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                      <path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor" />
                      <path d="M16 9l5 5M21 9l-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                      <path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor" />
                      <path d="M15.5 8.5a5 5 0 010 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                      <path d="M18 6a8 8 0 010 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="video-modal-placeholder">
            <div className="video-modal-placeholder-icon" aria-hidden>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none">
                <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="2" />
                <path d="M10 9l6 3-6 3V9z" fill="currentColor" />
              </svg>
            </div>
            <span className="video-modal-placeholder-text">ویدیو در دسترس نیست</span>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(content, document.body)
    : content;
}
