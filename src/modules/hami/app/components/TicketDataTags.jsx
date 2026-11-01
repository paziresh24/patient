import Loading from "@/common/components/atom/loading";
import { Fragment, useEffect, useState, useRef, useCallback } from "react";
import { fetchQuickRepliesList } from "../api/quickReplies";
import { setChatInfo, findTodayAppointment } from "../utils/chatInfoStore";
import { betaQuickReplyEnabled } from "../utils/betaQuickReply";
import { createPortal } from "react-dom";
import Modal from "@/common/components/atom/modal";
import Switch from "@/common/components/atom/switch";
import { SettingsButton, SettingsInput, SettingsRow, SettingsSection } from "@/common/components/settings/settingsList";
import { Link, useNavigate } from "../router";
import { openConfirmModal } from "../utils/modals";
import toast from "react-hot-toast";
import classNames from "@/common/utils/classNames";
import ExpandIcon from "../icons/ExpandIcon";
import FileAddIcon from "../icons/FileAddIcon";
import LockIcon from "../icons/LockIcon";
import SettingsIcon from "../icons/SettingsIcon";
import SparkleIcon from "@/common/components/icons/sparkle";
import RefreshIcon from "@/common/components/icons/refresh";
import CheckIcon from "@/common/components/icons/check";
import CloseIcon from "@/common/components/icons/close";
import CopyIcon from "@/common/components/icons/copy";
import { getApiUrl } from "../api/client";
import { getAssigneeEligibility } from "../api/assigneeEligibility";
import { fetchTicketDataWithCache } from "../utils/ticketDataStorage";
import IntakeSummaryCard from "./IntakeSummaryCard";
import DoctorHealthRecordChip from "./healthRecord/DoctorHealthRecordChip";
import { OPEN_SAFE_CALL_EVENT, setSafeCallAvailable } from "../voiceCall/voiceCallContext";
import { toUserMessage } from "../utils/userMessage";
import { useUserProfileModal } from "../context/UserProfileModalContext";
import { cancelTicketBooking } from "../api/cancelBooking";
import { fetchPatientInsurance } from "../api/patientInsurance";

const MAX_TAG_VALUE_LENGTH = 100;

// پیام‌های کوتاه با react-hot-toast (جایگزین Mantine notifications)
function showSuccessToast(message) {
  if (!message) return;
  toast.success(typeof message === "string" ? toUserMessage(message, "انجام شد.") : message, { duration: 2500 });
}
function showErrorToast(message) {
  if (!message) return;
  toast.error(typeof message === "string" ? toUserMessage(message) : message, { duration: 3500 });
}
function showWarningToast(message) {
  if (!message) return;
  toast(typeof message === "string" ? toUserMessage(message) : message, { duration: 3500, icon: "⚠" });
}

// کلاس‌هایی که برای چشمک زدنِ چیپِ تطبیق‌داده‌شده با classList اضافه/حذف می‌شوند
// (ticket-data-tags__chip--highlight-blink نشانه است؛ بقیه Tailwind هستند)
const BLINK_CLASSES = [
  "ticket-data-tags__chip--highlight-blink",
  "border-primary",
  "ring-1",
  "ring-primary",
  "animate-[pulse_0.8s_ease-in-out_3]",
];

// DoctorHealthRecordChip (فایل دیگر) کلاس ticket-data-tags__chip را می‌گیرد و شکل پایه‌اش را از آن می‌خواست؛
// همین شکل پایه از اینجا به آن چیپ می‌رسد، بدون دست‌زدن به رنگ/وزن (که خودش دارد)
const HR_CHIP_BASE =
  "[&_.hr-chip-doc]:inline-flex [&_.hr-chip-doc]:shrink-0 [&_.hr-chip-doc]:items-center [&_.hr-chip-doc]:whitespace-nowrap [&_.hr-chip-doc]:rounded-full [&_.hr-chip-doc]:border [&_.hr-chip-doc]:px-[9px] [&_.hr-chip-doc]:py-1 [&_.hr-chip-doc]:text-[10px] md:[&_.hr-chip-doc]:px-[11px] md:[&_.hr-chip-doc]:py-[5px] md:[&_.hr-chip-doc]:text-[11px]";

// چیپ‌ها (ticket-data-tags__chip برای closest() و DoctorHealthRecordChip می‌ماند)
const CHIP =
  "ticket-data-tags__chip relative inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border border-transparent px-[9px] py-1 text-[10px] font-medium transition-colors duration-200 active:scale-[0.98] before:absolute before:inset-x-0 before:-inset-y-2 before:content-[''] md:px-[11px] md:py-[5px] md:text-[11px] [font-feature-settings:'ss02']";
const CHIP_SOFT = "border-primary/10 bg-white text-slate-600 hover:border-primary/20 hover:text-slate-800";
const CHIP_ACTION = "border-primary/20 bg-primary/10 font-semibold text-primary hover:border-primary/30 hover:bg-primary/15";
const CHIP_LINK = "border-primary/20 bg-white text-primary hover:border-primary/30 hover:bg-primary/5";
const CHIP_STATIC = "cursor-default bg-transparent text-slate-500 active:scale-100";

// ردیف‌های فهرست داخل صفحه‌ی پایین (مثل منوی تلگرام)
const SHEET_ROW =
  "flex min-h-12 w-full items-center justify-start gap-4 border-0 bg-transparent px-5 text-[15px] font-normal text-slate-900 hover:bg-slate-500/10 disabled:text-primary disabled:hover:bg-transparent";
const INFO_ROW =
  "flex min-h-[46px] w-full items-center gap-2.5 border-0 bg-transparent px-[18px] py-2 text-start text-[15px]";
const EDIT_FIELD =
  "rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-base text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 md:text-[13px]";

function Spinner() {
  return (
    <Loading width={20} height={20} className="shrink-0" />
  );
}

const BOOK_SAFE_CALL_BASE = "https://apigw.paziresh24.com/v1/book-safe-call";
const MARHAM_SAFE_CALL_BASE =
  "https://marham.paziresh24.com/api/safecall";

const QUICK_REPLIES_CACHE_KEY = "quick-replies-all";

function clearQuickReplyCache() {
  try {
    const cacheTimeKey = `${QUICK_REPLIES_CACHE_KEY}-time`;
    sessionStorage.removeItem(QUICK_REPLIES_CACHE_KEY);
    sessionStorage.removeItem(cacheTimeKey);
  } catch (_) {}
}

/** تبدیل مقدار (object، array، primitive) به رشته قابل نمایش */
function formatValueForDisplay(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== null && item !== undefined)
      .map((item) => {
        if (typeof item === "object" && item !== null) {
          const parts = Object.entries(item)
            .filter(([, v]) => v != null && v !== "")
            .map(([k, v]) => {
              const str = typeof v === "object" && v !== null ? formatValueForDisplay(v) : String(v);
              return str ? `${k}: ${str}` : "";
            })
            .filter(Boolean);
          return parts.join("، ");
        }
        return String(item);
      })
      .join("؛ ");
  }
  if (typeof value === "object" && value !== null) {
    const parts = Object.entries(value)
      .filter(([, v]) => v != null && v !== "")
      .map(([k, v]) => {
        const str = typeof v === "object" && v !== null ? formatValueForDisplay(v) : String(v);
        return str ? `${k}: ${str}` : "";
      })
      .filter(Boolean);
    return parts.join("، ");
  }
  return String(value);
}

function normalizeTicketData(raw) {
  if (!raw) return { tags: [], buttons: [] };

  const data = raw?.data && typeof raw.data === "object" ? raw.data : raw;
  const sections = [];

  if (Array.isArray(data)) {
    sections.push(...data);
  } else if (typeof data === "object" && data !== null) {
    const fields = [];
    const { title = "اطلاعات", ...otherFields } = data;
    for (const [key, value] of Object.entries(otherFields)) {
      if (value === null || value === undefined) continue;
      if (key === "book_safe_call") {
        const uuid = typeof value === "string" ? value.trim() : "";
        if (uuid) fields.push({ isBookSafeCall: true, uuid });
        continue;
      }
      if (key === "button") {
        const buttons = Array.isArray(value) ? value : [value];
        buttons.forEach((btn) => {
          if (btn && btn.buttonText && btn.url) {
            fields.push({
              buttonText: btn.buttonText,
              url: btn.url,
              style: btn.style || "secondary",
            });
          }
        });
        continue;
      }
      if (key === "marham_safe_call") {
        const uuid = typeof value === "string" ? value.trim() : "";
        if (uuid) fields.push({ isMarhamSafeCall: true, uuid });
        continue;
      }
      if (key === "patient_insurance") {
        if (typeof value === "string" ? value.trim() : value) fields.push({ isPatientInsurance: true });
        continue;
      }
      if (key === "cancel_booking") {
        if (typeof value === "string" ? value.trim() : value) {
          fields.push({ isCancelBooking: true, cancelled: value === "cancelled" });
        }
        continue;
      }
      fields.push({ label: key, value });
    }
    sections.push({ title, fields });
  } else {
    return { tags: [], buttons: [] };
  }

  const tags = [];
  const buttons = [];
  sections.forEach((section) => {
    if (!Array.isArray(section.fields)) return;
    section.fields.forEach((field) => {
      if (field.isBookSafeCall && field.uuid) {
        buttons.push({
          key: `book-safe-call-${field.uuid}`,
          type: "bookSafeCall",
          uuid: field.uuid,
        });
        return;
      }
      if (field.isMarhamSafeCall && field.uuid) {
        buttons.push({
          key: `marham-safe-call-${field.uuid}`,
          type: "marhamSafeCall",
          uuid: field.uuid,
        });
        return;
      }
      if (field.isPatientInsurance) {
        buttons.push({ key: "patient-insurance", type: "patientInsurance" });
        return;
      }
      if (field.isCancelBooking) {
        buttons.push({ key: "cancel-booking", type: "cancelBooking", cancelled: Boolean(field.cancelled) });
        return;
      }
      if (field.label === "book_safe_call" && typeof field.value === "string" && field.value.trim()) {
        const uuid = field.value.trim();
        buttons.push({
          key: `book-safe-call-${uuid}`,
          type: "bookSafeCall",
          uuid,
        });
        return;
      }
      if (field.label === "marham_safe_call" && typeof field.value === "string" && field.value.trim()) {
        const uuid = field.value.trim();
        buttons.push({
          key: `marham-safe-call-${uuid}`,
          type: "marhamSafeCall",
          uuid,
        });
        return;
      }
      if (field.buttonText && field.url) {
        buttons.push({
          key: `btn-${section.title}-${buttons.length}`,
          type: "button",
          buttonText: field.buttonText,
          url: field.url,
          style: field.style || "secondary",
        });
        return;
      }
      if (field.value === null || field.value === undefined || field.value === "") return;
      const displayValue = formatValueForDisplay(field.value);
      if (!displayValue) return;
      tags.push({
        key: `${section.title}-${field.label}`,
        label: field.label,
        value: displayValue,
      });
    });
  });

  return { tags, buttons };
}

/** نرمال‌سازی متن برای تطبیق (حذف همه فاصله‌ها و نیم‌فاصله‌ها) */
function normalizeForMatch(str) {
  if (str == null) return "";
  return String(str)
    .trim()
    .replace(/\u200c/g, "") // نیم‌فاصله
    .replace(/\s+/g, "") // حذف همه فاصله‌ها
    .toLowerCase(); // تبدیل به حروف کوچک برای تطبیق بهتر
}

function isSafeImageUrl(value) {
  if (!value || typeof value !== "string") return false;
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch (_) {
    return false;
  }
}

function parseAllowedHtmlContent(value, onImageClick) {
  if (typeof value !== "string" || !value.trim() || typeof window === "undefined") {
    return null;
  }

  if (!/<[a-z][\s\S]*>/i.test(value)) {
    return null;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(value, "text/html");
const allowedTags = new Set([
  "IMG",
  "P",
  "BR",
  "STRONG",
  "B",
  "I",
  "EM",
  "U",
  "A",
  "UL",
  "OL",
  "LI",
  "SPAN"
]);
  let hasAllowedHtml = false;
  const images = [];

  const renderNode = (node, key) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || "";
      return text ? <Fragment key={key}>{text}</Fragment> : null;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return null;

    const tagName = node.nodeName.toUpperCase();
    if (!allowedTags.has(tagName)) {
      const text = node.textContent || "";
      return text ? <Fragment key={key}>{text}</Fragment> : null;
    }

    hasAllowedHtml = true;

    if (tagName === "A") {
  const href = node.getAttribute("href");
  if (!href) return null;

  const children = Array.from(node.childNodes)
    .map((child, index) => renderNode(child, `${key}-${index}`))
    .filter(Boolean);

  return (
    <a
      key={key}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary"
    >
      {children}
    </a>
  );
}

    if (tagName === "IMG") {
      const src = node.getAttribute("src") || "";
      if (!isSafeImageUrl(src)) return null;
      const imageIndex = images.length;
      images.push({ url: src, name: src });
      return (
        <button
          key={key}
          type="button"
          className="group relative block cursor-zoom-in overflow-hidden rounded-[10px] border-0 bg-transparent p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          onClick={() => onImageClick?.(images, imageIndex)}
          aria-label="نمایش تصویر در گالری"
        >
          <img
            className="block h-auto w-full max-w-full rounded-[10px] bg-slate-400/10 object-contain transition duration-200 group-hover:scale-[1.01] group-hover:brightness-90"
            src={src}
            alt=""
            loading="lazy"
          />
          <span className="pointer-events-none absolute inset-0 inline-flex items-center justify-center gap-2 bg-gradient-to-t from-slate-900/55 to-slate-900/20 text-xs font-semibold text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true">
            <ExpandIcon className="size-4" />
            <span>نمایش بزرگ</span>
          </span>
        </button>
      );
    }

    if (tagName === "BR") {
      return <br key={key} />;
    }

    const children = Array.from(node.childNodes)
      .map((child, index) => renderNode(child, `${key}-${index}`))
      .filter(Boolean);

    return (
      <p key={key} className="m-0 whitespace-pre-wrap break-words">
        {children}
      </p>
    );
  };

  const nodes = Array.from(doc.body.childNodes)
    .map((node, index) => renderNode(node, `allowed-html-${index}`))
    .filter(Boolean);

  return hasAllowedHtml && nodes.length > 0 ? { nodes, images } : null;
}

function getPlainTextContent(value) {
  if (value === null || value === undefined) return "";

  const stringValue = String(value);
  if (typeof window === "undefined" || !/<[a-z][\s\S]*>/i.test(stringValue)) {
    return stringValue;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(stringValue, "text/html");

  const extractNodeText = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || "";
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return "";
    }

    const tagName = node.nodeName.toUpperCase();

    if (tagName === "BR") {
      return "\n";
    }

    if (tagName === "IMG") {
      return "";
    }

    const text = Array.from(node.childNodes)
      .map((child) => extractNodeText(child))
      .join("");

    if (tagName === "P") {
      return `${text}\n`;
    }

    return text;
  };

  return Array.from(doc.body.childNodes)
    .map((node) => extractNodeText(node))
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Value of a row in the info sheet: allowed HTML drawn like the popover draws it, never as raw tags. */
function InfoRowValue({ value, onImageClick }) {
  const html = parseAllowedHtmlContent(value, onImageClick);
  if (!html) return getPlainTextContent(value);
  return (
    <span className="flex flex-col gap-1" onClick={html.images.length ? (e) => e.stopPropagation() : undefined}>
      {html.nodes}
    </span>
  );
}

export default function TicketDataTags({
  ticketId,
  ticket,
  isOpen = true,
  editorText = "",
  onOpenImageGallery,
  onRequestOpen,
  onClose,
  sendOnEnter,
  onToggleSendOnEnter,
  showIntakeSummary = false,
  intakeRefreshKey,
  showCopilotToggle = false,
  clinicalCopilotEnabled = true,
  clinicalCopilotAutoDisabled = false,
  onToggleClinicalCopilot,
  copilotToggleSaving = false,
}) {
  const [infoTags, setInfoTags] = useState([]);
  const [infoButtons, setInfoButtons] = useState([]);
  const [intakeSummaryOpen, setIntakeSummaryOpen] = useState(false);
  const [quickReplies, setQuickReplies] = useState(() => {
    try {
      const cached = sessionStorage.getItem(QUICK_REPLIES_CACHE_KEY);
      if (cached) return JSON.parse(cached);
    } catch (_) {}
    return [];
  });
  const [tagsLoading, setTagsLoading] = useState(false);
  const [qrLoading, setQrLoading] = useState(() => {
    try {
      const cached = sessionStorage.getItem(QUICK_REPLIES_CACHE_KEY);
      const cacheTime = sessionStorage.getItem(`${QUICK_REPLIES_CACHE_KEY}-time`);
      if (cached && cacheTime && Date.now() - parseInt(cacheTime, 10) < 5 * 60 * 1000) {
        return false;
      }
    } catch (_) {}
    return true;
  });
  const [infoError, setInfoError] = useState(null);
  const [popover, setPopover] = useState(null); // { type, title, value, qrId?, qr?, ... }
  const [copiedToClipboard, setCopiedToClipboard] = useState(false);
  const [showAddQrModal, setShowAddQrModal] = useState(false);
  const [addQrForm, setAddQrForm] = useState({ shortcut: "", content: "" });
  const [addQrSaving, setAddQrSaving] = useState(false);
  const [addQrError, setAddQrError] = useState(null);
  const [editingQr, setEditingQr] = useState(null); // { id, shortcut, content } when editing
  const [editQrSaving, setEditQrSaving] = useState(false);
  const [editQrError, setEditQrError] = useState(null);
  const [highlightTarget, setHighlightTarget] = useState(null); // { type: 'tag'|'qr', key: string }
  const [bookSafeCallLoading, setBookSafeCallLoading] = useState(null); // uuid when loading
  const [cancellingBooking, setCancellingBooking] = useState(false);
  const [bookingCancelled, setBookingCancelled] = useState(false);
  const [pageRefreshing, setPageRefreshing] = useState(false);
  const [canAccessAssigneeSettings, setCanAccessAssigneeSettings] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null); // { title, message, confirmLabel, cancelLabel, danger?, keepOpen?, onConfirm }
  const [confirmBusy, setConfirmBusy] = useState(false);
  const scrollRef = useRef(null);
  const lastMatchedEditorTextRef = useRef("");
  const cancelBookingBusyRef = useRef(false);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    getAssigneeEligibility()
      .then((d) => {
        if (!cancelled) setCanAccessAssigneeSettings(!!d.eligible);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const departmentId = ticket?.to_department?.id;

  const fetchTicketData = useCallback(async (options = {}) => {
    if (!ticketId) return;
    const normalizedOptions =
      typeof options === "boolean"
        ? { skipCache: options, clearExisting: true }
        : options;
    const {
      skipCache = false,
      clearExisting = true,
      showGlobalLoading = true,
      queryParams,
    } = normalizedOptions;

    if (showGlobalLoading) {
      setTagsLoading(true);
    }
    setInfoError(null);
    if (clearExisting) {
      setInfoTags([]);
      setInfoButtons([]);
    }

    try {
      const data = await fetchTicketDataWithCache(ticketId, {
        forceRefetch: skipCache,
        queryParams,
      });
      const normalizedData = normalizeTicketData(data);
      const { tags, buttons } = normalizedData;
      setInfoTags(tags);
      setInfoButtons(buttons);
      return normalizedData;
    } catch (err) {
      console.error("Failed to fetch ticket data:", err);
      setInfoError("اطلاعات گفت‌وگو در دسترس نیست");
      return null;
    } finally {
      if (showGlobalLoading) {
        setTagsLoading(false);
      }
    }
  }, [ticketId]);

  const fetchQuickReplies = useCallback(async () => {
    const cacheKey = QUICK_REPLIES_CACHE_KEY;
    const cacheTimeKey = `${cacheKey}-time`;
    const cached = sessionStorage.getItem(cacheKey);
    const cacheTime = sessionStorage.getItem(cacheTimeKey);
    const hasFreshCache =
      cached &&
      cacheTime &&
      Date.now() - parseInt(cacheTime, 10) < 5 * 60 * 1000;

    if (!hasFreshCache) {
      setQrLoading(true);
    }

    try {
      if (hasFreshCache) {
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
    } finally {
      setQrLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTicketData();
  }, [fetchTicketData]);

  useEffect(() => {
    fetchQuickReplies();
  }, [fetchQuickReplies]);

  useEffect(() => {
    setIntakeSummaryOpen(false);
  }, [ticketId]);

  useEffect(() => {
    if (!showIntakeSummary) setIntakeSummaryOpen(false);
  }, [showIntakeSummary]);

  useEffect(() => {
    if (!popover || popover.type !== "tag" || !popover.tagKey) return;
    const currentTag = infoTags.find((tag) => tag.key === popover.tagKey);
    if (!currentTag) return;
    if (currentTag.value === popover.value && currentTag.label === popover.title) return;
    setPopover((prev) =>
      prev?.type === "tag" && prev?.tagKey === currentTag.key
        ? { ...prev, title: currentTag.label, value: currentTag.value }
        : prev
    );
  }, [infoTags, popover]);

  // منطق تطبیق: ۵۰٪ کلید اطلاعات یا ۱۰۰٪ عنوان پاسخ سریع
  useEffect(() => {
    const normalized = normalizeForMatch(editorText);
    if (!normalized) {
      setHighlightTarget(null);
      lastMatchedEditorTextRef.current = "";
      return;
    }
    // جلوگیری از تطابق مکرر همان متن
    if (normalized === lastMatchedEditorTextRef.current) return;

    // اولویت: پاسخ سریع (تطابق انعطاف‌پذیر - شامل بودن)
    for (const qr of quickReplies) {
      const shortcut = normalizeForMatch(qr.shortcut || "");
      if (!shortcut) continue;
      // بررسی تطابق دوطرفه: کاربر شامل در shortcut یا shortcut شامل در کاربر
      if (
        (normalized.length >= shortcut.length * 0.5 && shortcut.includes(normalized)) ||
        (shortcut.length >= normalized.length * 0.5 && normalized.includes(shortcut))
      ) {
        lastMatchedEditorTextRef.current = normalized;
        onRequestOpen?.();
        setHighlightTarget({ type: "qr", key: `qr-${qr.id}` });
        return;
      }
    }
    // اطلاعات: تطابق انعطاف‌پذیر - شامل بودن و حداقل ۵۰٪ طول کلید
    for (const t of infoTags) {
      const keyNorm = normalizeForMatch(t.label || "");
      if (!keyNorm) continue;
      // بررسی تطابق دوطرفه: کاربر شامل در کلید یا کلید شامل در کاربر
      if (
        (normalized.length >= keyNorm.length * 0.5 && keyNorm.includes(normalized)) ||
        (keyNorm.length >= normalized.length * 0.5 && normalized.includes(keyNorm))
      ) {
        lastMatchedEditorTextRef.current = normalized;
        onRequestOpen?.();
        setHighlightTarget({ type: "tag", key: t.key });
        return;
      }
    }
    // تماس: اگر کاربر «تماس» تایپ کرد، دکمه تماس امن را highlight کن
    const bookSafeCallBtn = infoButtons.find(
      (b) => b.type === "bookSafeCall" || b.type === "marhamSafeCall");
    if (bookSafeCallBtn) {
      const tamassNorm = normalizeForMatch("تماس");
      if (
        tamassNorm &&
        (normalized.includes(tamassNorm) || (tamassNorm.length >= normalized.length * 0.5 && tamassNorm.includes(normalized)))
      ) {
        lastMatchedEditorTextRef.current = normalized;
        onRequestOpen?.();
        setHighlightTarget({ type: "bookSafeCall", key: bookSafeCallBtn.key });
        return;
      }
    }
    lastMatchedEditorTextRef.current = "";
  }, [editorText, infoTags, quickReplies, infoButtons, onRequestOpen]);

  // اسکرول به chip و چشمک قرمز ۳ بار
  useEffect(() => {
    if (!highlightTarget || !isOpen) return;
    const selector =
      highlightTarget.type === "tag"
        ? `[data-tag-key="${highlightTarget.key}"]`
        : highlightTarget.type === "bookSafeCall"
          ? `[data-tag-key="${highlightTarget.key}"]`
          : `[data-qr-id="${highlightTarget.key.replace(/^qr-/, "")}"]`;
    const el = document.querySelector(selector);
    if (!el) return;
    el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    el.classList.add(...BLINK_CLASSES);
    const t = setTimeout(() => {
      el.classList.remove(...BLINK_CLASSES);
      setHighlightTarget(null);
    }, 2400); // ~۳×۴۰۰ms
    return () => clearTimeout(t);
  }, [highlightTarget, isOpen]);

  const handleCopyToClipboard = useCallback(async (text) => {
    const plainText = getPlainTextContent(text);
    if (!plainText) return;
    try {
      await navigator.clipboard.writeText(plainText);
      setCopiedToClipboard(true);
      setTimeout(() => setCopiedToClipboard(false), 1500);
    } catch (err) {
      console.error("Copy failed:", err);
      showErrorToast("کپی انجام نشد");
    }
  }, []);

  // زدن روی برچسب (شماره تماس، کد ملی، ...) مستقیم کپی می‌کند؛ نگه داشتن، همان پنجره‌ی قبلی را باز می‌کند
  const tagLongPressRef = useRef({ timer: null, fired: false });
  const copyTagValue = useCallback(async (item, { silent = false } = {}) => {
    const plainText = getPlainTextContent(item.value);
    if (!plainText) return false;
    let ok = false;
    try {
      await navigator.clipboard.writeText(plainText);
      ok = true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = plainText;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        ta.remove();
      } catch {
        ok = false;
      }
    }
    if (ok && !silent) showSuccessToast(`${item.label || "مقدار"} کپی شد`);
    return ok;
  }, []);
  // بازخورد کپی در همان ردیفِ پنجره‌ی اطلاعات: «ok» یا «fail» برای ۲ ثانیه
  const [sheetCopy, setSheetCopy] = useState({ key: null, state: null });
  const sheetCopyTimerRef = useRef(null);
  const copySheetRow = useCallback(
    async (tg) => {
      const ok = await copyTagValue(tg, { silent: true });
      setSheetCopy({ key: tg.key, state: ok ? "ok" : "fail" });
      if (sheetCopyTimerRef.current) window.clearTimeout(sheetCopyTimerRef.current);
      sheetCopyTimerRef.current = window.setTimeout(() => setSheetCopy({ key: null, state: null }), 2000);
    },
    [copyTagValue]
  );
  const openTagSheet = useCallback((item) => {
    setPopover({ type: "tag", title: item.label, value: item.value, tagKey: item.key });
    setEditingQr(null);
  }, []);
  const tagPressHandlers = (item) => ({
    onPointerDown: () => {
      const st = tagLongPressRef.current;
      st.fired = false;
      if (st.timer) window.clearTimeout(st.timer);
      st.timer = window.setTimeout(() => {
        st.timer = null;
        st.fired = true;
        if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(10);
        openTagSheet(item);
      }, 450);
    },
    onPointerUp: () => {
      const st = tagLongPressRef.current;
      if (st.timer) window.clearTimeout(st.timer);
      st.timer = null;
    },
    onPointerCancel: () => {
      const st = tagLongPressRef.current;
      if (st.timer) window.clearTimeout(st.timer);
      st.timer = null;
    },
    onPointerLeave: () => {
      const st = tagLongPressRef.current;
      if (st.timer) window.clearTimeout(st.timer);
      st.timer = null;
    },
    onContextMenu: (e) => {
      e.preventDefault();
      openTagSheet(item);
    },
  });

  const handleAddToText = useCallback((value, qrId) => {
    const plainText = getPlainTextContent(value);
    if (!plainText) return;
    try {
      window.dispatchEvent(
        new CustomEvent("ticketDataTagInsert", {
          detail: { value: plainText },
        })
      );
    } catch (e) {
      console.error("Failed to dispatch ticketDataTagInsert:", e);
    }
    if (qrId) {
      fetch(getApiUrl(`/quick-replies/${qrId}/increment`), {
        method: "POST",
        credentials: "include",
      }).catch((err) => console.error("Failed to increment quick reply:", err));
    }
    setPopover(null);
  }, []);

  /** Other user for "تماس با": if viewer is owner → assignee, if assignee → owner */
  const getOtherUserDisplayName = useCallback(() => {
    if (!ticket) return "کاربر";
    const viewerId = ticket.viewer_remote_id != null ? Number(ticket.viewer_remote_id) : null;
    const ownerId = ticket.owner?.remote_id != null ? Number(ticket.owner.remote_id) : null;
    const assigneeId = ticket.assignee?.remote_id != null ? Number(ticket.assignee.remote_id) : null;
    const isOwner = ownerId != null && viewerId === ownerId;
    const isAssignee = assigneeId != null && viewerId === assigneeId;
    const other = isOwner ? ticket.assignee : isAssignee ? ticket.owner : null;
    return other ? (other.full_name || other.name || "کاربر") : "کاربر";
  }, [ticket]);

  const handleBookSafeCall = useCallback(async (uuid) => {
    if (!uuid) return;
    setBookSafeCallLoading(uuid);
    try {
      const res = await fetch(`${BOOK_SAFE_CALL_BASE}/${uuid}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const text = await res.text();
      let body = {};
      try {
        if (text?.trim()) body = JSON.parse(text);
      } catch (_) {}
      const message = body?.message ?? body?.msg ?? (text?.trim() || (res.ok ? "درخواست با موفقیت ثبت شد." : "درخواست تماس ثبت نشد."));
      if (res.ok) {
        showSuccessToast(message);
      } else if (res.status === 406) {
        showWarningToast(message);
      } else {
        showErrorToast(message);
      }
    } catch (err) {
      console.error("Book safe call failed:", err);
      showErrorToast("اتصال برقرار نشد.");
    } finally {
      setBookSafeCallLoading(null);
    }
  }, []);

  const handleMarhamSafeCall = useCallback(async (uuid) => {
    if (!uuid) return;
    setBookSafeCallLoading(uuid);
    try {
      const res = await fetch(`${MARHAM_SAFE_CALL_BASE}/${encodeURIComponent(uuid)}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const text = await res.text();
      let body = {};
      try {
        if (text?.trim()) body = JSON.parse(text);
      } catch (_) {}
      const message = body?.message ?? body?.msg ?? (text?.trim() || (res.ok ? "درخواست با موفقیت ثبت شد." : "درخواست تماس ثبت نشد."));
      if (res.ok) {
        showSuccessToast(message);
      } else if (res.status === 406) {
        showWarningToast(message);
      } else {
        showErrorToast(message);
      }
    } catch (err) {
      console.error("Marham safe call failed:", err);
      showErrorToast("اتصال برقرار نشد.");
    } finally {
      setBookSafeCallLoading(null);
    }
  }, []);

  const handleCancelBooking = useCallback(async () => {
    // the dialog stays open until this ends: a second tap must not send it twice
    if (!ticketId || cancelBookingBusyRef.current) return;
    cancelBookingBusyRef.current = true;
    setCancellingBooking(true);
    try {
      const res = await cancelTicketBooking(ticketId);
      showSuccessToast(res?.message || "نوبت لغو شد.");
      setBookingCancelled(true);
      // کش ۲۴ساعته‌ی اطلاعات گفت‌وگو هنوز «لغو نشده» می‌گوید؛ با دوباره‌خواندن، حالت لغو ماندگار می‌شود
      fetchTicketData({ skipCache: true, clearExisting: false, showGlobalLoading: false });
    } catch (err) {
      showErrorToast(err instanceof Error ? err.message : "لغو نوبت انجام نشد.");
    } finally {
      cancelBookingBusyRef.current = false;
      setCancellingBooking(false);
    }
  }, [ticketId, fetchTicketData]);

  // صفحه‌ی اطلاعات گفت‌وگو (لمس عنوان گفت‌وگو)، به‌جای نوار اطلاعات پایین صفحه
  const [infoSheet, setInfoSheet] = useState(null);
  useEffect(() => {
    const open = (ev) => {
      setInfoSheet({ peerName: ev?.detail?.peerName || "" });
      if (ev?.detail?.inProfile) window.dispatchEvent(new Event("openOtherPersonProfile"));
    };
    window.addEventListener("openChatInfoSheet", open);
    return () => window.removeEventListener("openChatInfoSheet", open);
  }, []);
  // اطلاعات نوبت داخل صفحه‌ی پروفایل نشان داده می‌شود و با آن بسته می‌شود؛ بدون طرف مقابل، در شیت.
  const { profileUserId, extraSlot, closeProfile } = useUserProfileModal();
  const infoInProfile = useRef(false);
  useEffect(() => {
    if (profileUserId != null) infoInProfile.current = true;
    else if (infoInProfile.current) {
      infoInProfile.current = false;
      setInfoSheet(null);
    }
  }, [profileUserId]);
  // بیمه‌ی بیمار: استعلام کند است، پس فقط وقتی پنجره باز می‌شود صدا زده می‌شود (نه با باز شدن چت)
  const [patientInsurance, setPatientInsurance] = useState({ status: "idle" });
  const hasInsuranceRows = infoButtons.some((b) => b.type === "patientInsurance");
  const insuranceNationalCode = infoTags.find((tg) => tg.label === "کد ملی")?.value;
  const loadPatientInsurance = useCallback(async () => {
    if (!ticketId) return;
    if (!insuranceNationalCode) {
      setPatientInsurance({ status: "ok", primary: null, supplementary: null });
      return;
    }
    setPatientInsurance({ status: "loading" });
    try {
      const d = await fetchPatientInsurance(insuranceNationalCode);
      setPatientInsurance({ status: "ok", primary: d.primary, supplementary: d.supplementary });
    } catch (_) {
      setPatientInsurance({ status: "error" });
    }
  }, [ticketId, insuranceNationalCode]);
  useEffect(() => {
    setPatientInsurance({ status: "idle" });
    setBookingCancelled(false);
  }, [ticketId]);
  // نوبت ممکن است بعد از ذخیره‌ی کش (۲۴ ساعت) از جای دیگر لغو شده باشد؛ با باز شدن پنجره یک بار بی‌صدا تازه می‌شود
  const hasLiveCancelButton = infoButtons.some((b) => b.type === "cancelBooking" && !b.cancelled);
  const cancelRefreshedForRef = useRef(null);
  useEffect(() => {
    if (!infoSheet) {
      cancelRefreshedForRef.current = null;
      return;
    }
    if (!hasLiveCancelButton || cancelRefreshedForRef.current === ticketId) return;
    cancelRefreshedForRef.current = ticketId;
    fetchTicketData({ skipCache: true, clearExisting: false, showGlobalLoading: false });
  }, [infoSheet, hasLiveCancelButton, ticketId, fetchTicketData]);
  useEffect(() => {
    if (infoSheet && hasInsuranceRows && patientInsurance.status === "idle") loadPatientInsurance();
  }, [infoSheet, hasInsuranceRows, insuranceNationalCode, patientInsurance.status, loadPatientInsurance]);
  useEffect(() => {
    setChatInfo({ ticketId: ticketId != null ? String(ticketId) : null, todayAppointment: findTodayAppointment(infoTags) });
  }, [ticketId, infoTags]);

  // تماس صوتی: دکمه‌ی هدر باید بداند تماس امن برای این گفت‌وگو هست یا نه
  useEffect(() => {
    setSafeCallAvailable(
      ticketId,
      infoButtons.some((b) => (b.type === "bookSafeCall" || b.type === "marhamSafeCall") && b.uuid)
    );
  }, [ticketId, infoButtons]);

  // تماس صوتی: اگر بیمار ضبط را نخواست، همین تماس امن باز شود
  const voiceSafeCallRef = useRef(null);
  useEffect(() => {
    voiceSafeCallRef.current = () => {
      const btn = infoButtons.find(
        (b) => (b.type === "bookSafeCall" || b.type === "marhamSafeCall") && b.uuid
      );
      if (btn) handleTagClick({ type: btn.type, uuid: btn.uuid });
      else showWarningToast("تماس امن برای این گفت‌وگو فعال نیست.");
    };
  });
  useEffect(() => {
    const onOpen = (e) => {
      const target = e?.detail?.ticketId;
      if (target != null && String(target) !== String(ticketId)) return;
      voiceSafeCallRef.current?.();
    };
    window.addEventListener(OPEN_SAFE_CALL_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SAFE_CALL_EVENT, onOpen);
  }, [ticketId]);

  const handleTagClick = async (item) => {
    if (item.type === "tag") {
      const isLong = (item.value || "").length > MAX_TAG_VALUE_LENGTH;
      if (!isLong) {
        if (tagLongPressRef.current.fired) {
          tagLongPressRef.current.fired = false;
          return;
        }
        const copied = await copyTagValue(item);
        if (!copied) openTagSheet(item);
        return;
      }

      setPopover(null);
      setEditingQr(null);
      setPageRefreshing(true);
      try {
        const refreshedData = await fetchTicketData({
          skipCache: true,
          clearExisting: false,
          showGlobalLoading: false,
          queryParams: { button_key: item.key },
        });
        const refreshedTag = refreshedData?.tags?.find((tag) => tag.key === item.key);
        if (refreshedTag) {
          setPopover({
            type: "tag",
            title: refreshedTag.label,
            value: refreshedTag.value,
            tagKey: refreshedTag.key,
          });
        }
      } finally {
        setPageRefreshing(false);
      }
      return;
    } else if (item.type === "qr") {
      setPopover({
        type: "qr",
        title: item.shortcut || "پاسخ سریع",
        value: item.content || "",
        qrId: item.id,
        qr: item,
      });
      setEditingQr(null);
    } else if (item.type === "button") {
      if (item.url) window.open(item.url, "_blank", "noopener,noreferrer");
    } else if (item.type === "bookSafeCall" && item.uuid) {
      const name = getOtherUserDisplayName();
      const uuid = item.uuid;
      setConfirmDialog({
        title: "تماس",
        message: `با ${name} تماس گرفته شود؟`,
        confirmLabel: "تماس",
        cancelLabel: "لغو",
        onConfirm: () => handleBookSafeCall(uuid),
      });
    } else if (item.type === "marhamSafeCall" && item.uuid) {
      const name = getOtherUserDisplayName();
      const uuid = item.uuid;
      setConfirmDialog({
        title: "تماس",
        message: `با ${name} تماس گرفته شود؟`,
        confirmLabel: "تماس",
        cancelLabel: "لغو",
        onConfirm: () => handleMarhamSafeCall(uuid),
      });
    } else if (item.type === "cancelBooking") {
      openConfirmModal({
        title: "لغو نوبت",
        children: "این نوبت لغو و وجه آن به بیمار بازمی‌گردد. این کار برگشت‌پذیر نیست.",
        labels: { confirm: "لغو نوبت", cancel: "انصراف" },
        confirmProps: { color: "red" },
        onConfirm: handleCancelBooking,
      });
    }
  };

  // دکمه‌ی «افزودن پاسخ سریع» در فهرست بالای خانه‌ی پیام همین پنجره را باز می‌کند
  useEffect(() => {
    const open = (ev) => {
      const preset = ev?.detail?.content;
      let editorContent = "";
      const responseHandler = (e) => {
        editorContent = e?.detail?.content ?? "";
      };
      window.addEventListener("editorContentForAddQuickReply", responseHandler, { once: true });
      window.dispatchEvent(new CustomEvent("requestEditorContentForAddQuickReply"));
      const editing = ev?.detail?.qr;
      setAddQrForm(
        editing?.id
          ? { id: editing.id, shortcut: editing.shortcut || "", content: editing.content || "" }
          : { shortcut: "", content: preset || editorContent || "" }
      );
      setShowAddQrModal(true);
      setAddQrError(null);
    };
    window.addEventListener("openAddQuickReplyModal", open);
    return () => window.removeEventListener("openAddQuickReplyModal", open);
  }, []);

  const handleCreateQuickReply = async () => {
    const shortcut = addQrForm.shortcut?.trim();
    const content = addQrForm.content?.trim();
    if (!shortcut || !content) {
      setAddQrError("میانبر و متن پیام را بنویسید.");
      return;
    }
    if (!departmentId && !addQrForm.id) {
      setAddQrError("دپارتمان مشخص نشده است.");
      return;
    }
    setAddQrSaving(true);
    setAddQrError(null);
    try {
      const editingId = addQrForm.id;
      const res = await fetch(getApiUrl(editingId ? `/quick-replies/${editingId}` : "/quick-replies"), {
        method: editingId ? "PUT" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingId ? { shortcut, content } : { shortcut, content, department_id: departmentId }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const newQr = data?.data;
        if (newQr && !editingId) {
          setQuickReplies((prev) => [newQr, ...prev]);
        }
        clearQuickReplyCache();
        try {
          sessionStorage.removeItem("quick-replies-all");
          sessionStorage.removeItem("quick-replies-all-time");
        } catch {
          // ignore
        }
        window.dispatchEvent(new Event("quickRepliesChanged"));
        await fetchQuickReplies();
        setShowAddQrModal(false);
        setAddQrForm({ shortcut: "", content: "" });
      } else {
        const err = await res.json().catch(() => ({}));
        setAddQrError(toUserMessage(err?.message, "خطا در ذخیره پاسخ سریع"));
      }
    } catch (err) {
      console.error("Failed to create quick reply:", err);
      setAddQrError("خطا در اتصال به سرور");
    } finally {
      setAddQrSaving(false);
    }
  };

  const handleUpdateQuickReply = async () => {
    if (!editingQr?.id) return;
    const shortcut = editingQr.shortcut?.trim();
    const content = editingQr.content?.trim();
    if (!shortcut || !content) {
      setEditQrError("عنوان و متن پاسخ سریع الزامی است.");
      return;
    }
    setEditQrSaving(true);
    setEditQrError(null);
    try {
      const res = await fetch(getApiUrl(`/quick-replies/${editingQr.id}`), {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shortcut, content }),
      });
      if (res.ok) {
        const data = await res.json();
        const updated = data?.data;
        if (updated) {
          setQuickReplies((prev) =>
            prev.map((p) => (p.id === updated.id ? updated : p))
          );
          setPopover((p) =>
            p?.type === "qr" && p?.qrId === updated.id
              ? { ...p, title: updated.shortcut, value: updated.content, qr: updated }
              : p
          );
        }
        setEditingQr(null);
      } else {
        const err = await res.json().catch(() => ({}));
        setEditQrError(toUserMessage(err?.message, "خطا در ویرایش پاسخ سریع"));
      }
    } catch (err) {
      console.error("Failed to update quick reply:", err);
      setEditQrError("خطا در اتصال به سرور");
    } finally {
      setEditQrSaving(false);
    }
  };

  const handleDeleteQuickReply = () => {
    const qrId = popover?.qrId;
    if (!qrId || popover?.type !== "qr") return;
    setPopover(null);
    setConfirmDialog({
      title: "حذف پاسخ سریع",
      message: "آیا از حذف این پاسخ سریع اطمینان دارید؟",
      confirmLabel: "حذف",
      cancelLabel: "انصراف",
      danger: true,
      keepOpen: true,
      onConfirm: async () => {
        try {
          const res = await fetch(getApiUrl(`/quick-replies/${qrId}`), {
            method: "DELETE",
            credentials: "include",
          });
          if (res.ok) {
            setQuickReplies((prev) => prev.filter((p) => p.id !== qrId));
            setPopover(null);
            clearQuickReplyCache();
            setConfirmDialog(null);
          } else {
            const err = await res.json().catch(() => ({}));
            showErrorToast(toUserMessage(err?.message, "خطا در حذف پاسخ سریع"));
          }
        } catch (err) {
          console.error("Failed to delete quick reply:", err);
          showErrorToast("خطا در اتصال به سرور");
        }
      },
    });
  };

  useEffect(() => {
    if (!confirmDialog) return;
    const onKey = (e) => {
      if (e.key === "Escape") setConfirmDialog(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [confirmDialog]);

  const runConfirm = async () => {
    const d = confirmDialog;
    if (!d || confirmBusy) return;
    if (!d.keepOpen) setConfirmDialog(null);
    setConfirmBusy(true);
    try {
      await d.onConfirm?.();
    } finally {
      setConfirmBusy(false);
    }
  };

  if (!ticketId) return null;

  const hasTags = infoTags.length > 0;
  const hasQr = quickReplies.length > 0;
  const hasButtons = infoButtons.length > 0;
  const showQrSection = hasQr || departmentId || qrLoading;
  const showTagsEmptyState =
    !tagsLoading &&
    !infoError &&
    !hasTags &&
    !hasButtons &&
    !departmentId &&
    !hasQr &&
    !qrLoading &&
    !showIntakeSummary;
  const bookingGone = bookingCancelled || infoButtons.some((b) => b.type === "cancelBooking" && b.cancelled);
  const openChatSetting = (path) => {
    setInfoSheet(null);
    closeProfile();
    navigate(path);
  };
  const popoverAllowedHtml =
    popover && !editingQr
      ? parseAllowedHtmlContent(
          popover.value,
          (images, index) => onOpenImageGallery?.(images, index)
        )
      : null;

  return (
    <>
      <div
        className={classNames(
          "ticket-data-tags__wrapper relative flex w-full min-w-0 shrink-0 flex-col items-end gap-1 md:gap-1.5",
          !isOpen && "!hidden")}
        aria-label="ابزارهای گفت‌وگو"
      >
        {pageRefreshing && (
          <div
            className="pointer-events-none absolute start-2 top-2 z-[2] inline-flex size-6 items-center justify-center rounded-full border border-slate-200 bg-white shadow-sm md:start-2.5 md:top-2.5 md:size-7"
            aria-live="polite"
            aria-label="در حال به‌روزرسانی اطلاعات گفت‌وگو"
          >
            <Spinner />
          </div>
        )}
        <div className="ticket-data-tags flex w-full min-w-0 shrink-0 flex-row items-center rounded-2xl border border-slate-200 bg-white px-1.5 py-[5px] text-[9px] text-slate-500 [font-feature-settings:'ss02'] md:rounded-[18px] md:px-2 md:py-1.5 md:text-[10px]">
        <div
          className="scrollbar-auto-hide min-w-0 flex-1 overflow-y-hidden overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          ref={scrollRef}
        >
          <div className={classNames("inline-flex flex-nowrap items-center gap-[5px] px-0.5 py-px md:gap-1.5 md:px-1 md:py-0.5", HR_CHIP_BASE)}>
            {showIntakeSummary && (
              <button
                type="button"
                className={classNames(CHIP, "gap-[5px] border-primary/30 bg-primary/10 font-bold text-blue-700 hover:border-primary/40 hover:bg-primary/15")}
                onClick={() => setIntakeSummaryOpen(true)}
                title="خلاصه دستیار"
                aria-label="خلاصه دستیار"
              >
                <SparkleIcon className="size-4" aria-hidden />
                <span>خلاصه دستیار</span>
              </button>
            )}
            <DoctorHealthRecordChip ticketId={ticketId} />
            {tagsLoading && (
              <span className={classNames(CHIP, CHIP_STATIC)}>
                در حال بارگیری اطلاعات...
              </span>
            )}
            {!tagsLoading && infoError && (
              <>
                <button
                  type="button"
                  className={classNames(CHIP, CHIP_SOFT, "gap-1 md:gap-1.5")}
                  onClick={() => fetchTicketData(true)}
                  title="تلاش مجدد"
                  aria-label="تلاش مجدد"
                >
                  <RefreshIcon className="size-4" />
                  تلاش مجدد
                </button>
                <span className={classNames(CHIP, CHIP_STATIC, "text-red-600")}>
                  {infoError}
                </span>
              </>
            )}
            {showTagsEmptyState && (
                <span className={classNames(CHIP, CHIP_STATIC)}>
                  موردی یافت نشد
                </span>
              )}

            {!tagsLoading && hasTags && infoTags.map((t) => {
  const isLong = (t.value || "").length > MAX_TAG_VALUE_LENGTH;
  const displayText = isLong ? t.label : t.value;

  return (
    <button
      key={t.key}
      type="button"
      className={classNames(
        CHIP,
        isLong
          ? CHIP_LINK
          : classNames(CHIP_SOFT, "select-none [-webkit-touch-callout:none]")
      )}
      data-tag-key={t.key}
      data-clarity-mask="True"
      onClick={() => handleTagClick({ type: "tag", ...t })}
      {...(isLong ? {} : tagPressHandlers(t))}
      title={isLong ? `${t.label}: ${t.value}` : `${t.label}: ${t.value} — لمس برای کپی، نگه داشتن برای گزینه‌های بیشتر`}
    >
      {displayText}
    </button>
  );
})}
            {!tagsLoading && hasButtons && infoButtons.map((btn) =>
                  btn.type === "bookSafeCall" || btn.type === "marhamSafeCall" ? (
                    <button
                      key={btn.key}
                      type="button"
                      className={classNames(CHIP, CHIP_LINK, bookSafeCallLoading === btn.uuid && "gap-1 md:gap-1.5")}
                      data-tag-key={btn.key}
                      data-loading={bookSafeCallLoading === btn.uuid ? "" : undefined}
                      onClick={() =>
                        handleTagClick(
                          btn.type === "bookSafeCall"
                            ? { type: "bookSafeCall", uuid: btn.uuid }
                            : { type: "marhamSafeCall", uuid: btn.uuid }
                        )
                      }
                      title={`تماس با ${getOtherUserDisplayName()}`}
                      disabled={bookSafeCallLoading === btn.uuid}
                    >
                      {bookSafeCallLoading === btn.uuid ? (
                        <>
                          <Spinner />
                          <span>در حال ارسال...</span>
                        </>
                      ) : (
                        `تماس با ${getOtherUserDisplayName()}`
                      )}
                    </button>
                  ) : (
                    <button
                      key={btn.key}
                      type="button"
                      className={classNames(CHIP, CHIP_LINK)}
                      onClick={() =>
                        handleTagClick({
                          type: "button",
                          title: btn.buttonText,
                          url: btn.url,
                          ...btn,
                        })
                      }
                      title={btn.buttonText}
                    >
                      {btn.buttonText}
                    </button>
                  )
                )}

            {showQrSection && !betaQuickReplyEnabled && (
              <>
                {((!tagsLoading && (hasTags || hasButtons)) || hasQr) && (
                  <span className="mx-0.5 h-[13px] w-px shrink-0 bg-primary/15 md:h-[18px]" aria-hidden="true" />
                )}
                {qrLoading && !hasQr && (
                  <span className={classNames(CHIP, CHIP_STATIC)}>
                    در حال بارگیری پاسخ‌های سریع...
                  </span>
                )}
                {quickReplies.map((qr) => (
                  <button
                    key={`qr-${qr.id}`}
                    type="button"
                    className={classNames(CHIP, CHIP_SOFT)}
                    data-qr-id={qr.id}
                    onClick={() =>
                      handleTagClick({
                        type: "qr",
                        key: `qr-${qr.id}`,
                        title: qr.shortcut || qr.content?.slice(0, 25) || "پاسخ سریع",
                        value: qr.content,
                        ...qr,
                      })
                    }
                    title={qr.shortcut}
                  >
                    {qr.shortcut || qr.content?.slice(0, 25) || "پاسخ سریع"}
                  </button>
                ))}
                {departmentId && (
                  <button
                    type="button"
                    className={classNames(CHIP, CHIP_ACTION, "ticket-data-tags__add-qr-btn")}
                    onClick={() => {
                      let editorContent = "";
                      const responseHandler = (e) => {
                        editorContent = e?.detail?.content ?? "";
                      };
                      window.addEventListener("editorContentForAddQuickReply", responseHandler, { once: true });
                      window.dispatchEvent(new CustomEvent("requestEditorContentForAddQuickReply"));
                      setAddQrForm({ shortcut: "", content: editorContent || "" });
                      setShowAddQrModal(true);
                      setAddQrError(null);
                    }}
                    title="افزودن پاسخ سریع"
                    aria-label="افزودن پاسخ سریع"
                  >
                    افزودن پاسخ سریع
                  </button>
                )}
              </>
            )}
            {typeof sendOnEnter === "boolean" && onToggleSendOnEnter && (
              <button
                type="button"
                className={classNames(CHIP, CHIP_LINK, "gap-[7px]")}
                onClick={onToggleSendOnEnter}
                title="ارسال پیام با کلید Enter"
              >
                <span
                  className={classNames(
                    "inline-flex size-3.5 shrink-0 items-center justify-center rounded border border-slate-400/55 text-slate-400 transition-colors duration-200",
                    sendOnEnter && "border-primary bg-primary/10 text-primary")}
                  aria-hidden="true"
                >
                  {sendOnEnter && (
                    <CheckIcon className="size-2.5" />
                  )}
                </span>
                ارسال با Enter
              </button>
            )}
            {showCopilotToggle && (
              <button
                type="button"
                className={classNames(
                  CHIP,
                  "gap-1.5 font-semibold enabled:hover:border-primary/30 disabled:cursor-wait disabled:opacity-65",
                  clinicalCopilotEnabled
                    ? "border-emerald-500/35 bg-emerald-50 text-emerald-700"
                    : "border-slate-300/60 bg-slate-50 text-slate-500")}
                onClick={onToggleClinicalCopilot}
                disabled={copilotToggleSaving}
                title={
                  clinicalCopilotEnabled
                    ? "غیرفعال کردن پیشنهاد پاسخ"
                    : clinicalCopilotAutoDisabled
                      ? "به‌خاطر عدم استفاده خاموش شد. برای روشن شدن دوباره کلیک کنید"
                      : "فعال کردن پیشنهاد پاسخ"
                }
                aria-pressed={clinicalCopilotEnabled}
                aria-label={
                  clinicalCopilotEnabled
                    ? "پیشنهاد پاسخ فعال است"
                    : clinicalCopilotAutoDisabled
                      ? "پیشنهاد پاسخ به‌خاطر عدم استفاده خاموش شد"
                      : "پیشنهاد پاسخ غیرفعال است"
                }
              >
                <span
                  className={classNames(
                    "inline-flex size-3.5 shrink-0 items-center justify-center rounded border border-slate-400/55 text-slate-400 transition-colors duration-200",
                    clinicalCopilotEnabled && "border-primary bg-primary/10 text-primary")}
                  aria-hidden="true"
                >
                  {clinicalCopilotEnabled && (
                    <CheckIcon className="size-2.5" />
                  )}
                </span>
                <span>
                  {clinicalCopilotEnabled
                    ? "پیشنهاد پاسخ"
                    : clinicalCopilotAutoDisabled
                      ? "پیشنهاد پاسخ: خاموش شد"
                      : "پیشنهاد پاسخ: خاموش"}
                </span>
              </button>
            )}
            {canAccessAssigneeSettings && (
              <Link
                to="/chats/settings/auto-reply"
                className={classNames(CHIP, CHIP_ACTION, "gap-1 no-underline md:gap-1.5")}
                title="تنظیمات پاسخ اتوماتیک"
                aria-label="تنظیمات پاسخ اتوماتیک"
              >
                <SettingsIcon className="size-4" aria-hidden />
                <span>تنظیمات پاسخ اتوماتیک</span>
              </Link>
            )}
            {canAccessAssigneeSettings && (
              <Link
                to="/chats/settings/smart-assistant"
                className={classNames(CHIP, CHIP_ACTION, "gap-1 no-underline md:gap-1.5")}
                title="تنظیمات دستیار هوشمند"
                aria-label="تنظیمات دستیار هوشمند"
              >
                <SparkleIcon className="size-4" aria-hidden />
                <span>تنظیمات دستیار هوشمند</span>
              </Link>
            )}
            {canAccessAssigneeSettings && (
              <Link
                to="/chats/settings/chat-lifecycle"
                className={classNames(CHIP, CHIP_ACTION, "gap-1 no-underline md:gap-1.5")}
                title="تنظیمات بستن گفت‌وگو"
                aria-label="تنظیمات بستن گفت‌وگو"
              >
                <LockIcon className="size-4" aria-hidden />
                <span>تنظیمات بستن گفت‌وگو</span>
              </Link>
            )}
            {onClose && (
              <button
                type="button"
                className={classNames(
                  CHIP,
                  "size-8 min-h-8 min-w-8 justify-center gap-0 rounded-full border-slate-200 bg-white p-0 text-slate-500 hover:border-primary/20 hover:text-slate-800 md:size-[34px] md:min-h-[34px] md:min-w-[34px] md:p-0")}
                onClick={onClose}
                title="بستن"
                aria-label="بستن"
              >
                <CloseIcon className="size-5 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        </div>
      </div>

      <Modal
        name="intake-summary"
        isOpen={!!(intakeSummaryOpen && showIntakeSummary)}
        onClose={() => setIntakeSummaryOpen(false)}
        noHeader
        bodyClassName="!p-0"
      >
        {intakeSummaryOpen && showIntakeSummary && (
          <div aria-label="خلاصه دستیار">
            <IntakeSummaryCard
              ticketId={ticketId}
              visible
              refreshKey={intakeRefreshKey}
              onClose={() => setIntakeSummaryOpen(false)}
            />
          </div>
        )}
      </Modal>

      {/* Popover: صفحه‌ی پایین، مثل منوی تلگرام */}
      <Modal
        name="tag-detail"
        isOpen={!!popover && popover.type !== "button"}
        onClose={() => {
          setPopover(null);
          setEditingQr(null);
        }}
        title={popover?.title}
        bodyClassName="!p-0"
      >
        {popover && popover.type !== "button" && (
            <div
              className="ticket-data-tags__popover flex flex-col pb-[env(safe-area-inset-bottom)]"
              aria-label={popover.title}
            >
              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-3 pt-3">
                {popover.type === "qr" && editingQr ? (
                  <div className="flex flex-col gap-3">
                    <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
                      عنوان
                      <input
                        className={EDIT_FIELD}
                        type="text"
                        value={editingQr.shortcut}
                        onChange={(e) =>
                          setEditingQr((p) => ({ ...p, shortcut: e.target.value }))
                        }
                        placeholder="عنوان"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
                      متن
                      <textarea
                        className={EDIT_FIELD}
                        value={editingQr.content}
                        onChange={(e) =>
                          setEditingQr((p) => ({ ...p, content: e.target.value }))
                        }
                        placeholder="متن پاسخ سریع"
                        rows={4}
                      />
                    </label>
                    {editQrError && (
                      <p className="m-0 text-[13px] font-semibold leading-normal text-red-600">{editQrError}</p>
                    )}
                  </div>
                ) : (
                  popoverAllowedHtml ? (
                    <div className="flex flex-col gap-2.5 text-[13px] leading-[1.6] text-slate-900 md:text-sm md:leading-[1.65]">
                      {popoverAllowedHtml.nodes}
                    </div>
                  ) : (
                    <p className="m-0 whitespace-pre-wrap break-words text-[17px] leading-[1.65] text-slate-900">{popover.value}</p>
                  )
                )}
              </div>
              <div className="flex shrink-0 flex-col border-t border-slate-200 pb-2 pt-1">
                {popover.type === "qr" && editingQr ? (
                  <>
                    <button
                      type="button"
                      className={classNames(SHEET_ROW, "font-semibold text-primary")}
                      onClick={handleUpdateQuickReply}
                      disabled={editQrSaving}
                    >
                      {editQrSaving ? "در حال ذخیره..." : "ذخیره"}
                    </button>
                    <button
                      type="button"
                      className={SHEET_ROW}
                      onClick={() => {
                        setEditingQr(null);
                        setEditQrError(null);
                      }}
                    >
                      انصراف
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex flex-col items-stretch">
                      <button
                        type="button"
                        className={SHEET_ROW}
                        onClick={() => handleAddToText(popover.value, popover.qrId)}
                      >
                        <FileAddIcon className="size-[22px] shrink-0 text-slate-500" />
                        افزودن به متن
                      </button>
                      {popover.type === "tag" && (
                        <button
                          type="button"
                          className={SHEET_ROW}
                          onClick={() => handleCopyToClipboard(popover.value)}
                          disabled={copiedToClipboard}
                        >
                          <CopyIcon className="size-[22px] shrink-0 text-slate-500" />
                          {copiedToClipboard ? "کپی شد!" : "کپی به کلیپ بورد"}
                        </button>
                      )}
                    </div>
                    {popover.type === "qr" && (
                      <div className="flex flex-col items-stretch">
                        <button
                          type="button"
                          className={SHEET_ROW}
                          onClick={() =>
                            setEditingQr({
                              id: popover.qrId,
                              shortcut: popover.qr?.shortcut || popover.title,
                              content: popover.value || "",
                            })
                          }
                        >
                          ویرایش
                        </button>
                        <button
                          type="button"
                          className={classNames(SHEET_ROW, "text-red-600")}
                          onClick={handleDeleteQuickReply}
                        >
                          حذف
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
        )}
      </Modal>

      {(() => {
        const body = infoSheet && (
            <div
              className={classNames("text-[#222]", profileUserId != null ? "overflow-hidden rounded-[14px] bg-white pb-1" : "pb-[max(14px,env(safe-area-inset-bottom))] pt-2")}
              aria-label="اطلاعات گفت‌وگو"
              dir="rtl"
            >
              <SettingsSection title="اطلاعات نوبت">
              {tagsLoading ? (
                <div className="px-4 py-2.5 text-[12.5px] text-slate-500">در حال بارگیری...</div>
              ) : infoError ? (
                <button type="button" className={INFO_ROW + " cursor-pointer text-primary"} onClick={() => fetchTicketData(true)}>
                  بارگیری نشد. دوباره تلاش کنید
                </button>
              ) : infoTags.length === 0 ? (
                <div className="px-4 py-2.5 text-[12.5px] text-slate-500">اطلاعاتی برای این گفت‌وگو نیست.</div>
              ) : (
                infoTags.map((tg) => {
                  const copyState = sheetCopy.key === tg.key ? sheetCopy.state : null;
                  return (
                    // کل ردیف قابل لمس است و آیکن درست کنار مقدار می‌نشیند، تا ردیف‌ها با هم قاطی نشوند
                    <div
                      key={tg.key}
                      className={INFO_ROW + " cursor-pointer rounded-lg hover:bg-primary/[0.07] focus-visible:bg-primary/[0.07] focus-visible:outline-none"}
                      role="button"
                      tabIndex={0}
                      aria-label={`کپی ${tg.label}`}
                      onClick={() => copySheetRow(tg)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          copySheetRow(tg);
                        }
                      }}
                    >
                      <span className="w-24 flex-none text-[12.5px] text-[#767c86]">{tg.label}</span>
                      {/* اطلاعات شخصی نوبت (مثل کد ملی) در ضبط Clarity پوشانده می‌شود */}
                      <span className="min-w-0 [overflow-wrap:anywhere]" data-clarity-mask="True">
                        {tg.label === "کد ملی"
                          ? String(tg.value ?? "").replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d])
                          : <InfoRowValue value={tg.value} onImageClick={onOpenImageGallery} />}
                      </span>
                      <span
                        className={classNames(
                          "inline-flex flex-none items-center gap-1 text-xs",
                          copyState === "ok" ? "text-emerald-600" : copyState === "fail" ? "text-red-600" : "text-primary"
                        )}
                        aria-live="polite"
                      >
                        {copyState === "ok" ? (
                          <>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                              <path d="M5 13l4 4L19 7" />
                            </svg>
                            <span>کپی شد</span>
                          </>
                        ) : copyState === "fail" ? (
                          <span>کپی نشد</span>
                        ) : (
                          <CopyIcon className="size-5" aria-hidden />
                        )}
                      </span>
                    </div>
                  );
                })
              )}
              {hasInsuranceRows &&
                [
                  ["بیمه‌ی پایه", "primary"],
                  ["بیمه‌ی تکمیلی", "supplementary"],
                ].map(([label, field]) => (
                  <div key={field} className={INFO_ROW}>
                    <span className="w-24 flex-none text-[12.5px] text-[#767c86]">{label}</span>
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]" data-clarity-mask="True">
                      {patientInsurance.status === "idle" || patientInsurance.status === "loading" ? (
                        <span className="inline-block h-3.5 w-28 animate-pulse rounded bg-slate-200 align-middle" />
                      ) : patientInsurance.status === "error" ? (
                        <span className="inline-flex items-center gap-2 text-amber-700">
                          استعلام نشد
                          {field === "primary" && (
                            <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-xs text-primary" onClick={loadPatientInsurance}>
                              تلاش دوباره
                            </button>
                          )}
                        </span>
                      ) : (
                        patientInsurance[field] || <span className="text-slate-400">ثبت نشده</span>
                      )}
                    </span>
                  </div>
                ))}
              {infoButtons.some((b) => b.type === "cancelBooking") && (
                <SettingsRow
                  title={bookingGone ? "این نوبت لغو شده" : cancellingBooking ? "در حال لغو..." : "لغو این نوبت"}
                  tone={bookingGone ? "default" : "danger"}
                  onClick={bookingGone || cancellingBooking ? undefined : () => handleTagClick({ type: "cancelBooking" })}
                />
              )}
              </SettingsSection>
              {infoButtons.some((b) => b.type === "button" && b.url) && (
                <SettingsSection title="پیوندها">
                  {infoButtons
                    .filter((b) => b.type === "button" && b.url)
                    .map((b, i) => (
                      <SettingsRow
                        key={`l-${i}`}
                        title={b.buttonText || "باز کردن"}
                        tone="accent"
                        onClick={() => handleTagClick({ type: "button", url: b.url })}
                      />
                    ))}
                </SettingsSection>
              )}
              {showIntakeSummary && (
                <SettingsSection title="پذیرش هوشمند">
                  <SettingsRow
                    title="مشاهده‌ی خلاصه‌ی دستیار"
                    tone="accent"
                    onClick={() => {
                      setInfoSheet(null);
                      closeProfile();
                      setIntakeSummaryOpen(true);
                    }}
                  />
                </SettingsSection>
              )}
              {(typeof sendOnEnter === "boolean" && onToggleSendOnEnter) || showCopilotToggle || canAccessAssigneeSettings ? (
                <SettingsSection title="تنظیمات گفت‌وگو">
                  {typeof sendOnEnter === "boolean" && onToggleSendOnEnter && (
                    <SettingsRow
                      title="ارسال با Enter"
                      end={<Switch role="switch" aria-label="ارسال با Enter" checked={sendOnEnter} onChange={onToggleSendOnEnter} />}
                    />
                  )}
                  {showCopilotToggle && (
                    <SettingsRow
                      title="پیشنهاد پاسخ"
                      subtitle={!clinicalCopilotEnabled && clinicalCopilotAutoDisabled ? "به‌خاطر عدم استفاده خاموش شد" : undefined}
                      end={
                        <Switch
                          role="switch"
                          aria-label="پیشنهاد پاسخ"
                          checked={clinicalCopilotEnabled}
                          disabled={copilotToggleSaving}
                          onChange={onToggleClinicalCopilot}
                        />
                      }
                    />
                  )}
                  {canAccessAssigneeSettings && (
                    <>
                      <SettingsRow title="تنظیمات پاسخ اتوماتیک" onClick={() => openChatSetting("/chats/settings/auto-reply")} />
                      <SettingsRow title="تنظیمات دستیار هوشمند" onClick={() => openChatSetting("/chats/settings/smart-assistant")} />
                      <SettingsRow title="تنظیمات بستن گفت‌وگو" onClick={() => openChatSetting("/chats/settings/chat-lifecycle")} />
                    </>
                  )}
                </SettingsSection>
              ) : null}
              <div className={classNames("px-3 pt-1.5", HR_CHIP_BASE)}>
                <DoctorHealthRecordChip ticketId={ticketId} />
              </div>
            </div>
        );
        if (profileUserId != null) return body && extraSlot ? createPortal(body, extraSlot) : null;
        return (
          <Modal name="chat-info" isOpen={!!infoSheet} onClose={() => setInfoSheet(null)} noHeader bodyClassName="!p-0">
            {body}
          </Modal>
        );
      })()}
      {/* افزودن پاسخ سریع — شیت سایت؛ نوار بالا (انصراف/ذخیره) خودش سربرگ است */}
      <Modal
        name="quick-reply-edit"
        isOpen={!!showAddQrModal}
        onClose={() => setShowAddQrModal(false)}
        title={addQrForm.id ? "ویرایش پاسخ سریع" : "پاسخ سریع تازه"}
      >
        {showAddQrModal && (
            <form
              className="flex flex-col gap-3"
              dir="rtl"
              onSubmit={(e) => {
                e.preventDefault();
                handleCreateQuickReply();
              }}
            >
              <div className="overflow-hidden rounded-[14px] bg-[#F2F2F2]">
                <SettingsInput
                  aria-label="میانبر"
                  value={addQrForm.shortcut}
                  onValueChange={(next) => setAddQrForm((p) => ({ ...p, shortcut: next.replace(/^\/+/, "") }))}
                  placeholder="میانبر، مثلاً پیگیری"
                  maxLength={40}
                  autoFocus={!addQrForm.shortcut}
                  disabled={addQrSaving}
                />
                <label className="flex min-h-[48px] px-4 py-3">
                  <textarea
                    className="min-w-0 flex-1 resize-none bg-transparent text-[15px] leading-[1.7] text-[#222] outline-none placeholder:text-[#a3a3a3] focus:outline-none focus-visible:outline-none"
                    aria-label="متن پیام"
                    value={addQrForm.content}
                    onChange={(e) => setAddQrForm((p) => ({ ...p, content: e.target.value }))}
                    placeholder="متن پیام"
                    rows={4}
                    disabled={addQrSaving}
                  />
                </label>
              </div>
              {addQrError ? (
                <p className="m-0 px-1 text-[13px] leading-5 text-red-500">{addQrError}</p>
              ) : (
                <p className="m-0 px-1 text-[12px] leading-[18px] text-[#8a8a8a]">
                  در هر گفت‌وگو با نوشتن /{addQrForm.shortcut?.trim() || "میانبر"} همین متن داخل خانه‌ی پیام می‌نشیند.
                </p>
              )}
              <SettingsButton type="submit" loading={addQrSaving} disabled={!addQrForm.shortcut?.trim() || !addQrForm.content?.trim()}>
                ذخیره
              </SettingsButton>
            </form>
        )}
      </Modal>

      {/* تأیید (تماس / حذف پاسخ سریع) — جایگزین @mantine/modals */}
      <Modal name="confirm" isOpen={!!confirmDialog} onClose={() => setConfirmDialog(null)} title={confirmDialog?.title}>
        {confirmDialog && (
            <div role="alertdialog" aria-label={confirmDialog.title} dir="rtl">
              <p className="m-0 text-[15px] leading-7 text-[#222]">{confirmDialog.message}</p>
              <div className="mt-4 flex flex-col gap-1">
                <SettingsButton className={confirmDialog.danger ? "!bg-red-500" : undefined} loading={confirmBusy} onClick={runConfirm}>
                  {confirmDialog.confirmLabel}
                </SettingsButton>
                <SettingsButton variant="plain" onClick={() => setConfirmDialog(null)} disabled={confirmBusy}>
                  {confirmDialog.cancelLabel}
                </SettingsButton>
              </div>
            </div>
        )}
      </Modal>
    </>
  );
}
