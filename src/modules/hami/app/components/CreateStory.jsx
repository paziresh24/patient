/**
 * Create story – مدرن، آیکن‌محور، بوم استوری با چیدمان المان‌ها
 */

import { useState, useRef, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { createStory, fetchStoryPostCapability } from "../api/stories";
import { fetchAuthMe, getUserRemoteId } from "../api/authMe";
import toast from "react-hot-toast";
import classNames from "@/common/utils/classNames";
import Modal from "@/common/components/atom/modal";
import TextField from "@/common/components/atom/textField";
import StoryPhotoRulesModal from "./StoryPhotoRulesModal";
import {
  STORY_PHOTO_RULES,
  needsStoryPhotoRulesAck,
  markStoryPhotoRulesAcked,
} from "../utils/storyPhotoRules";
import { toUserMessage } from "../utils/userMessage";

/** استخراج دامنه از آدرس برای نمایش عنوان دکمه وقتی عنوان خالی است */
function getDomainFromUrl(u) {
  const s = (u || "").trim();
  if (!s) return "";
  const withProtocol = /^https?:\/\//i.test(s) ? s : "https://" + s;
  try {
    const url = new URL(withProtocol);
    return url.hostname || "";
  } catch {
    return s.replace(/^https?:\/\//i, "").split("/")[0] || s;
  }
}

const Icons = {
  back: (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 12H5M12 19l-7-7 7-7" />
    </svg>
  ),
  text: (
    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7V4h16v3M9 20h6M12 4v16" />
    </svg>
  ),
  image: (
    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="m21 15-5-5L5 21" />
    </svg>
  ),
  link: (
    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  ),
  send: (
    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m22 2-7 20-4-9-9-4Z" />
      <path d="M22 2 11 13" />
    </svg>
  ),
  close: (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  ),
  delete: (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </svg>
  ),
  bold: (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6zM6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
    </svg>
  ),
  center: (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="6" y1="12" x2="18" y2="12" />
      <line x1="4" y1="18" x2="20" y2="18" />
    </svg>
  ),
};

const MAX_TEXT_BLOCK_LENGTH = 150;
const TEXT_LIMIT_MESSAGE = "لطفا متن کوتاهتری بنویسید یا باکس دیگری اضافه کنید";

const defaultTextBlock = () => ({ text: "", bold: false, align: false, size: "medium" });
const normalizeBlock = (b) => (typeof b === "string" ? { text: b, bold: false, align: false, size: "medium" } : { ...defaultTextBlock(), ...b });

// فشرده‌سازی تصویر در مرورگر قبل از ارسال (کاهش ابعاد و کیفیت)
async function compressImageFile(file, maxWidth = 1080, maxHeight = 1920, quality = 0.75) {
  if (!(file instanceof File)) return file;
  if (!file.type.startsWith("image/")) return file;

  const imageDataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = imageDataUrl;
  });

  let { width, height } = img;
  if (!width || !height) return file;

  const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
  const targetWidth = Math.round(width * ratio);
  const targetHeight = Math.round(height * ratio);

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const blob = await new Promise((resolve) => {
    canvas.toBlob(
      (b) => resolve(b || file),
      "image/jpeg",
      quality
    );
  });

  if (!(blob instanceof Blob) || blob.size >= file.size) {
    return file;
  }

  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

function blockDurationLabel(duration) {
  const d = String(duration || "").toLowerCase();
  if (d === "week") return "یک هفته";
  if (d === "month") return "یک ماه";
  if (d === "year") return "یک سال";
  if (d === "permanent") return "دائم";
  return null;
}

const ROOT_CLS =
  "flex flex-col max-w-full min-h-0 overflow-x-hidden overflow-y-auto box-border text-[#e8e8e8] h-[var(--viewport-height,100dvh)] max-h-[var(--viewport-height,100dvh)] bg-[linear-gradient(165deg,#1a1b2e_0%,#16213e_40%,#0f3460_100%)]";
const HEADER_CLS = "flex items-center justify-between gap-3 pb-3 pt-[calc(12px+env(safe-area-inset-top,0px))] ps-[calc(16px+env(safe-area-inset-left,0px))] pe-[calc(16px+env(safe-area-inset-right,0px))] shrink-0 min-w-0";
const HEADER_TITLE_CLS = "flex-1 min-w-0 text-center text-base font-semibold tracking-[0.02em] opacity-95 truncate";
const ICON_BTN_CLS =
  "inline-flex items-center justify-center shrink-0 w-11 h-11 rounded-lg border-0 bg-transparent cursor-pointer text-white/85 hover:text-white hover:bg-white/10 transition-colors";
const SEND_BTN_CLS =
  "inline-flex items-center justify-center shrink-0 rounded-full border-0 bg-primary text-white cursor-pointer shadow-[0_6px_22px_rgba(59,130,246,0.45)] hover:scale-[1.06] hover:shadow-[0_8px_26px_rgba(59,130,246,0.55)] transition-[transform,box-shadow] duration-200 disabled:cursor-default";
const MODAL_ICON_BTN_CLS =
  "inline-flex items-center justify-center shrink-0 w-9 h-9 rounded-lg border-0 cursor-pointer transition-colors";
const SPINNER_CLS = "inline-block w-5 h-5 rounded-full border-2 border-white/30 border-t-white animate-spin";

const CANVAS_BG = [
  "bg-[rgba(20,25,45,0.9)]",
  "bg-[linear-gradient(160deg,#3d1526_0%,#2a0f1a_50%,#1c0a12_100%)]",
  "bg-[#0d0d0d] bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[length:20px_20px]",
  "bg-[linear-gradient(160deg,#2c1810_0%,#1f120c_50%,#181008_100%)]",
  "bg-[rgba(28,22,42,0.92)] bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[length:18px_18px]",
  "bg-[linear-gradient(160deg,#0f2e22_0%,#0d261c_50%,#0a1f16_100%)]",
  "bg-[#1a1a1a] bg-[repeating-linear-gradient(0deg,transparent,transparent_2px,rgba(255,255,255,0.03)_2px,rgba(255,255,255,0.03)_4px)]",
  "bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[length:16px_16px]",
];

const SWATCH_BG = [
  "bg-[rgba(20,25,45,0.95)]",
  "bg-[linear-gradient(160deg,#3d1526,#1c0a12)]",
  "bg-[#0d0d0d]",
  "bg-[linear-gradient(160deg,#2c1810,#181008)]",
  "bg-[rgba(28,22,42,0.95)] bg-[radial-gradient(circle,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[length:8px_8px]",
  "bg-[linear-gradient(160deg,#0f2e22,#0a1f16)]",
  "bg-[#1a1a1a] bg-[repeating-linear-gradient(0deg,transparent,transparent_1px,rgba(255,255,255,0.05)_1px,rgba(255,255,255,0.05)_2px)]",
  "bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[length:6px_6px]",
];

const TEXT_SIZE_CLS = { small: "text-[0.8rem]", medium: "text-[0.95rem]", large: "text-[1.25rem]" };
const SIZE_BTN_FONT = { small: "text-xs", medium: "text-[0.95rem]", large: "text-[1.2rem]" };

const PLACEHOLDER_CLS =
  "flex flex-col items-center justify-center gap-2.5 p-7 border-2 border-dashed border-white/35 rounded-2xl bg-black/50 backdrop-blur-[10px] text-white text-[0.9rem] cursor-pointer shadow-[0_2px_12px_rgba(0,0,0,0.25)] transition-colors hover:border-white/55 hover:bg-black/65";
const PLACEHOLDER_SMALL_CLS =
  "!flex-row !px-4 !py-2.5 !gap-1.5 !text-[0.85rem] !bg-black/55 !border-solid !border-white/25 hover:!bg-black/70 hover:!border-white/40";

function StoryHeader({ title, onBack, children }) {
  return (
    <header className={HEADER_CLS}>
      <button type="button" className={ICON_BTN_CLS} onClick={onBack} aria-label="بازگشت">
        {Icons.back}
      </button>
      <span className={HEADER_TITLE_CLS}>{title}</span>
      <div className="flex items-center gap-1.5 shrink-0" aria-hidden={children ? undefined : true}>
        {children}
      </div>
    </header>
  );
}

function SendButton({ submitting, onClick, className }) {
  return (
    <button
      type="button"
      disabled={submitting}
      onClick={onClick}
      aria-label="انتشار"
      aria-busy={submitting || undefined}
      className={classNames(SEND_BTN_CLS, className)}
    >
      {submitting ? <span className={SPINNER_CLS} aria-hidden /> : Icons.send}
    </button>
  );
}

function CreateStoryBlockedView({ block, onBack }) {
  const duration = blockDurationLabel(block?.duration);
  return (
    <div className="flex flex-col items-center justify-center flex-1 gap-4 px-5 pt-7 pb-16 text-center">
      <div className="w-[min(100%,22rem)] px-5 py-[22px] rounded-[18px] border border-[rgba(232,93,76,0.35)] shadow-[0_16px_40px_rgba(0,0,0,0.28)] bg-[radial-gradient(120%_80%_at_100%_0%,rgba(232,93,76,0.2),transparent_55%),rgba(0,0,0,0.32)]">
        <span
          className="inline-flex items-center justify-center w-[52px] h-[52px] mb-2.5 rounded-2xl text-[#ff9b8f] bg-[rgba(232,93,76,0.18)] border border-[rgba(232,93,76,0.32)]"
          aria-hidden
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <path d="m4.9 4.9 14.2 14.2" />
          </svg>
        </span>
        <p className="m-0 mb-2 text-[0.76rem] font-extrabold tracking-[0.02em] text-[#ff9b8f]">محدودیت انتشار استوری</p>
        <h2 className="m-0 mb-3.5 text-[1.12rem] font-extrabold leading-[1.55] text-[#ffe8e5]">امکان ساخت استوری برای شما غیرفعال است</h2>
        <div className="text-start px-3.5 py-3 rounded-xl bg-white/[0.06] border border-white/[0.08]">
          <span className="block mb-1.5 text-[0.78rem] font-bold text-white/55">دلیل:</span>
          <p className="m-0 max-w-full text-[0.95rem] leading-[1.75] text-white/90 whitespace-pre-wrap">
            {block?.reason?.trim() || "مدیر انتشار استوری را برای شما محدود کرده است."}
          </p>
        </div>
        {duration && <p className="m-0 mt-3 text-[0.86rem] text-white/55">مدت محدودیت: {duration}</p>}
      </div>
      <button
        type="button"
        className="mt-1 px-[22px] py-2.5 border-0 rounded-xl bg-white/[0.12] text-white font-[inherit] cursor-pointer hover:bg-white/20"
        onClick={onBack}
      >
        بازگشت
      </button>
    </div>
  );
}

function CreateStoryAccessLoading() {
  return (
    <div className="flex flex-col items-center justify-center flex-1 gap-3.5 px-5 pt-7 pb-16 text-center">
      <div className="w-9 h-9 rounded-full border-[3px] border-white/15 border-t-white/85 animate-spin" aria-hidden />
      <p className="m-0 text-[0.92rem] text-white/65">در حال بررسی دسترسی…</p>
    </div>
  );
}

export default function CreateStory() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [access, setAccess] = useState({
    loading: true,
    canPost: false,
    canCreate: false,
    blocked: false,
    block: null,
  });

  useEffect(() => {
    let cancelled = false;
    fetchStoryPostCapability()
      .then((cap) => {
        if (!cancelled) {
          setAccess({
            loading: false,
            canPost: cap.canPost === true,
            canCreate: cap.canCreate === true,
            blocked: cap.blocked === true,
            block: cap.block || null,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAccess({
            loading: false,
            canPost: false,
            canCreate: false,
            blocked: false,
            block: null,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (access.loading) return;
    if (!access.canPost) navigate("/chats", { replace: true });
  }, [access.loading, access.canPost, navigate]);

  const isStoryCreationBlocked =
    !access.loading && access.canPost && (access.blocked || !access.canCreate);

  const [textBlocks, setTextBlocks] = useState([]);
  const [image, setImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [buttonLabel, setButtonLabel] = useState("");
  const [buttonUrl, setButtonUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [textModalOpen, setTextModalOpen] = useState(false);
  const openTextModal = useCallback(() => setTextModalOpen(true), []);
  const closeTextModal = useCallback(() => setTextModalOpen(false), []);
  const [editingTextIndex, setEditingTextIndex] = useState(null);
  const [editingTextValue, setEditingTextValue] = useState("");
  const [editingTextFormat, setEditingTextFormat] = useState(() => ({ bold: false, align: false, size: "medium" }));

  const [buttonModalOpen, setButtonModalOpen] = useState(false);
  const openButtonModal = useCallback(() => setButtonModalOpen(true), []);
  const closeButtonModal = useCallback(() => setButtonModalOpen(false), []);
  const [backgroundIndex, setBackgroundIndex] = useState(0);

  const [userRemoteId, setUserRemoteId] = useState(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesStep, setRulesStep] = useState(0);
  const pendingImageRef = useRef(null);
  const resumePublishAfterRulesRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetchAuthMe()
      .then((user) => {
        if (!cancelled) setUserRemoteId(getUserRemoteId(user));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const applyImageFile = useCallback(async (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    try {
      const compressed = await compressImageFile(file);
      setImage(compressed);
      const reader = new FileReader();
      reader.onload = () => setImagePreview(reader.result);
      reader.readAsDataURL(compressed);
    } catch {
      setImage(file);
      const reader = new FileReader();
      reader.onload = () => setImagePreview(reader.result);
      reader.readAsDataURL(file);
    }
  }, []);

  const declinePhotoRules = useCallback(() => {
    pendingImageRef.current = null;
    resumePublishAfterRulesRef.current = false;
    setRulesOpen(false);
    setRulesStep(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const publishStory = useCallback(async () => {
    if (isStoryCreationBlocked) return;
    const labelTrimmed = buttonLabel.trim();
    let url = buttonUrl.trim();
    if (labelTrimmed && !url) {
      toast.error("برای دکمه حتماً لینک وارد کنید");
      return;
    }
    if (url && !/^https?:\/\//i.test(url)) url = "https://" + url;
    setSubmitting(true);
    try {
      const payload = textBlocks.map(normalizeBlock).filter((b) => (b.text || "").trim());
      await createStory({
        text_blocks: payload.length > 0 ? payload : [""],
        button_label: labelTrimmed || undefined,
        button_url: url || undefined,
        image: image || undefined,
        background: backgroundIndex,
      });
      toast.success("استوری منتشر شد");
      navigate("/chats");
    } catch (err) {
      toast.error(toUserMessage(err?.message, "خطا در انتشار"));
    } finally {
      setSubmitting(false);
    }
  }, [buttonLabel, buttonUrl, textBlocks, image, backgroundIndex, navigate, isStoryCreationBlocked]);

  const acceptPhotoRuleStep = useCallback(() => {
    const next = rulesStep + 1;
    if (next >= STORY_PHOTO_RULES.length) {
      markStoryPhotoRulesAcked(userRemoteId);
      const pending = pendingImageRef.current;
      const shouldPublish = resumePublishAfterRulesRef.current;
      pendingImageRef.current = null;
      resumePublishAfterRulesRef.current = false;
      setRulesOpen(false);
      setRulesStep(0);
      if (pending && !shouldPublish) {
        void applyImageFile(pending);
      } else if (shouldPublish) {
        void publishStory();
      }
      return;
    }
    setRulesStep(next);
  }, [rulesStep, userRemoteId, applyImageFile, publishStory]);

  const requestImageWithRules = useCallback(
    (file) => {
      if (!file || !file.type.startsWith("image/")) return;
      if (needsStoryPhotoRulesAck(userRemoteId)) {
        pendingImageRef.current = file;
        resumePublishAfterRulesRef.current = false;
        setRulesStep(0);
        setRulesOpen(true);
        return;
      }
      void applyImageFile(file);
    },
    [userRemoteId, applyImageFile]
  );

  const hasContent = textBlocks.some((b) => (normalizeBlock(b).text || "").trim()) || imagePreview || !!buttonUrl.trim();

  const buttonUrlTrimmed = buttonUrl.trim();
  const linkError = null;
  /** دکمه انتشار فقط وقتی نمایش داده شود که یا دکمه‌ای نباشد، یا دکمه آدرس داشته باشد */
  const canPublish = hasContent && !(buttonLabel.trim() && !buttonUrl.trim());

  const addTextBlock = useCallback(() => {
    setEditingTextIndex(textBlocks.length);
    setEditingTextValue("");
    setEditingTextFormat({ bold: false, align: false, size: "medium" });
    openTextModal();
  }, [textBlocks.length, openTextModal]);

  const editTextBlock = useCallback((index) => {
    const block = normalizeBlock(textBlocks[index]);
    setEditingTextIndex(index);
    setEditingTextValue(block.text || "");
    setEditingTextFormat({ bold: !!block.bold, align: !!block.align, size: block.size || "medium" });
    openTextModal();
  }, [textBlocks, openTextModal]);

  const saveTextBlock = useCallback(() => {
    const val = editingTextValue.trim();
    if (editingTextIndex === null) return;
    const block = { text: val, bold: editingTextFormat.bold, align: editingTextFormat.align, size: editingTextFormat.size };
    setTextBlocks((prev) => {
      const next = [...prev];
      const normalized = next.map(normalizeBlock);
      if (editingTextIndex >= normalized.length) next.push(block);
      else next[editingTextIndex] = block;
      return next.filter((b) => (normalizeBlock(b).text || "").trim()).length ? next : (val ? [block] : []);
    });
    closeTextModal();
    setEditingTextIndex(null);
    setEditingTextValue("");
    setEditingTextFormat({ bold: false, align: false, size: "medium" });
  }, [editingTextIndex, editingTextValue, editingTextFormat, closeTextModal]);

  const removeTextBlock = useCallback((index) => {
    setTextBlocks((prev) => prev.filter((_, i) => i !== index));
    closeTextModal();
    setEditingTextIndex(null);
  }, [closeTextModal]);

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    requestImageWithRules(file);
  };

  const removeImage = useCallback(() => {
    setImage(null);
    setImagePreview(null);
  }, []);

  const openButtonEditor = useCallback(() => {
    openButtonModal();
  }, [openButtonModal]);

  const saveButton = useCallback(() => {
    closeButtonModal();
  }, [closeButtonModal]);

  const handlePublish = async () => {
    if (isStoryCreationBlocked) return;
    if (!hasContent) {
      toast("متن، عکس یا دکمه اضافه کنید");
      return;
    }
    if (image && needsStoryPhotoRulesAck(userRemoteId)) {
      pendingImageRef.current = image;
      resumePublishAfterRulesRef.current = true;
      setRulesStep(0);
      setRulesOpen(true);
      return;
    }
    await publishStory();
  };

  if (access.loading) {
    return (
      <div className={ROOT_CLS} dir="rtl">
        <StoryHeader title="افزودن استوری" onBack={() => navigate(-1)} />
        <CreateStoryAccessLoading />
      </div>
    );
  }

  if (isStoryCreationBlocked) {
    return (
      <div className={ROOT_CLS} dir="rtl">
        <StoryHeader title="افزودن استوری" onBack={() => navigate(-1)} />
        <CreateStoryBlockedView block={access.block} onBack={() => navigate(-1)} />
      </div>
    );
  }

  if (!access.canPost) return null;

  const hasButton = !!(buttonLabel.trim() || buttonUrl.trim());
  const isEditingExisting = editingTextIndex !== null && editingTextIndex < textBlocks.length;

  return (
    <div className={ROOT_CLS} dir="rtl">
      <StoryHeader title="استوری جدید" onBack={() => navigate(-1)}>
        <button type="button" className={ICON_BTN_CLS} onClick={addTextBlock} aria-label="متن">
          {Icons.text}
        </button>
        {!imagePreview && (
          <button type="button" className={ICON_BTN_CLS} onClick={() => fileInputRef.current?.click()} aria-label="عکس">
            {Icons.image}
          </button>
        )}
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageChange} className="absolute w-0 h-0 opacity-0 pointer-events-none" />
        {!hasButton && (
          <button type="button" className={ICON_BTN_CLS} onClick={openButtonEditor} aria-label="دکمه / لینک">
            {Icons.link}
          </button>
        )}
        {canPublish && <SendButton submitting={submitting} onClick={handlePublish} className="w-10 h-10" />}
      </StoryHeader>

      <div className="flex items-center justify-center flex-[1_1_0] w-full min-h-0 px-4 pt-3 pb-2 box-border">
        <div
          className={classNames(
            "relative flex flex-col w-[min(320px,100%)] max-w-full max-h-full min-h-0 h-auto aspect-[9/16] overflow-hidden rounded-[20px] border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.35)]",
            CANVAS_BG[backgroundIndex],
          )}
        >
          {imagePreview && (
            <>
              <div className="absolute inset-0">
                <div
                  className="absolute inset-[-20%] bg-cover bg-center blur-[24px] scale-110"
                  style={{ backgroundImage: `url(${imagePreview})` }}
                  aria-hidden
                />
                <img src={imagePreview} alt="" className="relative z-[1] block w-full h-full object-contain" />
              </div>
              <button
                type="button"
                className="absolute top-3 start-3 z-10 flex items-center justify-center w-9 h-9 rounded-full border-2 border-white/50 bg-black/60 backdrop-blur-[8px] text-white cursor-pointer shadow-[0_2px_12px_rgba(0,0,0,0.35)] transition-colors hover:bg-black/80 hover:border-white/80"
                onClick={removeImage}
                aria-label="حذف عکس"
              >
                {Icons.close}
              </button>
            </>
          )}
          <div className="relative z-[1] flex flex-col justify-center flex-1 gap-3 p-5">
            {textBlocks.map((block, i) => {
              const b = normalizeBlock(block);
              return (
                <div
                  key={i}
                  className={classNames(
                    "px-[18px] py-3.5 rounded-[14px] bg-black/50 backdrop-blur-[10px] text-white leading-normal cursor-pointer border border-white/15 shadow-[0_2px_12px_rgba(0,0,0,0.2)] transition-[background-color,transform] duration-150 hover:bg-black/65 hover:scale-[1.01]",
                    b.size && TEXT_SIZE_CLS[b.size],
                    b.align && "text-center",
                  )}
                  onClick={() => editTextBlock(i)}
                >
                  <span className={classNames("whitespace-pre-wrap break-words", b.bold && "font-bold", b.align && "block")}>{b.text || "متن"}</span>
                </div>
              );
            })}
            {textBlocks.length === 0 && !imagePreview && !hasButton && (
              <div className="flex flex-col w-full gap-3">
                <button type="button" className={PLACEHOLDER_CLS} onClick={addTextBlock}>
                  <span className="opacity-80">{Icons.text}</span>
                  <span>اضافه کردن متن</span>
                </button>
                <button type="button" className={PLACEHOLDER_CLS} onClick={() => fileInputRef.current?.click()}>
                  <span className="opacity-80">{Icons.image}</span>
                  <span>اضافه کردن عکس</span>
                </button>
                <button type="button" className={PLACEHOLDER_CLS} onClick={openButtonEditor}>
                  <span className="opacity-80">{Icons.link}</span>
                  <span>اضافه کردن دکمه</span>
                </button>
              </div>
            )}
            {(textBlocks.length > 0 || imagePreview || hasButton) && (
              <div className="flex flex-row flex-wrap justify-center w-full gap-2 mt-2">
                <button type="button" className={classNames(PLACEHOLDER_CLS, PLACEHOLDER_SMALL_CLS)} onClick={addTextBlock}>
                  <span className="opacity-80 w-5 h-5 [&_svg]:w-[18px] [&_svg]:h-[18px]">{Icons.text}</span>
                  <span>متن</span>
                </button>
                {!imagePreview && (
                  <button type="button" className={classNames(PLACEHOLDER_CLS, PLACEHOLDER_SMALL_CLS)} onClick={() => fileInputRef.current?.click()}>
                    <span className="opacity-80 w-5 h-5 [&_svg]:w-[18px] [&_svg]:h-[18px]">{Icons.image}</span>
                    <span>عکس</span>
                  </button>
                )}
                {!hasButton && (
                  <button type="button" className={classNames(PLACEHOLDER_CLS, PLACEHOLDER_SMALL_CLS)} onClick={openButtonEditor}>
                    <span className="opacity-80 w-5 h-5 [&_svg]:w-[18px] [&_svg]:h-[18px]">{Icons.link}</span>
                    <span>دکمه</span>
                  </button>
                )}
              </div>
            )}
          </div>
          {hasButton && (
            <button
              type="button"
              className="absolute bottom-5 left-1/2 -translate-x-1/2 z-[2] px-6 py-3 rounded-full bg-primary text-white text-[0.9rem] font-semibold border border-white/20 shadow-[0_4px_14px_rgba(59,130,246,0.5),0_2px_8px_rgba(0,0,0,0.25)]"
              onClick={openButtonEditor}
            >
              {buttonLabel.trim() || getDomainFromUrl(buttonUrl)}
            </button>
          )}
        </div>
      </div>

      <footer className="flex flex-row items-center justify-center w-full gap-3 pt-2.5 pb-[calc(16px+env(safe-area-inset-bottom,0px))] md:pb-6 ps-[calc(16px+env(safe-area-inset-left,0px))] pe-[calc(16px+env(safe-area-inset-right,0px))] shrink-0 box-border">
        <div className="flex flex-col items-center" aria-label="انتخاب پس‌زمینه">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
              <button
                key={idx}
                type="button"
                className={classNames(
                  "w-8 h-8 p-0 rounded-full border-2 cursor-pointer transition-[transform,border-color,box-shadow] duration-150 hover:scale-110",
                  SWATCH_BG[idx],
                  backgroundIndex === idx
                    ? "border-[rgba(59,130,246,0.9)] shadow-[0_0_0_2px_rgba(59,130,246,0.4)]"
                    : "border-white/30 hover:border-white/50",
                )}
                onClick={() => setBackgroundIndex(idx)}
                aria-label={`پس‌زمینه ${idx + 1}`}
                title={`پس‌زمینه ${idx + 1}`}
              />
            ))}
          </div>
        </div>
        {canPublish && <SendButton submitting={submitting} onClick={handlePublish} className="w-12 h-12" />}
      </footer>

      <Modal
        isOpen={textModalOpen}
        onClose={() => { closeTextModal(); setEditingTextIndex(null); }}
        title={isEditingExisting ? "ویرایش متن" : "متن جدید"}
      >
        <div className="flex flex-col gap-3 text-slate-900">
          <TextField
            multiLine
            rows={4}
            className="resize-none"
            placeholder="متن را بنویسید... (حداکثر ۱۵۰ کاراکتر، Enter برای خط بعد)"
            value={editingTextValue}
            onChange={(e) => {
              const raw = e.target.value;
              if (raw.length > MAX_TEXT_BLOCK_LENGTH) {
                setEditingTextValue(raw.slice(0, MAX_TEXT_BLOCK_LENGTH));
                toast(TEXT_LIMIT_MESSAGE);
              } else {
                setEditingTextValue(raw);
              }
            }}
            autoFocus
            data-autofocus
          />
          <div className="text-xs text-slate-500 text-end" aria-live="polite">
            {editingTextValue.length} / {MAX_TEXT_BLOCK_LENGTH}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={classNames(MODAL_ICON_BTN_CLS, editingTextFormat.bold ? "bg-slate-900 text-white" : "bg-transparent text-slate-600 hover:bg-slate-100")}
              onClick={() => setEditingTextFormat((f) => ({ ...f, bold: !f.bold }))}
              aria-label="بولد"
              title="بولد"
            >
              {Icons.bold}
            </button>
            <button
              type="button"
              className={classNames(MODAL_ICON_BTN_CLS, editingTextFormat.align ? "bg-slate-900 text-white" : "bg-transparent text-slate-600 hover:bg-slate-100")}
              onClick={() => setEditingTextFormat((f) => ({ ...f, align: !f.align }))}
              aria-label="وسط‌چین"
              title="وسط‌چین"
            >
              {Icons.center}
            </button>
            <div className="flex items-center gap-1.5 ms-auto">
              {["small", "medium", "large"].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  className={classNames(
                    "flex items-center justify-center w-9 h-9 rounded-[10px] border font-[inherit] cursor-pointer transition-colors",
                    SIZE_BTN_FONT[sz],
                    editingTextFormat.size === sz
                      ? "bg-primary border-primary text-white"
                      : "bg-white border-slate-300 text-slate-900 hover:bg-slate-100",
                  )}
                  onClick={() => setEditingTextFormat((f) => ({ ...f, size: sz }))}
                  aria-label={sz === "small" ? "کوچک" : sz === "medium" ? "متوسط" : "بزرگ"}
                  title={sz === "small" ? "کوچک" : sz === "medium" ? "متوسط" : "بزرگ"}
                >
                  ا
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-end gap-2.5">
            {isEditingExisting && (
              <button
                type="button"
                className={classNames(MODAL_ICON_BTN_CLS, "bg-transparent text-red-600 hover:bg-red-50")}
                onClick={() => removeTextBlock(editingTextIndex)}
                aria-label="حذف"
              >
                {Icons.delete}
              </button>
            )}
            <button type="button" className={classNames(MODAL_ICON_BTN_CLS, "bg-primary text-white")} onClick={saveTextBlock} aria-label="ذخیره">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                <polyline points="17 21 17 13 7 13 7 21" />
                <polyline points="7 3 7 8 15 8" />
              </svg>
            </button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={buttonModalOpen} onClose={closeButtonModal} title="دکمه / لینک">
        <div className="flex flex-col gap-3 text-slate-900">
          <TextField
            placeholder="متن دکمه (مثلاً: مشاهده بیشتر)"
            value={buttonLabel}
            onChange={(e) => setButtonLabel(e.target.value)}
          />
          <TextField
            placeholder="لینک (مثال: https://example.com)"
            value={buttonUrl}
            onChange={(e) => setButtonUrl(e.target.value)}
            error={!!linkError}
          />
          <div className="flex items-center justify-end gap-2.5 mt-1">
            {(!buttonLabel.trim() || buttonUrl.trim()) && (
              <button type="button" className={classNames(MODAL_ICON_BTN_CLS, "bg-primary text-white")} onClick={saveButton} aria-label="تأیید">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </Modal>

      <StoryPhotoRulesModal
        opened={rulesOpen}
        stepIndex={rulesStep}
        onAcceptStep={acceptPhotoRuleStep}
        onDecline={declinePhotoRules}
      />
    </div>
  );
}
