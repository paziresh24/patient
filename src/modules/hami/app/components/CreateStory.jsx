/**
 * Create story – مدرن، آیکن‌محور، بوم استوری با چیدمان المان‌ها
 */

import Loading from "@/common/components/atom/loading";
import { useState, useRef, useCallback, useEffect } from "react";
import { createStory, fetchStoryPostCapability } from "../api/stories";
import { fetchAuthMe, getUserRemoteId } from "../api/authMe";
import { toast } from "../utils/notifications";
import classNames from "@/common/utils/classNames";
import Modal from "@/common/components/atom/modal";
import { SettingsActionRow, SettingsButton, SettingsInput, SettingsSection } from "@/common/components/settings/settingsList";
import { SettingsTextArea } from "@/modules/doctorHome/components/profileSettings/chatSettingsUi";
import { RefreshCw } from "lucide-react";
import { openConfirmModal, usePageBack } from "../utils/modals";
import StoryPhotoRulesModal from "./StoryPhotoRulesModal";
import {
  STORY_PHOTO_RULES,
  needsStoryPhotoRulesAck,
  markStoryPhotoRulesAcked,
} from "../utils/storyPhotoRules";
import { toUserMessage } from "../utils/userMessage";
import BackIcon from "@/common/components/icons/back";
import CloseIcon from "@/common/components/icons/close";
import TrashIcon from "@/common/components/icons/trash";
import CheckIcon from "@/common/components/icons/check";
import ImageIcon from "../icons/ImageIcon";
import SendIcon from "../icons/SendIcon";
import BlockIcon from "../icons/BlockIcon";
import TextIcon from "../icons/TextIcon";
import LinkIcon from "../icons/LinkIcon";
import BoldIcon from "../icons/BoldIcon";
import AlignCenterIcon from "../icons/AlignCenterIcon";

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
  back: <BackIcon className="h-6 w-6" aria-hidden />,
  text: <TextIcon className="h-[22px] w-[22px]" />,
  image: <ImageIcon className="h-[22px] w-[22px]" />,
  link: <LinkIcon className="h-[22px] w-[22px]" />,
  send: <SendIcon className="h-[22px] w-[22px]" />,
  close: <CloseIcon className="h-5 w-5" aria-hidden />,
  delete: <TrashIcon className="h-5 w-5" aria-hidden />,
  bold: <BoldIcon className="h-5 w-5" />,
  center: <AlignCenterIcon className="h-5 w-5" />,
  save: <CheckIcon className="h-5 w-5" aria-hidden />,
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
  "flex flex-col max-w-full min-h-0 overflow-x-hidden overflow-y-auto box-border text-[#e8e8e8] h-[var(--viewport-height,100dvh)] max-h-[var(--viewport-height,100dvh)] bg-slate-900";
const ROOT_LIGHT_CLS =
  "flex flex-col max-w-full min-h-0 overflow-x-hidden overflow-y-auto box-border text-slate-900 h-[var(--viewport-height,100dvh)] max-h-[var(--viewport-height,100dvh)] bg-slate-100";
const HEADER_CLS = "box-content flex items-center justify-between gap-1 pt-[env(safe-area-inset-top,0px)] ps-[calc(4px+env(safe-area-inset-left,0px))] pe-[calc(4px+env(safe-area-inset-right,0px))] shrink-0 min-w-0 h-14";
const HEADER_TITLE_CLS = "flex-1 min-w-0 text-center text-base font-medium truncate";
const ICON_BTN_CLS =
  "inline-flex items-center justify-center shrink-0 w-12 h-12 rounded-full border-0 bg-transparent cursor-pointer text-white active:bg-white/10 transition-colors";
const SEND_BTN_CLS =
  "inline-flex items-center justify-center shrink-0 rounded-full border-0 bg-primary text-white cursor-pointer active:opacity-90 transition-opacity duration-200 disabled:cursor-default";
const MODAL_ICON_BTN_CLS =
  "inline-flex items-center justify-center shrink-0 w-10 h-10 rounded-full border-0 cursor-pointer transition-colors";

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
  "flex flex-col items-center justify-center gap-2.5 p-7 border-2 border-dashed border-white/35 rounded-2xl bg-black/50 text-white text-[0.9rem] cursor-pointer transition-colors hover:border-white/55 hover:bg-black/65";
const PLACEHOLDER_SMALL_CLS =
  "!flex-row !px-4 !py-2.5 !gap-1.5 !text-[0.85rem] !bg-black/55 !border-solid !border-white/25 hover:!bg-black/70 hover:!border-white/40";

function StoryHeader({ title, onBack, children, light = false }) {
  return (
    <header className={classNames(HEADER_CLS, light && "bg-white text-slate-900")}>
      <button type="button" className={classNames(ICON_BTN_CLS, light && "!text-slate-900 active:!bg-black/[0.06]")} onClick={onBack} aria-label="بازگشت">
        {Icons.back}
      </button>
      <span className={HEADER_TITLE_CLS}>{title}</span>
      <div className="flex items-center shrink-0" aria-hidden={children ? undefined : true}>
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
      {submitting ? <Loading width={20} height={20} /> : Icons.send}
    </button>
  );
}

function CreateStoryBlockedView({ block, onBack }) {
  const duration = blockDurationLabel(block?.duration);
  return (
    <div className="flex flex-col items-center justify-center flex-1 gap-4 px-5 pt-7 pb-16 text-center">
      <div className="w-[min(100%,22rem)] px-5 py-[22px] rounded-2xl border border-slate-200 bg-white">
        <span
          className="inline-flex items-center justify-center w-[52px] h-[52px] mb-2.5 rounded-full text-red-600 bg-red-50"
          aria-hidden
        >
          <BlockIcon className="h-7 w-7" />
        </span>
        <p className="m-0 mb-2 text-xs font-medium text-red-600">محدودیت انتشار استوری</p>
        <h2 className="m-0 mb-3.5 text-base font-bold leading-[1.8] text-slate-900">امکان ساخت استوری برای شما غیرفعال است</h2>
        <div className="text-start px-3.5 py-3 rounded-xl bg-slate-50">
          <span className="block mb-1.5 text-xs font-medium text-slate-500">دلیل:</span>
          <p className="m-0 max-w-full text-sm leading-[1.9] text-slate-900 whitespace-pre-wrap">
            {block?.reason?.trim() || "مدیر انتشار استوری را برای شما محدود کرده است."}
          </p>
        </div>
        {duration && <p className="m-0 mt-3 text-[13px] text-slate-500">مدت محدودیت: {duration}</p>}
      </div>
      <button
        type="button"
        className="mt-1 h-12 px-6 border-0 rounded-xl bg-primary text-white font-medium font-[inherit] cursor-pointer active:opacity-90"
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
      <Loading />
      <p className="m-0 text-sm text-slate-500">در حال بررسی دسترسی…</p>
    </div>
  );
}

/** The check could not say yes: the server didn't answer, or this account may not post. */
function CreateStoryNotAllowedView({ onRetry }) {
  return (
    <div className="px-3 pt-3">
      <SettingsSection footer="اجازه‌ی ساخت استوری برای این حساب تأیید نشد. اگر اینترنت قطع بوده، دوباره تلاش کنید.">
        <SettingsActionRow icon={RefreshCw} title="تلاش دوباره" onClick={onRetry} />
      </SettingsSection>
    </div>
  );
}

export default function CreateStory() {
  const pageBack = usePageBack();
  const fileInputRef = useRef(null);

  const [accessAttempt, setAccessAttempt] = useState(0);
  const [access, setAccess] = useState({
    loading: true,
    canPost: false,
    canCreate: false,
    blocked: false,
    block: null,
  });

  useEffect(() => {
    let cancelled = false;
    setAccess((a) => (a.loading ? a : { ...a, loading: true }));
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
  }, [accessAttempt]);

  const isStoryCreationBlocked =
    !access.loading && access.canPost && (access.blocked || !access.canCreate);

  const [textBlocks, setTextBlocks] = useState([]);
  const [image, setImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [compressing, setCompressing] = useState(false);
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
    setCompressing(true);
    const showImage = (picked) => {
      setImage(picked);
      const reader = new FileReader();
      reader.onload = () => {
        setImagePreview(reader.result);
        setCompressing(false);
      };
      reader.onerror = () => setCompressing(false);
      reader.readAsDataURL(picked);
    };
    try {
      showImage(await compressImageFile(file));
    } catch {
      showImage(file);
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
      pageBack();
    } catch (err) {
      toast.error(toUserMessage(err?.message, "خطا در انتشار"));
    } finally {
      setSubmitting(false);
    }
  }, [buttonLabel, buttonUrl, textBlocks, image, backgroundIndex, pageBack, isStoryCreationBlocked]);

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
  const buttonNeedsUrl = !!buttonLabel.trim() && !buttonUrl.trim();
  const canPublish = hasContent && !buttonNeedsUrl && !compressing;
  const hasDraft = hasContent || !!buttonLabel.trim() || compressing;

  const leaveEditor = () => {
    if (!hasDraft) {
      pageBack();
      return;
    }
    openConfirmModal({
      title: "پیش‌نویس ذخیره نمی‌شود",
      children: "از این صفحه بیرون بروید؟ چیزی که برای استوری آماده کرده‌اید از بین می‌رود.",
      labels: { confirm: "خروج", cancel: "ادامه‌ی ساخت" },
      confirmProps: { color: "red" },
      leaving: true,
      onConfirm: pageBack,
    });
  };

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
      <div className={ROOT_LIGHT_CLS} dir="rtl">
        <StoryHeader light title="افزودن استوری" onBack={pageBack} />
        <CreateStoryAccessLoading />
      </div>
    );
  }

  if (isStoryCreationBlocked) {
    return (
      <div className={ROOT_LIGHT_CLS} dir="rtl">
        <StoryHeader light title="افزودن استوری" onBack={pageBack} />
        <CreateStoryBlockedView block={access.block} onBack={pageBack} />
      </div>
    );
  }

  if (!access.canPost) {
    return (
      <div className={ROOT_LIGHT_CLS} dir="rtl">
        <StoryHeader light title="افزودن استوری" onBack={pageBack} />
        <CreateStoryNotAllowedView onRetry={() => setAccessAttempt((n) => n + 1)} />
      </div>
    );
  }

  const hasButton = !!(buttonLabel.trim() || buttonUrl.trim());
  const isEditingExisting = editingTextIndex !== null && editingTextIndex < textBlocks.length;

  return (
    <div className={ROOT_CLS} dir="rtl">
      <StoryHeader title="استوری جدید" onBack={leaveEditor}>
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
                className="absolute top-3 start-3 z-10 flex items-center justify-center w-12 h-12 rounded-full border-0 bg-black/60 text-white cursor-pointer transition-colors active:bg-black/80"
                onClick={removeImage}
                aria-label="حذف عکس"
              >
                {Icons.close}
              </button>
            </>
          )}
          {compressing && (
            <div className="absolute inset-0 z-[3] flex flex-col items-center justify-center gap-2 bg-black/55 text-sm text-white" role="status">
              <Loading />
              <span>در حال آماده کردن عکس…</span>
            </div>
          )}
          <div className="relative z-[1] flex flex-col justify-center flex-1 gap-3 p-5">
            {textBlocks.map((block, i) => {
              const b = normalizeBlock(block);
              return (
                <div
                  key={i}
                  className={classNames(
                    "px-[18px] py-3.5 rounded-2xl bg-black/50 text-white leading-normal cursor-pointer transition-colors duration-150 hover:bg-black/65",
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

      {hasContent && buttonNeedsUrl && (
        <button type="button" className="shrink-0 min-h-10 px-4 text-[13px] text-amber-300" onClick={openButtonEditor}>
          برای انتشار، لینک دکمه را هم بنویسید
        </button>
      )}

      <footer className="flex flex-row items-center justify-center w-full gap-3 pt-2.5 pb-[calc(16px+env(safe-area-inset-bottom,0px))] md:pb-6 ps-[calc(16px+env(safe-area-inset-left,0px))] pe-[calc(16px+env(safe-area-inset-right,0px))] shrink-0 box-border">
        <div className="flex flex-col items-center" aria-label="انتخاب پس‌زمینه">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
              <button
                key={idx}
                type="button"
                className={classNames(
                  "relative w-8 h-8 p-0 rounded-full border-2 cursor-pointer transition-[transform,border-color,box-shadow] duration-150 before:absolute before:-inset-1 before:content-[''] hover:scale-110",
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
          <div className="rounded-[14px] bg-[#F2F2F2]">
            <SettingsTextArea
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
          </div>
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
              {Icons.save}
            </button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={buttonModalOpen} onClose={closeButtonModal} title="دکمه / لینک">
        <div className="flex flex-col gap-3 text-slate-900">
          <div className="overflow-hidden rounded-[14px] bg-[#F2F2F2]">
            <SettingsInput
              placeholder="متن دکمه (مثلاً: مشاهده بیشتر)"
              value={buttonLabel}
              onValueChange={setButtonLabel}
            />
            <SettingsInput
              placeholder="لینک (مثال: https://example.com)"
              value={buttonUrl}
              onValueChange={setButtonUrl}
              error={!!linkError}
            />
          </div>
          {buttonNeedsUrl ? (
            <p className="m-0 px-1 text-[13px] leading-5 text-red-500">برای انتشار، لینک دکمه را هم بنویسید یا متن دکمه را پاک کنید.</p>
          ) : (
            <SettingsButton onClick={saveButton}>تأیید</SettingsButton>
          )}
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
