/**
 * Create story – مدرن، آیکن‌محور، بوم استوری با چیدمان المان‌ها
 */

import { useState, useRef, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { createStory, fetchStoryPostCapability } from "../api/stories";
import { fetchAuthMe, getUserRemoteId } from "../api/authMe";
import { ActionIcon, TextInput, Textarea, Modal } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import StoryPhotoRulesModal from "./StoryPhotoRulesModal";
import {
  STORY_PHOTO_RULES,
  needsStoryPhotoRulesAck,
  markStoryPhotoRulesAcked,
} from "../utils/storyPhotoRules";
import "./CreateStory.css";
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

function CreateStoryBlockedView({ block, onBack }) {
  const duration = blockDurationLabel(block?.duration);
  return (
    <div className="create-story__blocked">
      <div className="create-story__blocked-card">
        <span className="create-story__blocked-icon" aria-hidden>
          <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <path d="m4.9 4.9 14.2 14.2" />
          </svg>
        </span>
        <p className="create-story__blocked-badge">محدودیت انتشار استوری</p>
        <h2 className="create-story__blocked-title">امکان ساخت استوری برای شما غیرفعال است</h2>
        <div className="create-story__blocked-reason-box">
          <span className="create-story__blocked-reason-label">دلیل:</span>
          <p className="create-story__blocked-reason">
            {block?.reason?.trim() || "مدیر انتشار استوری را برای شما محدود کرده است."}
          </p>
        </div>
        {duration && (
          <p className="create-story__blocked-meta">مدت محدودیت: {duration}</p>
        )}
      </div>
      <button type="button" className="create-story__blocked-back" onClick={onBack}>
        بازگشت
      </button>
    </div>
  );
}

function CreateStoryAccessLoading() {
  return (
    <div className="create-story__blocked create-story__blocked--loading">
      <div className="create-story__blocked-spinner" aria-hidden />
      <p className="create-story__blocked-loading-text">در حال بررسی دسترسی…</p>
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

  const [textModalOpen, { open: openTextModal, close: closeTextModal }] = useDisclosure(false);
  const [editingTextIndex, setEditingTextIndex] = useState(null);
  const [editingTextValue, setEditingTextValue] = useState("");
  const [editingTextFormat, setEditingTextFormat] = useState(() => ({ bold: false, align: false, size: "medium" }));

  const [buttonModalOpen, { open: openButtonModal, close: closeButtonModal }] = useDisclosure(false);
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
      notifications.show({ message: "برای دکمه حتماً لینک وارد کنید", color: "red" });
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
      notifications.show({ message: "استوری منتشر شد", color: "green" });
      navigate("/chats");
    } catch (err) {
      notifications.show({ message: toUserMessage(err?.message, "خطا در انتشار"), color: "red" });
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
      notifications.show({ message: "متن، عکس یا دکمه اضافه کنید", color: "orange" });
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
      <div className="create-story" dir="rtl">
        <header className="create-story__header">
          <ActionIcon variant="subtle" color="gray" size="lg" onClick={() => navigate(-1)} aria-label="بازگشت">
            {Icons.back}
          </ActionIcon>
          <span className="create-story__header-title">افزودن استوری</span>
          <div className="create-story__header-actions" aria-hidden />
        </header>
        <CreateStoryAccessLoading />
      </div>
    );
  }

  if (isStoryCreationBlocked) {
    return (
      <div className="create-story" dir="rtl">
        <header className="create-story__header">
          <ActionIcon variant="subtle" color="gray" size="lg" onClick={() => navigate(-1)} aria-label="بازگشت">
            {Icons.back}
          </ActionIcon>
          <span className="create-story__header-title">افزودن استوری</span>
          <div className="create-story__header-actions" aria-hidden />
        </header>
        <CreateStoryBlockedView block={access.block} onBack={() => navigate(-1)} />
      </div>
    );
  }

  if (!access.canPost) return null;

  return (
    <div className="create-story" dir="rtl">
      <header className="create-story__header">
        <ActionIcon variant="subtle" color="gray" size="lg" onClick={() => navigate(-1)} aria-label="بازگشت">
          {Icons.back}
        </ActionIcon>
        <span className="create-story__header-title">استوری جدید</span>
        <div className="create-story__header-actions">
          <ActionIcon variant="subtle" color="gray" size="lg" onClick={addTextBlock} aria-label="متن">
            {Icons.text}
          </ActionIcon>
          {!imagePreview && (
            <ActionIcon variant="subtle" color="gray" size="lg" onClick={() => fileInputRef.current?.click()} aria-label="عکس">
              {Icons.image}
            </ActionIcon>
          )}
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageChange} className="create-story__file-input" />
          {!(buttonLabel.trim() || buttonUrl.trim()) && (
            <ActionIcon variant="subtle" color="gray" size="lg" onClick={openButtonEditor} aria-label="دکمه / لینک">
              {Icons.link}
            </ActionIcon>
          )}
          {canPublish && (
            <ActionIcon
              size="lg"
              radius="xl"
              variant="filled"
              color="blue"
              loading={submitting}
              onClick={handlePublish}
              aria-label="انتشار"
              className="create-story__send-btn create-story__send-btn--header"
            >
              {Icons.send}
            </ActionIcon>
          )}
        </div>
      </header>

      <div className="create-story__canvas-wrap">
        <div className={`create-story__canvas create-story__canvas--bg-${backgroundIndex}`}>
          {imagePreview && (
            <>
              <div className="create-story__canvas-image">
                <div
                  className="create-story__canvas-image-bg"
                  style={{ backgroundImage: `url(${imagePreview})` }}
                  aria-hidden
                />
                <img src={imagePreview} alt="" />
              </div>
              <button type="button" className="create-story__canvas-image-remove" onClick={removeImage} aria-label="حذف عکس">
                {Icons.close}
              </button>
            </>
          )}
          <div className="create-story__canvas-texts">
            {textBlocks.map((block, i) => {
              const b = normalizeBlock(block);
              const cls = [
                "create-story__text-block",
                b.bold && "create-story__text-block--bold",
                b.align && "create-story__text-block--center",
                b.size && `create-story__text-block--${b.size}`,
              ].filter(Boolean).join(" ");
              return (
                <div key={i} className={cls} onClick={() => editTextBlock(i)}>
                  <span>{b.text || "متن"}</span>
                </div>
              );
            })}
            {textBlocks.length === 0 && !imagePreview && !(buttonLabel.trim() || buttonUrl.trim()) && (
              <div className="create-story__canvas-placeholders">
                <button type="button" className="create-story__canvas-placeholder" onClick={addTextBlock}>
                  <span>{Icons.text}</span>
                  <span>اضافه کردن متن</span>
                </button>
                <button type="button" className="create-story__canvas-placeholder" onClick={() => fileInputRef.current?.click()}>
                  <span>{Icons.image}</span>
                  <span>اضافه کردن عکس</span>
                </button>
                <button type="button" className="create-story__canvas-placeholder" onClick={openButtonEditor}>
                  <span>{Icons.link}</span>
                  <span>اضافه کردن دکمه</span>
                </button>
              </div>
            )}
            {(textBlocks.length > 0 || imagePreview || buttonLabel.trim() || buttonUrl.trim()) && (
              <div className="create-story__canvas-placeholders create-story__canvas-placeholders--inline">
                <button type="button" className="create-story__canvas-placeholder create-story__canvas-placeholder--small" onClick={addTextBlock}>
                  <span>{Icons.text}</span>
                  <span>متن</span>
                </button>
                {!imagePreview && (
                  <button type="button" className="create-story__canvas-placeholder create-story__canvas-placeholder--small" onClick={() => fileInputRef.current?.click()}>
                    <span>{Icons.image}</span>
                    <span>عکس</span>
                  </button>
                )}
                {!(buttonLabel.trim() || buttonUrl.trim()) && (
                  <button type="button" className="create-story__canvas-placeholder create-story__canvas-placeholder--small" onClick={openButtonEditor}>
                    <span>{Icons.link}</span>
                    <span>دکمه</span>
                  </button>
                )}
              </div>
            )}
          </div>
          {(buttonLabel.trim() || buttonUrl.trim()) && (
            <button type="button" className="create-story__canvas-button-pill" onClick={openButtonEditor}>
              {buttonLabel.trim() || getDomainFromUrl(buttonUrl)}
            </button>
          )}
        </div>
      </div>

      <footer className="create-story__footer">
        <div className="create-story__bg-picker" aria-label="انتخاب پس‌زمینه">
          <div className="create-story__bg-swatches">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
              <button
                key={idx}
                type="button"
                className={`create-story__bg-swatch create-story__bg-swatch--${idx} ${backgroundIndex === idx ? "create-story__bg-swatch--active" : ""}`}
                onClick={() => setBackgroundIndex(idx)}
                aria-label={`پس‌زمینه ${idx + 1}`}
                title={`پس‌زمینه ${idx + 1}`}
              />
            ))}
          </div>
        </div>
        {canPublish && (
          <ActionIcon
            size="xl"
            radius="xl"
            variant="filled"
            color="blue"
            loading={submitting}
            onClick={handlePublish}
            aria-label="انتشار"
            className="create-story__send-btn"
          >
            {Icons.send}
          </ActionIcon>
        )}
      </footer>

      <Modal
        opened={textModalOpen}
        onClose={() => { closeTextModal(); setEditingTextIndex(null); }}
        title={editingTextIndex !== null && editingTextIndex < textBlocks.length ? "ویرایش متن" : "متن جدید"}
        size="sm"
        classNames={{ header: "create-story-modal-header", content: "create-story-modal-content" }}
      >
        <div className="create-story-modal-body">
          <Textarea
            placeholder="متن را بنویسید... (حداکثر ۱۵۰ کاراکتر، Enter برای خط بعد)"
            value={editingTextValue}
            onChange={(e) => {
              const raw = e.target.value;
              if (raw.length > MAX_TEXT_BLOCK_LENGTH) {
                setEditingTextValue(raw.slice(0, MAX_TEXT_BLOCK_LENGTH));
                notifications.show({ message: TEXT_LIMIT_MESSAGE, color: "orange" });
              } else {
                setEditingTextValue(raw);
              }
            }}
            minRows={3}
            autosize
            autoFocus
            data-autofocus
          />
          <div className="create-story__text-char-count" aria-live="polite">
            {editingTextValue.length} / {MAX_TEXT_BLOCK_LENGTH}
          </div>
          <div className="create-story__format-bar">
            <ActionIcon
              variant={editingTextFormat.bold ? "filled" : "subtle"}
              color={editingTextFormat.bold ? "dark" : "gray"}
              size="md"
              onClick={() => setEditingTextFormat((f) => ({ ...f, bold: !f.bold }))}
              aria-label="بولد"
              title="بولد"
            >
              {Icons.bold}
            </ActionIcon>
            <ActionIcon
              variant={editingTextFormat.align ? "filled" : "subtle"}
              color={editingTextFormat.align ? "dark" : "gray"}
              size="md"
              onClick={() => setEditingTextFormat((f) => ({ ...f, align: !f.align }))}
              aria-label="وسط‌چین"
              title="وسط‌چین"
            >
              {Icons.center}
            </ActionIcon>
            <div className="create-story__size-btns">
              {(["small", "medium", "large"]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  className={`create-story__size-btn create-story__size-btn--${sz} ${editingTextFormat.size === sz ? "create-story__size-btn--active" : ""}`}
                  onClick={() => setEditingTextFormat((f) => ({ ...f, size: sz }))}
                  aria-label={sz === "small" ? "کوچک" : sz === "medium" ? "متوسط" : "بزرگ"}
                  title={sz === "small" ? "کوچک" : sz === "medium" ? "متوسط" : "بزرگ"}
                >
                  ا
                </button>
              ))}
            </div>
          </div>
          <div className="create-story-modal-actions">
            {editingTextIndex !== null && editingTextIndex < textBlocks.length && (
              <ActionIcon variant="subtle" color="red" onClick={() => removeTextBlock(editingTextIndex)} aria-label="حذف">
                {Icons.delete}
              </ActionIcon>
            )}
            <ActionIcon variant="filled" color="blue" onClick={saveTextBlock} aria-label="ذخیره">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                <polyline points="17 21 17 13 7 13 7 21" />
                <polyline points="7 3 7 8 15 8" />
              </svg>
            </ActionIcon>
          </div>
        </div>
      </Modal>

      <Modal
        opened={buttonModalOpen}
        onClose={closeButtonModal}
        title="دکمه / لینک"
        size="sm"
        classNames={{ header: "create-story-modal-header", content: "create-story-modal-content" }}
      >
        <div className="create-story-modal-body">
          <TextInput
            placeholder="متن دکمه (مثلاً: مشاهده بیشتر)"
            value={buttonLabel}
            onChange={(e) => setButtonLabel(e.target.value)}
            mb="sm"
          />
          <TextInput
            placeholder="لینک (مثال: https://example.com)"
            value={buttonUrl}
            onChange={(e) => setButtonUrl(e.target.value)}
            error={linkError}
          />
          <div className="create-story-modal-actions" style={{ marginTop: 16 }}>
            {(!buttonLabel.trim() || buttonUrl.trim()) && (
            <ActionIcon variant="filled" color="blue" onClick={saveButton} aria-label="تأیید">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </ActionIcon>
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
