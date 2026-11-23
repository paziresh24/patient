import Loading from "@/common/components/atom/loading";
import EmojiInputMirror from "./EmojiInputMirror";
import { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from "react";
import { fetchQuickRepliesList } from "../api/quickReplies";
import { STARTER_QUICK_REPLIES, STARTER_HIDE_AT } from "../utils/starterQuickReplies";
import { betaQuickReplyEnabled } from "../utils/betaQuickReply";
import { createPortal } from "react-dom";
import { useWavesurfer } from "@wavesurfer/react";
import { getApiUrl } from "../api/client";
import { uploadFilesToS3, buildFilesForUpload, UploadAbortedError } from "../api/attachments";
import { isSupportMode } from "../support/mode";
import { canUse } from "../support/capabilities";
import { postTicketMultipart } from "../support/multipartReply";
import { sendTyping, sendRecording } from "../api/wsShared";
import { formatMessageBody } from "../utils/formatMessageBody";
import { stripQuickChatTokensForDisplay } from "../utils/easybookPayment";
import { showErrorToast, showWarningToast } from "../utils/notifications";
import { publishLocalTicketListPatch } from "../utils/ticketListUpdate";
import { isBrowserOffline } from "../utils/offline";
import { isNewApp } from "@/common/utils/newAppShell";
import {
  cancelPendingSend,
  enqueueVoiceSend,
  enqueueTextSend,
  retryPendingSend,
} from "../utils/pendingSendQueue";
import { isMobileWebOrNative } from "../utils/mobileWeb";
import ChatPageComposeIndicators from "./ChatPageComposeIndicators";
import ClinicalCopilotSuggestions from "./ClinicalCopilotSuggestions";
import VoiceRecordingPanel from "./VoiceRecordingPanel";
import { registerOutboundImage } from "../utils/pendingOutboundImageCache";
import { decodeAudioPeaks } from "../utils/decodeAudioPeaks";
import { voiceFileName } from "../utils/voiceFileName";
import { pickRecorderMimeType, stopRecorderAndWait } from "../utils/voiceRecorder";
import {
  clearPendingShare,
  SHARE_TARGET_APPLY_EVENT,
  validateSharedFiles,
} from "../utils/shareTarget";
import {
  preventControlFocusSteal,
  scheduleComposeFocus,
  isMobileViewport,
  isIOSDevice,
} from "../utils/keyboardViewport";
import { canRecordVideoNote, videoNoteFile } from "../utils/videoNote";
import { isHeicFile, heicToJpeg } from "../utils/heicToJpeg";
import VideoNoteRecorder from "./VideoNoteRecorder";
import { lazyPart } from "../utils/lazyPart";
import { isKeepOriginal, setKeepOriginal, loadImageCanvas } from "./MediaEditor/imageOps";
import AttachmentSheet from "./AttachmentSheet";
import { fetchAttachmentBlob } from "../utils/fetchAttachmentBlob";
import cn from "@/common/utils/classNames";
import Modal from "@/common/components/atom/modal";
import Button from "@/common/components/atom/button";
import CloseIcon from "@/common/components/icons/close";
import EditIcon from "@/common/components/icons/edit";
import TrashIcon from "@/common/components/icons/trash";
import QuotesIcon from "@/common/components/icons/quotes";
import SiteReplyIcon from "@/common/components/icons/reply";
import EyeSlashIcon from "@/common/components/icons/eyeSlash";
import CheckIcon from "@/common/components/icons/check";
import PlusIcon from "@/common/components/icons/plus";
import SparkleIcon from "@/common/components/icons/sparkle";
import ThreeDotsIcon from "@/common/components/icons/threeDots";
import MicIcon from "../icons/MicIcon";
import VideoIcon from "../icons/VideoIcon";
import LockIcon from "../icons/LockIcon";
import PaperclipIcon from "../icons/PaperclipIcon";
import ArrowUpIcon from "../icons/ArrowUpIcon";
import PlayIcon from "../icons/PlayIcon";
import PauseIcon from "../icons/PauseIcon";
import DownloadIcon from "../icons/DownloadIcon";
import DotsIcon from "../icons/DotsIcon";
import { toUserMessage } from "../utils/userMessage";

const MediaEditor = lazyPart(() => import("./MediaEditor/MediaEditor"));

const MAX_RECORDING_TIME = 5 * 60 * 1000; // 5 minutes
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB
const MAX_MESSAGE_LENGTH = 4096;
const MESSAGE_COUNTER_FROM = 3800;

function fileTooLargeMessage(file) {
  // کادر تازه (beta): اسم همان فایل بزرگ گفته می‌شود
  if (file?.name) {
    return `«${file.name}» بیشتر از ۵۰ مگابایت است.`;
  }
  return "حجم هر فایل حداکثر ۵۰ مگابایت است.";
}
const MAX_FILES = 10;
const BLOCKED_EXTENSIONS = [
  "exe", "dll", "bat", "cmd", "com", "scr",
  "msi", "msp", "msix", "appx",
  "ps1", "vbs", "vbe", "js", "jse", "wsf", "wsc", "reg",
  "sh", "bash", "bin", "run", "deb", "rpm", "out",
  "pl", "pm", "py", "pyc", "rb",
  "app", "dmg", "pkg", "command",
  "php", "php3", "php4", "php5", "phtml",
  "asp", "aspx", "jsp", "cgi", "shtml", "htaccess",
  "sql", "jar", "vb", "vbscript",
  "lnk", "scf", "url",
  "docm", "dotm", "xlsm", "xltm", "pptm", "potm", "pps", "ppsm", "xlsb", "slk", "hta",
  "go", "rs", "swift", "lua", "tcl",
  "service", "timer", "cron", "crontab", "desktop",
  "profile", "bashrc", "zshrc",
  "msg", "oft", "eml", "webloc",
  "ini", "conf", "cfg", "env",
  "cer", "crt", "pem",
];
const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "bmp", "webp"];
function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return "";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}
function getExtensionsFromFilename(filename) {
  if (!filename || typeof filename !== "string") return [];
  const parts = filename.toLowerCase().split(".");
  if (parts.length <= 1) return [];
  return parts
    .slice(1)
    .map((p) => p.replace(/[^a-z0-9]/g, ""))
    .filter(Boolean);
}
function isFilenameBlocked(filename) {
  const exts = getExtensionsFromFilename(filename);
  if (exts.length === 0) return false;
  return exts.some((ext) => BLOCKED_EXTENSIONS.includes(ext));
}
function formatFileSizeFa(bytes) {
  const n = Number(bytes) || 0;
  const v = n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} کیلوبایت` : `${(n / (1024 * 1024)).toFixed(1)} مگابایت`;
  return v.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]).replace(".", "٫");
}

function isImageFile(file) {
  if (!file?.type) return false;
  if (file.type.startsWith("image/")) return true;
  const ext = (file.name?.split(".").pop() || "").toLowerCase();
  return IMAGE_EXTENSIONS.includes(ext);
}
const IMAGE_COMPRESSION_SETTINGS = {
  maxWidth: 1920,
  maxHeight: 1920,
  quality: 0.85,
  minFileSize: 100 * 1024,
};

// عکس از همان اول کوچک باز می‌شود و اگر مرورگر گوشی تصویر سیاه داد، راه دیگری امتحان می‌شود؛
// اگر هیچ‌کدام نشد، همان فایل اصلی فرستاده می‌شود، نه یک عکس سیاه.
async function compressImage(file, options = IMAGE_COMPRESSION_SETTINGS) {
  if (!file.type.startsWith("image/")) return file;
  if (file.size < options.minFileSize) return file;
  if (file.type === "image/gif") return file;
  let canvas;
  try {
    canvas = await loadImageCanvas(file, Math.max(options.maxWidth, options.maxHeight));
  } catch {
    return file;
  }
  const outType = file.type === "image/png" ? "image/jpeg" : file.type;
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, outType, options.quality));
  if (!blob || blob.size >= file.size) return file;
  return new File([blob], file.name, { type: outType, lastModified: Date.now() });
}

async function compressImages(files, enabled = true) {
  if (!enabled) return files;
  const out = [];
  for (const file of files) {
    // «کیفیت اصلی» در ویرایشگر یعنی همین فایل فشرده نشود
    if (file.type.startsWith("image/") && !isKeepOriginal(file)) {
      try {
        out.push(await compressImage(file));
      } catch (err) {
        console.error("Error compressing image:", err);
        out.push(file);
      }
    } else {
      out.push(file);
    }
  }
  return out;
}

const BETA_BTN =
  "flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-slate-500 active:bg-black/[0.06] disabled:cursor-not-allowed disabled:opacity-50";
const CLEAR_BTN =
  "absolute end-0 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-400 transition active:bg-black/[0.06] before:absolute before:-inset-1 before:content-['']";
const ICON_SWAP =
  "absolute inset-0 flex items-center justify-center transition-[opacity,transform] duration-[260ms] ease-[cubic-bezier(0.34,1.35,0.64,1)]";
const QR_CHIP =
  "tg-chip relative h-8 max-w-40 flex-none cursor-pointer select-none rounded-full border-0 bg-white px-3 font-[inherit] text-[13px] font-medium leading-8 text-slate-700 shadow-[0_1px_3px_rgba(0,0,0,0.14)] active:bg-slate-100 [-webkit-touch-callout:none] before:absolute before:inset-x-0 before:-inset-y-1 before:content-['']";
const QR_MENU_ITEM =
  "block w-full cursor-pointer border-0 border-b border-slate-100 bg-transparent px-1 py-3.5 text-start font-[inherit] text-[15px] text-slate-900 last:border-b-0 active:bg-slate-50";
const DOCK_ROW =
  "flex w-full cursor-pointer items-baseline gap-2.5 border-0 border-b border-slate-100 bg-transparent px-4 py-3 text-start font-[inherit] text-slate-900 last:border-b-0 active:bg-slate-50";
// quoted-message preview renders formatted HTML (mentions, links, quick-chat labels)
const QUOTE_HTML =
  "[&_*]:whitespace-nowrap [&_.mention-highlight]:mx-0.5 [&_.mention-highlight]:inline-flex [&_.mention-highlight]:items-center [&_.mention-highlight]:rounded [&_.mention-highlight]:bg-primary/10 [&_.mention-highlight]:px-1.5 [&_.mention-highlight]:py-0.5 [&_.mention-highlight]:align-middle [&_.mention-highlight]:font-medium [&_.mention-highlight]:text-primary [&_.ticket-link-button]:inline-block [&_.ticket-link-button]:rounded-md [&_.ticket-link-button]:bg-primary [&_.ticket-link-button]:px-2 [&_.ticket-link-button]:py-0.5 [&_.ticket-link-button]:text-[0.85rem] [&_.ticket-link-button]:text-white [&_a:not(.ticket-link-button)]:text-primary [&_a:not(.ticket-link-button)]:underline [&_.quote-quickchat-action-label]:whitespace-nowrap [&_.quote-quickchat-action-label]:rounded [&_.quote-quickchat-action-label]:bg-primary/10 [&_.quote-quickchat-action-label]:px-1.5 [&_.quote-quickchat-action-label]:py-px [&_.quote-quickchat-action-label]:font-bold [&_.quote-quickchat-action-label]:text-primary";

/** Audio preview with waveform, play/pause, time, delete, send */
function AudioPreviewWithWaveform({
  blobUrl,
  recordingTimeMs,
  onCancel,
  sending,
  formatTime,
}) {
  const containerRef = useRef(null);
  const [durationMs, setDurationMs] = useState(0);
  const { wavesurfer, isReady, isPlaying, currentTime } = useWavesurfer({
    container: containerRef,
    waveColor: "#c7d2fe",
    progressColor: "#3861fb",
    cursorColor: "var(--color-primary, #0284c7)",
    cursorWidth: 0,
    height: 28,
    barWidth: 3,
    barGap: 2,
    barRadius: 2,
    normalize: true,
    interact: true,
  });

  // url را به useWavesurfer نمی‌دهیم تا wavesurfer با AudioContext زنده دیکد نکند (پخش بی‌صدا در iOS)
  useEffect(() => {
    if (!wavesurfer || !blobUrl) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const blob = await fetch(blobUrl).then((res) => res.blob());
        const decoded = await decodeAudioPeaks(blob);
        if (cancelled) return;
        await wavesurfer.load(blobUrl, decoded?.peaks ?? [[0]], decoded?.duration);
      } catch {
        // خطای بارگذاری از طریق رویداد error خود wavesurfer گزارش می‌شود
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [wavesurfer, blobUrl]);

  useEffect(() => {
    if (isReady && wavesurfer) {
      const dur = wavesurfer.getDuration();
      if (typeof dur === "number" && !Number.isNaN(dur)) {
        setDurationMs(dur * 1000);
      }
    }
  }, [isReady, wavesurfer]);

  const displayTotalMs = durationMs > 0 ? durationMs : recordingTimeMs;
  const currentMs = Math.floor((currentTime || 0) * 1000);

  // کادر تازه (beta): همان ردیف ضبط — حذف، پخش، موج، زمان
  const shownMs = isPlaying || currentMs > 0 ? currentMs : displayTotalMs;
  return (
    <div className="flex min-h-10 w-full items-center gap-2">
      <button
        type="button"
        className={BETA_BTN}
        onClick={onCancel}
        disabled={sending}
        title="حذف ضبط"
        aria-label="حذف ضبط"
      >
        <TrashIcon className="h-5 w-5" aria-hidden />
      </button>
      <button
        type="button"
        className={cn(BETA_BTN, "bg-primary/10 text-primary")}
        onClick={() => wavesurfer?.playPause()}
        disabled={sending}
        title={isPlaying ? "مکث" : "پخش"}
        aria-label={isPlaying ? "مکث" : "پخش"}
      >
        {isPlaying ? (
          <PauseIcon className="h-4 w-4" />
        ) : (
          <PlayIcon className="h-4 w-4" />
        )}
      </button>
      <div ref={containerRef} className="h-7 min-w-0 flex-1 cursor-pointer" dir="ltr" />
      <span className="shrink-0 text-sm tabular-nums text-slate-900" dir="ltr">{formatTime(shownMs)}</span>
    </div>
  );
}

function simpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

const attachThumbCache = new WeakMap();
const attachKeyMap = new WeakMap();
let attachKeySeq = 0;
function attachKey(file) {
  if (!attachKeyMap.has(file)) attachKeyMap.set(file, `att-${++attachKeySeq}`);
  return attachKeyMap.get(file);
}

function readImageDimensions(file, cached) {
  if (cached?.width > 0 && cached?.height > 0) {
    return Promise.resolve(cached);
  }
  if (!isImageFile(file)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({
        width: img.naturalWidth || 0,
        height: img.naturalHeight || 0,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

async function readImageDimensionsForFiles(files, cachedByIndex = {}) {
  const results = await Promise.all(
    (files || []).map((file, index) => readImageDimensions(file, cachedByIndex[index]))
  );
  return results;
}

function createOptimisticMessage(
  content,
  attachments,
  isVoice,
  audioBlob,
  quoteData,
  ticket,
  retryData,
  currentUserRemoteId,
  ticketId,
  imageDimensions = [],
  clientSendIdOverride = null
) {
  const now = new Date().toISOString();
  const clientSendId =
    clientSendIdOverride || `send-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const baseUser = ticket?.owner || ticket?.assignee || { remote_id: null, full_name: "کاربر" };
  const user = currentUserRemoteId != null
    ? { ...baseUser, remote_id: currentUserRemoteId }
    : baseUser;
  const optimisticAttachments = [];
  if (isVoice && audioBlob) {
    optimisticAttachments.push({
      id: `temp-${Date.now()}`,
      name: voiceFileName(audioBlob.type),
      url: URL.createObjectURL(audioBlob),
      size: audioBlob.size || 0,
    });
  } else if (attachments?.length) {
    attachments.forEach((file, index) => {
      const dims = imageDimensions[index];
      const blobUrl = isImageFile(file) ? URL.createObjectURL(file) : null;
      optimisticAttachments.push({
        id: `temp-${Date.now()}-${index}`,
        name: file.name,
        url: blobUrl,
        size: file.size || 0,
        mimetype: file.type || undefined,
        width: dims?.width || 0,
        height: dims?.height || 0,
        _outboundIndex: index,
      });
      if (blobUrl && ticketId) {
        registerOutboundImage(ticketId, {
          blobUrl,
          blob: file instanceof Blob ? file : null,
          width: dims?.width || 0,
          height: dims?.height || 0,
          name: file.name,
          size: file.size || 0,
          clientSendId,
          index,
        });
      }
    });
  }
  const attachmentSig = optimisticAttachments
    .map((att) => `${att.name || ""}:${att.size || 0}`)
    .join("|");
  const contentHash = simpleHash(`${content || ""}\0${attachmentSig}`);
  return {
    isOptimistic: true,
    status: "sending",
    body: content || "",
    created_at: now,
    contentHash,
    user,
    is_current_user_owner: true,
    attachments: optimisticAttachments,
    system: null,
    quoted_message: quoteData
      ? { id: quoteData.id, body: quoteData.content || quoteData.body }
      : null,
    _retryData: retryData,
    _uploadProgress: 0,
    _clientSendId: clientSendId,
  };
}

const QUICK_REPLIES_KEY = "hami:quick-replies";
/** { list, time } saved by the last load, or null */
function readSavedQuickReplies() {
  try {
    const saved = JSON.parse(localStorage.getItem(QUICK_REPLIES_KEY) || "null");
    return Array.isArray(saved?.list) ? saved : null;
  } catch {
    return null;
  }
}

export default function ReplyForm({
  ticketId,
  ticket,
  onSent,
  quotedMessage,
  onClearQuote,
  editingMessage,
  onEditSubmit,
  onClearEditing,
  editingMessageId,
  onAddOptimisticMessage,
  onUpdateOptimisticMessage,
  onClearOptimisticMessage,
  retryRef,
  cancelUploadRef,
  currentUserRemoteId,
  tagsIslandCollapsed = false,
  onOpenTagsIsland,
  onTextChange,
  onScrollToBottom,
  sendOnEnter = true,
  onRequestEditLastMessage,
  composeIndicators = null,
  insertDraftRef = null,
  showClinicalCopilot = false,
  copilotConversationKey = null,
  lastPeerText = "",
  recentFiles = [],
  // A composer with no conversation yet (support's «درخواست جدید»): the same bar, but a send hands
  // { content, files, blob } to the caller, which files the request; it resolves true when it went out.
  onCompose = null,
}) {
  const [text, setText] = useState("");
  const [copilotDraft, setCopilotDraft] = useState("");
  // پیشنهادهای هوشمند (آزمایشی ?beta=qr): کوتاه روی دکمه، متن کامل فقط داخل کادر، هرگز ارسال خودکار
  const [aiOptions, setAiOptions] = useState([]);
  const aiInsertedRef = useRef("");
  const [learnOffer, setLearnOffer] = useState(null);
  const [sending, setSending] = useState(false);
  const inputRef = useRef(null);
  const formRef = useRef(null);
  const fileInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const videoCameraInputRef = useRef(null);

  // Attachment state
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const prevUploadedFilesCountRef = useRef(0);
  const [uploadProgress, setUploadProgress] = useState({});
  const [isUploading, setIsUploading] = useState(false);
  const [imageCompressionEnabled, setImageCompressionEnabled] = useState(true);
  const [isCompressing, setIsCompressing] = useState(false);
  // عکس HEIC گوشی به JPG تبدیل می‌شود تا پیش‌نمایش، ویرایش و دیدن برای گیرنده کار کند
  const heicTriedRef = useRef(new WeakSet());
  useEffect(() => {
    const pending = uploadedFiles.filter((f) => isHeicFile(f) && !heicTriedRef.current.has(f));
    if (!pending.length) return;
    pending.forEach((f) => heicTriedRef.current.add(f));
    pending.forEach(async (f) => {
      const jpg = await heicToJpeg(f);
      if (jpg === f) return;
      heicTriedRef.current.add(jpg);
      setUploadedFiles((prev) => prev.map((x) => (x === f ? jpg : x)));
    });
  }, [uploadedFiles]);

  // ویرایشگر پیش از ارسال: با رسیدن تصویر تازه باز می‌شود
  const [mediaEditorIndex, setMediaEditorIndex] = useState(null);
  const mediaEditorPrevFilesRef = useRef([]);
  useEffect(() => {
    const prev = new Set(mediaEditorPrevFilesRef.current);
    mediaEditorPrevFilesRef.current = uploadedFiles;
    if (!uploadedFiles.length) {
      setMediaEditorIndex(null);
      return;
    }
    const firstNew = uploadedFiles.findIndex((f) => !prev.has(f) && isImageFile(f));
    if (firstNew >= 0) setMediaEditorIndex(firstNew);
  }, [uploadedFiles]);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordingStream, setRecordingStream] = useState(null);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioBlobUrl, setAudioBlobUrl] = useState("");
  const recordingTimerRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordingChunksRef = useRef([]);
  const recordingStartTimeRef = useRef(null);
  const audioStreamRef = useRef(null);
  const skipNextSetAudioBlobRef = useRef(false);
  const uploadAbortControllersRef = useRef(new Map()); // clientSendId -> AbortController
  // clientSendId -> { controllers, done, key, attachments } برای لغو تک‌فایل
  const fileAbortRef = useRef(new Map());
  const activePendingSendIdsRef = useRef(new Set());
  const typingEndTimeoutRef = useRef(null);
  const keepKeyboardOpenRef = useRef(false);

  // Quick reply panel state
  const [showQuickReplyPanel, setShowQuickReplyPanel] = useState(false);
  const [quickReplies, setQuickReplies] = useState([]);
  const [quickReplySearch, setQuickReplySearch] = useState("");
  const [quickReplyLoading, setQuickReplyLoading] = useState(false);
  const [quickReplyFailed, setQuickReplyFailed] = useState(false);
  const [quickReplyRetry, setQuickReplyRetry] = useState(0);
  const [selectedQuickReplyIndex, setSelectedQuickReplyIndex] = useState(-1);
  const quickReplyPanelRef = useRef(null);

  useEffect(() => {
    if (ticketId != null) {
      setUploadedFiles([]);
      prevUploadedFilesCountRef.current = 0;
    }
  }, [ticketId]);

  const applyIncomingShare = useCallback((payload) => {
    if (editingMessage?.id || !payload) return;

    if (payload.text?.trim()) {
      setText((prev) => (prev ? `${prev}\n${payload.text}` : payload.text));
    }

    const validFiles = validateSharedFiles(payload.files);
    if (validFiles.length > 0) {
      setUploadedFiles((prev) => [...prev, ...validFiles].slice(0, MAX_FILES));
    }

    clearPendingShare();
    inputRef.current?.focus();
    onScrollToBottom?.();
  }, [editingMessage?.id, onScrollToBottom]);

  useEffect(() => {
    if (ticketId == null || editingMessage?.id) return undefined;

    const handleApply = (event) => {
      if (String(event.detail?.ticketId) !== String(ticketId)) return;
      applyIncomingShare(event.detail);
    };

    window.addEventListener(SHARE_TARGET_APPLY_EVENT, handleApply);
    return () => window.removeEventListener(SHARE_TARGET_APPLY_EVENT, handleApply);
  }, [ticketId, editingMessage?.id, applyIncomingShare]);

  useEffect(() => {
    return () => {
      if (typingEndTimeoutRef.current) clearTimeout(typingEndTimeoutRef.current);
      if (ticketId != null) {
        sendTyping(ticketId, false);
        sendRecording(ticketId, false);
      }
    };
  }, [ticketId]);

  // گزارش متن ادیتور به ChatPage برای تطبیق با اطلاعات/پاسخ سریع (با debounce)
  useEffect(() => {
    if (!onTextChange) return;
    const t = setTimeout(() => onTextChange(text), 200);
    return () => clearTimeout(t);
  }, [text, onTextChange]);

  // وقتی پاسخ اضافه می‌شود، جهت‌نما را داخل فرم ورود متن ببر
  useEffect(() => {
    if (quotedMessage) inputRef.current?.focus();
  }, [quotedMessage]);

  // پر کردن فرم هنگام ویرایش پیام و پاک کردن اتچمنت‌ها
  useEffect(() => {
    if (editingMessage) {
      setText(editingMessage.body || editingMessage.content || "");
      setUploadedFiles([]);
      setAudioBlob(null);
      setAudioBlobUrl("");
      inputRef.current?.focus();
    }
  }, [editingMessage]);

  // پیش‌نمایش و اندازه‌ی هر عکس یک بار برای همان فایل ساخته و نگه داشته می‌شود (نه بر اساس جایگاهش)؛
  // قبلاً با حذف هر پیوست، همه‌ی عکس‌ها از نو بارگذاری می‌شدند و ردیف کند و پرپرش می‌شد.
  const [attachThumbs, setAttachThumbs] = useState(() => new Map());
  const [attachDims, setAttachDims] = useState(() => new Map());
  useEffect(() => {
    let alive = true;
    uploadedFiles.forEach((file) => {
      if (!isImageFile(file) || attachThumbCache.has(file)) {
        const done = attachThumbCache.get(file);
        if (done && !attachThumbs.has(file)) {
          done.then((v) => alive && setAttachThumbs((m) => (m.has(file) ? m : new Map(m).set(file, v))));
        }
        return;
      }
      const p = loadImageCanvas(file, 360)
        .then((c) => new Promise((resolve) => c.toBlob(resolve, "image/jpeg", 0.8)))
        .then((b) => (b ? URL.createObjectURL(b) : null))
        .catch(() => null);
      attachThumbCache.set(file, p);
      p.then((v) => alive && setAttachThumbs((m) => new Map(m).set(file, v)));
      readImageDimensions(file).then((size) => {
        if (alive && size?.width > 0 && size?.height > 0) {
          setAttachDims((m) => new Map(m).set(file, size));
        }
      });
    });
    return () => {
      alive = false;
    };
  }, [uploadedFiles]); // eslint-disable-line react-hooks/exhaustive-deps
  // همان شکل قبلی (بر اساس جایگاه) برای بقیه‌ی کد
  const imagePreviewUrls = useMemo(() => {
    const o = {};
    uploadedFiles.forEach((f, i) => {
      const u = attachThumbs.get(f);
      if (u) o[i] = u;
    });
    return o;
  }, [uploadedFiles, attachThumbs]);
  const imageDimensions = useMemo(() => {
    const o = {};
    uploadedFiles.forEach((f, i) => {
      const d = attachDims.get(f);
      if (d) o[i] = d;
    });
    return o;
  }, [uploadedFiles, attachDims]);

  useLayoutEffect(() => {
    const count = uploadedFiles.length;
    const prevCount = prevUploadedFilesCountRef.current;
    prevUploadedFilesCountRef.current = count;
    if (count <= prevCount || typeof onScrollToBottom !== "function") return;

    onScrollToBottom();
    requestAnimationFrame(() => {
      onScrollToBottom();
      requestAnimationFrame(onScrollToBottom);
    });
  }, [uploadedFiles.length, onScrollToBottom]);

  // «/» اول خانه‌ی پیام، مثل دستورهای ربات تلگرام: فهرست پاسخ سریع بالای خانه باز می‌شود
  // support has no quick replies (a staff tool): no row of them, no «/» panel
  const canQuickReply = !!ticket?.to_department?.id && canUse("quickReplies");
  const slashMatch = canQuickReply && !editingMessage ? /^\/([^\n]{0,40})$/.exec(text || "") : null;
  const slashQuery = slashMatch ? slashMatch[1] : null;
  const quickReplyOpen = showQuickReplyPanel || slashQuery !== null;
  const effectiveQuickReplySearch = slashQuery !== null ? slashQuery : quickReplySearch;

  // نسخه‌ی آزمایشی: همه‌ی پاسخ‌های سریع از اول در دست باشند، برای ردیف پرکاربردها و پیشنهاد هنگام نوشتن
  // kept on the device (not per tab): the row of chips is there in the first frame of a reload instead
  // of appearing a moment later and pushing the messages up; refreshed in the background
  const [allQuickReplies, setAllQuickReplies] = useState(() => (canUse("quickReplies") ? readSavedQuickReplies()?.list ?? [] : []));
  const [quickRepliesLoaded, setQuickRepliesLoaded] = useState(() => !canUse("quickReplies") || readSavedQuickReplies() != null);
  const [quickRepliesUnavailable, setQuickRepliesUnavailable] = useState(!canUse("quickReplies"));
  const [starterToast, setStarterToast] = useState(null);
  useEffect(() => {
    if (!betaQuickReplyEnabled || !canQuickReply || !canUse("quickReplies")) return undefined;
    let cancelled = false;
    const load = async (e) => {
      try {
        const saved = readSavedQuickReplies();
        if (!e && saved && Date.now() - saved.time < 5 * 60 * 1000) return;
        const list = await fetchQuickRepliesList();
        try {
          localStorage.setItem(QUICK_REPLIES_KEY, JSON.stringify({ list, time: Date.now() }));
        } catch {
          // storage full: the list still works for this page
        }
        if (!cancelled) {
          setAllQuickReplies(list);
          setQuickRepliesLoaded(true);
        }
      } catch {
        // بدون پاسخ سریع هم خانه‌ی پیام کار می‌کند
        if (!cancelled) setQuickRepliesUnavailable(true);
      }
    };
    load();
    window.addEventListener("quickRepliesChanged", load);
    return () => {
      cancelled = true;
      window.removeEventListener("quickRepliesChanged", load);
    };
  }, [canQuickReply]);
  // از چند پاسخ با یک اسم (مثلاً برای دو بخش، یا نسخه‌ی بیمار و پزشک) فقط یکی:
  // اول پاسخ همین بخش، بعد پرکاربردترین
  const visibleQuickReplies = useMemo(() => {
    const dept = Number(ticket?.to_department?.id);
    const best = new Map();
    allQuickReplies.forEach((qr) => {
      const key = String(qr.shortcut || "").replace(/\u200c/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
      if (!key) return;
      const prev = best.get(key);
      const score = (q) => (Number(q.department_id) === dept ? 1e9 : 0) + (q.usage_count ?? 0);
      if (!prev || score(qr) > score(prev)) best.set(key, qr);
    });
    return [...best.values()];
  }, [allQuickReplies, ticket?.to_department?.id]);
  // پاسخ سریعی که به پیام بیمار مربوط است جلوتر می‌آید
  const relevantQuickReplyIds = useMemo(() => {
    const words = String(lastPeerText || "")
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    if (!words.length) return new Set();
    const ids = new Set();
    visibleQuickReplies.forEach((qr) => {
      const hay = `${qr.shortcut || ""} ${qr.content || ""}`;
      if (words.some((w) => hay.includes(w))) ids.add(qr.id);
    });
    return ids;
  }, [visibleQuickReplies, lastPeerText]);
  // همه‌ی پاسخ‌ها در ردیف، قابل اسکرول: اول مربوط‌ها، بعد تازه‌ها (سه روز اخیر)، بعد پراستفاده‌ها
  const topQuickReplies = useMemo(() => {
    const fresh = (q) => Date.now() - new Date(q.created_at || 0).getTime() < 3 * 24 * 60 * 60 * 1000;
    return [...visibleQuickReplies].sort(
      (x, y) =>
        (relevantQuickReplyIds.has(y.id) ? 1 : 0) - (relevantQuickReplyIds.has(x.id) ? 1 : 0) ||
        (fresh(y) ? 1 : 0) - (fresh(x) ? 1 : 0) ||
        (y.usage_count ?? 0) - (x.usage_count ?? 0)
    );
  }, [visibleQuickReplies, relevantQuickReplyIds]);
  // کسی که هنوز پاسخ سریع ندارد: چند پاسخ آماده، جدا برای پزشک و بیمار
  const viewerIsAssignee =
    currentUserRemoteId != null && Number(ticket?.assignee?.remote_id) === Number(currentUserRemoteId);
  const starterChips = useMemo(() => {
    if (!canUse("quickReplies")) return [];
    if (!quickRepliesLoaded || allQuickReplies.length >= STARTER_HIDE_AT) return [];
    const have = new Set(allQuickReplies.map((qr) => String(qr.shortcut || "").trim()));
    const set = STARTER_QUICK_REPLIES[viewerIsAssignee ? "doctor" : "patient"] || [];
    return set.filter((x) => !have.has(x.shortcut));
  }, [quickRepliesLoaded, allQuickReplies, viewerIsAssignee]);
  const adoptStarter = useCallback(
    async (starter) => {
      // بار اول فرستاده نمی‌شود: متن را ما نوشته‌ایم، پس کاربر اول می‌بیند چه چیزی به اسم او می‌رود
      setText(starter.content);
      requestAnimationFrame(() => {
        const ta = inputRef.current;
        if (!ta) return;
        ta.focus();
        try {
          ta.setSelectionRange(ta.value.length, ta.value.length);
        } catch {
          // ignore
        }
      });
      const departmentId = ticket?.to_department?.id;
      if (!departmentId) return;
      try {
        const res = await fetch(getApiUrl("/quick-replies"), {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ shortcut: starter.shortcut, content: starter.content, department_id: departmentId }),
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        const created = data?.data || { ...starter, id: `tmp-${Date.now()}`, usage_count: 0 };
        setAllQuickReplies((prev) => [...prev, created]);
        try {
          sessionStorage.removeItem("quick-replies-all");
          sessionStorage.removeItem("quick-replies-all-time");
          localStorage.removeItem(QUICK_REPLIES_KEY);
        } catch {
          // ignore
        }
        setStarterToast(created);
      } catch {
        // اگر ذخیره نشد، متن دست‌کم در کادر هست
      }
    },
    [ticket?.to_department?.id]
  );
  useEffect(() => {
    if (!starterToast) return undefined;
    const tm = setTimeout(() => setStarterToast(null), 6000);
    return () => clearTimeout(tm);
  }, [starterToast]);

  const aiChips = useMemo(
    () =>
      (betaQuickReplyEnabled ? aiOptions : []).slice(0, 2).map((o) => {
        const base = o.label || o.body.split(/\s+/).slice(0, 4).join(" ");
        return { ...o, short: base.length > 18 ? `${base.slice(0, 17).trim()}…` : base };
      }),
    [aiOptions]
  );
  useEffect(() => {
    if (!String(text || "").trim()) aiInsertedRef.current = "";
  }, [text]);
  const insertAiSuggestion = useCallback((o) => {
    aiInsertedRef.current = o.body;
    setText(o.body);
    requestAnimationFrame(() => {
      const ta = inputRef.current;
      if (!ta) return;
      ta.focus();
      try {
        ta.setSelectionRange(ta.value.length, ta.value.length);
      } catch {
        // ignore
      }
    });
  }, []);
  const typedPrefix = (text || "").trim();
  const hasComposeIndicators = !!(composeIndicators && (composeIndicators.showPaid || composeIndicators.showQuickChat || composeIndicators.showMarham));
  const suggestedQuickReply = useMemo(() => {
    if (!betaQuickReplyEnabled || slashQuery !== null || typedPrefix.length < 2 || typedPrefix.includes("\n")) return null;
    // هم با اسم پاسخ (مثلاً «پیگ») و هم با اول خود متن (مثلاً «ببخ») پیدا می‌شود
    const norm = (v) =>
      String(v || "")
        .replace(/\u200c/g, " ")
        .replace(/ي/g, "ی")
        .replace(/ك/g, "ک")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
    const q = norm(typedPrefix);
    const scored = [];
    visibleQuickReplies.forEach((qr) => {
      const sc = norm(qr.shortcut);
      const body = norm(qr.content);
      if (sc && sc !== q && sc.startsWith(q)) scored.push({ qr, rank: 2 });
      else if (body && body !== q && body.startsWith(q)) scored.push({ qr, rank: 1 });
    });
    if (!scored.length) return null;
    return scored.sort((x, y) => y.rank - x.rank || (y.qr.usage_count ?? 0) - (x.qr.usage_count ?? 0))[0].qr;
  }, [visibleQuickReplies, typedPrefix, slashQuery]);

  // لمس پاسخ سریع = فرستادن، مثل تلگرام. متن اول در کادر می‌نشیند و در رندر بعدی فرستاده می‌شود
  const handleSendRef = useRef(null);
  // نگه داشتن انگشت یا کلیک راست روی یک پاسخ سریع: منوی ویرایش و حذف
  const [qrMenu, setQrMenu] = useState(null);
  const [deleteQrTarget, setDeleteQrTarget] = useState(null);
  const [attachSheetOpen, setAttachSheetOpen] = useState(false);
  const qrPressTimerRef = useRef(null);
  const qrLongPressedRef = useRef(false);
  const startQrPress = useCallback((qr) => {
    qrLongPressedRef.current = false;
    clearTimeout(qrPressTimerRef.current);
    qrPressTimerRef.current = setTimeout(() => {
      qrLongPressedRef.current = true;
      setQrMenu(qr);
      try {
        navigator.vibrate?.(15);
      } catch {
        // ignore
      }
    }, 450);
  }, []);
  const cancelQrPress = useCallback(() => clearTimeout(qrPressTimerRef.current), []);
  const editQuickReplyBeforeSend = useCallback((qr) => {
    setQrMenu(null);
    if (!qr?.content) return;
    setText(qr.content);
    requestAnimationFrame(() => {
      const ta = inputRef.current;
      if (!ta) return;
      ta.focus();
      const len = ta.value.length;
      try {
        ta.setSelectionRange(len, len);
      } catch {
        // ignore
      }
    });
  }, []);
  const deleteQuickReply = useCallback((qr) => {
    setQrMenu(null);
    if (!qr?.id) return;
    setDeleteQrTarget(qr);
  }, []);
  const confirmDeleteQuickReply = useCallback(async () => {
    const qr = deleteQrTarget;
    setDeleteQrTarget(null);
    if (!qr?.id) return;
    try {
      const res = await fetch(getApiUrl(`/quick-replies/${qr.id}`), { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error(String(res.status));
      setAllQuickReplies((prev) => prev.filter((x) => x.id !== qr.id));
      try {
        sessionStorage.removeItem("quick-replies-all");
        sessionStorage.removeItem("quick-replies-all-time");
        localStorage.removeItem(QUICK_REPLIES_KEY);
      } catch {
        // ignore
      }
      window.dispatchEvent(new Event("quickRepliesChanged"));
    } catch {
      showErrorToast("حذف پاسخ سریع انجام نشد.");
    }
  }, [deleteQrTarget]);
  const insertQuickReplyReplacing = useCallback((qr) => {
    if (!qr?.content) return;
    // send straight away: putting the text in the input first made it flash there before the send
    void handleSendRef.current?.(null, qr.content);
    if (qr.id) {
      fetch(getApiUrl(`/quick-replies/${qr.id}/increment`), { method: "POST", credentials: "include" }).catch(() => {});
    }
  }, []);

  const loadQuickReplies = useCallback(async () => {
    setQuickReplyLoading(true);
    setQuickReplyFailed(false);
    try {
      const cacheKey = "quick-replies-all";
      const cacheTimeKey = `${cacheKey}-time`;
      const cached = sessionStorage.getItem(cacheKey);
      const cacheTime = sessionStorage.getItem(cacheTimeKey);
      if (cached && cacheTime && Date.now() - parseInt(cacheTime, 10) < 5 * 60 * 1000) {
        try {
          setQuickReplies(JSON.parse(cached));
          return;
        } catch (_) {}
      }
      const list = await fetchQuickRepliesList();
      setQuickReplies(list);
      sessionStorage.setItem(cacheKey, JSON.stringify(list));
      sessionStorage.setItem(cacheTimeKey, String(Date.now()));
    } catch (err) {
      console.error("Failed to fetch quick replies:", err);
      setQuickReplies([]);
      setQuickReplyFailed(true);
    } finally {
      setQuickReplyLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!quickReplyOpen || effectiveQuickReplySearch.trim()) return;
    loadQuickReplies();
  }, [quickReplyOpen, effectiveQuickReplySearch, loadQuickReplies, quickReplyRetry]);

  useEffect(() => {
    setSelectedQuickReplyIndex(slashQuery !== null ? 0 : -1);
  }, [slashQuery]);

  useEffect(() => {
    if (!quickReplyOpen || !effectiveQuickReplySearch.trim()) return;
    setQuickReplyLoading(true);
    setQuickReplyFailed(false);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          getApiUrl(`/quick-replies/search?q=${encodeURIComponent(effectiveQuickReplySearch)}`),
          { credentials: "include" }
        );
        if (res.ok) {
          const data = await res.json();
          setQuickReplies(data?.data || []);
        } else {
          setQuickReplies([]);
          setQuickReplyFailed(true);
        }
      } catch (err) {
        console.error("Failed to search quick replies:", err);
        setQuickReplies([]);
        setQuickReplyFailed(true);
      } finally {
        setQuickReplyLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [effectiveQuickReplySearch, quickReplyOpen, quickReplyRetry]);

  useEffect(() => {
    const handler = () => {
      setShowQuickReplyPanel(true);
      setQuickReplySearch("");
      setSelectedQuickReplyIndex(-1);
      // کیبورد بی‌دلیل باز نشود: فهرست بالای خانه‌ی پیام، بدون خانه‌ی جستجو
      inputRef.current?.blur();
    };
    window.addEventListener("openQuickReplyPanel", handler);
    return () => window.removeEventListener("openQuickReplyPanel", handler);
  }, []);

  const handleQuickReplySelect = useCallback((quickReply) => {
    const content = quickReply?.content || "";
    const wasSlash = /^\/[^\n]{0,40}$/.test(inputRef.current?.value || "");
    if (content) {
      setText((prev) => (wasSlash || !prev ? content : prev + " " + content));
    }
    setShowQuickReplyPanel(false);
    setQuickReplySearch("");
    setSelectedQuickReplyIndex(-1);
    if (wasSlash) inputRef.current?.focus();
    if (quickReply?.id) {
      fetch(getApiUrl(`/quick-replies/${quickReply.id}/increment`), {
        method: "POST",
        credentials: "include",
      }).catch((err) => console.error("Failed to increment quick reply:", err));
    }
  }, []);

  useEffect(() => {
    if (!insertDraftRef) return undefined;
    insertDraftRef.current = (content) => {
      const body = String(content || "").trim();
      if (!body) return;
      setText((prev) => {
        const cur = String(prev || "");
        // Do not overwrite in-progress typing — append with a blank line
        if (cur.trim()) return `${cur.trimEnd()}\n\n${body}`;
        return body;
      });
      inputRef.current?.focus();
    };
    return () => {
      insertDraftRef.current = null;
    };
  }, [insertDraftRef]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        quickReplyPanelRef.current &&
        !quickReplyPanelRef.current.contains(e.target) &&
        !e.target.closest(".ticket-data-tags__quick-reply-btn")
      ) {
        setShowQuickReplyPanel(false);
      }
    };
    if (showQuickReplyPanel) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [showQuickReplyPanel]);

  const onFileSelected = useCallback((e) => {
    if (editingMessage?.id) {
      e.target.value = "";
      return;
    }
    const raw = Array.from(e.target.files || []);
    const valid = [];
    for (const file of raw) {
      if (isFilenameBlocked(file.name)) {
        showErrorToast("این نوع فایل برای آپلود مجاز نیست.");
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        showErrorToast(fileTooLargeMessage(file));
        continue;
      }
      if (uploadedFiles.length + valid.length >= MAX_FILES) {
        showErrorToast("حداکثر تعداد فایل‌ها " + MAX_FILES + " است.");
        break;
      }
      valid.push(file);
    }
    if (valid.length > 0) {
      setUploadedFiles((prev) => [...prev, ...valid]);
    }
    e.target.value = "";
  }, [uploadedFiles.length, editingMessage?.id]);
  // برگه‌ی پیوست داخل مودال است و باید آخرین نسخه را صدا بزند
  const onFileSelectedRef = useRef(onFileSelected);
  onFileSelectedRef.current = onFileSelected;

  // گالری با کیفیت اصلی: عکس‌های انتخاب‌شده بدون فشرده‌سازی می‌روند
  const keepOriginalPickRef = useRef(false);
  const onGallerySelected = useCallback((e) => {
    if (keepOriginalPickRef.current) {
      keepOriginalPickRef.current = false;
      for (const file of Array.from(e.target.files || [])) {
        if (file.type?.startsWith("image/")) setKeepOriginal(file, true);
      }
    }
    onFileSelected(e);
  }, [onFileSelected]);

  // کشیدن و رها کردن فایل روی صفحه (کامپیوتر)، مثل تلگرام
  const [dropActive, setDropActive] = useState(false);
  const dragDepthRef = useRef(0);
  useEffect(() => {
    const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes("Files");
    const onEnter = (e) => {
      if (!hasFiles(e) || editingMessage?.id) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setDropActive(true);
    };
    const onOver = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };
    const onLeave = (e) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setDropActive(false);
    };
    const onDrop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setDropActive(false);
      if (editingMessage?.id) return;
      const files = e.dataTransfer?.files;
      if (files?.length) onFileSelected({ target: { files, value: "" } });
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [onFileSelected, editingMessage?.id]);

  // پیام ویدیویی از منوی پیوست شروع می‌شود، نه از دکمه‌ی میکروفون (پایین تعریف می‌شود)
  const startLockedVideoNoteRef = useRef(null);

  const openNativeAttachmentChooser = useCallback(() => {
    if (editingMessage?.id) return;
    setAttachSheetOpen(true);
  }, [editingMessage?.id]);

  const formatTime = useCallback((milliseconds) => {
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  }, []);

  const stopRecording = useCallback(() => {
    if (ticketId != null) sendRecording(ticketId, false);
    // ترک‌های میکروفون در onstop ضبط‌کننده بسته می‌شوند؛ بستن زودتر در Safari آخرین تکه‌ی صدا را از بین می‌برد
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === "recording") {
      recorder.stop();
    } else if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((track) => track.stop());
      audioStreamRef.current = null;
    }
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    setRecordingStream(null);
    setIsRecording(false);
  }, [ticketId]);

  const startRecording = useCallback(async () => {
    try {
      recordingChunksRef.current = [];
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      setRecordingStream(stream);

      const mimeType = pickRecorderMimeType();

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        if (!skipNextSetAudioBlobRef.current) {
          if (recordingChunksRef.current.length > 0) {
            // mimeType خالی یعنی مرورگر خودش قالب را انتخاب کرده (مثلاً audio/mp4 در Safari)
            const blob = new Blob(recordingChunksRef.current, {
              type: recorder.mimeType || mimeType || "audio/webm",
            });
            setAudioBlob(blob);
          } else {
            setAudioBlob(new Blob([], { type: recorder.mimeType || mimeType || "audio/webm" }));
          }
        }
        if (stream) {
          stream.getTracks().forEach((track) => track.stop());
        }
        audioStreamRef.current = null;
      };

      recorder.onerror = (event) => {
        console.error("MediaRecorder error:", event);
        showErrorToast("خطا در ضبط صدا. لطفاً دوباره تلاش کنید.");
        if (recorder.state !== "inactive") recorder.stop();
        if (stream) stream.getTracks().forEach((track) => track.stop());
        audioStreamRef.current = null;
        setRecordingStream(null);
        setIsRecording(false);
        if (recordingTimerRef.current) {
          clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        recordingStartTimeRef.current = null;
      };

      mediaRecorderRef.current = recorder;
      recorder.start(100);
      setIsRecording(true);
      setRecordingTime(0);
      recordingStartTimeRef.current = Date.now();
      if (ticketId != null) sendRecording(ticketId, true);

      recordingTimerRef.current = setInterval(() => {
        if (recordingStartTimeRef.current) {
          const elapsed = Date.now() - recordingStartTimeRef.current;
          setRecordingTime(elapsed);
          if (elapsed >= MAX_RECORDING_TIME) {
            showWarningToast("ضبط به سقف ۵ دقیقه رسید و آماده‌ی ارسال است.");
            if (
              mediaRecorderRef.current &&
              mediaRecorderRef.current.state === "recording"
            ) {
              mediaRecorderRef.current.stop();
            }
            if (recordingTimerRef.current) {
              clearInterval(recordingTimerRef.current);
              recordingTimerRef.current = null;
            }
            // ترک‌های میکروفون در onstop بسته می‌شوند
            setIsRecording(false);
            recordingStartTimeRef.current = null;
          }
        }
      }, 100);
    } catch (err) {
      console.error("Error starting recording:", err);
      if (
        err.name === "NotAllowedError" ||
        err.name === "PermissionDeniedError"
      ) {
        showErrorToast(
          "دسترسی به میکروفون مجاز نیست. لطفاً در تنظیمات مرورگر دسترسی را فعال کنید."
        );
      } else if (
        err.name === "NotFoundError" ||
        err.name === "DevicesNotFoundError"
      ) {
        showErrorToast("هیچ میکروفونی یافت نشد.");
      } else {
        showErrorToast("خطا در دسترسی به میکروفون. لطفاً دوباره تلاش کنید.");
      }
    }
  }, []);

  const cancelRecording = useCallback(() => {
    stopRecording();
    setRecordingStream(null);
    setAudioBlob(null);
    setRecordingTime(0);
  }, [stopRecording]);

  useEffect(() => {
    if (audioBlob) {
      const url = URL.createObjectURL(audioBlob);
      setAudioBlobUrl(url);
      return () => {
        URL.revokeObjectURL(url);
        setAudioBlobUrl("");
      };
    }
    setAudioBlobUrl("");
  }, [audioBlob]);

  // Auto-resize textarea: حداقل ۱ خط، حداکثر موبایل ۵ خط و دسکتاپ ۱۰ خط
  const REPLY_INPUT_MIN_HEIGHT = 44; // 11+11 padding + 22px line-height
  const getReplyInputMaxHeight = useCallback(() => {
    const isMobile = typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches;
    const lineHeightPx = 22; // matches CSS line-height: 22px
    const paddingY = 16; // padding 8px top + 8px bottom
    const maxLines = isMobile ? 8 : 10;
    return maxLines * lineHeightPx + paddingY;
  }, []);
  const hasCopilotPlaceholder = Boolean(
    copilotDraft && !String(text).trim() && !editingMessage?.id
  );
  const resizeInput = useCallback(() => {
    const ta = inputRef.current;
    if (!ta) return;
    if (hasCopilotPlaceholder) {
      ta.style.height = "";
      return;
    }
    ta.style.height = "1px";
    const maxH = getReplyInputMaxHeight();
    const h = Math.max(REPLY_INPUT_MIN_HEIGHT, Math.min(ta.scrollHeight, maxH));
    ta.style.height = `${h}px`;
  }, [getReplyInputMaxHeight, hasCopilotPlaceholder]);
  useEffect(() => {
    resizeInput();
  }, [text, copilotDraft, hasCopilotPlaceholder, resizeInput]);

  const acceptCopilotDraft = useCallback(() => {
    const body = String(copilotDraft || "").trim();
    if (!body || String(text).trim()) return;
    setText(body);
    requestAnimationFrame(() => {
      resizeInput();
      const ta = inputRef.current;
      if (!ta) return;
      ta.focus();
      const len = ta.value.length;
      try {
        ta.setSelectionRange(len, len);
      } catch (_) {
        /* ignore */
      }
    });
  }, [copilotDraft, text, resizeInput]);

  // بعد از ارسال و پاک شدن متن، فوکus را بعد از paint React برگردان (iOS)
  useLayoutEffect(() => {
    if (!keepKeyboardOpenRef.current) return;
    if (isRecording || audioBlob) return;
    keepKeyboardOpenRef.current = false;
    scheduleComposeFocus(inputRef);
  }, [text, isRecording, audioBlob]);
  // بعد از paste یا تغییر برنامه‌ای متن (مثل پاسخ سریع) هم ارتفاع را یک‌بار به‌روز کن
  const handleInputChange = useCallback((e) => {
    const value = e.target.value;
    setText(value);
    requestAnimationFrame(() => resizeInput());
    if (ticketId == null) return;
    sendTyping(ticketId, true);
    if (typingEndTimeoutRef.current) clearTimeout(typingEndTimeoutRef.current);
    typingEndTimeoutRef.current = setTimeout(() => {
      typingEndTimeoutRef.current = null;
      sendTyping(ticketId, false);
    }, 2500);
  }, [resizeInput, ticketId]);

  const handleClearText = useCallback(() => {
    setText("");
    requestAnimationFrame(() => resizeInput());
    inputRef.current?.focus();
    if (ticketId != null) {
      sendTyping(ticketId, false);
      if (typingEndTimeoutRef.current) {
        clearTimeout(typingEndTimeoutRef.current);
        typingEndTimeoutRef.current = null;
      }
    }
  }, [resizeInput, ticketId]);

  const handleInputFocus = useCallback(() => {
    if (isIOSDevice()) {
      if (inputRef.current) {
        const ta = inputRef.current;
        const len = ta.value.length;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            ta.setSelectionRange(len, len);
          });
        });
      }
      setTimeout(() => {
        window.scrollTo(0, 0);
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      }, 40);
    }
  }, []);

  const handlePaste = useCallback((e) => {
    const pasted = e.clipboardData?.getData("text") || "";
    const ta = e.currentTarget;
    const selected = ta ? ta.selectionEnd - ta.selectionStart : 0;
    const room = MAX_MESSAGE_LENGTH - (ta?.value.length ?? 0) + selected;
    if (pasted.length > room) {
      const cut = pasted.length - Math.max(0, room);
      showWarningToast(
        `متن از سقف ۴۰۹۶ حرف بیشتر بود و ${cut.toLocaleString("fa-IR")} حرف آخرش جا نشد.`
      );
    }
    if (editingMessage?.id) {
      requestAnimationFrame(() => resizeInput());
      return;
    }
    const items = e.clipboardData?.items;
    if (items) {
      const imageFiles = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        // هر فایلی که کپی شده (عکس، PDF، ...) چسبانده می‌شود، نه فقط عکس
        if (item.kind === "file") {
          const blob = item.getAsFile();
          if (blob) {
            const fileName = blob.name || `clipboard-image.${(item.type || "image/png").split("/")[1] || "png"}`;
            imageFiles.push(new File([blob], fileName, { type: item.type || blob.type }));
          }
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        const valid = [];
        for (const file of imageFiles) {
          if (isFilenameBlocked(file.name)) {
            showErrorToast("این نوع فایل برای آپلود مجاز نیست.");
            continue;
          }
          if (file.size > MAX_FILE_SIZE) {
            showErrorToast(fileTooLargeMessage(file));
            continue;
          }
          if (uploadedFiles.length + valid.length >= MAX_FILES) {
            showErrorToast("حداکثر تعداد فایل‌ها " + MAX_FILES + " است.");
            break;
          }
          valid.push(file);
        }
        if (valid.length > 0) {
          setUploadedFiles((prev) => [...prev, ...valid]);
        }
        return;
      }
    }
    requestAnimationFrame(() => resizeInput());
  }, [resizeInput, uploadedFiles.length, editingMessage?.id]);

  // افزودن مقدار تگ‌های Ticket Data به ادیتور هنگام کلیک روی آن‌ها
  useEffect(() => {
    const handler = (event) => {
      const value = event?.detail?.value;
      if (!value) return;
      const textToInsert = String(value);
      // افزودن به انتهای متن فعلی با یک فاصله
      setText((prev) => {
        if (!prev) return textToInsert;
        const needsSpace = !/\s$/.test(prev);
        return prev + (needsSpace ? " " : "") + textToInsert;
      });
      inputRef.current?.focus();
    };
    window.addEventListener("ticketDataTagInsert", handler);
    return () => {
      window.removeEventListener("ticketDataTagInsert", handler);
    };
  }, []);

  // ارسال متن فعلی ادیتور هنگام درخواست برای «افزودن پاسخ سریع»
  const textRef = useRef(text);
  textRef.current = text;
  useEffect(() => {
    const handler = () => {
      window.dispatchEvent(
        new CustomEvent("editorContentForAddQuickReply", {
          detail: { content: textRef.current || "" },
        })
      );
    };
    window.addEventListener("requestEditorContentForAddQuickReply", handler);
    return () => {
      window.removeEventListener("requestEditorContentForAddQuickReply", handler);
    };
  }, []);

  /* Pin compose بالای کیبورد: interactive-widget=resizes-content + useViewportHeight */

  const performSend = useCallback(
    async (payload, optimisticMessageKey, onUploadProgress, signal, perFile = null) => {
      const { content, files, blobToSend, quotedMessage: qMsg } = payload;
      const hasAttachments = files?.length > 0;
      const hasVoice = blobToSend && blobToSend.size > 0;
      let uploadedAttachments = [];
      // Support has no presigned upload: the files travel with the message (multipart, below)
      const sendFilesWithMessage = isSupportMode();
      let multipartFiles = [];

      if (hasVoice || hasAttachments) {
        try {
          const finalFiles = hasAttachments
            ? await compressImages(files, imageCompressionEnabled)
            : [];
          if (signal?.aborted) throw new UploadAbortedError();
          const filesToUpload = buildFilesForUpload(blobToSend, finalFiles);
          if (filesToUpload.length > 0 && sendFilesWithMessage) {
            multipartFiles = filesToUpload;
          } else if (filesToUpload.length > 0) {
            setIsUploading(true);
            uploadedAttachments = await uploadFilesToS3(filesToUpload, {
              onOverallProgress: onUploadProgress,
              signal,
              // لغو تک‌فایل فقط وقتی ویس در کار نیست (اندیس‌ها با فایل‌ها یکی است)
              fileSignals: hasVoice ? undefined : perFile?.signals,
              onFileProgress: hasVoice ? undefined : perFile?.onProgress,
            });
          }
        } catch (err) {
          setIsUploading(false);
          if (
            err instanceof UploadAbortedError ||
            err?.name === "UploadAbortedError" ||
            err?.name === "AbortError"
          ) {
            return "cancelled";
          }
          const errMsg = toUserMessage(err?.message, "آپلود فایل ناموفق بود.");
          if (onUpdateOptimisticMessage) {
            onUpdateOptimisticMessage(null, {
              status: "failed",
              _errorMessage: errMsg,
            });
          }
          showErrorToast(errMsg);
          return false;
        } finally {
          setIsUploading(false);
        }
      }

      if (signal?.aborted) throw new UploadAbortedError();

      const body = { content: content || "" };
      if (qMsg) {
        if (qMsg.id) body.quoted_message_id = qMsg.id;
        const qContent = qMsg.content || qMsg.body || "";
        if (qContent) body.quoted_content = qContent;
      }
      if (uploadedAttachments.length > 0) {
        body.uploaded_attachments = uploadedAttachments;
      }
      let res;
      try {
        res = multipartFiles.length
          ? await postTicketMultipart(
              getApiUrl(`/tickets/${ticketId}`),
              {
                content: body.content,
                quotedMessageId: body.quoted_message_id,
                quotedContent: body.quoted_content,
                files: multipartFiles,
              },
              {
                signal,
                onProgress: hasVoice ? undefined : onUploadProgress,
                onFileProgress: hasVoice ? undefined : perFile?.onProgress,
              }
            )
          : await fetch(getApiUrl(`/tickets/${ticketId}`), {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
              signal,
            });
      } catch (err) {
        if (
          err instanceof UploadAbortedError ||
          err?.name === "UploadAbortedError" ||
          err?.name === "AbortError"
        ) {
          return "cancelled";
        }
        throw err;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const errMsg = toUserMessage(data?.message, "ارسال پیام ناموفق بود.");
        if (onUpdateOptimisticMessage) {
          onUpdateOptimisticMessage(null, {
            status: "failed",
            _errorMessage: errMsg,
          });
        }
        showErrorToast(errMsg);
        return false;
      }
      if (onUpdateOptimisticMessage) {
        onUpdateOptimisticMessage(null, { status: "sent" });
      }

      const firstAttachment = uploadedAttachments[0] ?? multipartFiles[0];
      publishLocalTicketListPatch(ticketId, {
        event: "new_message",
        last_message_content: content || null,
        sender_remote_id: currentUserRemoteId,
        last_message_attachment:
          firstAttachment != null
            ? {
                filename: firstAttachment.filename || firstAttachment.name || null,
                mimetype: firstAttachment.mimetype || null,
              }
            : hasVoice
              ? { filename: "voice", mimetype: blobToSend?.type || "audio/webm" }
              : undefined,
      });

      return true;
    },
    [
      ticketId,
      imageCompressionEnabled,
      onUpdateOptimisticMessage,
      currentUserRemoteId,
    ]
  );

  const cancelActiveSend = useCallback((sendId, fileIndex) => {
    const id = sendId || null;
    // لغو فقط یک فایل؛ اگر فایلی نماند، کل ارسال لغو می‌شود
    if (id && typeof fileIndex === "number") {
      const entry = fileAbortRef.current.get(id);
      const ctrl = entry?.controllers?.[fileIndex];
      if (entry && ctrl) {
        if (entry.done.has(fileIndex)) return;
        ctrl.abort();
        const left = entry.controllers.filter((c) => !c.signal.aborted).length;
        if (left > 0) {
          onUpdateOptimisticMessage?.(entry.key ?? id, {
            attachments: entry.attachments.filter(
              (att) => !entry.controllers[att._outboundIndex]?.signal.aborted
            ),
          });
          return;
        }
      }
    }
    if (id) {
      fileAbortRef.current.delete(id);
      const controller = uploadAbortControllersRef.current.get(id);
      if (controller) {
        controller.abort();
        uploadAbortControllersRef.current.delete(id);
      }
      activePendingSendIdsRef.current.delete(id);
      void cancelPendingSend(id);
      onClearOptimisticMessage?.(id);
      return;
    }

    // بدون id: آخرین ارسال فعال را لغو کن (سازگاری با مسیرهای قدیمی)
    const pendingIds = [...activePendingSendIdsRef.current];
    const lastPending = pendingIds[pendingIds.length - 1];
    if (lastPending) {
      activePendingSendIdsRef.current.delete(lastPending);
      void cancelPendingSend(lastPending);
      onClearOptimisticMessage?.(lastPending);
    }
    const controllerEntries = [...uploadAbortControllersRef.current.entries()];
    const lastController = controllerEntries[controllerEntries.length - 1];
    if (lastController) {
      const [cid, controller] = lastController;
      controller.abort();
      uploadAbortControllersRef.current.delete(cid);
      onClearOptimisticMessage?.(cid);
    }
    setIsUploading(false);
    setUploadProgress({});
    setSending(false);
    composePrepareRef.current = false;
  }, [onClearOptimisticMessage, onUpdateOptimisticMessage]);

  useEffect(() => {
    if (!cancelUploadRef) return undefined;
    cancelUploadRef.current = cancelActiveSend;
    return () => {
      cancelUploadRef.current = null;
    };
  }, [cancelUploadRef, cancelActiveSend]);

  useEffect(() => {
    if (!retryRef) return;
    retryRef.current = async (retryData) => {
      if (!retryData || !onUpdateOptimisticMessage) return;
      const pendingId = retryData._pendingSendId || retryData._clientSendId;
      const retryKey = pendingId || null;
      onUpdateOptimisticMessage(retryKey, { status: "sending", _errorMessage: null });
      try {
        if (pendingId) {
          activePendingSendIdsRef.current.add(pendingId);
          const result = await retryPendingSend(pendingId);
          activePendingSendIdsRef.current.delete(pendingId);
          if (result === "cancelled") {
            onClearOptimisticMessage?.(pendingId);
            return;
          }
          return;
        }
        await performSend(retryData, retryKey, null);
      } catch {
        const errMsg = "ارتباط با سرور برقرار نشد.";
        onUpdateOptimisticMessage(retryKey, {
          status: "failed",
          _errorMessage: errMsg,
        });
        showErrorToast(errMsg);
      }
    };
    return () => { retryRef.current = null; };
  }, [retryRef, onUpdateOptimisticMessage, onClearOptimisticMessage, performSend]);

  const composePrepareRef = useRef(false);

  const handleSend = async (e, overrideText) => {
    if (e) e.preventDefault();
    if (!ticketId && !onCompose) return;
    // کیبورد فقط وقتی دوباره باز شود که پیش از ارسال باز بوده؛ بعد از ویس یا فایل، بی‌دلیل بالا نیاید
    const hadInputFocus = typeof document !== "undefined" && document.activeElement === inputRef.current;
    // فقط از double-tap هنگام آماده‌سازی همان ارسال جلوگیری کن؛ آپلود قبلی فرم را قفل نکند
    if (composePrepareRef.current) return;
    if (ticketId != null) {
      sendTyping(ticketId, false);
      sendRecording(ticketId, false);
    }

    const content = (typeof overrideText === "string" ? overrideText : text).trim();
    if (betaQuickReplyEnabled && aiInsertedRef.current && content) {
      try {
        const key = content.replace(/\s+/g, " ").slice(0, 40);
        const counts = JSON.parse(localStorage.getItem("hami_ai_reply_counts") || "{}");
        counts[key] = (counts[key] || 0) + 1;
        localStorage.setItem("hami_ai_reply_counts", JSON.stringify(counts));
        const offered = JSON.parse(localStorage.getItem("hami_ai_reply_offered") || "[]");
        const known = allQuickReplies.some((qr) => String(qr.content || "").trim() === content);
        if (counts[key] >= 3 && !offered.includes(key) && !known) {
          offered.push(key);
          localStorage.setItem("hami_ai_reply_offered", JSON.stringify(offered));
          setLearnOffer(content);
        }
      } catch {
        // ignore
      }
    }
    aiInsertedRef.current = "";
    const hasVoice = isRecording || audioBlob;
    const hasAttachments = uploadedFiles.length > 0;
    const hasQuote = !!quotedMessage;

    if (!hasVoice && !content && !hasAttachments && !hasQuote) return;

    composePrepareRef.current = true;

    if (onCompose) {
      // new conversation: nothing is sent from here, the caller files it (and validates it)
      setSending(true);
      try {
        if (isRecording) {
          skipNextSetAudioBlobRef.current = true;
          if (recordingTimerRef.current) {
            clearInterval(recordingTimerRef.current);
            recordingTimerRef.current = null;
          }
          setIsRecording(false);
          await stopRecorderAndWait(mediaRecorderRef.current);
          if (audioStreamRef.current) {
            audioStreamRef.current.getTracks().forEach((track) => track.stop());
            audioStreamRef.current = null;
          }
          skipNextSetAudioBlobRef.current = false;
        }
        const recorded = recordingChunksRef.current.length
          ? new Blob(recordingChunksRef.current, { type: mediaRecorderRef.current?.mimeType || "audio/webm" })
          : null;
        const blob = audioBlob || recorded;
        let files = hasVoice ? [] : [...uploadedFiles];
        if (files.length > 0 && imageCompressionEnabled) files = await compressImages(files, imageCompressionEnabled);
        const ok = await onCompose({ content, files, blob });
        if (ok) {
          setText("");
          setUploadedFiles([]);
          setAudioBlob(null);
          setRecordingTime(0);
        }
      } finally {
        setSending(false);
        composePrepareRef.current = false;
      }
      return;
    }

    let blobToSend = null;
    let mimeType = "audio/webm";

    try {
      if (isRecording) {
        skipNextSetAudioBlobRef.current = true;
        mimeType = mediaRecorderRef.current?.mimeType || "audio/webm";
        if (recordingTimerRef.current) {
          clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        setIsRecording(false);
        // تا تحویل آخرین تکه صبر می‌کنیم؛ ۵۰ms ثابت در Safari کافی نبود و ویس ناقص/بی‌صدا ارسال می‌شد
        await stopRecorderAndWait(mediaRecorderRef.current);
        if (audioStreamRef.current) {
          audioStreamRef.current.getTracks().forEach((track) => track.stop());
          audioStreamRef.current = null;
        }
        if (recordingChunksRef.current.length > 0) {
          blobToSend = new Blob(recordingChunksRef.current, {
            type: mimeType,
          });
        }
        skipNextSetAudioBlobRef.current = false;
      } else if (audioBlob) {
        blobToSend = audioBlob;
      }

      /** حالت ویرایش پیام واقعی: درخواست PUT با محتوا و اتچمنت‌ها */
      if (editingMessage?.id && onEditSubmit) {
        setSending(true);
        try {
          let finalFiles = hasVoice ? [] : [...uploadedFiles];
          if (finalFiles.length > 0 && imageCompressionEnabled) {
            finalFiles = await compressImages(finalFiles, imageCompressionEnabled);
          }
          await onEditSubmit(editingMessage.id, {
            content,
            files: finalFiles,
            blobToSend,
          });
          setText("");
          setUploadedFiles([]);
          setAudioBlob(null);
          setRecordingTime(0);
          onClearQuote?.();
          onClearEditing?.();
        } catch {
          // ignore
        } finally {
          setSending(false);
          if (hadInputFocus) keepKeyboardOpenRef.current = true;
          if (hadInputFocus) scheduleComposeFocus(inputRef);
        }
        return;
      }

      const clientSendId = `send-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const usePersistentVoiceQueue = !!(blobToSend && blobToSend.size > 0);
      const filesSnapshot = hasVoice ? [] : [...uploadedFiles];
      // offline text: kept on the device (IndexedDB) and sent by the same global queue the moment the connection is back
      const usePersistentTextQueue =
        !usePersistentVoiceQueue && isNewApp() && filesSnapshot.length === 0 && isBrowserOffline() && !!String(content || "").trim();
      const usePersistentQueue = usePersistentVoiceQueue || usePersistentTextQueue;
      const quotedSnapshot = quotedMessage ? { ...quotedMessage } : null;

      const quoteData = quotedMessage
        ? {
            id: quotedMessage.id,
            content: quotedMessage.content || quotedMessage.body || "",
            body: quotedMessage.content || quotedMessage.body || "",
          }
        : null;

      const retryData = usePersistentQueue
        ? { _pendingSendId: clientSendId, _clientSendId: clientSendId }
        : {
            content,
            files: filesSnapshot,
            blobToSend,
            quotedMessage: quotedSnapshot,
            _clientSendId: clientSendId,
          };

      let optimisticMessageKey = null;
      let optimisticAttachmentsSnapshot = [];
      /** در حالت ویرایش پیام خوش‌بینانه (بدون id) optimistic اضافه نکن – ارسال عادی انجام می‌شود */
      if (onAddOptimisticMessage && !editingMessage) {
        const imageDims =
          filesSnapshot.length > 0
            ? await readImageDimensionsForFiles(filesSnapshot, imageDimensions)
            : [];
        const fallbackTicket = ticket || {
          owner: ticket?.owner || { remote_id: currentUserRemoteId ?? null, full_name: "کاربر" },
          assignee: ticket?.assignee || null,
          viewer_remote_id: currentUserRemoteId ?? null,
        };
        const optimisticMsg = createOptimisticMessage(
          content,
          filesSnapshot,
          !!hasVoice,
          blobToSend,
          quoteData,
          fallbackTicket,
          retryData,
          currentUserRemoteId ?? fallbackTicket?.viewer_remote_id,
          ticketId,
          imageDims,
          clientSendId
        );
        optimisticAttachmentsSnapshot = optimisticMsg.attachments || [];
        optimisticMessageKey = onAddOptimisticMessage(optimisticMsg);
      }

      // فوکوس قبل از پاک‌کردن تا کیبورد iOS باز بماند
      if (hadInputFocus) keepKeyboardOpenRef.current = true;
      if (hadInputFocus) scheduleComposeFocus(inputRef);

      const clearComposeFields = () => {
        setText("");
        setUploadedFiles([]);
        setAudioBlob(null);
        setRecordingTime(0);
        skipNextSetAudioBlobRef.current = false;
        onClearQuote?.();
      };

      // Voice: persist blob to IndexedDB BEFORE clearing compose state.
      if (usePersistentQueue) {
        try {
          activePendingSendIdsRef.current.add(clientSendId);
          const enqueued = usePersistentTextQueue
            ? await enqueueTextSend({
                id: clientSendId,
                ticketId,
                content,
                quotedMessage: quotedSnapshot,
                senderRemoteId: currentUserRemoteId ?? null,
              })
            : await enqueueVoiceSend({
                id: clientSendId,
                ticketId,
                content,
                quotedMessage: quotedSnapshot,
                voiceBlob: blobToSend,
                voiceMimeType: blobToSend.type || mimeType || "audio/webm",
                senderRemoteId: currentUserRemoteId ?? null,
              });

          if (isMobileViewport()) {
            requestAnimationFrame(() => {
              clearComposeFields();
              if (hadInputFocus) scheduleComposeFocus(inputRef);
            });
          } else {
            clearComposeFields();
            if (hadInputFocus) scheduleComposeFocus(inputRef);
          }

          // آپلود در صف سراسری؛ فرم آزاد است برای ارسال بعدی
          void enqueued.done.then((result) => {
            activePendingSendIdsRef.current.delete(clientSendId);
            if (result === "cancelled") {
              onClearOptimisticMessage?.(clientSendId);
              return;
            }
            if (result === "failed") {
              if (optimisticMessageKey && onUpdateOptimisticMessage) {
                onUpdateOptimisticMessage(optimisticMessageKey, { status: "failed" });
              }
              return;
            }
            if (optimisticMessageKey && onUpdateOptimisticMessage) {
              onUpdateOptimisticMessage(optimisticMessageKey, {
                status: "sent",
                _uploadProgress: 100,
              });
            }
          });
          return;
        } catch (err) {
          activePendingSendIdsRef.current.delete(clientSendId);
          const errMsg = toUserMessage(err?.message, usePersistentTextQueue ? "ذخیرهٔ پیام برای ارسال ناموفق بود." : "ذخیره ویس برای ارسال ناموفق بود.");
          if (optimisticMessageKey && onUpdateOptimisticMessage) {
            onUpdateOptimisticMessage(optimisticMessageKey, {
              status: "failed",
              _errorMessage: errMsg,
            });
          }
          showErrorToast(errMsg);
          return;
        }
      }

      if (isMobileViewport()) {
        requestAnimationFrame(() => {
          clearComposeFields();
          if (hadInputFocus) scheduleComposeFocus(inputRef);
        });
      } else {
        clearComposeFields();
        if (hadInputFocus) scheduleComposeFocus(inputRef);
      }

      // متن / فایل / تصویر: آپلود در پس‌زمینه؛ دکمه ارسال قفل نمی‌شود
      const abortController = new AbortController();
      uploadAbortControllersRef.current.set(clientSendId, abortController);
      const fileKeys = filesSnapshot.map((file, idx) => `${file.name}-${file.size}-${idx}`);
      const fileEntry = {
        controllers: filesSnapshot.map(() => new AbortController()),
        done: new Set(),
        key: optimisticMessageKey,
        attachments: optimisticAttachmentsSnapshot,
      };
      const fileProgress = {};
      if (filesSnapshot.length > 0) fileAbortRef.current.set(clientSendId, fileEntry);
      if (fileKeys.length > 0) {
        setIsUploading(true);
        setUploadProgress((prev) => {
          const next = { ...prev };
          fileKeys.forEach((k) => {
            next[k] = { percent: 0 };
          });
          return next;
        });
      }

      void (async () => {
        try {
          const payload = {
            content,
            files: filesSnapshot,
            blobToSend: null,
            quotedMessage: quotedSnapshot,
          };
          const result = await performSend(
            payload,
            optimisticMessageKey,
            (percent) => {
              setUploadProgress((prev) => {
                const next = { ...prev };
                fileKeys.forEach((k) => {
                  next[k] = { percent };
                });
                return next;
              });
              if (optimisticMessageKey && onUpdateOptimisticMessage) {
                onUpdateOptimisticMessage(optimisticMessageKey, {
                  _uploadProgress: percent,
                });
              }
            },
            abortController.signal,
            {
              signals: fileEntry.controllers.map((c) => c.signal),
              onProgress: (i, percent) => {
                if (percent >= 100) fileEntry.done.add(i);
                fileProgress[i] = percent;
                if (optimisticMessageKey && onUpdateOptimisticMessage) {
                  onUpdateOptimisticMessage(optimisticMessageKey, {
                    _fileProgress: { ...fileProgress },
                  });
                }
              },
            }
          );
          if (result === "cancelled") {
            onClearOptimisticMessage?.(clientSendId);
            return;
          }
          if (result && !optimisticMessageKey) {
            if (typeof onSent === "function") onSent();
            if (editingMessage && onClearEditing) onClearEditing();
          }
        } catch (err) {
          if (
            err instanceof UploadAbortedError ||
            err?.name === "UploadAbortedError" ||
            err?.name === "AbortError"
          ) {
            onClearOptimisticMessage?.(clientSendId);
            return;
          }
          const errMsg = "ارتباط با سرور برقرار نشد.";
          if (optimisticMessageKey && onUpdateOptimisticMessage) {
            onUpdateOptimisticMessage(optimisticMessageKey, {
              status: "failed",
              _errorMessage: errMsg,
            });
          }
          showErrorToast(errMsg);
        } finally {
          uploadAbortControllersRef.current.delete(clientSendId);
          fileAbortRef.current.delete(clientSendId);
          if (uploadAbortControllersRef.current.size === 0) {
            setIsUploading(false);
            setUploadProgress({});
          }
        }
      })();
    } finally {
      composePrepareRef.current = false;
      if (!hasVoice) {
        if (hadInputFocus) keepKeyboardOpenRef.current = true;
        if (hadInputFocus) scheduleComposeFocus(inputRef);
      }
    }
  };

  const isAudioMode = isRecording || audioBlob;
  handleSendRef.current = handleSend;
  // cancelling an edit leaves nothing of the old message in the input (text or its quote)
  const cancelEditing = () => {
    onClearEditing?.();
    onClearQuote?.();
    setText("");
  };
  const isEditing = !!editingMessage?.id;
  const hasFloatingSend =
    Boolean(text.trim()) ||
    uploadedFiles.length > 0 ||
    Boolean(quotedMessage) ||
    isEditing;
  const primaryActionIsSend = hasFloatingSend || isAudioMode;
  const primaryActionLabel = isAudioMode
    ? "ارسال پیام صوتی"
    : hasFloatingSend
      ? editingMessage?.id
        ? "ذخیره ویرایش"
        : "ارسال پیام"
      : "ضبط پیام صوتی";
  const primaryActionDisabled =
    sending ||
    isCompressing ||
    composePrepareRef.current ||
    (primaryActionIsSend && !isAudioMode && !!editingMessageId) ||
    (!primaryActionIsSend && isEditing);

  const showClearText = text.length > 0;
  const inputDir = /^[^A-Za-z\u0600-\u06FF]*[A-Za-z]/.test(text) ? "ltr" : "rtl";
  // the copilot ghost only shows on an empty box, so it never meets the emoji mirror
  const textHasEmoji = /\p{Extended_Pictographic}/u.test(text);
  const [inputFocused, setInputFocused] = useState(false);
  // کادر تازه: هنگام نوشتن (فوکوس + متن) دکمه‌ی پیوست محو می‌شود تا جا برای متن بماند
  // ضربدر و سه‌نقطه‌ی داخل کادر و محو شدن پیوست فقط روی موبایل، دسکتاپ مثل قبل
  const betaMobile =
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 768px)").matches;
  const betaHideAttach = betaMobile && inputFocused && text.length > 0;
  const betaDotsVisible = betaMobile && tagsIslandCollapsed && Boolean(onOpenTagsIsland);

  // کادر تازه: مثل تلگرام، لمس کوتاه دکمه بین صدا و ویدیو عوض می‌کند و نگه داشتن ضبط می‌کند
  const [betaRecordMode, setBetaRecordMode] = useState("voice");
  const [videoNoteActive, setVideoNoteActive] = useState(false);
  const videoRecRef = useRef(null);
  const holdTimerRef = useRef(null);
  const holdEngagedRef = useRef(false);
  const holdActiveRef = useRef(false);
  const holdModeRef = useRef("voice");
  const holdStartXRef = useRef(0);
  const holdCancelledRef = useRef(false);
  const holdStartYRef = useRef(0);
  const holdLockedRef = useRef(false);
  const [betaHolding, setBetaHolding] = useState(false);
  const [betaLocked, setBetaLocked] = useState(false);
  const suppressClickRef = useRef(false);
  const voiceReleaseRef = useRef(null);
  const pendingVideoSendRef = useRef(false);
  const betaHoldEligible =
    !hasFloatingSend && !isAudioMode && !isEditing && !sending;

  const onVideoNoteDoneRef = useRef(null);
  onVideoNoteDoneRef.current = (blob) => {
    setVideoNoteActive(false);
    if (!canRecordVideoNote()) setBetaRecordMode("voice");
    if (!blob) return;
    pendingVideoSendRef.current = true;
    setUploadedFiles((prev) => [...prev, videoNoteFile(blob)]);
  };

  useEffect(() => {
    if (!pendingVideoSendRef.current || uploadedFiles.length === 0) return;
    pendingVideoSendRef.current = false;
    handleSend();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploadedFiles]);

  // رها کردن انگشت پیش از آماده شدن میکروفون: همین که ضبط شروع شد، ارسال یا لغو
  useEffect(() => {
    if (!isRecording || voiceReleaseRef.current === null) return;
    const send = voiceReleaseRef.current;
    voiceReleaseRef.current = null;
    if (send) handleSend();
    else cancelRecording();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRecording]);

  // لغوِ صدای قفل‌شده از پنل ضبط: حالت نگه داشتن را هم پاک کن
  useEffect(() => {
    if (isRecording || audioBlob || !betaLocked || holdModeRef.current !== "voice") return;
    holdActiveRef.current = false;
    holdLockedRef.current = false;
    setBetaHolding(false);
    setBetaLocked(false);
  }, [isRecording, audioBlob, betaLocked]);

  const endBetaHold = (send) => {
    if (!holdActiveRef.current) return;
    holdActiveRef.current = false;
    holdLockedRef.current = false;
    setBetaHolding(false);
    setBetaLocked(false);
    if (holdModeRef.current === "video") {
      videoRecRef.current?.stop(send);
      if (!videoRecRef.current && !send) setVideoNoteActive(false);
    } else if (isRecording) {
      if (send) handleSend();
      else cancelRecording();
    } else {
      voiceReleaseRef.current = send;
    }
  };

  const betaPointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    holdEngagedRef.current = true;
    holdActiveRef.current = false;
    holdCancelledRef.current = false;
    holdStartXRef.current = e.clientX;
    holdStartYRef.current = e.clientY;
    holdLockedRef.current = false;
    clearTimeout(holdTimerRef.current);
    holdTimerRef.current = setTimeout(() => {
      holdActiveRef.current = true;
      setBetaHolding(true);
      holdModeRef.current = betaRecordMode;
      if (betaRecordMode === "video") setVideoNoteActive(true);
      else startRecording();
    }, 300);
  };

  const betaPointerMove = (e) => {
    if (!holdActiveRef.current || holdCancelledRef.current || holdLockedRef.current) return;
    // کشیدن به بالا ضبط را قفل می‌کند تا بدون نگه داشتن ادامه پیدا کند
    if (holdStartYRef.current - e.clientY > 70) {
      holdLockedRef.current = true;
      setBetaLocked(true);
      return;
    }
    if (Math.abs(e.clientX - holdStartXRef.current) > 80) {
      holdCancelledRef.current = true;
      endBetaHold(false);
    }
  };

  const betaPointerUp = () => {
    if (!holdEngagedRef.current) return;
    holdEngagedRef.current = false;
    suppressClickRef.current = true;
    clearTimeout(holdTimerRef.current);
    if (holdActiveRef.current) {
      if (holdLockedRef.current) return;
      endBetaHold(!holdCancelledRef.current);
    } else if (!holdCancelledRef.current) {
      // لمس کوتاه: ضبط صدا شروع می‌شود و بدون نگه داشتن ادامه پیدا می‌کند.
      // پایان با دکمه‌ی ارسال یا لغو. (قبلاً لمس کوتاه به دوربین عوض می‌شد و پزشک‌ها اشتباه می‌کردند)
      startLockedRecording("voice");
    }
  };

  const startLockedRecording = (mode) => {
    holdModeRef.current = mode;
    holdActiveRef.current = true;
    holdLockedRef.current = true;
    holdCancelledRef.current = false;
    setBetaHolding(true);
    setBetaLocked(true);
    if (mode === "video") setVideoNoteActive(true);
    else startRecording();
  };
  startLockedVideoNoteRef.current = () => startLockedRecording("video");

  const betaPointerCancel = () => {
    if (!holdEngagedRef.current) return;
    holdEngagedRef.current = false;
    clearTimeout(holdTimerRef.current);
    if (!holdLockedRef.current) endBetaHold(false);
  };

  // ضبط قفل‌شده: لغو یا ارسال با دکمه
  const betaFinishLocked = (send) => {
    holdActiveRef.current = true;
    endBetaHold(send);
  };
  const showCopilotGhost = Boolean(
    copilotDraft && !String(text).trim() && !isEditing && !isAudioMode
  );

  /** خط اول پیام برای نمایش در هدر ویرایش */
  const editPreviewText = useMemo(() => {
    if (!editingMessage?.body && !editingMessage?.content) return "";
    const raw = stripQuickChatTokensForDisplay(
      String(editingMessage.body || editingMessage.content || "")
    );
    const stripped = raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const firstLine = stripped.split(/\r?\n/)[0] || stripped;
    return firstLine ? firstLine.slice(0, 50) + (firstLine.length > 50 ? "…" : "") : "";
  }, [editingMessage?.body, editingMessage?.content]);

  /** فقط خط اول پاسخ برای پیش‌نمایش (یکسان در Android و iOS Safari) */
  const quotePreviewHtml = useMemo(() => {
    if (!quotedMessage) return "";
    const raw = stripQuickChatTokensForDisplay(
      String(quotedMessage.content || quotedMessage.body || ""),
      { htmlLabels: true }
    );
    const firstLine = raw.split(/\r?\n/)[0]?.trim() || raw.trim() || "";
    return firstLine ? formatMessageBody(firstLine) : "";
  }, [quotedMessage?.content, quotedMessage?.body]);

  // the badges (paid / quick chat) sit in the chip row when it is shown, else float above the bar
  const qrChipRowShown =
    betaQuickReplyEnabled && canQuickReply && !isEditing && !quickReplyOpen && !isRecording && !audioBlob && !learnOffer &&
    !suggestedQuickReply && !typedPrefix && uploadedFiles.length === 0;

  return (
    <form
      ref={formRef}
      className="relative w-full shrink-0 bg-transparent px-2 pt-1 pb-[max(0.875rem,calc(env(safe-area-inset-bottom)+0.375rem))]"
      dir="rtl"
      onSubmit={handleSend}
    >
      {starterToast && (
        <div className="mx-2 mb-1.5 flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-[9px] text-[12.5px]">
          <span className="min-w-0 flex-1">«{starterToast.shortcut}» به پاسخ‌های سریع شما اضافه شد</span>
          {starterToast.id && !String(starterToast.id).startsWith("tmp-") && (
            <button
              type="button"
              className="cursor-pointer border-0 bg-transparent font-[inherit] font-semibold text-primary"
              onClick={() => {
                const qr = starterToast;
                setStarterToast(null);
                window.dispatchEvent(new CustomEvent("openAddQuickReplyModal", { detail: { qr } }));
              }}
            >
              ویرایش
            </button>
          )}
        </div>
      )}
      {betaQuickReplyEnabled && aiInsertedRef.current && typedPrefix && (
        <div className="mx-3 mb-1 text-[11.5px] text-primary">پیشنهاد هوشمند — پیش از ارسال بخوانید</div>
      )}
      {betaQuickReplyEnabled && learnOffer && !typedPrefix && (
        <div className="mx-2 mb-1.5 flex items-center gap-2.5 rounded-2xl bg-slate-100 px-3 py-2 text-[12.5px]">
          <span className="min-w-0 flex-1">این پاسخ را زیاد می‌فرستید. پاسخ سریع شود؟</span>
          <button
            type="button"
            className="cursor-pointer border-0 bg-transparent font-[inherit] font-semibold text-primary"
            onClick={() => {
              const content = learnOffer;
              setLearnOffer(null);
              window.dispatchEvent(new CustomEvent("openAddQuickReplyModal", { detail: { content } }));
            }}
          >
            ذخیره
          </button>
          <button type="button" className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-500 active:bg-black/[0.06] before:absolute before:-inset-1 before:content-['']" aria-label="بستن" onClick={() => setLearnOffer(null)}>
            <CloseIcon className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}
      {betaQuickReplyEnabled && canQuickReply && !isEditing && !quickReplyOpen && !isRecording && !audioBlob && !learnOffer && (
        suggestedQuickReply ? (
          <div className="mx-2 mb-1.5">
            <button
              type="button"
              className="flex w-full cursor-pointer items-baseline gap-2.5 rounded-2xl border-0 bg-slate-100 px-3.5 py-2.5 text-start font-[inherit]"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertQuickReplyReplacing(suggestedQuickReply)}
            >
              <span className="shrink-0 text-[13px] font-semibold text-primary">{suggestedQuickReply.shortcut}</span>
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-slate-500">{suggestedQuickReply.content}</span>
              <span className="shrink-0 text-xs text-primary">ارسال</span>
            </button>
          </div>
        ) : uploadedFiles.length === 0 ? (
          // while text is typed the row keeps its height (hidden, not removed): when the box empties after a
          // send the bar must not grow 40px, which shifted the whole list a few times
          <div className={cn(typedPrefix && "invisible pointer-events-none")} aria-hidden={typedPrefix ? true : undefined}>
          {/* its line is kept while the list is on the way: on a first load the starters are the likely answer */}
          {(starterChips.length > 0 || (!quickRepliesLoaded && !quickRepliesUnavailable)) && (
            <div className={cn("mx-3 mb-0.5 text-[11.5px] text-slate-500", starterChips.length === 0 && "invisible")}>پاسخ‌های پیشنهادی — با یک لمس مال شما می‌شوند</div>
          )}
          <div className="scrollbar-auto-hide mx-1 -mt-0.5 mb-0.5 flex gap-1.5 overflow-x-auto py-1" role="list" aria-label="پاسخ‌های سریع پرکاربرد">
            {hasComposeIndicators ? (
              <ChatPageComposeIndicators
                placement="chip"
                showPaid={composeIndicators.showPaid}
                showQuickChat={composeIndicators.showQuickChat}
                showMarham={composeIndicators.showMarham}
                onPaidClick={composeIndicators.onPaidClick}
                onQuickChatClick={composeIndicators.onQuickChatClick}
                onMarhamClick={composeIndicators.onMarhamClick}
              />
            ) : null}
            {/* «افزودن» اول ردیف، تا هر چند پاسخ سریع که باشد همیشه دم دست بماند */}
            <button
              type="button"
              className={cn(QR_CHIP, "flex w-8 items-center justify-center !px-0 text-primary")}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => window.dispatchEvent(new Event("openAddQuickReplyModal"))}
              aria-label="افزودن پاسخ سریع"
              title="افزودن پاسخ سریع"
            >
              <PlusIcon className="h-4 w-4" aria-hidden />
            </button>
            {aiChips.map((o, i) => (
              <button
                type="button"
                key={`ai-${i}`}
                role="listitem"
                className={cn(QR_CHIP, "max-w-[150px] !bg-[#ebefff] text-primary")}
                title={o.body}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertAiSuggestion(o)}
              >
                <span className="block truncate"><SparkleIcon className="me-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />{o.short}</span>
              </button>
            ))}
            {starterChips.map((st) => (
              <button
                type="button"
                key={`starter-${st.shortcut}`}
                role="listitem"
                className={cn(QR_CHIP, "border border-dashed border-slate-300 bg-transparent text-slate-500")}
                title={st.content}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => adoptStarter(st)}
              >
                <span className="block truncate">{st.shortcut}</span>
              </button>
            ))}
            {topQuickReplies.map((qr) => (
              <button
                type="button"
                key={qr.id}
                role="listitem"
                className={cn(QR_CHIP, relevantQuickReplyIds.has(qr.id) && "!bg-[#ebefff] text-primary")}
                title={qr.content}
                onMouseDown={(e) => e.preventDefault()}
                onPointerDown={() => startQrPress(qr)}
                onPointerUp={cancelQrPress}
                onPointerLeave={cancelQrPress}
                onPointerCancel={cancelQrPress}
                onContextMenu={(e) => {
                  e.preventDefault();
                  cancelQrPress();
                  setQrMenu(qr);
                }}
                onClick={() => {
                  if (qrLongPressedRef.current) {
                    qrLongPressedRef.current = false;
                    return;
                  }
                  insertQuickReplyReplacing(qr);
                }}
              >
                <span className="block truncate">{qr.shortcut}</span>
              </button>
            ))}
          </div>
          </div>
        ) : null
      )}
      <Modal isOpen={!!qrMenu} onClose={() => setQrMenu(null)} title={qrMenu?.shortcut} name="reply-quick-reply-menu" bodyClassName="!py-1">
        {qrMenu ? (
          <div role="menu">
            <p className="mb-1 line-clamp-2 text-[13px] leading-[1.7] text-slate-500">{qrMenu.content}</p>
            <button type="button" role="menuitem" className={QR_MENU_ITEM} onClick={() => editQuickReplyBeforeSend(qrMenu)}>
              ویرایش پیش از ارسال
            </button>
            <button
              type="button"
              role="menuitem"
              className={QR_MENU_ITEM}
              onClick={() => {
                const qr = qrMenu;
                setQrMenu(null);
                window.dispatchEvent(new CustomEvent("openAddQuickReplyModal", { detail: { qr } }));
              }}
            >
              ویرایش پاسخ سریع
            </button>
            <button type="button" role="menuitem" className={cn(QR_MENU_ITEM, "text-red-600")} onClick={() => deleteQuickReply(qrMenu)}>
              حذف
            </button>
          </div>
        ) : null}
      </Modal>
      {quickReplyOpen && (
        <div className="absolute inset-x-2 bottom-[calc(100%+4px)] z-40 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card" ref={quickReplyPanelRef} role="listbox" aria-label="پاسخ سریع">
          <div className="scrollbar-auto-hide max-h-[min(240px,38vh)] overflow-y-auto">
            {quickReplyLoading && quickReplies.length === 0 ? (
              <div className="p-3.5 text-center text-[13px] text-slate-500">در حال بارگذاری...</div>
            ) : quickReplies.length > 0 ? (
              (slashQuery !== null ? quickReplies : [...quickReplies].sort((x, y) => (y.usage_count ?? 0) - (x.usage_count ?? 0)))
                .slice(0, 30)
                .map((qr, index) => (
                  <button
                    type="button"
                    key={qr.id}
                    role="option"
                    aria-selected={selectedQuickReplyIndex === index}
                    className={cn(DOCK_ROW, selectedQuickReplyIndex === index && "bg-primary/10")}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleQuickReplySelect(qr)}
                  >
                    <span className="max-w-[40%] flex-none truncate text-[13.5px] font-semibold text-primary">{slashQuery !== null ? "/" : ""}{qr.shortcut}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-slate-500">{qr.content}</span>
                  </button>
                ))
            ) : quickReplyFailed ? (
              <div className="flex items-center justify-center gap-2 p-2 text-[13px] text-slate-500">
                <span>پاسخ‌های سریع دریافت نشد</span>
                <button
                  type="button"
                  className="min-h-10 cursor-pointer border-0 bg-transparent px-2 font-[inherit] text-[13px] font-semibold text-primary"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setQuickReplyRetry((n) => n + 1)}
                >
                  تلاش دوباره
                </button>
              </div>
            ) : (
              <div className="p-3.5 text-center text-[13px] text-slate-500">پاسخ سریعی پیدا نشد</div>
            )}
          </div>
          {slashQuery === null && (
            <button
              type="button"
              className={cn(DOCK_ROW, "border-t border-slate-100 text-[13.5px] text-primary")}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setShowQuickReplyPanel(false);
                window.dispatchEvent(new Event("openAddQuickReplyModal"));
              }}
            >
              + افزودن پاسخ سریع
            </button>
          )}
        </div>
      )}
      {isEditing && (
        <div className="mb-1.5 flex min-h-8 items-center justify-between gap-2 rounded-2xl bg-slate-100 px-3 py-1.5">
          <div className="flex min-w-0 flex-1 flex-row items-center gap-1.5">
            <span className="inline-flex shrink-0 items-center gap-[5px] text-xs font-semibold text-primary">
              <EditIcon className="h-3.5 w-3.5" aria-hidden />
              ویرایش پیام
            </span>
            {editPreviewText && (
              <>
                <span className="shrink-0 text-[10px] text-slate-400">·</span>
                <span className="min-w-0 truncate text-[11px] text-slate-400">{editPreviewText}</span>
              </>
            )}
          </div>
          <button
            type="button"
            className="relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-500 active:bg-black/[0.06] before:absolute before:-inset-1 before:content-['']"
            onClick={cancelEditing}
            aria-label="لغو ویرایش"
            title="لغو ویرایش"
          >
            <CloseIcon className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}
      <div className="relative flex w-full min-w-0 items-end gap-0 rounded-[25px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]">
        {/* on the pill, not in the text area: that one clips anything above it */}
        {!isAudioMode && text.length >= MESSAGE_COUNTER_FROM ? (
          <span
            className={cn(
              "pointer-events-none absolute -top-6 end-3 z-[2] rounded-md bg-white px-1.5 text-[11px] leading-5",
              text.length >= MAX_MESSAGE_LENGTH ? "text-red-600" : "text-slate-500"
            )}
            aria-live="polite"
          >
            {text.length >= MAX_MESSAGE_LENGTH
              ? "به سقف ۴۰۹۶ حرف رسیدید"
              : `${(MAX_MESSAGE_LENGTH - text.length).toLocaleString("fa-IR")} حرف مانده`}
          </span>
        ) : null}
        {!isAudioMode && tagsIslandCollapsed &&
          (!betaMobile ||
            composeIndicators?.showPaid ||
            composeIndicators?.showQuickChat ||
            composeIndicators?.showMarham) && (
          <div className={cn("order-2 shrink-0", !betaMobile && "relative")}>
            {/* indicators hide while the chip row shows them or "/" is typed; ⋮ stays */}
            {!(qrChipRowShown && hasComposeIndicators) && !typedPrefix && composeIndicators &&
              (composeIndicators.showPaid ||
                composeIndicators.showQuickChat ||
                composeIndicators.showMarham) && (
                <ChatPageComposeIndicators
                  placement="toggle"
                  showPaid={composeIndicators.showPaid}
                  showQuickChat={composeIndicators.showQuickChat}
                  showMarham={composeIndicators.showMarham}
                  onPaidClick={composeIndicators.onPaidClick}
                  onQuickChatClick={composeIndicators.onQuickChatClick}
                  onMarhamClick={composeIndicators.onMarhamClick}
                />
              )}
            {!betaMobile && onOpenTagsIsland && (
            <button
              type="button"
              className="relative z-[1] flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-slate-100 p-0 text-slate-600 active:bg-slate-200"
              onClick={onOpenTagsIsland}
              aria-label="باز کردن پاسخ‌های سریع و اطلاعات"
              title="پاسخ‌های سریع و اطلاعات"
            >
              <ThreeDotsIcon className="h-5 w-5" aria-hidden />
            </button>
            )}
          </div>
        )}
      <div className="order-1 min-w-0 flex-1 overflow-hidden rounded-[25px]">
        {quotedMessage && (
          // Telegram: a row inside the same pill — reply arrow, «پاسخ به …» in the accent colour, the text under it, ✕
          <div className="tg-rise flex min-h-0 flex-nowrap items-center gap-3 overflow-hidden pb-0.5 pe-1.5 ps-3.5 pt-2">
            <span className="flex shrink-0 items-center justify-center text-primary" aria-hidden>
              <SiteReplyIcon className="h-[22px] w-[22px]" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[14px] font-medium leading-[19px] text-primary">
                {editingMessage?.id ? "ویرایش پیام" : `پاسخ به ${quotedMessage.sender_name || "کاربر"}`}
              </span>
              <div
                className={cn("min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[14px] leading-[19px] text-slate-500", QUOTE_HTML)}
                dangerouslySetInnerHTML={{ __html: quotePreviewHtml }}
              />
            </div>
            <button
              type="button"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-500 active:bg-black/[0.06]"
              onClick={() => {
                onClearQuote?.();
                if (editingMessage) cancelEditing();
              }}
              title="حذف پاسخ"
              aria-label="حذف پاسخ"
            >
              <CloseIcon className="h-5 w-5" aria-hidden />
            </button>
          </div>
        )}
        {!isAudioMode && uploadedFiles.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto overscroll-x-contain px-2.5 pb-0.5 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="list" aria-label="پیوست‌ها">
            {uploadedFiles.map((file, idx) => {
              // تا پیش‌نمایش آماده شود جای خالی عکس می‌ماند؛ فقط اگر عکس باز نشد، مثل فایل نشان داده می‌شود
              const isImg = isImageFile(file) && attachThumbs.get(file) !== null;
              const isVid = String(file.type || "").startsWith("video/");
              const key = `${file.name}-${file.size}-${idx}`;
              const percent = uploadProgress[key]?.percent;
              const showProgress = typeof percent === "number" && percent >= 0 && percent < 100;
              const spoiler = String(file.name || "").toUpperCase().startsWith("SPOILER_");
              const removeBtn = (inChip) => (
                <button
                  type="button"
                  className={cn(
                    // 40px to tap, inside the thumbnail (which clips anything past its edge)
                    "absolute end-[3px] top-[3px] h-[18px] w-[18px] cursor-pointer rounded-full border-0 bg-black/55 p-0 text-white flex items-center justify-center before:absolute before:-end-[3px] before:-top-[3px] before:-bottom-[22px] before:-start-[22px] before:content-['']",
                    inChip && "end-1.5 top-1/2 -translate-y-1/2 bg-black/35"
                  )}
                  onClick={(e) => {
                    e.stopPropagation();
                    setUploadedFiles((prev) => prev.filter((_, i) => i !== idx));
                  }}
                  aria-label="حذف"
                >
                  <CloseIcon className="h-3 w-3" aria-hidden />
                </button>
              );
              if (isImg || isVid) {
                return (
                  <div
                    key={attachKey(file)}
                    role="listitem"
                    className="relative h-[58px] w-[58px] flex-none cursor-pointer overflow-hidden rounded-xl bg-white"
                    onClick={() => setMediaEditorIndex(idx)}
                  >
                    {isImg ? (
                      imagePreviewUrls[idx] ? <img src={imagePreviewUrls[idx]} alt="" className="block h-full w-full object-cover" /> : null
                    ) : (
                      <span className="absolute inset-0 flex items-center justify-center bg-slate-600 text-white" aria-hidden><PlayIcon className="h-5 w-5" /></span>
                    )}
                    {spoiler && (
                      <span className="absolute bottom-1 end-1 flex text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]" aria-label="پوشیده">
                        <EyeSlashIcon className="h-3.5 w-3.5" />
                      </span>
                    )}
                    {showProgress && (
                      <span className="absolute bottom-0 start-0 h-[3px] bg-primary" style={{ width: `${percent}%` }} />
                    )}
                    {removeBtn(false)}
                  </div>
                );
              }
              const ext = (String(file.name || "").split(".").pop() || "").slice(0, 4).toUpperCase();
              return (
                <div key={attachKey(file)} role="listitem" className="relative flex h-[58px] max-w-[220px] flex-none items-center gap-2 overflow-hidden rounded-xl bg-white pe-[30px] ps-2" title={file.name}>
                  <span className={cn("flex h-9 w-[30px] flex-none items-end justify-center rounded-[5px] pb-1 text-[9px] font-bold text-white", ext === "PDF" ? "bg-red-600" : "bg-slate-400")}>
                    {ext || "FILE"}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-xs font-semibold">{file.name}</span>
                    <span className="text-[10px] text-slate-500">{formatFileSizeFa(file.size)}</span>
                  </span>
                  {showProgress && (
                    <span className="absolute bottom-0 start-0 h-[3px] bg-primary" style={{ width: `${percent}%` }} />
                  )}
                  {removeBtn(true)}
                </div>
              );
            })}
            {uploadedFiles.length < MAX_FILES && !isEditing && (
              <button
                type="button"
                className="relative flex h-[58px] w-[58px] flex-none cursor-pointer items-center justify-center overflow-hidden rounded-xl border-[1.5px] border-dashed border-slate-300 bg-transparent text-slate-500"
                aria-label="افزودن پیوست"
                onClick={() => {
                  if (isMobileWebOrNative()) openNativeAttachmentChooser();
                  else fileInputRef.current?.click();
                }}
              >
                <PlusIcon className="h-5 w-5" aria-hidden />
              </button>
            )}
          </div>
        )}
        <div
          className={cn(
            "flex min-h-0 flex-auto",
            isAudioMode
              ? "flex-col items-stretch px-1.5 py-[5px] md:px-2 md:py-1.5"
              : "min-h-[50px] flex-row items-center gap-0.5 py-0.5 pe-0.5 ps-4"
          )}
        >
        {isRecording ? (
          <VoiceRecordingPanel
            stream={recordingStream}
            elapsedMs={recordingTime}
            maxMs={MAX_RECORDING_TIME}
            onCancel={cancelRecording}
            onStop={stopRecording}
            disabled={sending}
          />
        ) : audioBlob ? (
          <AudioPreviewWithWaveform
            blobUrl={audioBlobUrl}
            recordingTimeMs={recordingTime}
            onCancel={cancelRecording}
            sending={sending}
            formatTime={formatTime}
          />
        ) : (
          <>
            <div
              className={cn(
                "relative order-2 flex min-w-0 flex-auto items-center self-center",
                showCopilotGhost && "min-h-[44px] items-stretch"
              )}
            >
              {showCopilotGhost ? (
                <>
                  <div className="pointer-events-none max-h-[126px] w-full overflow-hidden whitespace-pre-wrap break-words py-2 pe-[30px] ps-1 text-start font-[inherit] text-base font-normal leading-[22px] invisible [overflow-wrap:anywhere] md:max-h-[236px] md:pe-11 md:ps-1.5" aria-hidden>
                    {copilotDraft}
                  </div>
                  <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden whitespace-pre-wrap break-words py-2 pe-[30px] ps-1 text-start font-[inherit] text-base font-normal leading-[22px] text-[color-mix(in_srgb,#94a3b8_72%,#3861fb_28%)] opacity-90 [overflow-wrap:anywhere] md:pe-11 md:ps-1.5" aria-hidden>
                    {copilotDraft}
                  </div>
                  <kbd className="pointer-events-none absolute bottom-1.5 end-1 z-[2] hidden rounded-md border border-slate-300 bg-white px-1.5 py-px font-[inherit] text-[10px] font-semibold leading-4 tracking-wide text-slate-500 [@media(min-width:769px)_and_(hover:hover)_and_(pointer:fine)]:inline-flex">Tab</kbd>
                  <button
                    type="button"
                    className="absolute bottom-1 end-0.5 z-[3] h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-primary/30 bg-white p-0 text-primary [-webkit-tap-highlight-color:transparent] active:scale-95 hidden [@media(max-width:768px)]:flex [@media(pointer:coarse)]:flex before:absolute before:-bottom-1 before:-end-0.5 before:-start-4 before:-top-4 before:content-['']"
                    onMouseDown={(e) => e.preventDefault()}
                    onPointerDown={preventControlFocusSteal}
                    onClick={acceptCopilotDraft}
                    aria-label="درج پیشنهاد در کادر"
                    title="درج پیشنهاد"
                  >
                    <CheckIcon className="h-4 w-4" aria-hidden />
                  </button>
                </>
              ) : null}
              {textHasEmoji && (
                <EmojiInputMirror
                  inputRef={inputRef}
                  text={text}
                  dir={inputDir}
                  className={cn(
                    "z-[2] box-border border-0 bg-transparent py-[11px] pe-1 ps-1 text-start font-[inherit] text-base leading-[22px] text-slate-900 md:pe-1.5 md:ps-1.5",
                    (betaMobile ? betaDotsVisible : showClearText) && "pe-7 md:pe-7"
                  )}
                />
              )}
              <textarea
                ref={inputRef}
                // Telegram: the line runs the way its first letter does (Latin text from the left)
                dir={inputDir}
                className={cn(
                  "reply-form__input w-full min-h-[44px] min-w-0 max-h-[192px] flex-1 resize-none appearance-none overflow-y-auto rounded-none border-0 bg-transparent py-[11px] pe-1 ps-1 align-middle font-[inherit] text-base leading-[22px] text-slate-900 outline-none focus-visible:outline-none [-webkit-appearance:none] [-webkit-tap-highlight-color:transparent] [touch-action:manipulation] placeholder:text-base placeholder:leading-[22px] placeholder:text-[#9ba1a8] focus:border-transparent focus:shadow-none md:max-h-[236px] md:pe-1.5 md:ps-1.5 select-text",
                  (betaMobile ? betaDotsVisible : showClearText) && "pe-7 md:pe-7",
                  showCopilotGhost && "absolute inset-0 z-[1] bg-transparent caret-primary",
                  // its emoji are drawn by the mirror above; the caret and selection stay the textarea's
                  textHasEmoji && "!text-transparent caret-slate-900 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                )}
                placeholder={showCopilotGhost ? "" : uploadedFiles.length > 0 ? "توضیح بنویسید ..." : canQuickReply && !isEditing && !betaQuickReplyEnabled ? "پیام… یا / برای پاسخ سریع" : "پیامی بنویسید ..."}
                value={text}
                onChange={handleInputChange}
                onPaste={handlePaste}
                onKeyDown={(e) => {
                  if (
                    e.key === "Tab" &&
                    !e.shiftKey &&
                    !e.altKey &&
                    !e.ctrlKey &&
                    !e.metaKey &&
                    !e.nativeEvent?.isComposing &&
                    showCopilotGhost
                  ) {
                    e.preventDefault();
                    acceptCopilotDraft();
                    return;
                  }

                  if (slashQuery !== null && quickReplies.length > 0 && !quickReplyLoading) {
                    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                      e.preventDefault();
                      const d = e.key === "ArrowDown" ? 1 : -1;
                      setSelectedQuickReplyIndex((prev) => (Math.max(prev, 0) + d + quickReplies.length) % quickReplies.length);
                      return;
                    }
                    if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
                      e.preventDefault();
                      handleQuickReplySelect(quickReplies[Math.max(selectedQuickReplyIndex, 0)]);
                      return;
                    }
                  }
                  if (e.key === "Escape" && showQuickReplyPanel) {
                    setShowQuickReplyPanel(false);
                    return;
                  }

                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent?.isComposing) {
                    if (sendOnEnter) {
                      e.preventDefault();
                      handleSend(e);
                    }
                    return;
                  }

                  if (e.key === "ArrowUp") {
                    const target = e.currentTarget;
                    const hasDraft =
                      text.trim().length > 0 ||
                      showCopilotGhost ||
                      uploadedFiles.length > 0 ||
                      !!quotedMessage ||
                      !!audioBlob ||
                      isRecording;
                    const isCursorAtStart =
                      target.selectionStart === 0 &&
                      target.selectionEnd === 0;

                    if (!editingMessage && !hasDraft && isCursorAtStart) {
                      const openedEditing = onRequestEditLastMessage?.();
                      if (openedEditing) {
                        e.preventDefault();
                      }
                    }
                  }
                }}
                onFocus={(e) => {
                  setInputFocused(true);
                  handleInputFocus(e);
                }}
                onBlur={() => setInputFocused(false)}
                autoComplete="off"
                spellCheck={false}
                maxLength={MAX_MESSAGE_LENGTH}
                enterKeyHint="send"
                inputMode="text"
                rows={1}
                aria-keyshortcuts={showCopilotGhost ? "Tab" : undefined}
              />
              {betaDotsVisible && (
                <button
                  type="button"
                  className={CLEAR_BTN}
                  onClick={onOpenTagsIsland}
                  aria-label="باز کردن پاسخ‌های سریع و اطلاعات"
                  title="پاسخ‌های سریع و اطلاعات"
                >
                  <DotsIcon className="h-5 w-5" aria-hidden />
                </button>
              )}
              {showClearText && !betaMobile ? (
                <button
                  type="button"
                  className={CLEAR_BTN}
                  onClick={handleClearText}
                  aria-label="پاک کردن متن"
                  title="پاک کردن متن"
                >
                  <CloseIcon className="h-4 w-4" aria-hidden />
                </button>
              ) : null}
            </div>
            <div
              className={cn(
                "order-3 flex max-w-12 shrink-0 items-center self-center transition-[opacity,max-width] duration-[180ms]",
                betaHideAttach && "pointer-events-none max-w-0 overflow-hidden opacity-0"
              )}
              aria-hidden={betaHideAttach || undefined}
            >
            <button
              type="button"
              className={cn(
                "flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-500 transition-colors enabled:active:bg-black/[0.06] disabled:cursor-not-allowed disabled:opacity-50",
                uploadedFiles.length > 0 && "bg-primary/10 text-primary"
              )}
              onClick={() => {
                if (isEditing) return;
                if (isMobileWebOrNative()) {
                  openNativeAttachmentChooser();
                } else {
                  fileInputRef.current?.click();
                }
              }}
              disabled={isAudioMode || isEditing}
              aria-label="پیوست فایل"
              title={isEditing ? "در حالت ویرایش امکان پیوست فایل وجود ندارد" : "پیوست فایل"}
            >
              <PaperclipIcon className="h-6 w-6" aria-hidden />
            </button>
            </div>
          </>
        )}
        </div>
      </div>
      <div
        className="relative order-first flex shrink-0 items-end self-end"
      >
        {betaHolding && !betaLocked && holdModeRef.current === "voice" && (
          <span className="pointer-events-none absolute inset-x-0 bottom-[calc(100%+10px)] z-[10060] mx-auto flex w-fit animate-bounce-slow flex-col items-center gap-1 rounded-full border border-slate-200 bg-white px-1.5 py-2 text-primary shadow-card" aria-hidden>
            <LockIcon className="h-4 w-4" />
            <ArrowUpIcon className="h-4 w-4" />
          </span>
        )}
        <button
          type={hasFloatingSend && !isAudioMode ? "submit" : "button"}
          className={cn(
            primaryActionIsSend && "tg-send-ready",
            "relative m-[3px] flex size-11 shrink-0 touch-none select-none items-center justify-center rounded-full border-0 bg-primary text-white transition duration-200 [-webkit-touch-callout:none] enabled:active:scale-95 enabled:active:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
          )}
          onClick={(e) => {
            if (suppressClickRef.current) {
              suppressClickRef.current = false;
              return;
            }
            if (isAudioMode && betaLocked) {
              betaFinishLocked(true);
            } else if (isAudioMode) {
              handleSend(e);
            } else if (!hasFloatingSend && !isEditing) {
              startRecording();
            }
          }}
          onPointerDown={(e) => {
            if (betaHoldEligible) {
              betaPointerDown(e);
            } else if (hasFloatingSend && !isAudioMode) {
              preventControlFocusSteal(e);
            }
          }}
          onPointerMove={betaPointerMove}
          onPointerUp={betaPointerUp}
          onPointerCancel={betaPointerCancel}
          onContextMenu={(e) => e.preventDefault()}
          onMouseDown={
            hasFloatingSend && !isAudioMode
              ? preventControlFocusSteal
              : isAudioMode
                ? (e) => e.preventDefault()
                : undefined
          }
          onTouchStart={
            hasFloatingSend && !isAudioMode
              ? preventControlFocusSteal
              : isAudioMode
                ? (e) => e.preventDefault()
                : undefined
          }
          disabled={primaryActionDisabled}
          aria-label={primaryActionLabel}
          title={primaryActionLabel}
        >
          {sending ? (
            <Loading width={20} height={20} className="shrink-0" />
          ) : (
            <>
              <span
                className={cn(
                  ICON_SWAP,
                  primaryActionIsSend ? "pointer-events-none -translate-y-2 scale-50 opacity-0" : "translate-y-0 scale-100 opacity-100"
                )}
                aria-hidden={primaryActionIsSend}
              >
                {betaRecordMode === "video" ? <VideoIcon className="h-6 w-6" /> : <MicIcon className="h-6 w-6" />}
              </span>
              <span
                className={cn(
                  ICON_SWAP,
                  primaryActionIsSend ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-2 scale-50 opacity-0"
                )}
                aria-hidden={!primaryActionIsSend}
              >
                {/* the same arrow as the Hami site (hami-front) */}
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M12 19V5" />
                  <path d="M5 12l7-7 7 7" />
                </svg>
              </span>
            </>
          )}
        </button>
      </div>
      </div>
      {showClinicalCopilot && !isEditing && !isAudioMode && (
        <ClinicalCopilotSuggestions
          ticketId={ticketId}
          visible={showClinicalCopilot}
          conversationMessageKey={copilotConversationKey}
          onDraftChange={(body) => setCopilotDraft(betaQuickReplyEnabled ? "" : String(body || "").trim())}
          onOptionsChange={setAiOptions}
        />
      )}
      <input
        type="file"
        ref={fileInputRef}
        multiple
        onChange={onFileSelected}
        style={{ display: "none" }}
      />
      <input
        type="file"
        ref={galleryInputRef}
        accept="image/*,video/*"
        multiple
        onChange={onGallerySelected}
        style={{ display: "none" }}
      />
      <input
        type="file"
        ref={cameraInputRef}
        accept="image/*"
        capture="environment"
        onChange={onFileSelected}
        style={{ display: "none" }}
      />
      <input
        type="file"
        ref={videoCameraInputRef}
        accept="video/*"
        capture="environment"
        onChange={onFileSelected}
        style={{ display: "none" }}
      />
      {dropActive &&
        createPortal(
          <div className="pointer-events-none fixed inset-0 z-[5000] flex items-center justify-center bg-black/25 p-6" aria-hidden>
            <div className="flex min-h-[220px] w-[min(520px,100%)] flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-primary bg-white text-base font-semibold text-primary">
              <DownloadIcon className="h-9 w-9" />
              <span>فایل را اینجا رها کنید</span>
            </div>
          </div>,
          document.body
        )}
      {mediaEditorIndex !== null && uploadedFiles.length > 0 && !isAudioMode && (
        <MediaEditor
          files={uploadedFiles}
          index={mediaEditorIndex}
          onIndexChange={setMediaEditorIndex}
          onFilesChange={setUploadedFiles}
          onClose={() => setMediaEditorIndex(null)}
          onAddMore={() => galleryInputRef.current?.click()}
          maxFiles={MAX_FILES}
          caption={text}
          onCaptionChange={setText}
          onSend={() => {
            setMediaEditorIndex(null);
            handleSend();
          }}
          sending={sending}
          compressionEnabled={imageCompressionEnabled}
        />
      )}
      <Modal
        isOpen={attachSheetOpen}
        onClose={() => setAttachSheetOpen(false)}
        noHeader
        bodyClassName="!px-0 !pb-0 !pt-0"
        name="reply-attach"
      >
        {attachSheetOpen ? (
          <AttachmentSheet
              recentFiles={recentFiles}
              onGallery={() => {
                setAttachSheetOpen(false);
                keepOriginalPickRef.current = false;
                // گالری مثل تلگرام عکس و ویدیو را با هم نشان می‌دهد
                galleryInputRef.current?.click();
              }}
              onGalleryOriginal={() => {
                setAttachSheetOpen(false);
                keepOriginalPickRef.current = true;
                galleryInputRef.current?.click();
              }}
              onCamera={() => {
                setAttachSheetOpen(false);
                cameraInputRef.current?.click();
              }}
              onVideoCamera={() => {
                setAttachSheetOpen(false);
                videoCameraInputRef.current?.click();
              }}
              onFiles={() => {
                setAttachSheetOpen(false);
                fileInputRef.current?.click();
              }}
              onVideoNote={
                canRecordVideoNote()
                  ? () => {
                      setAttachSheetOpen(false);
                      startLockedVideoNoteRef.current?.();
                    }
                  : undefined
              }
              onQuickReply={
                ticket?.to_department?.id && canUse("quickReplies")
                  ? () => {
                      setAttachSheetOpen(false);
                      window.dispatchEvent(new Event("openQuickReplyPanel"));
                    }
                  : undefined
              }
              onPickRecent={async (item) => {
                try {
                  const blob = await fetchAttachmentBlob(item.attachment);
                  const name = String(item.name).replace(/^SPOILER_/, "");
                  const file = new File([blob], name, {
                    type: item.mimetype || blob.type || "application/octet-stream",
                    lastModified: Date.now(),
                  });
                  onFileSelectedRef.current({ target: { files: [file], value: "" } });
                  setAttachSheetOpen(false);
                } catch (err) {
                  console.error("Recent file fetch failed:", err);
                  showErrorToast("دریافت فایل ممکن نبود.");
                }
              }}
            />
          
        ) : null}
      </Modal>
      <Modal
        isOpen={!!deleteQrTarget}
        onClose={() => setDeleteQrTarget(null)}
        title="حذف پاسخ سریع"
        name="reply-delete-quick-reply"
      >
        <p className="mb-5 text-sm text-slate-700">{`«${deleteQrTarget?.shortcut ?? ""}» برای همیشه حذف شود؟`}</p>
        <div className="flex gap-2">
          <Button type="button" theme="error" className="flex-1" onClick={confirmDeleteQuickReply}>
            حذف
          </Button>
          <Button type="button" variant="secondary" className="flex-1" onClick={() => setDeleteQrTarget(null)}>
            لغو
          </Button>
        </div>
      </Modal>
      {videoNoteActive && (
        <VideoNoteRecorder
          ref={videoRecRef}
          locked={betaLocked}
          onCancel={() => betaFinishLocked(false)}
          onSend={() => betaFinishLocked(true)}
          onDone={(blob) => {
            setBetaHolding(false);
            setBetaLocked(false);
            onVideoNoteDoneRef.current?.(blob);
          }}
        />
      )}
    </form>
  );
}
