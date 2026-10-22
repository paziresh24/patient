import { ENV } from "../env";
import { useState, useRef, useCallback, useEffect, useId, useMemo } from "react";
import { useAudioPlayer } from "../context/AudioPlayerContext";
import AudioWaveformPlayer from "./AudioWaveformPlayer";
import AudioToTextIcon from "./AudioToTextIcon";
import { fixMojibake } from "../utils/fixMojibake";
import {
  downloadMessageAttachment,
  getAttachmentDownloadName,
  getAttachmentFileType,
  isAttachmentDownloadable,
} from "../utils/attachmentDownload";
import { fetchAttachmentBlob, triggerBlobDownload } from "../utils/fetchAttachmentBlob";
import {
  cleanupExpiredCachedImages,
  getCachedImage,
  getImageCacheId,
  IMAGE_CACHE_UPDATED_EVENT,
  setCachedImage,
} from "../utils/imageCache";
import {
  isManagedOutboundBlobUrl,
  markOutboundImageConsumed,
  resolveOutboundImagePreview,
} from "../utils/pendingOutboundImageCache";
import { showErrorToast } from "../utils/notifications";
import UploadProgressRing from "./UploadProgressRing";
import VideoNoteBubble from "./VideoNoteBubble";
import { isVideoNoteAttachment } from "../utils/videoNote";
import { getApiUrl } from "../api/client";
import {
  audioDownloadName,
  audioExtension,
  audioKindFromName,
  getRememberedAudioBlob,
  saveAudioBlob,
} from "../utils/audioDownload";
import { shareOrDownloadBlob } from "../utils/fileShare";
import FileShareButton from "./FileShareButton";
import "./MessageAttachments.css";

function isLocalBlobUrl(url) {
  return typeof url === "string" && url.startsWith("blob:");
}

function getImageLayoutDimensions(att, outboundPreview) {
  const width = att?.width || outboundPreview?.width || 0;
  const height = att?.height || outboundPreview?.height || 0;
  if (width > 0 && height > 0) return { width, height };
  return null;
}

function computeSingleImageDisplaySize(width, height, maxWidth = 320, maxHeight = 440) {
  const ratio = width / height;
  let displayWidth = maxWidth;
  let displayHeight = displayWidth / ratio;
  if (displayHeight > maxHeight) {
    displayHeight = maxHeight;
    displayWidth = displayHeight * ratio;
  }
  return {
    width: Math.max(1, Math.round(displayWidth)),
    height: Math.max(1, Math.round(displayHeight)),
  };
}

function getImageSlotStyle(att, imageCount, outboundPreview) {
  const dims = getImageLayoutDimensions(att, outboundPreview);
  if (!dims || imageCount !== 1) return undefined;
  const display = computeSingleImageDisplaySize(dims.width, dims.height);
  return {
    width: `${display.width}px`,
    height: `${display.height}px`,
    flexShrink: 0,
  };
}

function getSingleImageGalleryStyle(att, imageCount, outboundPreview) {
  const dims = getImageLayoutDimensions(att, outboundPreview);
  if (!dims || imageCount !== 1) return undefined;
  const display = computeSingleImageDisplaySize(dims.width, dims.height);
  return {
    width: `${display.width}px`,
    maxWidth: "100%",
  };
}

function getFileType(fileName, mimetype) {
  return getAttachmentFileType(fileName, mimetype);
}

function getValidUrl(attachment) {
  if (!attachment) return null;
  const isDisplayable = (url) => {
    if (!url || typeof url !== "string") return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === "http:" || parsed.protocol === "https:" || parsed.protocol === "blob:";
    } catch {
      return false;
    }
  };
  if (attachment.url && isDisplayable(attachment.url)) return attachment.url;
  if (attachment.name && isDisplayable(attachment.name)) return attachment.name;
  return null;
}

function getDisplayImageUrl(attachment) {
  if (!attachment) return null;
  const isDisplayable = (url) => {
    if (!url || typeof url !== "string") return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === "http:" || parsed.protocol === "https:" || parsed.protocol === "blob:";
    } catch {
      return false;
    }
  };
  if (attachment.thumbnail_url && isDisplayable(attachment.thumbnail_url)) return attachment.thumbnail_url;
  return getValidUrl(attachment);
}

/** فقط URL تامبنیل در صورت وجود و معتبر بودن؛ برای فالبک به تصویر اصلی بعد از خطای تامبنیل */
function getDisplayableThumbnailUrl(attachment) {
  if (!attachment?.thumbnail_url || typeof attachment.thumbnail_url !== "string") return null;
  try {
    const parsed = new URL(attachment.thumbnail_url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:" || parsed.protocol === "blob:") {
      return attachment.thumbnail_url;
    }
  } catch {
    return null;
  }
  return null;
}

/** تامبنیل جدا از تصویر اصلی — تا دانلود/کش کامل، فقط پیش‌نمایش کم‌کیفیت نشان داده می‌شود */
function isThumbOnlyPreview(att, { hasInstantPreview, useMainForGallery, useCachedBlob, validUrl }) {
  if (hasInstantPreview || useMainForGallery || useCachedBlob || !validUrl) return false;
  const thumbUrl = getDisplayableThumbnailUrl(att);
  return !!thumbUrl && thumbUrl !== validUrl;
}

function revokeBlobUrlIfSafe(url) {
  if (!isLocalBlobUrl(url) || isManagedOutboundBlobUrl(url)) return;
  try {
    window.URL.revokeObjectURL(url);
  } catch {
    // ignore
  }
}

function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return "";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

function getFileIcon(fileType) {
  switch (fileType) {
    case "image":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M4 16L8 12L11 15L15 10L20 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case "audio":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M3 15V9H7L12 4V20L7 15H3Z" fill="currentColor" />
          <path d="M16 9C17.0609 9 18.0783 9.42143 18.8284 10.1716C19.5786 10.9217 20 11.9391 20 13C20 14.0609 19.5786 15.0783 18.8284 15.8284C18.0783 16.5786 17.0609 17 16 17C14.9391 17 13.9217 16.5786 13.1716 15.8284C12.4214 15.0783 12 14.0609 12 13C12 11.9391 12.4214 10.9217 13.1716 10.1716C13.9217 9.42143 14.9391 9 16 9V9Z" stroke="currentColor" strokeWidth="2" />
          <path d="M19 13C19.5523 13 20 13.4477 20 14C20 14.5523 19.5523 15 19 15C18.4477 15 18 14.5523 18 14C18 13.4477 18.4477 13 19 13Z" fill="currentColor" />
        </svg>
      );
    case "video":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M23 7L16 12L23 17V7Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="1" y="5" width="15" height="14" rx="2" stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case "document":
    default:
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 2V8H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16 13H8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16 17H8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10 9H9H8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

// Voice to text runs on hami-back (was an n8n webhook). VITE_AUDIO_TO_TEXT_URL still overrides it.
const AUDIO_TO_TEXT_URL = ENV.VITE_AUDIO_TO_TEXT_URL || "";

/** عکس پوشیده: فرستنده نام فایل را با SPOILER_ شروع می‌کند (مثل دیسکورد)؛ گیرنده با یک لمس بازش می‌کند */
export const SPOILER_PREFIX = "SPOILER_";
export function isSpoilerAttachment(att) {
  const name = String(att?.name || att?.filename || "");
  if (name.toUpperCase().startsWith(SPOILER_PREFIX)) return true;
  try {
    const base = decodeURIComponent(String(att?.url || "").split("?")[0].split("/").pop() || "");
    return /(^|[-_])SPOILER_/i.test(base);
  } catch {
    return false;
  }
}

function isValidUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export default function MessageAttachments({
  attachments = [],
  messageCreatedAt = "",
  ticketId,
  messageId,
  messageSenderName = "",
  messageSenderRemoteId = null,
  messageSenderAvatarUrl = null,
  onAudioToTextSuccess,
  messageHasContent = false,
  isAttachmentOnly = false,
  hasHeaderAbove = false,
  onImageClick,
  onVideoClick,
  uploadProgress = null,
  onCancelUpload,
  outboundSendId = null,
  fileProgress = null,
}) {
  const audioPlayerCtx = useAudioPlayer() || {};
  const {
    playTrack,
    togglePlayPause,
    pauseCurrent,
    registerPlayer,
    unregisterPlayer,
    currentPlayerId = null,
    playback = {},
  } = audioPlayerCtx;

  const instanceId = useId();
  const showUploadOverlay = typeof uploadProgress === "number" && typeof onCancelUpload === "function";
  const uploadPercent = showUploadOverlay
    ? Math.min(100, Math.max(0, Number(uploadProgress) || 0))
    : 0;
  const handleCancelOutboundUpload = useCallback(
    (e) => {
      e?.stopPropagation?.();
      onCancelUpload?.(outboundSendId);
    },
    [onCancelUpload, outboundSendId]
  );

  const renderUploadOverlay = (size = 48, extraClass = "") =>
    showUploadOverlay ? (
      <div
        className={`attachment-upload-overlay ${extraClass}`.trim()}
        onClick={(e) => e.stopPropagation()}
      >
        <UploadProgressRing
          progress={uploadPercent}
          onCancel={handleCancelOutboundUpload}
          size={size}
          strokeWidth={size >= 44 ? 3 : 2.5}
        />
      </div>
    ) : null;

  // ارسال چندفایلی: هر فایل حلقه و ✕ خودش را دارد و فقط همان را لغو می‌کند
  const perFileUpload =
    showUploadOverlay && attachments.some((a) => typeof a?._outboundIndex === "number");
  const renderFileOverlay = (att, size = 48, extraClass = "") => {
    if (!perFileUpload || typeof att?._outboundIndex !== "number") {
      return renderUploadOverlay(size, extraClass);
    }
    const idx = att._outboundIndex;
    const p = Number(fileProgress?.[idx]) || 0;
    if (p >= 100) return null;
    return (
      <div className="attachment-upload-overlay" onClick={(e) => e.stopPropagation()}>
        <UploadProgressRing
          progress={p}
          onCancel={(e) => {
            e?.stopPropagation?.();
            onCancelUpload?.(outboundSendId, idx);
          }}
          size={size}
          strokeWidth={size >= 44 ? 3 : 2.5}
          ariaLabel="لغو همین فایل"
        />
      </div>
    );
  };

  const [errors, setErrors] = useState({});
  const [retryCounts, setRetryCounts] = useState({});
  const [imageRetryTriggers, setImageRetryTriggers] = useState({});
  const [downloadedImageUrls, setDownloadedImageUrls] = useState({});
  const [downloadReadyImages, setDownloadReadyImages] = useState({});
  const [downloadingImages, setDownloadingImages] = useState({});
  const [downloadingAttachments, setDownloadingAttachments] = useState({});
  const [loadedThumbs, setLoadedThumbs] = useState({});
  /** پس از خطای بارگذاری تامبنیل، همان اسلات با URL اصلی پر شود */
  const [imageLoadMainFallback, setImageLoadMainFallback] = useState({});
  const [audioToTextLoadingKey, setAudioToTextLoadingKey] = useState(null);
  const imageRetryCountRef = useRef({});
  const imageRetryTimeoutsRef = useRef({});
  const downloadingAttachmentsRef = useRef({});
  const [revealedSpoilers, setRevealedSpoilers] = useState({});
  const downloadedImageUrlsRef = useRef({});
  const restoredImageCacheRef = useRef({});
  const restoringImageCacheRef = useRef({});
  const imageCachePromiseRef = useRef(new Map());
  const localCacheScheduledRef = useRef(new Set());
  const outboundPreviewRef = useRef({});
  const isMountedRef = useRef(true);
  const clearError = useCallback((attachmentKey) => {
    setErrors((prev) => {
      const next = { ...prev };
      delete next[attachmentKey];
      return next;
    });
  }, []);

  const handleError = useCallback((attachmentKey) => {
    setErrors((prev) => ({ ...prev, [attachmentKey]: true }));
  }, []);

  const handleImageError = useCallback(
    (attachmentKey) => {
      const count = imageRetryCountRef.current[attachmentKey] || 0;
      if (count < 4) {
        if (imageRetryTimeoutsRef.current[attachmentKey]) {
          clearTimeout(imageRetryTimeoutsRef.current[attachmentKey]);
        }
        imageRetryTimeoutsRef.current[attachmentKey] = setTimeout(() => {
          imageRetryCountRef.current[attachmentKey] = count + 1;
          setImageRetryTriggers((prev) => ({ ...prev, [attachmentKey]: (prev[attachmentKey] || 0) + 1 }));
          clearError(attachmentKey);
          imageRetryTimeoutsRef.current[attachmentKey] = null;
        }, count < 2 ? 2500 : 5000);
      } else {
        handleError(attachmentKey);
      }
    },
    [clearError, handleError]
  );

  useEffect(
    () => () => {
      isMountedRef.current = false;
      Object.values(imageRetryTimeoutsRef.current).forEach((t) => t && clearTimeout(t));
      Object.values(downloadedImageUrlsRef.current).forEach((url) => {
        if (typeof url === "string" && url.startsWith("blob:") && !isManagedOutboundBlobUrl(url)) {
          window.URL.revokeObjectURL(url);
        }
      });
    },
    []
  );

  useEffect(() => {
    isMountedRef.current = true;
    cleanupExpiredCachedImages().catch(() => {});
  }, []);

  useEffect(() => {
    const imageAttachments = (attachments || []).filter(
      (att) => getFileType(att.name || att.filename, att.mimetype) === "image"
    );
    if (!imageAttachments.length) return;

    const restoreCachedImages = async () => {
      const pending = imageAttachments
        .map((att) => {
          const cacheId = getImageCacheId(att);
          if (!cacheId) return null;
          if (restoredImageCacheRef.current[cacheId] || restoringImageCacheRef.current[cacheId]) {
            return null;
          }
          restoringImageCacheRef.current[cacheId] = true;
          return { att, cacheId };
        })
        .filter(Boolean);

      if (!pending.length) return;

      const results = await Promise.all(
        pending.map(async ({ att, cacheId }) => {
          try {
            const cached = await getCachedImage(att);
            return { cacheId, blob: cached?.blob ?? null };
          } catch {
            return { cacheId, blob: null };
          }
        })
      );

      if (!isMountedRef.current) {
        pending.forEach(({ cacheId }) => {
          delete restoringImageCacheRef.current[cacheId];
        });
        return;
      }

      const urlUpdates = {};
      const readyUpdates = {};
      for (const { cacheId, blob } of results) {
        delete restoringImageCacheRef.current[cacheId];
        if (!blob) continue;
        const blobUrl = window.URL.createObjectURL(blob);
        revokeBlobUrlIfSafe(downloadedImageUrlsRef.current[cacheId]);
        downloadedImageUrlsRef.current[cacheId] = blobUrl;
        restoredImageCacheRef.current[cacheId] = true;
        urlUpdates[cacheId] = blobUrl;
        readyUpdates[cacheId] = true;
      }

      if (Object.keys(urlUpdates).length > 0) {
        setDownloadedImageUrls((prev) => ({ ...prev, ...urlUpdates }));
        setDownloadReadyImages((prev) => ({ ...prev, ...readyUpdates }));
      }
    };

    restoreCachedImages();
  }, [attachments]);

  useEffect(() => {
    const handleCacheUpdated = (event) => {
      const cacheId = event?.detail?.cacheId;
      const blob = event?.detail?.blob;
      if (!cacheId || !blob || !isMountedRef.current) return;
      const knownAttachment = (attachments || []).some((att) => getImageCacheId(att) === cacheId);
      if (!knownAttachment) return;
      const blobUrl = window.URL.createObjectURL(blob);
      revokeBlobUrlIfSafe(downloadedImageUrlsRef.current[cacheId]);
      downloadedImageUrlsRef.current[cacheId] = blobUrl;
      restoredImageCacheRef.current[cacheId] = true;
      setDownloadedImageUrls((prev) => ({ ...prev, [cacheId]: blobUrl }));
      setDownloadReadyImages((prev) => ({ ...prev, [cacheId]: true }));
    };

    window.addEventListener(IMAGE_CACHE_UPDATED_EVENT, handleCacheUpdated);
    return () => window.removeEventListener(IMAGE_CACHE_UPDATED_EVENT, handleCacheUpdated);
  }, [attachments]);

  useEffect(() => {
    const imageKeys = new Set(
      (attachments || [])
        .filter((att) => getFileType(att.name || att.filename, att.mimetype) === "image")
        .map((att, index) => getImageCacheId(att) || String(att.id ?? index))
    );
    setImageLoadMainFallback((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const k of Object.keys(next)) {
        if (!imageKeys.has(k)) {
          delete next[k];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [attachments]);

  const handleRetry = useCallback(
    async (attachmentKey, attachment) => {
      const currentRetry = retryCounts[attachmentKey] || 0;
      if (currentRetry >= 3) return;
      setRetryCounts((prev) => ({ ...prev, [attachmentKey]: currentRetry + 1 }));
      clearError(attachmentKey);
      const validUrl = getValidUrl(attachment);
      if (!validUrl) return;
      let filename = attachment.name || "audio-file";
      try {
        const urlObj = new URL(validUrl);
        const pathParts = urlObj.pathname.split("/");
        const urlFilename = pathParts[pathParts.length - 1];
        if (urlFilename?.includes(".")) filename = urlFilename;
      } catch {}
      await downloadMessageAttachment(attachment, fixMojibake(filename));
    },
    [retryCounts, clearError]
  );

  const handleAttachmentDownload = useCallback(async (attachment, attachmentKey, filename) => {
    if (downloadingAttachmentsRef.current[attachmentKey]) return;
    downloadingAttachmentsRef.current[attachmentKey] = true;
    setDownloadingAttachments((prev) => ({ ...prev, [attachmentKey]: true }));
    try {
      await downloadMessageAttachment(attachment, filename);
    } finally {
      downloadingAttachmentsRef.current[attachmentKey] = false;
      setDownloadingAttachments((prev) => ({ ...prev, [attachmentKey]: false }));
    }
  }, []);

  const handleAudioToTextRequest = useCallback(
    async (attachmentKey, audioUrl) => {
      if (!ticketId || !messageId || !audioUrl || !isValidUrl(audioUrl)) return;
      if (typeof onAudioToTextSuccess !== "function") return;
      setAudioToTextLoadingKey(attachmentKey);
      try {
        const res = await fetch(AUDIO_TO_TEXT_URL || getApiUrl(`/messages/${messageId}/audio-to-text`), {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticket_id: ticketId,
            message_id: messageId,
            audio_url: audioUrl,
          }),
        });
        const data = res.ok ? await res.json().catch(() => ({})) : {};
        if (res.ok && data.success === true) {
          onAudioToTextSuccess();
        }
      } catch {
        // ignore
      } finally {
        setAudioToTextLoadingKey(null);
      }
    },
    [ticketId, messageId, onAudioToTextSuccess]
  );

  const buildAudioTrack = useCallback(
    (attachmentKey, att, validUrl, cleanFilename) => {
      const url = validUrl || att?.url || att?.name;
      if (!url) return null;
      return {
        playerId: `${instanceId}-${attachmentKey}`,
        url,
        senderName: messageSenderName || "کاربر",
        senderRemoteId: messageSenderRemoteId ?? null,
        senderAvatarUrl: messageSenderAvatarUrl ?? null,
        messageCreatedAt: messageCreatedAt || "",
        ticketId,
        messageId,
        sortKey: `${messageCreatedAt}-${String(attachmentKey).padStart(5, "0")}`,
      };
    },
    [
      instanceId,
      messageSenderName,
      messageSenderRemoteId,
      messageSenderAvatarUrl,
      ticketId,
      messageId,
      messageCreatedAt,
    ]
  );

  const handleWaveformPlayPause = useCallback(
    (attachmentKey, att, validUrl, cleanFilename) => {
      const track = buildAudioTrack(attachmentKey, att, validUrl, cleanFilename);
      if (!track) return;
      const playerId = track.playerId;
      if (currentPlayerId === playerId) {
        togglePlayPause?.();
        return;
      }
      playTrack?.(track);
    },
    [buildAudioTrack, currentPlayerId, togglePlayPause, playTrack]
  );

  /** دانلود فایل صوتی: اگر برای پخش گرفته شده همان Blob، وگرنه از همان راهِ دانلود پیوست‌ها. */
  const resolveAudioFile = useCallback(
    async (att, validUrl, cleanFilename) => {
      const playUrl = validUrl || att?.url || att?.name;
      const blob = getRememberedAudioBlob(playUrl) || (await fetchAttachmentBlob(att));
      const ext = audioExtension(blob.type || att?.mimetype, att?.name, att?.filename, att?.url);
      const kind = audioKindFromName(att?.name || att?.filename || playUrl);
      const original = String(cleanFilename || "")
        .replace(/[\\/:*?"<>|]/g, "-")
        .replace(/\p{Cc}/gu, "")
        .trim();
      // فایلی که کاربر خودش با نامش فرستاده، با همان نام ذخیره شود
      const name =
        kind === "audio" && /\.[a-z0-9]{2,5}$/i.test(original)
          ? original
          : audioDownloadName(kind, messageCreatedAt, ext);
      return { blob, name, kind };
    },
    [messageCreatedAt]
  );

  const handleAudioDownload = useCallback(
    async (att, validUrl, cleanFilename) => {
      const { blob, name } = await resolveAudioFile(att, validUrl, cleanFilename);
      saveAudioBlob(blob, name);
    },
    [resolveAudioFile]
  );

  /** اشتراکِ خودِ فایل صوتی با همان Blob و همان نامِ دانلود. */
  const handleAudioShare = useCallback(
    async (att, validUrl, cleanFilename) => {
      const { blob, name } = await resolveAudioFile(att, validUrl, cleanFilename);
      await shareOrDownloadBlob(blob, name);
    },
    [resolveAudioFile]
  );

  /** دانلود و اشتراکِ سند: همان Blob یک بار گرفته می‌شود. */
  const docBlobCacheRef = useRef(new Map());
  const getDocBlob = useCallback(async (att, attachmentKey) => {
    const cache = docBlobCacheRef.current;
    if (cache.has(attachmentKey)) return cache.get(attachmentKey);
    const blob = await fetchAttachmentBlob(att);
    cache.set(attachmentKey, blob);
    while (cache.size > 4) cache.delete(cache.keys().next().value);
    return blob;
  }, []);

  const audioListStableKey = useMemo(() => {
    const list = (attachments || []).filter((att) => getFileType(att.name || att.filename, att.mimetype) === "audio");
    return list.map((att, index) => String(att.id ?? index)).join(",");
  }, [attachments]);

  useEffect(() => {
    const list = (attachments || []).filter((att) => getFileType(att.name || att.filename, att.mimetype) === "audio");
    if (!list.length || typeof registerPlayer !== "function" || typeof unregisterPlayer !== "function")
      return;
    list.forEach((att, index) => {
      const attachmentKey = att.id ?? index;
      const playerId = `${instanceId}-${attachmentKey}`;
      const validUrl = getValidUrl(att);
      let cleanFilename = att.name || att.filename || "";
      try {
        const nameOrUrl = att.name || att.filename || "";
        if (nameOrUrl.startsWith("http")) {
          const url = new URL(nameOrUrl);
          cleanFilename = url.pathname.split("/").pop();
        }
      } catch {
        // keep filename
      }
      cleanFilename = fixMojibake(cleanFilename);
      if (cleanFilename.toUpperCase().startsWith(SPOILER_PREFIX)) {
        cleanFilename = cleanFilename.slice(SPOILER_PREFIX.length);
      }
      const track = buildAudioTrack(attachmentKey, att, validUrl, cleanFilename);
      registerPlayer(playerId, {
        play: () => {
          if (track) playTrack?.(track);
        },
        pause: () => pauseCurrent?.(),
        sortKey: `${messageCreatedAt}-${String(index).padStart(5, "0")}`,
      });
    });
    return () => {
      list.forEach((att, index) => {
        const attachmentKey = att.id ?? index;
        unregisterPlayer(`${instanceId}-${attachmentKey}`);
      });
    };
  }, [audioListStableKey, instanceId, messageCreatedAt, registerPlayer, unregisterPlayer, buildAudioTrack, playTrack, pauseCurrent]);

  const replaceDownloadedImageUrl = useCallback((attachmentKey, blobUrl) => {
    if (!attachmentKey || !blobUrl) return;
    const prev = downloadedImageUrlsRef.current[attachmentKey];
    if (prev === blobUrl) return;
    revokeBlobUrlIfSafe(prev);
    downloadedImageUrlsRef.current[attachmentKey] = blobUrl;
    setDownloadedImageUrls((current) =>
      current[attachmentKey] === blobUrl ? current : { ...current, [attachmentKey]: blobUrl }
    );
    setDownloadReadyImages((current) =>
      current[attachmentKey] ? current : { ...current, [attachmentKey]: true }
    );
  }, []);

  const clearDeadBlobDisplay = useCallback((attachmentKey) => {
    const prev = downloadedImageUrlsRef.current[attachmentKey];
    if (!prev) return;
    delete downloadedImageUrlsRef.current[attachmentKey];
    setDownloadedImageUrls((current) => {
      if (!current[attachmentKey]) return current;
      const next = { ...current };
      delete next[attachmentKey];
      return next;
    });
    localCacheScheduledRef.current.delete(attachmentKey);
    delete outboundPreviewRef.current[attachmentKey];
  }, []);

  const persistLocalBlobToCache = useCallback(async (att, blobUrl, attachmentKey, outboundEntryId, outboundBlob) => {
    if (!attachmentKey) return;
    if (localCacheScheduledRef.current.has(attachmentKey)) {
      return imageCachePromiseRef.current.get(`persist:${attachmentKey}`);
    }

    const pending = imageCachePromiseRef.current.get(`persist:${attachmentKey}`);
    if (pending) return pending;

    localCacheScheduledRef.current.add(attachmentKey);
    const p = (async () => {
      try {
        let blob = outboundBlob instanceof Blob ? outboundBlob : null;
        if (!blob && blobUrl && isLocalBlobUrl(blobUrl)) {
          try {
            const response = await fetch(blobUrl);
            if (response.ok) {
              blob = await response.blob();
            }
          } catch {
            // blob URL may already be revoked — fall through to remote fetch below
          }
        }
        if (!blob) {
          const remoteUrl = getValidUrl(att);
          if (remoteUrl && !isLocalBlobUrl(remoteUrl)) {
            blob = await fetchAttachmentBlob(att);
          }
        }
        if (!blob) return;

        await setCachedImage(att, blob);
        if (!isMountedRef.current) return;

        const ownedBlobUrl = window.URL.createObjectURL(blob);
        replaceDownloadedImageUrl(attachmentKey, ownedBlobUrl);
        if (outboundEntryId) {
          markOutboundImageConsumed(outboundEntryId);
        }
      } catch (error) {
        console.error("Failed to persist local image cache:", error);
        localCacheScheduledRef.current.delete(attachmentKey);
      } finally {
        imageCachePromiseRef.current.delete(`persist:${attachmentKey}`);
      }
    })();
    imageCachePromiseRef.current.set(`persist:${attachmentKey}`, p);
    return p;
  }, [replaceDownloadedImageUrl]);

  const ensureImageCached = useCallback(async (att, attachmentKey, validUrl) => {
    if (!validUrl || isLocalBlobUrl(validUrl)) return;
    if (resolveOutboundImagePreview(ticketId, att, outboundSendId)) return;
    if (downloadedImageUrlsRef.current[attachmentKey]) return;
    const pending = imageCachePromiseRef.current.get(attachmentKey);
    if (pending) return pending;
    const p = (async () => {
      try {
        const blob = await fetchAttachmentBlob(att);
        const blobUrl = window.URL.createObjectURL(blob);
        await setCachedImage(att, blob);
        downloadedImageUrlsRef.current[attachmentKey] = blobUrl;
        setDownloadedImageUrls((prev) => ({ ...prev, [attachmentKey]: blobUrl }));
        setDownloadReadyImages((prev) => ({ ...prev, [attachmentKey]: true }));
      } catch (error) {
        console.error("Failed to cache image:", error);
      } finally {
        imageCachePromiseRef.current.delete(attachmentKey);
      }
    })();
    imageCachePromiseRef.current.set(attachmentKey, p);
    return p;
  }, [ticketId, outboundSendId]);

  useEffect(() => {
    const imageList = (attachments || []).filter(
      (att) => getFileType(att.name || att.filename, att.mimetype) === "image"
    );
    if (!imageList.length) return;

    imageList.forEach((att, index) => {
      const attachmentKey = getImageCacheId(att) || String(att.id ?? index);
      if (downloadedImageUrlsRef.current[attachmentKey]) return;

      const validUrl = getValidUrl(att);
      const outboundPreview = resolveOutboundImagePreview(ticketId, att, outboundSendId);
      if (outboundPreview) {
        outboundPreviewRef.current[attachmentKey] = outboundPreview;
      }

      let localUrl = isLocalBlobUrl(validUrl) ? validUrl : outboundPreview?.blobUrl || null;
      if ((!localUrl || !isLocalBlobUrl(localUrl)) && outboundPreview?.blob instanceof Blob) {
        localUrl = window.URL.createObjectURL(outboundPreview.blob);
      }
      if (!localUrl) return;

      downloadedImageUrlsRef.current[attachmentKey] = localUrl;
      setDownloadedImageUrls((prev) =>
        prev[attachmentKey] === localUrl ? prev : { ...prev, [attachmentKey]: localUrl }
      );
      setDownloadReadyImages((prev) =>
        prev[attachmentKey] ? prev : { ...prev, [attachmentKey]: true }
      );
      setLoadedThumbs((prev) => {
        const thumbStateKey = `${attachmentKey}-0-thumb-blob`;
        return prev[thumbStateKey] ? prev : { ...prev, [thumbStateKey]: true };
      });
      persistLocalBlobToCache(
        att,
        localUrl,
        attachmentKey,
        outboundPreview?.entryId,
        outboundPreview?.blob
      );
    });
  }, [attachments, ticketId, outboundSendId, persistLocalBlobToCache]);

  // دانلود خودکار عکس‌ها مثل تلگرام: وقتی پیام به صفحه نزدیک شد، عکس کامل گرفته می‌شود
  const autoDownloadRootRef = useRef(null);
  useEffect(() => {
    const root = autoDownloadRootRef.current;
    const imageList = (attachments || []).filter(
      (att) => getFileType(att.name || att.filename, att.mimetype) === "image"
    );
    if (!root || !imageList.length) return undefined;
    const start = () => {
      imageList.forEach((att, index) => {
        const attachmentKey = getImageCacheId(att) || String(att.id ?? index);
        const validUrl = getValidUrl(att);
        if (!validUrl || downloadedImageUrlsRef.current[attachmentKey]) return;
        (async () => {
          try {
            const cached = await getCachedImage(att);
            if (cached?.blob) {
              if (downloadedImageUrlsRef.current[attachmentKey]) return;
              const blobUrl = window.URL.createObjectURL(cached.blob);
              downloadedImageUrlsRef.current[attachmentKey] = blobUrl;
              setDownloadedImageUrls((prev) => ({ ...prev, [attachmentKey]: blobUrl }));
              setDownloadReadyImages((prev) => ({ ...prev, [attachmentKey]: true }));
              return;
            }
          } catch {
            // کش در دسترس نیست، از شبکه بگیر
          }
          ensureImageCached(att, attachmentKey, validUrl);
        })();
      });
    };
    if (typeof IntersectionObserver === "undefined") {
      start();
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          start();
        }
      },
      { rootMargin: "600px 0px" }
    );
    io.observe(root);
    return () => io.disconnect();
  }, [attachments, ensureImageCached]);

  if (!attachments?.length) return null;

  const imageAttachments = attachments.filter((att) => getFileType(att.name || att.filename, att.mimetype) === "image");
  const otherAttachments = attachments.filter((att) => getFileType(att.name || att.filename, att.mimetype) !== "image");

  // Show up to 4 thumbnails; when 5+ images, show 4 with +N overlay on the last
  const maxVisibleImages = 4;
  const visibleImageAttachments =
    imageAttachments.length > maxVisibleImages
      ? imageAttachments.slice(0, maxVisibleImages)
      : imageAttachments;
  const totalImageCount = imageAttachments.length;

  const handleImageClick = async (att, attachmentKey) => {
    let downloadedUrl =
      downloadedImageUrls[attachmentKey] || downloadedImageUrlsRef.current[attachmentKey];
    const validUrl = getValidUrl(att);
    const outboundPreview = resolveOutboundImagePreview(ticketId, att, outboundSendId);
    const localPreviewUrl = isLocalBlobUrl(validUrl) ? validUrl : outboundPreview?.blobUrl;
    const thumbUrl = getDisplayableThumbnailUrl(att);
    const isThumbOnly = !!thumbUrl && !!validUrl && thumbUrl !== validUrl;
    const fallbackUrl = !isThumbOnly && validUrl && !isLocalBlobUrl(validUrl) ? validUrl : null;
    if (!downloadedUrl && localPreviewUrl) {
      downloadedUrl = localPreviewUrl;
    }
    if (!downloadedUrl && fallbackUrl && !localPreviewUrl) {
      await ensureImageCached(att, attachmentKey, fallbackUrl);
      downloadedUrl = downloadedImageUrlsRef.current[attachmentKey];
    }
    const openUrl = downloadedUrl || fallbackUrl;
    if (!openUrl) return;
    const httpSource = getValidUrl(att);
    const attachmentWithUrl = {
      ...att,
      url: openUrl,
      ...(httpSource?.startsWith("http") ? { sourceUrl: httpSource } : {}),
    };
    if (typeof onImageClick === "function") {
      onImageClick(attachmentWithUrl);
    } else {
      const url = openUrl;
      if (url && (url.startsWith("http") || url.startsWith("blob"))) {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    }
  };

  const applyDownloadedBlob = useCallback((attachmentKey, blob, outboundEntryId) => {
    if (!attachmentKey || !blob) return;
    const blobUrl = window.URL.createObjectURL(blob);
    replaceDownloadedImageUrl(attachmentKey, blobUrl);
    if (outboundEntryId) {
      markOutboundImageConsumed(outboundEntryId);
    }
  }, [replaceDownloadedImageUrl]);

  /** Load full image into cache, then open gallery (no disk download). */
  const handleImageLoadAndOpen = async (event, attachment, validUrl, attachmentKey) => {
    event.stopPropagation();
    if (!validUrl || downloadingImages[attachmentKey]) return;

    setDownloadingImages((prev) => ({ ...prev, [attachmentKey]: true }));

    try {
      const outboundPreview = resolveOutboundImagePreview(ticketId, attachment, outboundSendId);

      const cached = await getCachedImage(attachment);
      if (cached?.blob) {
        applyDownloadedBlob(attachmentKey, cached.blob, outboundPreview?.entryId);
        await handleImageClick(attachment, attachmentKey);
        return;
      }

      const existingUrl = downloadedImageUrlsRef.current[attachmentKey];
      if (existingUrl && isLocalBlobUrl(existingUrl)) {
        let blob = outboundPreview?.blob instanceof Blob ? outboundPreview.blob : null;
        if (!blob) {
          try {
            const response = await fetch(existingUrl);
            if (response.ok) blob = await response.blob();
          } catch {
            // blob URL may already be revoked
          }
        }
        if (blob) {
          await persistLocalBlobToCache(
            attachment,
            existingUrl,
            attachmentKey,
            outboundPreview?.entryId,
            outboundPreview?.blob
          );
          await handleImageClick(attachment, attachmentKey);
        }
        return;
      }

      const localUrl = isLocalBlobUrl(validUrl) ? validUrl : outboundPreview?.blobUrl;
      let blob = outboundPreview?.blob instanceof Blob ? outboundPreview.blob : null;
      if (!blob && localUrl) {
        try {
          const response = await fetch(localUrl);
          if (response.ok) blob = await response.blob();
        } catch {
          // blob URL may already be revoked
        }
      }
      if (blob) {
        await setCachedImage(attachment, blob);
        applyDownloadedBlob(attachmentKey, blob, outboundPreview?.entryId);
        await handleImageClick(attachment, attachmentKey);
        return;
      }

      blob = await fetchAttachmentBlob(attachment);
      await setCachedImage(attachment, blob);
      applyDownloadedBlob(attachmentKey, blob, outboundPreview?.entryId);
      await handleImageClick(attachment, attachmentKey);
    } catch {
      showErrorToast("بارگذاری تصویر ممکن نبود.");
    } finally {
      setDownloadingImages((prev) => ({ ...prev, [attachmentKey]: false }));
    }
  };

  return (
    <div
      ref={autoDownloadRootRef}
      className={`message-item__attachments enhanced-attachments-container ${messageHasContent ? "enhanced-attachments-container--with-content" : ""} ${isAttachmentOnly ? "enhanced-attachments-container--attachment-only" : ""} ${!hasHeaderAbove ? "enhanced-attachments-container--no-header" : ""}`}
    >
      {/* Image Gallery */}
      {imageAttachments.length > 0 && (
        <div className="attachment-media-group">
        <div
          className={`image-gallery image-count-${visibleImageAttachments.length}${
            visibleImageAttachments.length === 1 &&
            getSingleImageGalleryStyle(
              visibleImageAttachments[0],
              1,
              outboundPreviewRef.current[
                getImageCacheId(visibleImageAttachments[0]) || String(visibleImageAttachments[0].id ?? 0)
              ] || resolveOutboundImagePreview(ticketId, visibleImageAttachments[0], outboundSendId)
            )
              ? " image-gallery--sized"
              : ""
          }${showUploadOverlay && !perFileUpload ? " image-gallery--uploading" : ""}`}
          style={
            visibleImageAttachments.length === 1
              ? getSingleImageGalleryStyle(
                  visibleImageAttachments[0],
                  1,
                  outboundPreviewRef.current[
                    getImageCacheId(visibleImageAttachments[0]) ||
                      String(visibleImageAttachments[0].id ?? 0)
                  ] ||
                    resolveOutboundImagePreview(
                      ticketId,
                      visibleImageAttachments[0],
                      outboundSendId
                    )
                )
              : undefined
          }
        >
          {visibleImageAttachments.map((att, index) => {
            const attachmentKey = getImageCacheId(att) || String(att.id ?? index);
            const validUrl = getValidUrl(att);
            const outboundPreview =
              outboundPreviewRef.current[attachmentKey] ||
              resolveOutboundImagePreview(ticketId, att, outboundSendId);
            if (outboundPreview && !outboundPreviewRef.current[attachmentKey]) {
              outboundPreviewRef.current[attachmentKey] = outboundPreview;
            }
            const localPreviewUrl = isLocalBlobUrl(validUrl)
              ? validUrl
              : outboundPreview?.blobUrl ||
                (outboundPreview?.blob instanceof Blob
                  ? downloadedImageUrls[attachmentKey] || null
                  : null);
            const useMainForGallery = !!imageLoadMainFallback[attachmentKey];
            const displayImageUrl =
              downloadedImageUrls[attachmentKey] ||
              localPreviewUrl ||
              (useMainForGallery && validUrl ? validUrl : getDisplayImageUrl(att));
            const useCachedBlob = !!downloadedImageUrls[attachmentKey];
            const hasInstantPreview = !!localPreviewUrl;
            const hasError = errors[attachmentKey];
            const isDownloading = !!downloadingImages[attachmentKey];
            const isThumbOnlyLocked = isThumbOnlyPreview(att, {
              hasInstantPreview,
              useMainForGallery,
              useCachedBlob,
              validUrl,
            });
            // Without a separate thumbnail the main URL already renders full-res;
            // treat that (and downloadReadyImages) as full so the overlay is not stuck.
            const hasFullResolution =
              useCachedBlob ||
              hasInstantPreview ||
              useMainForGallery ||
              !!downloadReadyImages[attachmentKey] ||
              (!isThumbOnlyLocked && !!displayImageUrl);
            const thumbStateKey = `${attachmentKey}-${imageRetryTriggers[attachmentKey] || 0}-${
              useMainForGallery ? "main" : "thumb"
            }-${useCachedBlob || hasInstantPreview ? "blob" : "net"}`;
            const thumbLoaded = hasInstantPreview || !!loadedThumbs[thumbStateKey];
            const canOpenImage =
              !hasError && (hasFullResolution || (!isThumbOnlyLocked && thumbLoaded));
            const showDownloadBtn = !hasError && !!validUrl && isThumbOnlyLocked;
            const showOverlay =
              totalImageCount > maxVisibleImages &&
              index === visibleImageAttachments.length - 1;
            const remainingCount = totalImageCount - maxVisibleImages;
            const slotStyle = getImageSlotStyle(
              att,
              visibleImageAttachments.length,
              outboundPreview
            );
            const thumbLoading = !!displayImageUrl && !hasError && !thumbLoaded;
            const skipEnterAnimation = hasInstantPreview;

            const spoilerHidden = isSpoilerAttachment(att) && !revealedSpoilers[attachmentKey];
            return (
              <div
                key={attachmentKey}
                className={`${spoilerHidden ? "is-spoiler " : ""}image-gallery-item image-count-${visibleImageAttachments.length}${skipEnterAnimation ? "" : " motion-fade-in"} ${hasError ? "has-error" : canOpenImage ? "is-openable is-ready" : "is-locked"}${!hasError && !canOpenImage && isThumbOnlyLocked ? " image-gallery-item--thumb-preview-locked" : ""}${thumbLoading ? " is-thumb-loading" : ""}${thumbLoaded ? " is-thumb-loaded" : ""}${slotStyle ? " image-gallery-item--has-layout" : ""}`}
                style={{
                  ...(slotStyle || {}),
                  animationDelay: skipEnterAnimation ? undefined : `${index * 40}ms`,
                }}
                onClick={(e) => {
                  if (spoilerHidden) {
                    e.stopPropagation();
                    setRevealedSpoilers((prev) => ({ ...prev, [attachmentKey]: true }));
                    return;
                  }
                  if (hasError || !canOpenImage) return;
                  e.stopPropagation();
                  handleImageClick(att, attachmentKey);
                }}
              >
                {perFileUpload && renderFileOverlay(att, visibleImageAttachments.length > 1 ? 40 : 52)}
                {spoilerHidden && !hasError && (
                  <div className="image-spoiler-cover" role="button" aria-label="محتوای حساس، برای دیدن لمس کنید">
                    <span className="image-spoiler-cover__title">محتوای حساس</span>
                    <span className="image-spoiler-cover__hint">برای دیدن لمس کنید</span>
                  </div>
                )}
                {showOverlay && !hasError && (
                  <div className="gallery-overlay">
                    <span className="gallery-overlay-text">+{remainingCount}</span>
                  </div>
                )}
                {!hasError && showDownloadBtn && (
                  <button
                    type="button"
                    className="image-gallery-download-btn"
                    title="مشاهده تصویر"
                    aria-label="مشاهده تصویر"
                    disabled={isDownloading}
                    onClick={(e) => handleImageLoadAndOpen(e, att, validUrl, attachmentKey)}
                  >
                    {isDownloading ? (
                      <span className="image-gallery-download-spinner" aria-hidden="true" />
                    ) : (
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M7 10L12 15L17 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M12 15V3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </button>
                )}
                {hasError ? (
                  <div className="attachment-error-state attachment-error-state--compact">
                    <span className="attachment-error-label">خطا در دریافت اطلاعات</span>
                    <div className="attachment-error-actions">
                      {validUrl && (retryCounts[attachmentKey] || 0) < 3 && (
                        <button
                          type="button"
                          className="attachment-error-retry-btn attachment-error-btn-icon-only"
                          title="تلاش مجدد"
                          aria-label="تلاش مجدد"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRetry(attachmentKey, att);
                          }}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M3 3v5h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M21 21v-5h-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </button>
                      )}
                      {validUrl && (
                        <button
                          type="button"
                          className="attachment-error-download-btn attachment-error-btn-icon-only"
                          title="دانلود"
                          aria-label="دانلود"
                          onClick={async (e) => {
                            e.stopPropagation();
                            await downloadMessageAttachment(att, getAttachmentDownloadName(att, "image-file"));
                          }}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M7 10L12 15L17 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M12 15V3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>
                ) : displayImageUrl ? (
                  <img
                    key={`img-${attachmentKey}-${useCachedBlob ? 1 : imageRetryTriggers[attachmentKey] || 0}-${
                      useMainForGallery ? "main" : "thumb"
                    }`}
                    src={displayImageUrl}
                    alt={fixMojibake(att.name || att.filename || "") || "تصویر"}
                    className="gallery-image gallery-image-thumb"
                    referrerPolicy="no-referrer"
                    ref={(node) => {
                      if (node?.complete && node.naturalWidth > 0) {
                        setLoadedThumbs((prev) =>
                          prev[thumbStateKey] ? prev : { ...prev, [thumbStateKey]: true }
                        );
                      }
                    }}
                    onError={() => {
                      if (isLocalBlobUrl(displayImageUrl)) {
                        clearDeadBlobDisplay(attachmentKey);
                        const remoteDisplayUrl = getDisplayImageUrl(att);
                        if (remoteDisplayUrl && !isLocalBlobUrl(remoteDisplayUrl)) {
                          clearError(attachmentKey);
                          imageRetryCountRef.current[attachmentKey] = 0;
                          setImageLoadMainFallback((prev) => ({ ...prev, [attachmentKey]: true }));
                          setImageRetryTriggers((prev) => ({
                            ...prev,
                            [attachmentKey]: (prev[attachmentKey] || 0) + 1,
                          }));
                          return;
                        }
                      }
                      setLoadedThumbs((prev) => {
                        if (!prev[thumbStateKey]) return prev;
                        const next = { ...prev };
                        delete next[thumbStateKey];
                        return next;
                      });
                      if (useCachedBlob && !isLocalBlobUrl(displayImageUrl)) {
                        clearError(attachmentKey);
                        handleImageError(attachmentKey);
                        return;
                      }
                      const thumbUrl = getDisplayableThumbnailUrl(att);
                      const mainUrl = validUrl && !isLocalBlobUrl(validUrl) ? validUrl : null;
                      if (thumbUrl && mainUrl && thumbUrl !== mainUrl && !useMainForGallery) {
                        setImageLoadMainFallback((prev) => ({ ...prev, [attachmentKey]: true }));
                        clearError(attachmentKey);
                        imageRetryCountRef.current[attachmentKey] = 0;
                        setImageRetryTriggers((prev) => ({
                          ...prev,
                          [attachmentKey]: (prev[attachmentKey] || 0) + 1,
                        }));
                        return;
                      }
                      handleImageError(attachmentKey);
                    }}
                    onLoad={() => {
                      setLoadedThumbs((prev) => ({ ...prev, [thumbStateKey]: true }));
                      imageRetryCountRef.current[attachmentKey] = 0;
                      clearError(attachmentKey);

                      const thumbOnly = isThumbOnlyPreview(att, {
                        hasInstantPreview,
                        useMainForGallery,
                        useCachedBlob,
                        validUrl,
                      });
                      if (!thumbOnly) {
                        setDownloadReadyImages((prev) => ({ ...prev, [attachmentKey]: true }));
                      }

                      const localBlobUrl = localPreviewUrl || (
                        isLocalBlobUrl(displayImageUrl) ? displayImageUrl : null
                      );
                      if (localBlobUrl || outboundPreview?.blob) {
                        persistLocalBlobToCache(
                          att,
                          localBlobUrl,
                          attachmentKey,
                          outboundPreview?.entryId,
                          outboundPreview?.blob
                        );
                        return;
                      }
                    }}
                  />
                ) : (
                  <div className="attachment-placeholder">
                    <div className="placeholder-icon">{getFileIcon("image")}</div>
                    <span className="placeholder-text">تصویر</span>
                  </div>
                )}
              </div>
            );
          })}
          {!perFileUpload && renderUploadOverlay(52, "attachment-upload-overlay--gallery")}
        </div>
        </div>
      )}

      {/* Audio + File Attachments */}
      {otherAttachments.length > 0 && (
        <div className="attachment-card-stack">
        {otherAttachments.map((att, index) => {
        const attachmentKey = att.id ?? index;
        const fileType = getFileType(att.name || att.filename, att.mimetype);
        const validUrl = getValidUrl(att);
        const hasError = errors[attachmentKey];

        let cleanFilename = att.name || att.filename || "";
        try {
          const nameOrUrl = att.name || att.filename || "";
          if (nameOrUrl.startsWith("http")) {
            const url = new URL(nameOrUrl);
            cleanFilename = url.pathname.split("/").pop();
          }
        } catch (e) {}
        cleanFilename = fixMojibake(cleanFilename || "");
        const fileExtension = (cleanFilename.split(".").pop() || "").toLowerCase();

        if (fileType === "audio") {
          const audioUrlForToText = validUrl || att.url || att.name;
          const canShowAudioToText =
            ticketId && messageId && audioUrlForToText && isValidUrl(audioUrlForToText) && !messageHasContent;
          if (hasError) {
            return (
              <div key={attachmentKey} className="enhanced-attachment-item audio-attachment has-error">
                <div className="compact-voice-player">
                  <div className="attachment-error-state attachment-error-state--compact attachment-error-state--audio">
                    <span className="attachment-error-label">خطا در دریافت اطلاعات</span>
                    <div className="attachment-error-actions">
                      {validUrl && (retryCounts[attachmentKey] || 0) < 3 && (
                        <button
                          type="button"
                          className="attachment-error-retry-btn attachment-error-btn-icon-only"
                          title="تلاش مجدد"
                          aria-label="تلاش مجدد"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRetry(attachmentKey, att);
                          }}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M3 3v5h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M21 21v-5h-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </button>
                      )}
                      {validUrl && (
                        <button
                          type="button"
                          className="attachment-error-download-btn attachment-error-btn-icon-only"
                          title="دانلود"
                          aria-label="دانلود"
                          onClick={async (e) => {
                            e.stopPropagation();
                            await handleAttachmentDownload(att, attachmentKey, cleanFilename || "audio-file");
                          }}
                          disabled={!!downloadingAttachments[attachmentKey]}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M7 10L12 15L17 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M12 15V3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </button>
                      )}
                      {canShowAudioToText && (
                        <button
                          type="button"
                          className="attachment-error-to-text-btn attachment-error-btn-icon-text"
                          title="تبدیل به متن و افزودن به پیام"
                          aria-label="تبدیل به متن"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAudioToTextRequest(attachmentKey, audioUrlForToText);
                          }}
                          disabled={audioToTextLoadingKey === attachmentKey}
                        >
                          {audioToTextLoadingKey === attachmentKey ? (
                            <span className="attachment-error-to-text-spinner" aria-hidden />
                          ) : (
                            <>
                              <AudioToTextIcon size={16} className="audio-to-text-icon" />
                              <span>تبدیل به متن</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          }
          return (
            <div key={attachmentKey} className={`enhanced-attachment-item audio-attachment${showUploadOverlay ? " attachment-item--uploading" : ""}`}>
              <div className="audio-player-with-actions">
                <div className="audio-player-main">
                  <AudioWaveformPlayer
                    attachmentKey={attachmentKey}
                    remotePlayback
                    isActive={currentPlayerId === `${instanceId}-${attachmentKey}`}
                    isPlaying={
                      currentPlayerId === `${instanceId}-${attachmentKey}` && !!playback.isPlaying
                    }
                    externalCurrentTime={
                      currentPlayerId === `${instanceId}-${attachmentKey}` ? playback.currentTime : 0
                    }
                    externalDuration={
                      currentPlayerId === `${instanceId}-${attachmentKey}` ? playback.duration : 0
                    }
                    externalIsLoading={
                      currentPlayerId === `${instanceId}-${attachmentKey}` && !!playback.isLoading
                    }
                    onPlayPause={() =>
                      handleWaveformPlayPause(attachmentKey, att, validUrl, cleanFilename)
                    }
                    durationFallbackSec={0}
                    probeUrl={validUrl || att.url || ""}
                    showAudioToText={canShowAudioToText}
                    onAudioToText={(key) => handleAudioToTextRequest(key, audioUrlForToText)}
                    audioToTextLoading={audioToTextLoadingKey === attachmentKey}
                    uploadProgress={showUploadOverlay ? uploadPercent : null}
                    onCancelUpload={showUploadOverlay ? handleCancelOutboundUpload : undefined}
                    onDownload={
                      !showUploadOverlay && isAttachmentDownloadable(att)
                        ? () => handleAudioDownload(att, validUrl, cleanFilename)
                        : undefined
                    }
                    onShare={
                      !showUploadOverlay && isAttachmentDownloadable(att)
                        ? () => handleAudioShare(att, validUrl, cleanFilename)
                        : undefined
                    }
                    shareNeedsConfirm={
                      audioKindFromName(att.name || att.filename || validUrl) === "safeCall"
                    }
                  />
                </div>
              </div>
            </div>
          );
        }

        if (fileType === "video") {
          if (hasError) {
            return (
              <div key={attachmentKey} className="enhanced-attachment-item video-attachment has-error">
                <div className="video-attachment-error">
                  <div className="video-attachment-placeholder">
                    <div className="placeholder-icon">{getFileIcon("video")}</div>
                    <span className="placeholder-text">ویدیو</span>
                  </div>
                  <span className="attachment-error-label">خطا در دریافت اطلاعات</span>
                  <div className="attachment-error-actions">
                    {validUrl && (retryCounts[attachmentKey] || 0) < 3 && (
                      <button
                        type="button"
                        className="attachment-error-retry-btn attachment-error-btn-icon-only"
                        title="تلاش مجدد"
                        aria-label="تلاش مجدد"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRetry(attachmentKey, att);
                        }}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          <path d="M3 3v5h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          <path d="M21 21v-5h-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    )}
                    {validUrl && (
                      <button
                        type="button"
                        className="attachment-error-download-btn attachment-error-btn-icon-only"
                        title="دانلود"
                        aria-label="دانلود"
                        onClick={async (e) => {
                          e.stopPropagation();
                          await downloadMessageAttachment(att, cleanFilename || "video-file");
                        }}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          <path d="M7 10L12 15L17 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          <path d="M12 15V3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          }
          if (!validUrl) {
            return (
              <div key={attachmentKey} className="enhanced-attachment-item video-attachment attachment-item--uploading">
                <div className="video-attachment-placeholder">
                  <div className="placeholder-icon">{getFileIcon("video")}</div>
                  <span className="placeholder-text">{cleanFilename || "ویدیو"}</span>
                </div>
                {renderFileOverlay(att, 48)}
              </div>
            );
          }
          if (validUrl && isVideoNoteAttachment(att)) {
            return (
              <div key={attachmentKey} className="enhanced-attachment-item video-note-attachment">
                <VideoNoteBubble url={validUrl} />
              </div>
            );
          }
          const handleVideoThumbnailClick = (e) => {
            e.stopPropagation();
            const attWithUrl = { ...att, url: validUrl, name: att.name || att.filename };
            if (typeof onVideoClick === "function") {
              onVideoClick(attWithUrl);
            }
          };
          return (
            <div key={attachmentKey} className="enhanced-attachment-item video-attachment">
              <button
                type="button"
                className="video-thumbnail-button"
                onClick={handleVideoThumbnailClick}
                title="پخش ویدیو"
                aria-label={`پخش ویدیو: ${cleanFilename || "ویدیو"}`}
              >
                <span className="video-thumbnail-poster">
                  {/* پیش‌نمایش خودکار: اولین فریم ویدیو، بدون پخش */}
                  <video
                    className="video-thumbnail-frame"
                    src={`${validUrl}#t=0.1`}
                    preload="metadata"
                    muted
                    playsInline
                    aria-hidden
                    tabIndex={-1}
                  />
                  <span className="video-thumbnail-play-icon" aria-hidden>
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M8 5v14l11-7L8 5z" fill="currentColor" />
                    </svg>
                  </span>
                </span>
              </button>
            </div>
          );
        }

        /* File/Document */
        const isUploading = !validUrl && !hasError;
        return (
          <div
            key={attachmentKey}
            className={`enhanced-attachment-item ${fileType}-attachment ${hasError ? "has-error" : ""} ${
              isUploading || showUploadOverlay ? "attachment-item--uploading" : ""
            }`}
          >
            {hasError ? (
              <div className="doc-card doc-card-error doc-card-error--compact">
                <div className="doc-card-icon-wrapper">
                  <div className="doc-card-icon">{getFileIcon(fileType)}</div>
                </div>
                <div className="doc-card-content">
                  <div className="doc-card-title">{cleanFilename || "فایل"}</div>
                  <span className="attachment-error-label">خطا در دریافت اطلاعات</span>
                </div>
              </div>
            ) : isUploading ? (
              <div className="doc-card doc-card-uploading doc-card-error--compact">
                <div className="doc-card-icon-wrapper">
                  <div className="doc-card-icon">{getFileIcon(fileType)}</div>
                </div>
                <div className="doc-card-content">
                  <div className="doc-card-title">{cleanFilename || "فایل"}</div>
                  {att.size ? (
                    <div className="doc-card-meta">{formatFileSize(att.size)}</div>
                  ) : null}
                </div>
                {renderFileOverlay(att, 44)}
              </div>
            ) : (
              <a
                href={validUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="doc-card-link"
                download={fileType === "document"}
              >
                <div className="doc-card">
                  <div className="doc-card-icon-wrapper">
                    <div className="doc-card-icon">{getFileIcon(fileType)}</div>
                  </div>
                  <div className="doc-card-content">
                    <div className="doc-card-title">{cleanFilename || "فایل"}</div>
                    {att.size && (
                      <div className="doc-card-meta">{formatFileSize(att.size)}</div>
                    )}
                  </div>
                  {fileExtension && (
                    <div className="doc-card-badge">{fileExtension}</div>
                  )}
                  <div className="doc-card-arrow">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M7 17L17 7M17 7H7M17 7V17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                </div>
              </a>
            )}
            {!hasError && !isUploading && !showUploadOverlay && isAttachmentDownloadable(att) && (
              <div className="file-actions-row">
                <button
                  type="button"
                  className="file-download-pill"
                  disabled={!!downloadingAttachments[attachmentKey]}
                  title="دانلود"
                  aria-label="دانلود"
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (downloadingAttachmentsRef.current[attachmentKey]) return;
                    downloadingAttachmentsRef.current[attachmentKey] = true;
                    setDownloadingAttachments((prev) => ({ ...prev, [attachmentKey]: true }));
                    try {
                      const blob = await getDocBlob(att, attachmentKey);
                      triggerBlobDownload(blob, cleanFilename || getAttachmentDownloadName(att));
                    } catch {
                      showErrorToast("دانلود فایل ممکن نبود.");
                    } finally {
                      downloadingAttachmentsRef.current[attachmentKey] = false;
                      setDownloadingAttachments((prev) => ({ ...prev, [attachmentKey]: false }));
                    }
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path d="M12 4v11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    <path d="M7 10l5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M5 20h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <span>دانلود</span>
                </button>
                <FileShareButton
                  variant="pill"
                  iconSize={14}
                  onShare={async () => {
                    const blob = await getDocBlob(att, attachmentKey);
                    await shareOrDownloadBlob(blob, cleanFilename || getAttachmentDownloadName(att));
                  }}
                />
              </div>
            )}
          </div>
        );
      })}
        </div>
      )}
    </div>
  );
}
