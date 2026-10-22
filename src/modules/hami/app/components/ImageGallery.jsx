import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { fixMojibake } from "../utils/fixMojibake";
import { getCachedImage, setCachedImage } from "../utils/imageCache";
import { fetchAttachmentBlob, getHttpSourceUrl } from "../utils/fetchAttachmentBlob";
import toast from "react-hot-toast";
import { toUserMessage } from "../utils/userMessage";
import classNames from "@/common/utils/classNames";
import { shareOrDownloadBlob } from "../utils/fileShare";
import FileShareButton from "./FileShareButton";

const showErrorToast = (message) => {
  if (!message) return;
  toast.error(typeof message === "string" ? toUserMessage(message) : message, { duration: 3500 });
};

/* Marker classes are kept where styles/motion.css (entry/exit animations, thumb fade) or FileShareButton.css look them up. */
const NATIVE = "[html.app-native-shell_&]";
const ROUND_BTN =
  "z-[10002] flex cursor-pointer items-center justify-center rounded-full border-2 border-white/30 bg-black/55 text-white shadow-[0_2px_12px_rgba(0,0,0,0.5)] transition-[background-color,border-color,opacity] duration-200 hover:border-white/50 hover:bg-black/70 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-white/30 disabled:hover:bg-black/55 [&_svg]:drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]";
const NAV_BTN =
  "fixed top-1/2 z-[10001] flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 border-white/30 bg-black/55 text-white shadow-[0_2px_16px_rgba(0,0,0,0.5)] transition-[background-color,opacity,border-color] duration-200 enabled:hover:border-white/50 enabled:hover:bg-black/70 disabled:cursor-not-allowed disabled:opacity-50 md:h-[50px] md:w-[50px] [&_svg]:drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]";

function getDownloadFilename(attachment) {
  let filename = attachment?.name || attachment?.filename || "image";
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
  return fixMojibake(filename) || "image";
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

const MIN_SCALE = 0.5;
const MAX_SCALE = 5;
const ZOOM_STEP = 0.25;
const SWIPE_THRESHOLD_PX = 50;
const GALLERY_CLOSE_MS = 220;

const getTouchDistance = (t1, t2) =>
  Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

const getTouchCenter = (t1, t2) => ({
  x: (t1.clientX + t2.clientX) / 2,
  y: (t1.clientY + t2.clientY) / 2,
});

export default function ImageGallery({
  images,
  currentIndex,
  onClose,
  onNext,
  onPrev,
  onOpenMessageActions,
}) {
  const currentImage = images[currentIndex];
  const canOpenMessageActions =
    typeof onOpenMessageActions === "function" &&
    currentImage &&
    (currentImage._messageId != null || currentImage._messageKey != null);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [imageRevealed, setImageRevealed] = useState(false);
  const [overlayPhase, setOverlayPhase] = useState("entering");
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const galleryRef = useRef(null);
  const zoomWrapperRef = useRef(null);
  const galleryImageRef = useRef(null);
  const lastPinchDistRef = useRef(null);
  const lastPinchScaleRef = useRef(1);
  const lastPanRef = useRef({ x: 0, y: 0 });
  const lastTouchCenterRef = useRef(null);
  const positionRef = useRef({ x: 0, y: 0 });
  const isPanningRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const swipeStartXRef = useRef(null);
  const lastTouchXRef = useRef(null);
  const isSwipeGestureRef = useRef(false);
  const overlayTouchStartedRef = useRef(false);
  const ownedBlobUrlRef = useRef(null);
  const currentImageBlobRef = useRef(null);
  const closeTimerRef = useRef(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [resolvedSrc, setResolvedSrc] = useState(null);
  positionRef.current = position;
  const currentIndexRef = useRef(currentIndex);
  currentIndexRef.current = currentIndex;

  const requestClose = useCallback(() => {
    if (overlayPhase === "closing") return;
    setOverlayPhase("closing");
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, GALLERY_CLOSE_MS);
  }, [overlayPhase, onClose]);

  useEffect(() => {
    const frameId = requestAnimationFrame(() => setOverlayPhase("open"));
    return () => cancelAnimationFrame(frameId);
  }, []);

  useEffect(
    () => () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
      }
    },
    []
  );

  const resetZoom = useCallback(() => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    resetZoom();
  }, [currentIndex, resetZoom]);

  useEffect(() => {
    let cancelled = false;
    setImageLoadFailed(false);
    setIsLoading(true);
    setImageRevealed(false);
    setResolvedSrc(null);
    currentImageBlobRef.current = null;

    if (ownedBlobUrlRef.current) {
      URL.revokeObjectURL(ownedBlobUrlRef.current);
      ownedBlobUrlRef.current = null;
    }

    const img = images[currentIndex];
    if (!img) {
      setIsLoading(false);
      return () => {
        cancelled = true;
      };
    }

    const raw = img.url || img.name;
    if (!raw) {
      setIsLoading(false);
      return () => {
        cancelled = true;
      };
    }

    if (String(raw).startsWith("blob:")) {
      fetch(raw)
        .then((response) => response.blob())
        .then((blob) => {
          if (!cancelled) currentImageBlobRef.current = blob;
        })
        .catch(() => {});
      setResolvedSrc(raw);
      return () => {
        cancelled = true;
      };
    }

    (async () => {
      try {
        const cached = await getCachedImage(img);
        if (cancelled) return;
        if (cached?.blob) {
          currentImageBlobRef.current = cached.blob;
          const url = URL.createObjectURL(cached.blob);
          ownedBlobUrlRef.current = url;
          setResolvedSrc(url);
          return;
        }
      } catch {
        // fall through to network
      }
      if (cancelled) return;
      const httpUrl = getHttpSourceUrl(img);
      if (httpUrl) {
        setResolvedSrc(httpUrl);
      } else {
        setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentIndex, images]);

  const revealLoadedImage = useCallback(() => {
    setIsLoading(false);
    requestAnimationFrame(() => setImageRevealed(true));
  }, []);

  useEffect(() => {
    const img = galleryImageRef.current;
    if (!img || !resolvedSrc || imageLoadFailed) return;
    if (img.complete && img.naturalWidth > 0) {
      revealLoadedImage();
    }
  }, [resolvedSrc, imageLoadFailed, currentIndex, revealLoadedImage]);

  useEffect(
    () => () => {
      if (ownedBlobUrlRef.current) {
        URL.revokeObjectURL(ownedBlobUrlRef.current);
        ownedBlobUrlRef.current = null;
      }
    },
    []
  );

  useEffect(() => {
    galleryRef.current?.focus();
  }, []);

  const handleBackdropClick = (e) => {
    e.stopPropagation();
    if (e.target === e.currentTarget) {
      requestClose();
    }
  };

  const handleOverlayMouseDown = (e) => {
    e.stopPropagation();
  };

  const handleOverlayTouchStart = (e) => {
    if (e.target === e.currentTarget) {
      overlayTouchStartedRef.current = true;
    }
  };

  const handleOverlayTouchEnd = (e) => {
    if (
      overlayTouchStartedRef.current &&
      e.target === e.currentTarget &&
      e.changedTouches?.length > 0
    ) {
      requestClose();
    }
    overlayTouchStartedRef.current = false;
  };

  const handleContentClick = (e) => {
    e.stopPropagation();
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      requestClose();
    } else if (e.key === "ArrowRight") {
      onNext();
    } else if (e.key === "ArrowLeft") {
      onPrev();
    }
  };

  /** لینکِ مستقیم باز نشد: یک بار از راهِ دانلودِ خودِ حامی (پراکسی) بگیر. */
  const proxyTriedRef = useRef(null);
  const handleImageError = () => {
    const img = images[currentIndex];
    const tryKey = `${currentIndex}-${img?.id ?? img?.url ?? ""}`;
    if (img && proxyTriedRef.current !== tryKey && !resolvedSrc?.startsWith("blob:")) {
      proxyTriedRef.current = tryKey;
      const index = currentIndex;
      fetchAttachmentBlob(img)
        .then(async (blob) => {
          if (index !== currentIndexRef.current) return;
          currentImageBlobRef.current = blob;
          await setCachedImage(img, blob).catch(() => {});
          const url = URL.createObjectURL(blob);
          if (ownedBlobUrlRef.current) URL.revokeObjectURL(ownedBlobUrlRef.current);
          ownedBlobUrlRef.current = url;
          setResolvedSrc(url);
        })
        .catch(() => {
          if (index !== currentIndexRef.current) return;
          setImageLoadFailed(true);
          setIsLoading(false);
        });
      return;
    }
    setImageLoadFailed(true);
    setIsLoading(false);
  };

  const handleImageLoad = useCallback(async () => {
    revealLoadedImage();
    if (currentImageBlobRef.current || !currentImage) return;
    try {
      const cached = await getCachedImage(currentImage);
      if (cached?.blob) {
        currentImageBlobRef.current = cached.blob;
      }
    } catch {
      // ignore cache read errors
    }
  }, [currentImage, revealLoadedImage]);

  /** Blobِ تصویرِ فعلی: اول همان که گرفته شده، بعد کش، و در آخر از سرور. */
  const getCurrentImageBlob = useCallback(async () => {
    if (currentImageBlobRef.current) return currentImageBlobRef.current;
    const cached = await getCachedImage(currentImage);
    if (cached?.blob) {
      currentImageBlobRef.current = cached.blob;
      return cached.blob;
    }
    if (resolvedSrc?.startsWith("blob:")) {
      const response = await fetch(resolvedSrc);
      if (!response.ok) throw new Error("blob fetch failed");
      const blob = await response.blob();
      currentImageBlobRef.current = blob;
      return blob;
    }
    const blob = await fetchAttachmentBlob(currentImage);
    currentImageBlobRef.current = blob;
    await setCachedImage(currentImage, blob);
    return blob;
  }, [currentImage, resolvedSrc]);

  const handleDownload = useCallback(async () => {
    if (!currentImage || isDownloading || imageLoadFailed) return;

    const filename = getDownloadFilename(currentImage);
    setIsDownloading(true);

    try {
      triggerBlobDownload(await getCurrentImageBlob(), filename);
    } catch {
      showErrorToast("دانلود تصویر ممکن نبود.");
    } finally {
      setIsDownloading(false);
    }
  }, [currentImage, isDownloading, imageLoadFailed, getCurrentImageBlob]);

  /** اشتراکِ خودِ تصویر با همان Blob و همان نامِ دانلود. */
  const handleShare = useCallback(async () => {
    if (!currentImage || imageLoadFailed) return;
    const blob = await getCurrentImageBlob();
    await shareOrDownloadBlob(blob, getDownloadFilename(currentImage));
  }, [currentImage, imageLoadFailed, getCurrentImageBlob]);

  const handleWheel = useCallback(
    (e) => {
      if (isLoading || imageLoadFailed) return;
      e.preventDefault();
      const delta = e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
      setScale((s) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s + delta)));
    },
    [isLoading, imageLoadFailed]
  );

  useEffect(() => {
    const el = zoomWrapperRef.current;
    if (!el) return;
    const onWheel = (e) => {
      if (e.ctrlKey || e.metaKey || e.deltaY !== 0) {
        e.preventDefault();
        handleWheel(e);
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [handleWheel, isLoading]);

  const handleTouchStart = (e) => {
    if (e.touches.length === 2) {
      isSwipeGestureRef.current = false;
      lastPinchDistRef.current = getTouchDistance(e.touches[0], e.touches[1]);
      lastPinchScaleRef.current = scale;
      lastTouchCenterRef.current = getTouchCenter(e.touches[0], e.touches[1]);
    } else if (e.touches.length === 1 && scale > 1) {
      isSwipeGestureRef.current = false;
      lastPanRef.current = {
        x: e.touches[0].clientX - positionRef.current.x,
        y: e.touches[0].clientY - positionRef.current.y,
      };
    } else if (e.touches.length === 1 && scale === 1 && images.length > 1) {
      isSwipeGestureRef.current = true;
      swipeStartXRef.current = e.touches[0].clientX;
      lastTouchXRef.current = e.touches[0].clientX;
    }
  };

  const handleTouchMove = (e) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const center = getTouchCenter(e.touches[0], e.touches[1]);
      const prevCenter = lastTouchCenterRef.current;
      if (lastPinchDistRef.current != null && prevCenter != null) {
        const ratio = dist / lastPinchDistRef.current;
        const newScale = Math.min(
          MAX_SCALE,
          Math.max(MIN_SCALE, lastPinchScaleRef.current * ratio)
        );
        setScale(newScale);
        setPosition((p) => ({
          x: p.x + (center.x - prevCenter.x),
          y: p.y + (center.y - prevCenter.y),
        }));
        lastPinchDistRef.current = dist;
        lastTouchCenterRef.current = center;
        lastPinchScaleRef.current = newScale;
      }
    } else if (e.touches.length === 1 && scale > 1) {
      e.preventDefault();
      setPosition({
        x: e.touches[0].clientX - lastPanRef.current.x,
        y: e.touches[0].clientY - lastPanRef.current.y,
      });
    } else if (e.touches.length === 1 && isSwipeGestureRef.current) {
      e.preventDefault();
      lastTouchXRef.current = e.touches[0].clientX;
    }
  };

  const handleTouchEnd = (e) => {
    if (e.touches.length < 2) {
      lastPinchDistRef.current = null;
      lastTouchCenterRef.current = null;
    }
    if (
      e.touches.length === 0 &&
      isSwipeGestureRef.current &&
      swipeStartXRef.current != null
    ) {
      const endX = lastTouchXRef.current ?? swipeStartXRef.current;
      const deltaX = endX - swipeStartXRef.current;
      if (deltaX > SWIPE_THRESHOLD_PX && currentIndex > 0) {
        onPrev();
      } else if (
        deltaX < -SWIPE_THRESHOLD_PX &&
        currentIndex < images.length - 1
      ) {
        onNext();
      }
      isSwipeGestureRef.current = false;
      swipeStartXRef.current = null;
      lastTouchXRef.current = null;
    }
    if (e.touches.length === 1) {
      lastPanRef.current = {
        x: e.touches[0].clientX - positionRef.current.x,
        y: e.touches[0].clientY - positionRef.current.y,
      };
    }
  };

  const handleDoubleClick = () => {
    if (isLoading || imageLoadFailed) return;
    resetZoom();
  };

  const handleMouseDown = (e) => {
    if (e.button !== 0 || isLoading || imageLoadFailed || scale <= 1) return;
    isPanningRef.current = true;
    lastMouseRef.current = {
      x: e.clientX - positionRef.current.x,
      y: e.clientY - positionRef.current.y,
    };
    const onMove = (ev) => {
      setPosition({
        x: ev.clientX - lastMouseRef.current.x,
        y: ev.clientY - lastMouseRef.current.y,
      });
    };
    const onUp = () => {
      isPanningRef.current = false;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  let cleanName = currentImage?.name || "تصویر";
  if (cleanName.startsWith("http")) {
    try {
      const url = new URL(cleanName);
      cleanName = decodeURIComponent(url.pathname.split("/").pop());
    } catch (e) {}
  } else {
    cleanName = decodeURIComponent(cleanName);
  }
  cleanName = fixMojibake(cleanName);

  const galleryContent = (
    <div
      className={`image-gallery-overlay image-gallery-overlay--${overlayPhase} fixed inset-0 !z-[10000] isolate flex cursor-pointer items-center justify-center bg-black/[0.92] p-2 md:p-3`}
      onMouseDown={handleOverlayMouseDown}
      onClick={handleBackdropClick}
      onTouchStart={handleOverlayTouchStart}
      onTouchEnd={handleOverlayTouchEnd}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      ref={galleryRef}
    >
      <button
        className={classNames(
          "gallery-close-button motion-interactive fixed h-9 w-9 md:h-10 md:w-10",
          ROUND_BTN,
          "left-[calc(10px+env(safe-area-inset-left,0px))] top-[calc(10px+env(safe-area-inset-top,0px))] md:left-[calc(12px+env(safe-area-inset-left,0px))] md:top-[calc(12px+env(safe-area-inset-top,0px))]",
          "[html.app-native-shell_&]:top-[calc(10px+env(safe-area-inset-top,0px)+36px)] md:[html.app-native-shell_&]:top-[calc(18px+env(safe-area-inset-top,0px)+36px)]"
        )}
        onClick={(e) => {
          e.stopPropagation();
          requestClose();
        }}
        aria-label="بستن"
        type="button"
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M18 6L6 18"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M6 6L18 18"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {canOpenMessageActions && (
        <button
          className={classNames(
            "gallery-more-button motion-interactive fixed h-10 w-10",
            ROUND_BTN,
            "right-[calc(12px+env(safe-area-inset-right,0px))] top-[calc(12px+env(safe-area-inset-top,0px))] [html.app-native-shell_&]:top-[calc(18px+env(safe-area-inset-top,0px)+36px)]"
          )}
          onClick={(e) => {
            e.stopPropagation();
            onOpenMessageActions(currentImage, e);
          }}
          aria-label="گزینه‌های بیشتر"
          title="گزینه‌های بیشتر"
          type="button"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <circle cx="12" cy="5" r="1.75" fill="currentColor" />
            <circle cx="12" cy="12" r="1.75" fill="currentColor" />
            <circle cx="12" cy="19" r="1.75" fill="currentColor" />
          </svg>
        </button>
      )}

      <FileShareButton
        variant="overlay"
        iconSize={20}
        className="gallery-share-button motion-interactive"
        disabled={isLoading || imageLoadFailed}
        onShare={handleShare}
      />

      <button
        className={classNames(
          "gallery-download-button motion-interactive fixed h-9 w-9 md:h-10 md:w-10",
          ROUND_BTN,
          "bottom-[calc(12px+env(safe-area-inset-bottom,0px))] right-[calc(12px+env(safe-area-inset-right,0px))] md:bottom-[calc(16px+env(safe-area-inset-bottom,0px))] md:right-[calc(16px+env(safe-area-inset-right,0px))]"
        )}
        onClick={(e) => {
          e.stopPropagation();
          handleDownload();
        }}
        disabled={isLoading || imageLoadFailed || isDownloading}
        aria-label="دانلود تصویر"
        title="دانلود"
        type="button"
      >
        {isDownloading ? (
          <span className="h-5 w-5 animate-[spin_0.8s_linear_infinite] rounded-full border-2 border-white/25 border-t-white" aria-hidden="true" />
        ) : (
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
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

      {images.length > 1 && (
        <>
          <button
            type="button"
            className={classNames(NAV_BTN, "end-2.5 md:end-5")}
            onClick={(e) => {
              e.stopPropagation();
              onPrev();
            }}
            disabled={currentIndex <= 0}
            aria-label="تصویر قبلی"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M15 18L9 12L15 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className={classNames(NAV_BTN, "start-2.5 md:start-5")}
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            disabled={currentIndex >= images.length - 1}
            aria-label="تصویر بعدی"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M9 18L15 12L9 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </>
      )}

      {isLoading && (
        <div className="gallery-image-container pointer-events-none relative z-[2] flex max-h-[min(98dvh,100%)] max-w-[min(98vw,100%)] flex-col items-center justify-center" onClick={handleContentClick}>
          <div
            className="gallery-image-placeholder--shimmer"
            aria-label="در حال بارگذاری تصویر"
            role="status"
          />
        </div>
      )}

      {resolvedSrc && !imageLoadFailed && (
        <div
          ref={zoomWrapperRef}
          className="gallery-zoom-wrapper pointer-events-auto fixed inset-0 z-[1] flex cursor-grab touch-none select-none items-center justify-center overflow-hidden active:cursor-grabbing"
          onClick={handleContentClick}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          onMouseDown={handleMouseDown}
          onDoubleClick={handleDoubleClick}
          onDragStart={(e) => e.preventDefault()}
        >
          <img
            ref={galleryImageRef}
            key={`${currentIndex}-${resolvedSrc}`}
            src={resolvedSrc}
            referrerPolicy="no-referrer"
            alt={cleanName || "تصویر پیوست"}
            className={classNames(
              "gallery-image-full pointer-events-none h-auto max-h-[calc(100dvh-16px)] w-auto max-w-[100vw] rounded-md object-contain shadow-[0_8px_24px_rgba(0,0,0,0.4)] md:max-h-[100dvh]",
              imageRevealed && "is-revealed shadow-[0_10px_32px_rgba(0,0,0,0.45)]"
            )}
            onLoad={handleImageLoad}
            onError={handleImageError}
            style={{
              transform: `scale(${scale}) translate(${position.x}px, ${position.y}px)`,
              transformOrigin: "center center",
            }}
            draggable={false}
          />
        </div>
      )}

      {!isLoading && imageLoadFailed && (
        <div className="gallery-image-container pointer-events-auto relative z-[2] flex max-h-[min(98dvh,100%)] max-w-[min(98vw,100%)] flex-col items-center justify-center" onClick={handleContentClick}>
          <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-md bg-white/5 text-neutral-400">
            <div className="mb-4">
              <svg
                width="48"
                height="48"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M4 16L8 12L11 15L15 10L20 14"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect
                  x="3"
                  y="3"
                  width="18"
                  height="18"
                  rx="3"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className="text-lg font-medium">تصویر در دسترس نیست</div>
          </div>
        </div>
      )}
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(galleryContent, document.body)
    : galleryContent;
}
