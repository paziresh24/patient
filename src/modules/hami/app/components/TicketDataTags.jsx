import { Fragment, useEffect, useState, useRef, useCallback } from "react";
import { setChatInfo, findTodayAppointment } from "../utils/chatInfoStore";
import { betaQuickReplyEnabled } from "../utils/betaQuickReply";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Loader } from "@mantine/core";
import { getApiUrl } from "../api/client";
import { getAssigneeEligibility } from "../api/assigneeEligibility";
import { openConfirmModal, showAlert, modals } from "../utils/modals";
import { showSuccessToast, showErrorToast, showWarningToast } from "../utils/notifications";
import { fetchTicketDataWithCache } from "../utils/ticketDataStorage";
import IntakeSummaryCard from "./IntakeSummaryCard";
import DoctorHealthRecordChip from "./healthRecord/DoctorHealthRecordChip";
import { OPEN_SAFE_CALL_EVENT, setSafeCallAvailable } from "../voiceCall/voiceCallContext";
import "./TicketDataTags.css";
import { toUserMessage } from "../utils/userMessage";

const MAX_TAG_VALUE_LENGTH = 100;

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
      className="ticket-data-tags__popover-link"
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
          className="ticket-data-tags__popover-image-button"
          onClick={() => onImageClick?.(images, imageIndex)}
          aria-label="نمایش تصویر در گالری"
        >
          <img
            className="ticket-data-tags__popover-image"
            src={src}
            alt=""
            loading="lazy"
          />
          <span className="ticket-data-tags__popover-image-overlay" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 3h6v6" />
              <path d="M9 21H3v-6" />
              <path d="M21 3l-7 7" />
              <path d="M3 21l7-7" />
            </svg>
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
      <p key={key} className="ticket-data-tags__popover-paragraph">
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
  const [pageRefreshing, setPageRefreshing] = useState(false);
  const [canAccessAssigneeSettings, setCanAccessAssigneeSettings] = useState(false);
  const scrollRef = useRef(null);
  const lastMatchedEditorTextRef = useRef("");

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
      setInfoError("اطلاعات گفتگو در دسترس نیست");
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
      const res = await fetch(getApiUrl("/quick-replies"), {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        const list = data?.data || [];
        setQuickReplies(list);
        sessionStorage.setItem(cacheKey, JSON.stringify(list));
        sessionStorage.setItem(cacheTimeKey, String(Date.now()));
      } else {
        setQuickReplies([]);
      }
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
      (b) => b.type === "bookSafeCall" || b.type === "marhamSafeCall"
    );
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
    el.classList.add("ticket-data-tags__chip--highlight-blink");
    const t = setTimeout(() => {
      el.classList.remove("ticket-data-tags__chip--highlight-blink");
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
      showAlert({ title: "خطا", message: "کپی انجام نشد" });
    }
  }, []);

  // زدن روی برچسب (شماره تماس، کد ملی، ...) مستقیم کپی می‌کند؛ نگه داشتن، همان پنجره‌ی قبلی را باز می‌کند
  const tagLongPressRef = useRef({ timer: null, fired: false });
  const copyTagValue = useCallback(async (item) => {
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
    if (ok) showSuccessToast(`${item.label || "مقدار"} کپی شد`);
    return ok;
  }, []);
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

  // صفحه‌ی اطلاعات گفتگو (لمس عنوان گفتگو)، به‌جای نوار اطلاعات پایین صفحه
  const [infoSheet, setInfoSheet] = useState(null);
  useEffect(() => {
    const open = (ev) => setInfoSheet({ peerName: ev?.detail?.peerName || "" });
    window.addEventListener("openChatInfoSheet", open);
    return () => window.removeEventListener("openChatInfoSheet", open);
  }, []);
  useEffect(() => {
    setChatInfo({ ticketId: ticketId != null ? String(ticketId) : null, todayAppointment: findTodayAppointment(infoTags) });
  }, [ticketId, infoTags]);

  // تماس صوتی: دکمه‌ی هدر باید بداند تماس امن برای این گفتگو هست یا نه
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
      else showWarningToast("تماس امن برای این گفتگو فعال نیست.");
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
      openConfirmModal({
        title: "تماس",
        children: `با ${name} تماس گرفته شود؟`,
        labels: { confirm: "تماس", cancel: "لغو" },
        onConfirm: () => handleBookSafeCall(uuid),
      });
    } else if (item.type === "marhamSafeCall" && item.uuid) {
      const name = getOtherUserDisplayName();
      const uuid = item.uuid;
      openConfirmModal({
        title: "تماس",
        children: `با ${name} تماس گرفته شود؟`,
        labels: { confirm: "تماس", cancel: "لغو" },
        onConfirm: () => handleMarhamSafeCall(uuid),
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
    openConfirmModal({
      title: "حذف پاسخ سریع",
      children: "آیا از حذف این پاسخ سریع اطمینان دارید؟",
      labels: { confirm: "حذف", cancel: "انصراف" },
      confirmProps: { color: "red" },
      closeOnConfirm: false,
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
            modals.closeAll();
          } else {
            const err = await res.json().catch(() => ({}));
            showAlert({ title: "خطا", message: toUserMessage(err?.message, "خطا در حذف پاسخ سریع") });
          }
        } catch (err) {
          console.error("Failed to delete quick reply:", err);
          showAlert({ title: "خطا", message: "خطا در اتصال به سرور" });
        }
      },
    });
  };

  useEffect(() => {
    const handler = (e) => {
      if (
        popover &&
        !e.target.closest(".ticket-data-tags__popover") &&
        !e.target.closest(".ticket-data-tags__chip") &&
        !e.target.closest(".ticket-data-tags__add-qr-btn")
      ) {
        setPopover(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [popover]);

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
        className={`ticket-data-tags__wrapper${!isOpen ? " ticket-data-tags--hidden" : ""}`}
        aria-label="ابزارهای گفتگو"
      >
        {pageRefreshing && (
          <div className="ticket-data-tags__page-spinner" aria-live="polite" aria-label="در حال به‌روزرسانی اطلاعات گفتگو">
            <Loader size="sm" />
          </div>
        )}
        <div className="ticket-data-tags">
        <div className="ticket-data-tags__scroll-wrap scrollbar-auto-hide" ref={scrollRef}>
          <div className="ticket-data-tags__chips">
            {showIntakeSummary && (
              <button
                type="button"
                className="ticket-data-tags__chip ticket-data-tags__chip--intake-summary"
                onClick={() => setIntakeSummaryOpen(true)}
                title="خلاصه دستیار"
                aria-label="خلاصه دستیار"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M12 3l1.8 4.8L19 9.5l-4 3.2L16.2 18 12 15.2 7.8 18 9 12.7 5 9.5l5.2-1.7L12 3z" strokeLinejoin="round" />
                </svg>
                <span>خلاصه دستیار</span>
              </button>
            )}
            <DoctorHealthRecordChip ticketId={ticketId} />
            {tagsLoading && (
              <span className="ticket-data-tags__chip ticket-data-tags__chip--loading">
                در حال بارگیری اطلاعات...
              </span>
            )}
            {!tagsLoading && infoError && (
              <>
                <button
                  type="button"
                  className="ticket-data-tags__chip ticket-data-tags__chip--refresh"
                  onClick={() => fetchTicketData(true)}
                  title="تلاش مجدد"
                  aria-label="تلاش مجدد"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 2v6h-6" />
                    <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
                    <path d="M3 22v-6h6" />
                    <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
                  </svg>
                  تلاش مجدد
                </button>
                <span className="ticket-data-tags__chip ticket-data-tags__chip--error">
                  {infoError}
                </span>
              </>
            )}
            {showTagsEmptyState && (
                <span className="ticket-data-tags__chip ticket-data-tags__chip--empty">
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
      className={`ticket-data-tags__chip ${
        isLong
          ? "ticket-data-tags__chip--button"
          : "ticket-data-tags__chip--tag"
      }`}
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
                      className="ticket-data-tags__chip ticket-data-tags__chip--button"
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
                          <Loader size="xs" />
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
                      className="ticket-data-tags__chip ticket-data-tags__chip--button"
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
                  <span className="ticket-data-tags__divider" aria-hidden="true" />
                )}
                {qrLoading && !hasQr && (
                  <span className="ticket-data-tags__chip ticket-data-tags__chip--loading">
                    در حال بارگیری پاسخ‌های سریع...
                  </span>
                )}
                {quickReplies.map((qr) => (
                  <button
                    key={`qr-${qr.id}`}
                    type="button"
                    className="ticket-data-tags__chip ticket-data-tags__chip--qr"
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
                    className="ticket-data-tags__add-qr-btn ticket-data-tags__chip"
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
                className="ticket-data-tags__chip ticket-data-tags__chip--button ticket-data-tags__chip--send-enter"
                onClick={onToggleSendOnEnter}
                title="ارسال پیام با کلید Enter"
              >
                <span
                  className={`ticket-data-tags__chip-toggle-box${sendOnEnter ? " is-on" : ""}`}
                  aria-hidden="true"
                >
                  {sendOnEnter && (
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M5 13l4 4L19 7"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </span>
                ارسال با Enter
              </button>
            )}
            {showCopilotToggle && (
              <button
                type="button"
                className={`ticket-data-tags__chip ticket-data-tags__chip--copilot-toggle${
                  clinicalCopilotEnabled ? " is-on" : ""
                }`}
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
                  className={`ticket-data-tags__chip-toggle-box${
                    clinicalCopilotEnabled ? " is-on" : ""
                  }`}
                  aria-hidden="true"
                >
                  {clinicalCopilotEnabled && (
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                      <path
                        d="M5 13l4 4L19 7"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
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
                className="ticket-data-tags__chip ticket-data-tags__chip--auto-reply-settings"
                title="تنظیمات پاسخ اتوماتیک"
                aria-label="تنظیمات پاسخ اتوماتیک"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
                <span>تنظیمات پاسخ اتوماتیک</span>
              </Link>
            )}
            {canAccessAssigneeSettings && (
              <Link
                to="/chats/settings/smart-assistant"
                className="ticket-data-tags__chip ticket-data-tags__chip--auto-reply-settings"
                title="تنظیمات دستیار هوشمند"
                aria-label="تنظیمات دستیار هوشمند"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M12 3l1.8 4.8L19 9.5l-4 3.2L16.2 18 12 15.2 7.8 18 9 12.7 5 9.5l5.2-1.7L12 3z" strokeLinejoin="round" />
                </svg>
                <span>تنظیمات دستیار هوشمند</span>
              </Link>
            )}
            {canAccessAssigneeSettings && (
              <Link
                to="/chats/settings/chat-lifecycle"
                className="ticket-data-tags__chip ticket-data-tags__chip--auto-reply-settings"
                title="تنظیمات بستن گفتگو"
                aria-label="تنظیمات بستن گفتگو"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <span>تنظیمات بستن گفتگو</span>
              </Link>
            )}
            {onClose && (
              <button
                type="button"
                className="ticket-data-tags__chip ticket-data-tags__chip--close"
                onClick={onClose}
                title="بستن"
                aria-label="بستن"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            )}
          </div>
        </div>
        </div>
      </div>

      {intakeSummaryOpen &&
        showIntakeSummary &&
        createPortal(
          <div
            className="ticket-data-tags__intake-overlay"
            onClick={() => setIntakeSummaryOpen(false)}
            role="presentation"
          >
            <div
              className="ticket-data-tags__intake-panel"
              role="dialog"
              aria-modal="true"
              aria-label="خلاصه دستیار"
              onClick={(e) => e.stopPropagation()}
            >
              <IntakeSummaryCard
                ticketId={ticketId}
                visible
                refreshKey={intakeRefreshKey}
                onClose={() => setIntakeSummaryOpen(false)}
              />
            </div>
          </div>,
          document.body
        )}

      {/* Popover */}
      {popover &&
        popover.type !== "button" &&
        createPortal(
          <div
            className="ticket-data-tags__popover-overlay"
            onClick={() => {
              setPopover(null);
              setEditingQr(null);
            }}
            aria-hidden="true"
          >
            <div
              className="ticket-data-tags__popover"
              role="dialog"
              aria-label={popover.title}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="ticket-data-tags__popover-header">
                <span className="ticket-data-tags__popover-title">{popover.title}</span>
                <button
                  type="button"
                  className="ticket-data-tags__popover-close"
                  onClick={() => {
                    setPopover(null);
                    setEditingQr(null);
                  }}
                  aria-label="بستن"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
              <div className="ticket-data-tags__popover-body">
                {popover.type === "qr" && editingQr ? (
                  <div className="ticket-data-tags__popover-edit-form">
                    <label className="ticket-data-tags__edit-label">
                      عنوان
                      <input
                        type="text"
                        value={editingQr.shortcut}
                        onChange={(e) =>
                          setEditingQr((p) => ({ ...p, shortcut: e.target.value }))
                        }
                        placeholder="عنوان"
                      />
                    </label>
                    <label className="ticket-data-tags__edit-label">
                      متن
                      <textarea
                        value={editingQr.content}
                        onChange={(e) =>
                          setEditingQr((p) => ({ ...p, content: e.target.value }))
                        }
                        placeholder="متن پاسخ سریع"
                        rows={4}
                      />
                    </label>
                    {editQrError && (
                      <p className="ticket-data-tags__popover-error">{editQrError}</p>
                    )}
                  </div>
                ) : (
                  popoverAllowedHtml ? (
                    <div className="ticket-data-tags__popover-rich-content">
                      {popoverAllowedHtml.nodes}
                    </div>
                  ) : (
                    <p className="ticket-data-tags__popover-value">{popover.value}</p>
                  )
                )}
              </div>
              <div className="ticket-data-tags__popover-actions">
                {popover.type === "qr" && editingQr ? (
                  <>
                    <button
                      type="button"
                      className="ticket-data-tags__popover-btn ticket-data-tags__popover-btn--primary"
                      onClick={handleUpdateQuickReply}
                      disabled={editQrSaving}
                    >
                      {editQrSaving ? "در حال ذخیره..." : "ذخیره"}
                    </button>
                    <button
                      type="button"
                      className="ticket-data-tags__popover-btn ticket-data-tags__popover-btn--secondary"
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
                    <div className="ticket-data-tags__popover-primary-row">
                      <button
                        type="button"
                        className="ticket-data-tags__popover-add"
                        onClick={() => handleAddToText(popover.value, popover.qrId)}
                      >
                        <svg className="ticket-data-tags__popover-btn-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                          <polyline points="14 2 14 8 20 8" />
                          <line x1="12" y1="11" x2="12" y2="17" />
                          <line x1="9" y1="14" x2="15" y2="14" />
                        </svg>
                        افزودن به متن
                      </button>
                      {popover.type === "tag" && (
                        <button
                          type="button"
                          className="ticket-data-tags__popover-btn ticket-data-tags__popover-btn--secondary"
                          onClick={() => handleCopyToClipboard(popover.value)}
                          disabled={copiedToClipboard}
                        >
                          <svg className="ticket-data-tags__popover-btn-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                          </svg>
                          {copiedToClipboard ? "کپی شد!" : "کپی به کلیپ بورد"}
                        </button>
                      )}
                    </div>
                    {popover.type === "qr" && (
                      <div className="ticket-data-tags__popover-secondary-actions">
                        <button
                          type="button"
                          className="ticket-data-tags__popover-btn ticket-data-tags__popover-btn--ghost"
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
                          className="ticket-data-tags__popover-btn ticket-data-tags__popover-btn--danger"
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
          </div>,
          document.body
        )}

      {infoSheet &&
        createPortal(
          <div className="chat-info-overlay" onClick={() => setInfoSheet(null)} role="presentation">
            <div className="chat-info-sheet" role="dialog" aria-label="اطلاعات گفتگو" dir="rtl" onClick={(e) => e.stopPropagation()}>
              <div className="chat-info-sheet__grab" />
              {infoSheet.peerName ? (
                <button
                  type="button"
                  className="chat-info-sheet__row chat-info-sheet__link"
                  onClick={() => {
                    setInfoSheet(null);
                    window.dispatchEvent(new Event("openOtherPersonProfile"));
                  }}
                >
                  مشاهده‌ی پروفایل {infoSheet.peerName}
                </button>
              ) : null}
              <div className="chat-info-sheet__sec">اطلاعات نوبت</div>
              {tagsLoading ? (
                <div className="chat-info-sheet__muted">در حال بارگیری...</div>
              ) : infoError ? (
                <button type="button" className="chat-info-sheet__row chat-info-sheet__link" onClick={() => fetchTicketData(true)}>
                  بارگیری نشد. دوباره تلاش کنید
                </button>
              ) : infoTags.length === 0 ? (
                <div className="chat-info-sheet__muted">اطلاعاتی برای این گفتگو نیست.</div>
              ) : (
                infoTags.map((tg) => (
                  <div key={tg.key} className="chat-info-sheet__row">
                    <span className="chat-info-sheet__k">{tg.label}</span>
                    {/* اطلاعات شخصی نوبت (مثل کد ملی) در ضبط Clarity پوشانده می‌شود */}
                    <span className="chat-info-sheet__v" data-clarity-mask="True">
                      {tg.label === "کد ملی"
                        ? String(tg.value ?? "").replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d])
                        : tg.value}
                    </span>
                    <button
                      type="button"
                      className="chat-info-sheet__a chat-info-sheet__icon"
                      onClick={() => handleCopyToClipboard(tg.value)}
                      aria-label={`کپی ${tg.label}`}
                      title="کپی"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                        <rect x="9" y="9" width="11" height="13" rx="2" ry="2" />
                        <rect x="4" y="4" width="11" height="13" rx="2" ry="2" />
                      </svg>
                    </button>
                  </div>
                ))
              )}
              {infoButtons.some((b) => b.type === "button" && b.url) && (
                <>
                  <div className="chat-info-sheet__sec">پیوندها</div>
                  {infoButtons
                    .filter((b) => b.type === "button" && b.url)
                    .map((b, i) => (
                      <a key={`l-${i}`} className="chat-info-sheet__row chat-info-sheet__link" href={b.url} target="_blank" rel="noopener noreferrer">
                        {b.label || b.title || "باز کردن"}
                      </a>
                    ))}
                </>
              )}
              {showIntakeSummary && (
                <>
                  <div className="chat-info-sheet__sec">پذیرش هوشمند</div>
                  <button
                    type="button"
                    className="chat-info-sheet__row chat-info-sheet__link"
                    onClick={() => {
                      setInfoSheet(null);
                      setIntakeSummaryOpen(true);
                    }}
                  >
                    مشاهده‌ی خلاصه‌ی دستیار
                  </button>
                </>
              )}
              <div style={{ padding: "6px 12px 0" }}>
                <DoctorHealthRecordChip ticketId={ticketId} />
              </div>
            </div>
          </div>,
          document.body
        )}
      {/* افزودن پاسخ سریع — صفحه‌ای از پایین، مثل تلگرام */}
      {showAddQrModal &&
        createPortal(
          <div
            className="qr-sheet-overlay"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowAddQrModal(false);
            }}
          >
            <div className="qr-sheet" role="dialog" aria-label={addQrForm.id ? "ویرایش پاسخ سریع" : "پاسخ سریع تازه"} dir="rtl">
              <div className="qr-sheet__bar">
                <button type="button" className="qr-sheet__cancel" onClick={() => setShowAddQrModal(false)}>
                  انصراف
                </button>
                <span className="qr-sheet__title">{addQrForm.id ? "ویرایش پاسخ سریع" : "پاسخ سریع تازه"}</span>
                <button
                  type="button"
                  className="qr-sheet__save"
                  onClick={handleCreateQuickReply}
                  disabled={addQrSaving || !addQrForm.shortcut?.trim() || !addQrForm.content?.trim()}
                >
                  {addQrSaving ? "…" : "ذخیره"}
                </button>
              </div>
              <label className="qr-sheet__field">
                <span className="qr-sheet__label">میانبر</span>
                <span className="qr-sheet__shortcut">
                  <span className="qr-sheet__slash" aria-hidden>/</span>
                  <input
                    type="text"
                    value={addQrForm.shortcut}
                    onChange={(e) =>
                      setAddQrForm((p) => ({ ...p, shortcut: e.target.value.replace(/^\/+/, "") }))
                    }
                    placeholder="مثلاً پیگیری"
                    maxLength={40}
                    autoFocus={!addQrForm.shortcut}
                  />
                </span>
              </label>
              <label className="qr-sheet__field">
                <span className="qr-sheet__label">متن پیام</span>
                <textarea
                  className="qr-sheet__message"
                  value={addQrForm.content}
                  onChange={(e) => setAddQrForm((p) => ({ ...p, content: e.target.value }))}
                  placeholder="متنی که با این میانبر داخل خانه‌ی پیام می‌نشیند"
                  rows={4}
                />
              </label>
              {addQrError ? (
                <p className="qr-sheet__error">{addQrError}</p>
              ) : (
                <p className="qr-sheet__hint">
                  در هر گفتگو با نوشتن <b>/{addQrForm.shortcut?.trim() || "میانبر"}</b> همین متن داخل خانه‌ی پیام می‌نشیند.
                </p>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
