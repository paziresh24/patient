/**
 * Full-screen story viewer. 20s per story, progress bar on top, then next story or back to chat list.
 */

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useParams, useNavigate, useSearchParams, useLocation } from "react-router-dom";
import { fetchStory, fetchStories, recordStoryView, setStoryVisibility, setStoryPublic, deleteStory, toggleStoryLike, fetchStoryLikers, loadStoryAvatarStates, parseStoryResponse, createStoryPostBlock, fetchStoryPostBlock, removeStoryPostBlock, invalidateStoriesListCache, dispatchStoryListRefresh } from "../api/stories";
import { useUserProfileModal } from "../context/UserProfileModalContext";
import { usePresence } from "../context/PresenceContext";
import { useCurrentUser } from "../context/CurrentUserContext";
import { resolveStoryPlaylist, buildStoryViewerNavQuery } from "../utils/storyPlaylist";
import toast from "react-hot-toast";
import classNames from "@/common/utils/classNames";
import UserAvatar from "./UserAvatar";
import { storyRingWrapClass } from "../utils/storyRingClass";
import { toUserMessage } from "../utils/userMessage";

const STORY_POST_BLOCK_DURATION_OPTIONS = [
  { value: "week", label: "یک هفته", hint: "۷ روز" },
  { value: "month", label: "یک ماه", hint: "۳۰ روز" },
  { value: "year", label: "یک سال", hint: "۳۶۵ روز" },
  { value: "permanent", label: "دائم", hint: "بدون پایان" },
];

const IconBlockBan = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="12" r="10" />
    <path d="m4.9 4.9 14.2 14.2" />
  </svg>
);

const IconDotsVertical = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="6" r="1.5" />
    <circle cx="12" cy="12" r="1.5" />
    <circle cx="12" cy="18" r="1.5" />
  </svg>
);

const IconPause = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <rect x="6" y="4" width="4" height="16" rx="1" />
    <rect x="14" y="4" width="4" height="16" rx="1" />
  </svg>
);

const IconEye = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const IconGlobe = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="12" r="10" />
    <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </svg>
);

const IconUsers = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const IconHeart = ({ filled = false }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
  </svg>
);

const IconCheck = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const VIEWER_BASE =
  "fixed inset-0 z-[1000] flex flex-col min-h-[100dvh] overflow-hidden box-border text-[#e8e8e8]";
const VIEWER_BG = "bg-[linear-gradient(165deg,#1a1b2e_0%,#16213e_40%,#0f3460_100%)]";
// کلاس story-viewer-close / story-viewer__author / story-viewer__canvas-button-pill / story-viewer__nav
// توسط isStoryInteractiveTarget (closest) خوانده می‌شوند و نباید حذف شوند.
const CLOSE_BTN_CLS =
  "story-viewer-close absolute z-[12] flex items-center justify-center w-10 h-10 rounded-full border-0 bg-black/45 text-white text-[22px] leading-none cursor-pointer shadow-[0_4px_12px_rgba(0,0,0,0.35)] hover:bg-black/60 top-[calc(12px+env(safe-area-inset-top,0px))] left-[calc(12px+env(safe-area-inset-left,0px))] [html.app-native-shell_&]:top-[calc(18px+env(safe-area-inset-top,0px)+36px)]";

const FILL_BASE = "h-full w-full rounded-sm bg-white/95 origin-right scale-x-0";
const FILL_ACTIVE = "animate-[story-viewer-segment-progress_linear_forwards]";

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

const TEXT_SIZE_CLS = { small: "text-[0.8rem]", medium: "text-[0.95rem]", large: "text-[1.25rem]" };

const SLIDE_LAYER_CLS = {
  "out-next": "z-[1] animate-[story-slide-out-next-rtl_var(--story-slide-duration,400ms)_cubic-bezier(0.32,0.72,0,1)_both] motion-reduce:animate-[story-slide-crossfade_var(--story-slide-duration,200ms)_ease-out_both]",
  "in-next": "z-[2] animate-[story-slide-in-next-rtl_var(--story-slide-duration,400ms)_cubic-bezier(0.32,0.72,0,1)_both] motion-reduce:animate-[story-slide-crossfade_var(--story-slide-duration,200ms)_ease-out_both]",
  "out-prev": "z-[1] animate-[story-slide-out-prev-rtl_var(--story-slide-duration,400ms)_cubic-bezier(0.32,0.72,0,1)_both] motion-reduce:animate-[story-slide-crossfade_var(--story-slide-duration,200ms)_ease-out_both]",
  "in-prev": "z-[2] animate-[story-slide-in-prev-rtl_var(--story-slide-duration,400ms)_cubic-bezier(0.32,0.72,0,1)_both] motion-reduce:animate-[story-slide-crossfade_var(--story-slide-duration,200ms)_ease-out_both]",
};

const VISIBILITY_BADGE_CLS = {
  public:
    "text-[#bbf7d0] border-[rgba(21,128,61,0.9)] bg-[radial-gradient(circle_at_30%_0%,rgba(34,197,94,0.85),rgba(6,95,70,0.9))] shadow-[0_0_0_1px_rgba(34,197,94,0.6),0_0_10px_rgba(34,197,94,0.35)]",
  contacts:
    "text-[#e5e5e5] border-[rgba(55,65,81,0.95)] bg-[radial-gradient(circle_at_30%_0%,rgba(75,85,99,0.95),rgba(31,41,55,0.98))] shadow-[0_0_0_1px_rgba(75,85,99,0.9),0_0_10px_rgba(75,85,99,0.5)]",
  doctors:
    "text-[#dbeafe] border-[rgba(37,99,235,0.95)] bg-[radial-gradient(circle_at_30%_0%,rgba(59,130,246,0.95),rgba(30,64,175,0.98))] shadow-[0_0_0_1px_rgba(59,130,246,0.9),0_0_10px_rgba(59,130,246,0.5)]",
};

const VISIBILITY_MENU_BTN_CLS = {
  public: "bg-[linear-gradient(135deg,#22c55e,#16a34a)] border-[rgba(21,128,61,0.9)] text-[#ecfdf5]",
  contacts: "bg-[linear-gradient(135deg,#737373,#525252)] border-[rgba(55,65,81,0.95)] text-[#fafafa]",
  doctors: "bg-[linear-gradient(135deg,#3b82f6,#1d4ed8)] border-[rgba(37,99,235,0.95)] text-[#eff6ff]",
};

const VISIBILITY_OPTION_CLS = {
  public: "text-[#22c55e]",
  contacts: "text-[#a3a3a3]",
  doctors: "text-[#3b82f6]",
};

/** مودال ساده داخل خود ویور (z-index ویور ۱۰۰۰ است؛ مودال‌های سایت زیر آن می‌مانند) */
function StoryDialog({ open, onClose, title, bare = false, className, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      className="absolute inset-0 z-[30] flex items-center justify-center p-4 bg-[rgba(8,10,18,0.72)] backdrop-blur-[10px]"
      role="presentation"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        dir="rtl"
        className={classNames(
          "w-full max-h-[90vh] overflow-y-auto",
          bare ? "max-w-[28rem]" : "max-w-[24rem] rounded-xl bg-white text-slate-900 shadow-card",
          className,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {!bare && (
          <div className="flex items-center justify-between gap-3 p-4 border-b border-slate-100">
            <span className="font-bold line-clamp-1">{title}</span>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="flex items-center justify-center w-8 h-8 text-xl leading-none border-0 rounded-full cursor-pointer bg-transparent text-slate-600 hover:bg-slate-100"
            >
              ×
            </button>
          </div>
        )}
        {bare ? children : <div className="p-4">{children}</div>}
      </div>
    </div>
  );
}

/** منوی بازشوی ساده (به‌جای Menu ماینتین)؛ پنل رو به بالا باز می‌شود چون نوار پایین صفحه است */
function PopMenu({ renderTrigger, width = 200, children }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={rootRef} className="relative">
      {renderTrigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div
          role="menu"
          style={{ width }}
          className="absolute end-0 bottom-full mb-2 z-20 py-1 rounded-xl bg-white text-slate-900 shadow-card"
          onClick={() => setOpen(false)}
        >
          {children}
        </div>
      )}
    </div>
  );
}

function PopMenuItem({ onClick, className, rightSection, children }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={classNames(
        "flex items-center justify-between gap-2 w-full px-3 py-2 text-sm text-start border-0 bg-transparent cursor-pointer hover:bg-slate-50",
        className,
      )}
    >
      <span>{children}</span>
      {rightSection}
    </button>
  );
}

const SLIDE_LAYER_BASE_CLS = "absolute inset-0 w-full h-full will-change-[transform,opacity]";
const NAV_BTN_CLS =
  "story-viewer__nav absolute top-0 bottom-0 z-[5] hidden min-[769px]:flex items-center justify-center w-20 p-0 border-0 bg-transparent text-white/70 cursor-pointer transition-colors enabled:hover:text-white enabled:hover:bg-black/15 disabled:cursor-default disabled:opacity-35";
const SBM_CLS =
  "text-[#f3f5f8] rounded-[22px] border border-white/[0.08] px-5 pt-5 pb-[18px] max-[420px]:px-3.5 max-[420px]:pt-4 max-[420px]:pb-3.5 max-[420px]:rounded-[18px] shadow-[0_24px_60px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)] bg-[radial-gradient(120%_80%_at_100%_0%,rgba(232,93,76,0.18),transparent_55%),radial-gradient(90%_70%_at_0%_100%,rgba(56,120,180,0.12),transparent_50%),linear-gradient(165deg,#1a2030_0%,#12161f_100%)]";
const SBM_BTN_CLS =
  "px-[18px] py-[11px] border-0 rounded-[13px] font-[inherit] font-bold cursor-pointer transition-[transform,opacity,background-color] duration-100 disabled:opacity-65 disabled:cursor-wait enabled:active:scale-[0.98]";
const SBM_BTN_GHOST_CLS =
  "bg-white/[0.06] text-[rgba(243,245,248,0.88)] !border !border-solid !border-white/[0.08] enabled:hover:bg-white/10";

const STORY_DURATION_MS = 15000;
const STORY_SLIDE_MS = 400;
const STORY_PROGRESS_COMPLETE_MS = 280;
const STORY_SWIPE_THRESHOLD_PX = 48;

function getSegmentFillProps({
  segmentKey,
  isPast,
  isCurrent,
  paused,
  durationMs,
  completingAnim,
}) {
  if (completingAnim?.key === segmentKey) {
    return {
      className: FILL_BASE,
      style: {
        transform: `scaleX(${completingAnim.toScale})`,
        transition: `transform ${STORY_PROGRESS_COMPLETE_MS}ms ease-out`,
        animation: "none",
      },
    };
  }
  if (isPast) {
    return {
      className: FILL_BASE,
      style: { transform: "scaleX(1)", animation: "none" },
    };
  }
  if (isCurrent) {
    return {
      className: classNames(FILL_BASE, !paused && FILL_ACTIVE),
      style: { animationDuration: `${durationMs / 1000}s` },
    };
  }
  return {
    className: FILL_BASE,
    style: { transform: "scaleX(0)", animation: "none" },
  };
}

const bgIndex = (n) => (Number(n) >= 0 && Number(n) <= 7 ? n : 0);

function prefersReducedStoryMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function renderStoryTextBlock(block, i) {
  const isObj = block && typeof block === "object" && "text" in block;
  const text = isObj ? (block.text || "") : String(block || "");
  if (!text.trim()) return null;
  const bold = isObj && block.bold;
  const center = isObj && block.align;
  const size = isObj && block.size ? block.size : "medium";
  return (
    <div
      key={i}
      className={classNames(
        "px-[18px] py-3.5 rounded-[14px] border border-white/[0.08] bg-black/35 backdrop-blur-[8px] leading-normal [@media(max-height:700px)]:px-3.5 [@media(max-height:700px)]:py-2.5",
        TEXT_SIZE_CLS[size] || TEXT_SIZE_CLS.medium,
        center && "text-center",
      )}
    >
      <span className={classNames("whitespace-pre-wrap break-words", bold && "font-bold", center && "block")}>{text}</span>
    </div>
  );
}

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

function isStoryInteractiveTarget(target) {
  if (!(target instanceof Element)) return false;
  return !!target.closest(
    "button, a, .story-viewer__author, .story-viewer__canvas-button-pill, .story-viewer-close, .story-viewer__nav"
  );
}

function StoryAuthorBar({ story, onAuthorClick }) {
  if (!story?.author_remote_id) return null;
  const handleAuthorClick = (e) => {
    e.stopPropagation();
    onAuthorClick(story);
  };
  const stopBubble = (e) => e.stopPropagation();
  return (
    <button
      type="button"
      className="story-viewer__author absolute z-20 pointer-events-auto inline-flex items-center gap-1.5 py-1 ps-2 pe-1 rounded-full border-0 bg-black/[0.28] backdrop-blur-[12px] text-white/95 cursor-pointer font-[inherit] shadow-[0_1px_3px_rgba(0,0,0,0.15)] transition-[background-color,transform,box-shadow] duration-200 hover:bg-black/[0.42] hover:scale-[1.03] hover:shadow-[0_2px_8px_rgba(0,0,0,0.2)] active:scale-[0.98] top-[calc(10px+env(safe-area-inset-top,0px))] start-[calc(10px+env(safe-area-inset-right,0px))] [html.app-native-shell_&]:top-[calc(16px+env(safe-area-inset-top,0px)+36px)]"
      onPointerDown={stopBubble}
      onPointerUp={stopBubble}
      onClick={handleAuthorClick}
      aria-label={`پروفایل ${story.author_full_name || "فرستنده"}`}
    >
      <UserAvatar
        className="w-8 h-8 rounded-full shrink-0 border-[1.5px] border-white/25 box-border bg-transparent"
        remoteId={story.author_remote_id}
        fullName={story.author_full_name || String(story.author_remote_id)}
        avatarUrl={`https://pic.paziresh24.com/api/image/${story.author_remote_id}`}
        style={{ width: 32, height: 32, fontSize: 12 }}
      />
      {story.author_full_name && (
        <span className="max-w-[100px] truncate text-[0.72rem] font-medium tracking-[0.02em] opacity-95">{story.author_full_name}</span>
      )}
    </button>
  );
}

function StoryCanvas({ story, loadedImageUrls, onImageLoad, onButtonClick }) {
  if (!story) return null;
  const textBlocks = Array.isArray(story.text_blocks) ? story.text_blocks : [];
  const hasButton = !!(story.button_url && (story.button_url || "").trim());
  const buttonDisplayLabel =
    (story.button_label && story.button_label.trim()) || getDomainFromUrl(story.button_url) || "";
  const background = bgIndex(story.background);
  const imageUrl = story.image_url || null;
  const imageReady = !!(imageUrl && loadedImageUrls[story.id] === imageUrl);

  return (
    <div
      className={classNames(
        "relative flex flex-col w-full h-full min-h-0 max-w-full max-h-full overflow-hidden",
        "min-[769px]:max-w-[400px] min-[769px]:h-auto min-[769px]:max-h-[min(88vh,720px)] min-[769px]:aspect-[9/16] min-[769px]:rounded-[20px] min-[769px]:border min-[769px]:border-white/10 min-[769px]:shadow-[0_20px_50px_rgba(0,0,0,0.35)]",
        CANVAS_BG[background],
      )}
    >
      {imageUrl && (
        <div className="absolute inset-0">
          <div
            className="absolute inset-[-20%] bg-cover bg-center blur-[24px] scale-110"
            style={{ backgroundImage: `url(${imageUrl})` }}
            aria-hidden
          />
          <img
            src={imageUrl}
            alt=""
            className={classNames(
              "relative z-[1] block w-full h-full object-contain transition-opacity duration-200 ease-out",
              imageReady ? "opacity-100" : "opacity-0",
            )}
            onLoad={() => onImageLoad(story.id, imageUrl)}
          />
        </div>
      )}
      <div className="relative z-[1] flex flex-col flex-1 items-center justify-center gap-3.5 px-4 py-3.5 [@media(max-height:700px)]:gap-2 [@media(max-height:700px)]:px-2.5 [@media(max-height:700px)]:py-2">
        <div className="flex flex-col w-full max-w-full gap-2">
          {textBlocks.map(renderStoryTextBlock)}
        </div>
        {hasButton && buttonDisplayLabel && (
          <button
            type="button"
            className="story-viewer__canvas-button-pill shrink-0 z-[2] px-5 py-2.5 rounded-full border-0 bg-primary text-white text-[0.9rem] font-semibold font-[inherit] cursor-pointer shadow-[0_4px_14px_rgba(59,130,246,0.4)] transition-[background-color,box-shadow,transform] duration-200 hover:scale-[1.02] hover:shadow-[0_6px_18px_rgba(59,130,246,0.5)] [@media(max-height:700px)]:px-[18px] [@media(max-height:700px)]:py-2 [@media(max-height:700px)]:text-[0.8rem]"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onButtonClick(story);
            }}
          >
            {buttonDisplayLabel}
          </button>
        )}
      </div>
    </div>
  );
}

/** کش پیش‌بارگذاری استوری‌های مجاور برای نمایش بدون تأخیر */
const prefetchedStoryCache = new Map();

function prefetchStoryById(
  targetId,
  { onlyThisAuthor = false, storyListFromStrip = null, authorRemoteId = null } = {}
) {
  if (!targetId) return;
  const key = String(targetId);
  if (prefetchedStoryCache.has(key)) return;
  const only = onlyThisAuthor && !storyListFromStrip;
  fetchStory(targetId)
    .then((storyRes) => {
      const storyData = parseStoryResponse(storyRes);
      if (!storyData) return null;
      const loadList = () => {
        if (only && (storyData?.author_remote_id != null || authorRemoteId != null)) {
          return fetchStories({
            author_remote_id: storyData.author_remote_id ?? authorRemoteId,
          });
        }
        return fetchStories();
      };
      return loadList().then((listRes) => ({ storyData, listRes }));
    })
    .then((payload) => {
      if (!payload) return;
      const list = Array.isArray(payload.listRes?.data)
        ? payload.listRes.data
        : Array.isArray(payload.listRes)
          ? payload.listRes
          : [];
      prefetchedStoryCache.set(key, { story: payload.storyData, list });
      if (payload.storyData?.image_url) {
        const img = new Image();
        img.src = payload.storyData.image_url;
      }
    })
    .catch(() => {});
}

export default function StoryViewer() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const onlyThisAuthor = searchParams.get("only") === "1";
  const storyPlaylist = useMemo(
    () => resolveStoryPlaylist(id, searchParams),
    [id, searchParams]
  );
  const currentPlaylistIndex =
    storyPlaylist != null
      ? storyPlaylist.findIndex((sid) => String(sid) === String(id))
      : -1;
  const playlistActive =
    storyPlaylist != null && storyPlaylist.length > 1 && currentPlaylistIndex >= 0;
  const navQuery = useMemo(
    () => buildStoryViewerNavQuery({ onlyThisAuthor, storyPlaylist: playlistActive ? storyPlaylist : null }),
    [onlyThisAuthor, storyPlaylist, playlistActive]
  );

  useEffect(() => {
    if (!id || !storyPlaylist || storyPlaylist.length <= 1) return;
    if (searchParams.get("queue")) return;
    const canonical = buildStoryViewerNavQuery({ onlyThisAuthor, storyPlaylist });
    if (!canonical) return;
    navigate(`/stories/${id}${canonical}`, {
      replace: true,
      state: location.state,
    });
  }, [id, storyPlaylist, searchParams, onlyThisAuthor, navigate, location.state]);
  const { openProfile, profileUserId } = useUserProfileModal();
  const presence = usePresence();
  const isOnline = presence?.isOnline ?? (() => false);
  const { remoteId: authRemoteId, isAdmin: authIsAdmin } = useCurrentUser();
  const [currentUserRemoteId, setCurrentUserRemoteId] = useState(authRemoteId);
  const [isAdmin, setIsAdmin] = useState(authIsAdmin);
  const storyListFromStrip = location.state?.storyListFromStrip;
  const [story, setStory] = useState(null);
  const [storyList, setStoryList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showSpinner, setShowSpinner] = useState(false);
  const [error, setError] = useState(null);
  const [paused, setPaused] = useState(false);
  const [loadedImageUrls, setLoadedImageUrls] = useState({});
  const [slideLayers, setSlideLayers] = useState(null);
  const [isVisibilityInfoOpen, setIsVisibilityInfoOpen] = useState(false);
  const [isLikersModalOpen, setIsLikersModalOpen] = useState(false);
  const [isStoryPostBlockModalOpen, setIsStoryPostBlockModalOpen] = useState(false);
  const [storyPostBlockLoading, setStoryPostBlockLoading] = useState(false);
  const [storyPostBlockSaving, setStoryPostBlockSaving] = useState(false);
  const [authorStoryPostBlocked, setAuthorStoryPostBlocked] = useState(false);
  const [authorStoryPostBlock, setAuthorStoryPostBlock] = useState(null);
  const [blockReasonDraft, setBlockReasonDraft] = useState("");
  const [blockDurationDraft, setBlockDurationDraft] = useState("week");
  const [blockDeleteStoriesDraft, setBlockDeleteStoriesDraft] = useState(false);
  const [likers, setLikers] = useState([]);
  const [likersLoading, setLikersLoading] = useState(false);
  const [likerStoryStates, setLikerStoryStates] = useState({});
  const [retryCount, setRetryCount] = useState(0);
  const intervalRef = useRef(null);
  const startTimeRef = useRef(0);
  const remainingMsRef = useRef(STORY_DURATION_MS);
  const initialLoadRef = useRef(true);
  const spinnerTimeoutRef = useRef(null);
  const nextStoryIdRef = useRef(null);
  const nextAuthorFirstStoryIdRef = useRef(null);
  const navQueryRef = useRef("");
  const navStateRef = useRef(undefined);
  const loadRequestIdRef = useRef(0);
  const slideLockRef = useRef(false);
  const navigateWithSlideRef = useRef(null);
  const canvasWrapRef = useRef(null);
  const canvasFrameRef = useRef(null);
  const pointerStartRef = useRef(null);
  const swipeHandledRef = useRef(false);
  const progressCompleteRef = useRef(null);
  const [progressCompleteTick, setProgressCompleteTick] = useState(0);
  void progressCompleteTick;

  useEffect(() => {
    if (authRemoteId != null) setCurrentUserRemoteId(authRemoteId);
    setIsAdmin(authIsAdmin);
  }, [authRemoteId, authIsAdmin]);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      setError("شناسه استوری نامعتبر است.");
      return;
    }

    const requestId = ++loadRequestIdRef.current;
    const isStale = () => requestId !== loadRequestIdRef.current;

    setError(null);
    if (spinnerTimeoutRef.current) {
      clearTimeout(spinnerTimeoutRef.current);
      spinnerTimeoutRef.current = null;
    }

    const cached = prefetchedStoryCache.get(String(id));
    if (cached?.story) {
      setStory(cached.story);
      setStoryList(cached.list || []);
      setLoading(false);
      setShowSpinner(false);
      if (cached.story.image_url) {
        setLoadedImageUrls((prev) => ({
          ...prev,
          [cached.story.id]: cached.story.image_url,
        }));
      }
      prefetchedStoryCache.delete(String(id));
      recordStoryView(id).catch(() => {});
    } else if (initialLoadRef.current) {
      setLoading(true);
      setShowSpinner(true);
      initialLoadRef.current = false;
    } else {
      setLoading(true);
      setShowSpinner(false);
      spinnerTimeoutRef.current = setTimeout(() => {
        if (!isStale()) setShowSpinner(true);
      }, 900);
    }

    const loadList = (storyData) => {
      if (resolveStoryPlaylist(id, searchParams)) {
        return Promise.resolve({ data: [] });
      }
      if (Array.isArray(storyListFromStrip) && storyListFromStrip.length > 0) {
        return Promise.resolve({ data: storyListFromStrip });
      }
      if (onlyThisAuthor && storyData?.author_remote_id != null) {
        return fetchStories({ author_remote_id: storyData.author_remote_id });
      }
      return fetchStories();
    };

    const applyStoryResponse = (storyRes) => {
      const storyData = parseStoryResponse(storyRes);
      if (!storyData) {
        throw new Error("خطا در بارگذاری استوری");
      }
      setError(null);
      setStory(storyData);
      const viewerAdmin = storyRes?.viewer_is_admin;
      const viewerRemoteId = storyRes?.viewer_remote_id;
      if (viewerAdmin !== undefined) setIsAdmin(!!viewerAdmin);
      if (viewerRemoteId != null) setCurrentUserRemoteId(Number(viewerRemoteId));
      return storyData;
    };

    fetchStory(id)
      .then((storyRes) => {
        if (isStale()) return null;
        const storyData = applyStoryResponse(storyRes);
        return loadList(storyData).catch(() => ({}));
      })
      .then((listRes) => {
        if (isStale() || listRes == null) return;
        const listData = Array.isArray(listRes?.data) ? listRes.data : (Array.isArray(listRes) ? listRes : []);
        setStoryList(listData);
        return recordStoryView(id).catch(() => {});
      })
      .catch((err) => {
        if (isStale()) return;
        setStory((prev) => {
          if (prev?.id != null) return prev;
          setError(toUserMessage(err?.message, "خطا در بارگذاری استوری"));
          setStoryList([]);
          return null;
        });
      })
      .finally(() => {
        if (isStale()) return;
        setLoading(false);
        setShowSpinner(false);
        if (spinnerTimeoutRef.current) {
          clearTimeout(spinnerTimeoutRef.current);
          spinnerTimeoutRef.current = null;
        }
      });

    return () => {
      if (spinnerTimeoutRef.current) {
        clearTimeout(spinnerTimeoutRef.current);
        spinnerTimeoutRef.current = null;
      }
    };
  }, [id, retryCount, searchParams, onlyThisAuthor, storyListFromStrip]);

  const effectiveStoryList = (() => {
    if (playlistActive) return [];
    // ترتیب پایه را بک‌اند تعیین می‌کند؛ همین آرایه به‌عنوان منبع ناوبری استفاده می‌شود
    if (onlyThisAuthor && story?.author_remote_id != null) {
      const authorId = Number(story.author_remote_id);
      const fromList = Array.isArray(storyList) ? storyList.filter((s) => Number(s.author_remote_id) === authorId) : [];
      if (fromList.length > 0) return fromList;
      if (story) return [story];
      return [];
    }
    if (!Array.isArray(storyList) || storyList.length === 0) return [];
    return storyList;
  })();

  // ترتیب نویسندگان طبق اولین حضور در effectiveStoryList (همان ترتیب لیست استوری‌ها)
  const authorsOrder = (() => {
    if (!Array.isArray(effectiveStoryList) || effectiveStoryList.length === 0) return [];
    const seen = new Set();
    const order = [];
    effectiveStoryList.forEach((s) => {
      const aid = s.author_remote_id != null ? Number(s.author_remote_id) : null;
      if (aid != null && !seen.has(aid)) {
        seen.add(aid);
        order.push(aid);
      }
    });
    return order;
  })();

  // استوری‌های هر نویسنده، مرتب از قدیمی به جدید
  const storiesByAuthor = (() => {
    if (!Array.isArray(effectiveStoryList)) return {};
    const byAuthor = {};
    effectiveStoryList.forEach((s) => {
      const aid = s.author_remote_id != null ? Number(s.author_remote_id) : null;
      if (aid == null) return;
      if (!byAuthor[aid]) byAuthor[aid] = [];
      byAuthor[aid].push(s);
    });
    Object.keys(byAuthor).forEach((aid) => {
      byAuthor[aid].sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));
    });
    return byAuthor;
  })();

  const authorStories = story?.author_remote_id != null ? (storiesByAuthor[Number(story.author_remote_id)] || []) : [];
  const currentIndexInAuthor = authorStories.findIndex((s) => String(s.id) === String(id));
  const hasPrevInAuthor = currentIndexInAuthor > 0;
  const hasNextInAuthor = currentIndexInAuthor >= 0 && currentIndexInAuthor + 1 < authorStories.length;

  const getAuthorEntryStoryId = useCallback((authorId) => {
    if (authorId == null) return null;
    const stories = storiesByAuthor[Number(authorId)] || [];
    if (!stories.length) return null;
    const firstUnseen = stories.find((item) => item.seen_by_viewer === false);
    return firstUnseen?.id ?? stories[0]?.id ?? null;
  }, [storiesByAuthor]);

  const currentAuthorIndex = story?.author_remote_id != null ? authorsOrder.indexOf(Number(story.author_remote_id)) : -1;
  const nextAuthorId = currentAuthorIndex >= 0 && currentAuthorIndex + 1 < authorsOrder.length ? authorsOrder[currentAuthorIndex + 1] : null;
  const prevAuthorId = currentAuthorIndex > 0 ? authorsOrder[currentAuthorIndex - 1] : null;
  const nextAuthorEntryStoryId = getAuthorEntryStoryId(nextAuthorId);
  const prevAuthorLastStoryId = prevAuthorId != null && storiesByAuthor[prevAuthorId]?.length ? storiesByAuthor[prevAuthorId][storiesByAuthor[prevAuthorId].length - 1].id : null;

  const nextStoryId = hasNextInAuthor ? authorStories[currentIndexInAuthor + 1]?.id : null;

  const nextStoryIdFromPlaylist =
    playlistActive &&
    storyPlaylist &&
    currentPlaylistIndex >= 0 &&
    currentPlaylistIndex < storyPlaylist.length - 1
      ? storyPlaylist[currentPlaylistIndex + 1]
      : null;
  const prevStoryIdFromPlaylist =
    playlistActive && storyPlaylist && currentPlaylistIndex > 0
      ? storyPlaylist[currentPlaylistIndex - 1]
      : null;

  const resolvedNextStoryId = playlistActive ? nextStoryIdFromPlaylist : nextStoryId;
  const resolvedNextAuthorStoryId = playlistActive ? null : nextAuthorEntryStoryId;
  const hasPrevForNav = playlistActive
    ? prevStoryIdFromPlaylist != null
    : hasPrevInAuthor || prevAuthorLastStoryId != null;
  const hasNextForNav = playlistActive
    ? nextStoryIdFromPlaylist != null
    : hasNextInAuthor || nextAuthorEntryStoryId != null;

  useEffect(() => {
    if (!story || !id) return;
    remainingMsRef.current = STORY_DURATION_MS;
    progressCompleteRef.current = null;
    setPaused(false);
  }, [id]);

  useEffect(() => {
    if (profileUserId != null) setPaused(true);
    else setPaused(false);
  }, [profileUserId]);

  useEffect(() => {
    if (!story || !id || paused) return;
    startTimeRef.current = Date.now();
    const duration = remainingMsRef.current;
    const state = storyListFromStrip ? { storyListFromStrip } : undefined;
    nextStoryIdRef.current = resolvedNextStoryId ?? null;
    nextAuthorFirstStoryIdRef.current = resolvedNextAuthorStoryId ?? null;
    navQueryRef.current = navQuery;
    navStateRef.current = state;
    const tick = 250;
    intervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      if (elapsed >= duration) {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        remainingMsRef.current = STORY_DURATION_MS;
        const nextId = nextStoryIdRef.current;
        const nextAuthorId = nextAuthorFirstStoryIdRef.current;
        const navQ = navQueryRef.current;
        const navS = navStateRef.current;
        if (nextId != null) {
          navigateWithSlideRef.current?.(nextId, "next");
        } else if (nextAuthorId != null) {
          navigateWithSlideRef.current?.(nextAuthorId, "next");
        } else {
          navigate(-1);
        }
      }
    }, tick);
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [
    id,
    story?.id,
    paused,
    resolvedNextStoryId,
    resolvedNextAuthorStoryId,
    navigate,
    navQuery,
    playlistActive,
    storyPlaylist,
    onlyThisAuthor,
  ]);

  const prevStoryIdForPrefetch = playlistActive
    ? prevStoryIdFromPlaylist
    : hasPrevInAuthor
      ? authorStories[currentIndexInAuthor - 1]?.id
      : prevAuthorLastStoryId;

  useEffect(() => {
    const nextId = resolvedNextStoryId ?? resolvedNextAuthorStoryId;
    if (!nextId || !story) return;
    prefetchStoryById(nextId, {
      onlyThisAuthor: !playlistActive && onlyThisAuthor,
      storyListFromStrip,
      authorRemoteId: story?.author_remote_id,
    });
  }, [story, resolvedNextStoryId, resolvedNextAuthorStoryId, playlistActive, onlyThisAuthor, storyListFromStrip]);

  useEffect(() => {
    if (!prevStoryIdForPrefetch || !story) return;
    prefetchStoryById(prevStoryIdForPrefetch, {
      onlyThisAuthor: !playlistActive && onlyThisAuthor,
      storyListFromStrip,
      authorRemoteId: story?.author_remote_id,
    });
  }, [story, prevStoryIdForPrefetch, playlistActive, onlyThisAuthor, storyListFromStrip]);

  const togglePause = () => {
    if (paused) {
      setPaused(false);
      return;
    }
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    const elapsed = Date.now() - startTimeRef.current;
    remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
    setPaused(true);
  };

  const getCurrentSegmentProgress = useCallback(() => {
    const total = STORY_DURATION_MS;
    if (paused) {
      return Math.max(0, Math.min(1, 1 - remainingMsRef.current / total));
    }
    const elapsed = Date.now() - startTimeRef.current;
    const remaining = Math.max(0, remainingMsRef.current - elapsed);
    return Math.max(0, Math.min(1, 1 - remaining / total));
  }, [paused]);

  const triggerProgressComplete = useCallback(
    (segmentKey) => {
      if (!segmentKey) return;
      const fromScale = getCurrentSegmentProgress();
      progressCompleteRef.current = { key: segmentKey, fromScale, toScale: fromScale };
      setProgressCompleteTick((t) => t + 1);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (progressCompleteRef.current?.key !== segmentKey) return;
          progressCompleteRef.current = { key: segmentKey, fromScale, toScale: 1 };
          setProgressCompleteTick((t) => t + 1);
          window.setTimeout(() => {
            if (progressCompleteRef.current?.key === segmentKey) {
              progressCompleteRef.current = null;
              setProgressCompleteTick((t) => t + 1);
            }
          }, STORY_PROGRESS_COMPLETE_MS + 40);
        });
      });
    },
    [getCurrentSegmentProgress]
  );

  const handleCanvasClick = (e) => {
    if (slideLockRef.current) return;
    if (swipeHandledRef.current) {
      swipeHandledRef.current = false;
      return;
    }
    if (isStoryInteractiveTarget(e.target)) return;
    // تشخیص ناحیه کلیک:
    // در RTL: چپ = استوری بعدی، راست = استوری قبلی، وسط = توقف/ادامه
    // در LTR (در صورت نیاز): چپ = قبلی، راست = بعدی
    if (e && typeof e.clientX === "number") {
      const frame = canvasFrameRef.current;
      const rect =
        frame?.getBoundingClientRect?.() ??
        e.currentTarget?.getBoundingClientRect?.();
      if (!rect) {
        togglePause();
        return;
      }
      const x = e.clientX - rect.left;
      const third = rect.width / 3;
      const dirElement = e.currentTarget.closest("[dir]");
      const isRtl = (dirElement?.getAttribute("dir") || document.dir || "ltr").toLowerCase() === "rtl";
      if (isRtl) {
        if (x < third) {
          goToNext();
          return;
        }
        if (x > 2 * third) {
          goToPrev();
          return;
        }
      } else {
        if (x < third) {
          goToPrev();
          return;
        }
        if (x > 2 * third) {
          goToNext();
          return;
        }
      }
    }
    togglePause();
  };

  const isAuthor = currentUserRemoteId != null && story?.author_remote_id != null && Number(currentUserRemoteId) === Number(story.author_remote_id);

  const currentVisibilityMode =
    story?.visibility_mode ||
    (story?.is_public ? "public" : "contacts");

  const visibilityLabelMap = {
    public: "نمایش برای همه",
    contacts: "فقط مخاطبین",
    doctors: "نمایش برای پزشکان",
  };

  const handleSetVisibility = (mode) => {
    if (!story?.id || !isAdmin) return;
    setStoryVisibility(story.id, mode)
      .then((updated) => {
        setStory((s) => (s ? { ...s, ...updated } : updated));
      })
      .catch(() => {
        // در صورت خطا، فقط یک اعلان خطا نمایش می‌دهیم
        toast.error("خطا در به‌روزرسانی نمایش استوری");
      });
  };

  const handleDelete = () => {
    if (!story?.id || (!isAuthor && !isAdmin)) return;
    if (!window.confirm("آیا از حذف این استوری اطمینان دارید؟")) return;
    deleteStory(story.id)
      .then(() => {
        toast.success("استوری حذف شد");
        if (playlistActive && nextStoryIdFromPlaylist != null) {
          navigateWithSlide(nextStoryIdFromPlaylist, "next");
        } else if (hasNextInAuthor) {
          navigateWithSlide(authorStories[currentIndexInAuthor + 1].id, "next");
        } else if (nextAuthorEntryStoryId != null) {
          navigateWithSlide(nextAuthorEntryStoryId, "next");
        } else {
          navigate(-1);
        }
      })
      .catch(() => toast.error("خطا در حذف استوری"));
  };

  const openStoryPostBlockModal = () => {
    const authorId = Number(story?.author_remote_id);
    if (!isAdmin || !Number.isFinite(authorId)) return;
    setIsStoryPostBlockModalOpen(true);
    setPaused(true);
    setStoryPostBlockLoading(true);
    setBlockReasonDraft("");
    setBlockDurationDraft("week");
    setBlockDeleteStoriesDraft(false);
    setAuthorStoryPostBlocked(false);
    setAuthorStoryPostBlock(null);
    fetchStoryPostBlock(authorId)
      .then((data) => {
        setAuthorStoryPostBlocked(!!data?.blocked);
        setAuthorStoryPostBlock(data?.block || null);
        if (data?.block?.reason) setBlockReasonDraft(String(data.block.reason));
        if (data?.block?.duration) setBlockDurationDraft(String(data.block.duration));
      })
      .catch(() => {
        toast.error("خطا در دریافت وضعیت بلاک");
      })
      .finally(() => setStoryPostBlockLoading(false));
  };

  const closeStoryPostBlockModal = () => {
    setIsStoryPostBlockModalOpen(false);
    setPaused(false);
  };

  const handleSaveStoryPostBlock = async () => {
    const authorId = Number(story?.author_remote_id);
    const reason = blockReasonDraft.trim();
    if (!isAdmin || !Number.isFinite(authorId)) return;
    if (!reason) {
      toast("لطفاً دلیل بلاک را بنویسید");
      return;
    }
    setStoryPostBlockSaving(true);
    try {
      const data = await createStoryPostBlock({
        userRemoteId: authorId,
        reason,
        duration: blockDurationDraft,
        deleteActiveStories: blockDeleteStoriesDraft,
      });
      setAuthorStoryPostBlocked(true);
      setAuthorStoryPostBlock(data?.block || null);
      const deletedCount = Number(data?.deleted_stories_count) || 0;
      if (deletedCount > 0) {
        invalidateStoriesListCache();
        dispatchStoryListRefresh({ force: true });
      }
      toast.success(
        deletedCount > 0
          ? `کاربر بلاک شد و ${deletedCount} استوری فعال حذف شد`
          : "کاربر از انتشار استوری بلاک شد",
      );
      closeStoryPostBlockModal();
      if (deletedCount > 0 && Number(story?.author_remote_id) === authorId) {
        if (playlistActive && nextStoryIdFromPlaylist != null) {
          navigateWithSlide(nextStoryIdFromPlaylist, "next");
        } else if (hasNextInAuthor) {
          navigateWithSlide(authorStories[currentIndexInAuthor + 1].id, "next");
        } else if (nextAuthorEntryStoryId != null) {
          navigateWithSlide(nextAuthorEntryStoryId, "next");
        } else {
          navigate(-1);
        }
      }
    } catch (err) {
      toast.error(toUserMessage(err?.message, "خطا در بلاک کردن"));
    } finally {
      setStoryPostBlockSaving(false);
    }
  };

  const handleRemoveStoryPostBlock = async () => {
    const authorId = Number(story?.author_remote_id);
    if (!isAdmin || !Number.isFinite(authorId)) return;
    if (!window.confirm("بلاک انتشار استوری این کاربر برداشته شود؟")) return;
    setStoryPostBlockSaving(true);
    try {
      await removeStoryPostBlock(authorId);
      setAuthorStoryPostBlocked(false);
      setAuthorStoryPostBlock(null);
      toast.success("بلاک برداشته شد");
      closeStoryPostBlockModal();
    } catch (err) {
      toast.error(toUserMessage(err?.message, "خطا در برداشتن بلاک"));
    } finally {
      setStoryPostBlockSaving(false);
    }
  };

  const handleLikeClick = () => {
    if (!story?.id || isAuthor) return;
    toggleStoryLike(story.id)
      .then((data) => {
        const liked = data?.liked ?? !story.viewer_has_liked;
        setStory((s) => (s ? { ...s, viewer_has_liked: liked, like_count: Math.max(0, (s.like_count ?? 0) + (liked ? 1 : -1)) } : null));
      })
      .catch(() => toast.error("خطا در ثبت لایک"));
  };

  const handleLikeCountClick = () => {
    if (!story?.id || !isAuthor) return;
    setIsLikersModalOpen(true);
    setLikersLoading(true);
    setLikers([]);
    setLikerStoryStates({});
    fetchStoryLikers(story.id)
      .then(setLikers)
      .catch(() => toast.error("خطا در دریافت لایک‌کنندگان"))
      .finally(() => setLikersLoading(false));
  };

  useEffect(() => {
    if (!isLikersModalOpen || !likers.length) return;
    const ids = new Set(likers.map((u) => Number(u.remote_id)).filter(Boolean));
  // فقط وضعیت استوری لایک‌کننده‌ها را می‌گیریم (برای رِینگ استوری)
    loadStoryAvatarStates().then((states) => {
      const filtered = {};
      ids.forEach((id) => {
        if (states[id]) filtered[id] = states[id];
      });
      setLikerStoryStates(filtered);
    });
  }, [isLikersModalOpen, likers]);

  const getLikerStoryRing = (remoteId) => {
    const s = likerStoryStates[remoteId];
    if (!s?.has_story) return null;
    return s.seen_by_me ? "seen" : "unseen";
  };

  const handleLikerClick = (u) => {
    const rid = u.remote_id;
    const state = likerStoryStates[rid];
    setIsLikersModalOpen(false);
    if (state?.has_story && state?.story_id) {
      navigate(`/stories/${state.story_id}?only=1`);
    } else {
      openProfile(rid, {
        userDisplayName: u.full_name || undefined,
        avatarUrl: `https://pic.paziresh24.com/api/image/${rid}`,
      });
    }
  };

  const navState = storyListFromStrip ? { storyListFromStrip } : undefined;

  const handleStoryImageLoad = useCallback((storyId, imageUrl) => {
    setLoadedImageUrls((prev) => ({ ...prev, [storyId]: imageUrl }));
  }, []);

  const handleStoryAuthorClick = useCallback(
    (storyItem) => {
      if (!storyItem?.author_remote_id) return;
      openProfile(storyItem.author_remote_id, {
        userDisplayName: storyItem.author_full_name || undefined,
        avatarUrl: `https://pic.paziresh24.com/api/image/${storyItem.author_remote_id}`,
      });
    },
    [openProfile]
  );

  const handleStoryButtonClick = useCallback((storyItem) => {
    let url = (storyItem?.button_url || "").trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = "https://" + url;
    window.open(url, "_blank", "noopener,noreferrer");
  }, []);

  const getNextStoryId = useCallback(() => {
    if (playlistActive) return nextStoryIdFromPlaylist ?? null;
    if (hasNextInAuthor) return authorStories[currentIndexInAuthor + 1]?.id ?? null;
    return nextAuthorEntryStoryId ?? null;
  }, [
    playlistActive,
    nextStoryIdFromPlaylist,
    hasNextInAuthor,
    authorStories,
    currentIndexInAuthor,
    nextAuthorEntryStoryId,
  ]);

  const getPrevStoryId = useCallback(() => {
    if (playlistActive) return prevStoryIdFromPlaylist ?? null;
    if (hasPrevInAuthor) return authorStories[currentIndexInAuthor - 1]?.id ?? null;
    return prevAuthorLastStoryId ?? null;
  }, [
    playlistActive,
    prevStoryIdFromPlaylist,
    hasPrevInAuthor,
    authorStories,
    currentIndexInAuthor,
    prevAuthorLastStoryId,
  ]);

  const commitStoryNavigation = useCallback(
    (targetId, incomingStory, list = []) => {
      prefetchedStoryCache.set(String(targetId), { story: incomingStory, list });
      setStory(incomingStory);
      if (incomingStory.image_url) {
        setLoadedImageUrls((prev) => ({
          ...prev,
          [incomingStory.id]: incomingStory.image_url,
        }));
      }
      setSlideLayers(null);
      setPaused(false);
      remainingMsRef.current = STORY_DURATION_MS;
      navigate(`/stories/${targetId}${navQuery}`, { replace: true, state: navState });
      slideLockRef.current = false;
    },
    [navQuery, navState, navigate]
  );

  const resolveStoryForSlide = useCallback(async (targetId) => {
    const key = String(targetId);
    const cached = prefetchedStoryCache.get(key);
    if (cached?.story) return cached;
    try {
      const storyRes = await fetchStory(targetId);
      const storyData = parseStoryResponse(storyRes);
      if (!storyData) return null;
      return { story: storyData, list: [] };
    } catch {
      return null;
    }
  }, []);

  const navigateWithSlide = useCallback(
    async (targetId, direction) => {
      if (!targetId || slideLockRef.current) return;
      if (String(targetId) === String(id)) return;

      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }

      if (prefersReducedStoryMotion() || !story) {
        const payload = await resolveStoryForSlide(targetId);
        if (payload?.story) {
          commitStoryNavigation(targetId, payload.story, payload.list || []);
        } else {
          navigate(`/stories/${targetId}${navQuery}`, { replace: true, state: navState });
          slideLockRef.current = false;
        }
        return;
      }

      slideLockRef.current = true;
      const payload = await resolveStoryForSlide(targetId);
      if (!payload?.story) {
        navigate(`/stories/${targetId}${navQuery}`, { replace: true, state: navState });
        slideLockRef.current = false;
        return;
      }

      setPaused(true);
      setSlideLayers({
        outgoing: story,
        incoming: payload.story,
        direction,
      });

      window.setTimeout(() => {
        commitStoryNavigation(targetId, payload.story, payload.list || []);
      }, STORY_SLIDE_MS);
    },
    [story, id, navQuery, navState, navigate, resolveStoryForSlide, commitStoryNavigation]
  );

  useEffect(() => {
    navigateWithSlideRef.current = navigateWithSlide;
  }, [navigateWithSlide]);

  const goToNextAuthor = useCallback(() => {
    if (onlyThisAuthor) return false;
    if (story?.id) triggerProgressComplete(String(story.id));

    if (playlistActive && storyPlaylist?.length) {
      const list =
        Array.isArray(storyListFromStrip) && storyListFromStrip.length > 0
          ? storyListFromStrip
          : storyList;
      const authorById = new Map(
        (Array.isArray(list) ? list : []).map((item) => [
          String(item.id),
          item.author_remote_id != null ? Number(item.author_remote_id) : null,
        ])
      );
      const currentAuthor =
        story?.author_remote_id != null
          ? Number(story.author_remote_id)
          : authorById.get(String(id));
      if (currentAuthor == null) return false;

      const curIdx = storyPlaylist.findIndex((sid) => String(sid) === String(id));
      if (curIdx < 0) return false;

      for (let i = curIdx + 1; i < storyPlaylist.length; i += 1) {
        const targetId = storyPlaylist[i];
        const targetAuthor = authorById.get(String(targetId));
        if (targetAuthor != null && targetAuthor !== currentAuthor) {
          navigateWithSlide(targetId, "next");
          return true;
        }
      }
      return false;
    }

    if (nextAuthorEntryStoryId == null) return false;
    navigateWithSlide(nextAuthorEntryStoryId, "next");
    return true;
  }, [
    onlyThisAuthor,
    playlistActive,
    storyPlaylist,
    storyListFromStrip,
    storyList,
    story?.author_remote_id,
    story?.id,
    id,
    nextAuthorEntryStoryId,
    triggerProgressComplete,
    navigateWithSlide,
  ]);

  const tryHandleAuthorSkipSwipe = useCallback(
    (dx, dy) => {
      if (
        Math.abs(dx) < STORY_SWIPE_THRESHOLD_PX ||
        Math.abs(dx) < Math.abs(dy)
      ) {
        return false;
      }

      // RTL: کشیدن از چپ به راست → رد کردن بقیه استوری‌های همین نفر و رفتن به نفر بعد
      if (dx > 0) {
        if (goToNextAuthor()) {
          swipeHandledRef.current = true;
          return true;
        }
      }
      return false;
    },
    [goToNextAuthor]
  );

  const handlePointerDown = useCallback((e) => {
    if (slideLockRef.current) return;
    if (e.button !== 0) return;
    if (isStoryInteractiveTarget(e.target)) return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    swipeHandledRef.current = false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore unsupported capture
    }
  }, []);

  const handlePointerUp = useCallback(
    (e) => {
      const start = pointerStartRef.current;
      if (!start || start.pointerId !== e.pointerId) return;
      pointerStartRef.current = null;

      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }

      tryHandleAuthorSkipSwipe(e.clientX - start.x, e.clientY - start.y);
    },
    [tryHandleAuthorSkipSwipe]
  );

  const handlePointerCancel = useCallback((e) => {
    pointerStartRef.current = null;
    try {
      if (e?.pointerId != null && e.currentTarget?.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
  }, []);

  const handleTouchStart = useCallback((e) => {
    if (slideLockRef.current || e.touches.length !== 1) return;
    if (pointerStartRef.current?.pointerId != null) return;
    const touch = e.touches[0];
    pointerStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      pointerId: null,
    };
    swipeHandledRef.current = false;
  }, []);

  const handleTouchEnd = useCallback(
    (e) => {
      if (slideLockRef.current) return;
      const start = pointerStartRef.current;
      if (!start || e.changedTouches.length !== 1) return;
      pointerStartRef.current = null;
      const touch = e.changedTouches[0];
      if (tryHandleAuthorSkipSwipe(touch.clientX - start.x, touch.clientY - start.y)) {
        e.preventDefault();
      }
    },
    [tryHandleAuthorSkipSwipe]
  );

  const goToPrev = () => {
    if (story?.id) triggerProgressComplete(String(story.id));
    if (playlistActive && prevStoryIdFromPlaylist != null) {
      navigateWithSlide(prevStoryIdFromPlaylist, "prev");
      return;
    }
    if (hasPrevInAuthor) {
      navigateWithSlide(authorStories[currentIndexInAuthor - 1].id, "prev");
    } else if (prevAuthorLastStoryId != null) {
      navigateWithSlide(prevAuthorLastStoryId, "prev");
    }
  };

  const goToNext = () => {
    if (story?.id) triggerProgressComplete(String(story.id));
    if (playlistActive) {
      if (nextStoryIdFromPlaylist != null) {
        navigateWithSlide(nextStoryIdFromPlaylist, "next");
      } else {
        navigate(-1);
      }
      return;
    }
    if (hasNextInAuthor) {
      navigateWithSlide(authorStories[currentIndexInAuthor + 1].id, "next");
    } else if (nextAuthorEntryStoryId != null) {
      navigateWithSlide(nextAuthorEntryStoryId, "next");
    } else {
      navigate(-1);
    }
  };

  if (loading && !story && !error) {
    return (
      <div className={classNames(VIEWER_BASE, "items-center justify-center bg-black")}>
        <div className={CLOSE_BTN_CLS} role="button" onClick={() => navigate(-1)} tabIndex={0} aria-label="بستن">
          ×
        </div>
        <div className="w-10 h-10 rounded-full border-[3px] border-white/20 border-t-white animate-spin" aria-label="در حال بارگذاری" />
      </div>
    );
  }

  if (!loading && !story) {
    const isConnectionError =
      error &&
      (error.toLowerCase().includes("failed to fetch") ||
        error.toLowerCase().includes("network error") ||
        error.toLowerCase().includes("networkrequest") ||
        error.toLowerCase().includes("load failed") ||
        error.toLowerCase().includes("قابل دسترسی نیست"));
    return (
      <div className={classNames(VIEWER_BASE, VIEWER_BG, "items-center justify-center p-5 min-h-screen")}>
        <div className={CLOSE_BTN_CLS} role="button" onClick={() => navigate(-1)} tabIndex={0} aria-label="بستن">
          ×
        </div>
        <div className="flex flex-col items-center max-w-[320px] px-6 py-8 text-center rounded-3xl border border-white/[0.12] bg-white/[0.08] backdrop-blur-[16px] shadow-[0_8px_32px_rgba(0,0,0,0.2)]">
          <span className="block mb-4 text-[4rem] leading-none drop-shadow-[0_4px_8px_rgba(0,0,0,0.2)]" aria-hidden>
            {isConnectionError ? "📡" : "😕"}
          </span>
          <h2 className="m-0 mb-3 text-[1.35rem] font-bold tracking-[-0.02em] text-white">
            {isConnectionError ? "قطع شدیم" : "نشد بارگذاری"}
          </h2>
          <p className="m-0 mb-6 text-[0.95rem] leading-[1.55] text-white/85">
            {isConnectionError
              ? "یه لحظه صبر کن و دوباره امتحان کن."
              : "استوری پیدا نشد یا در بارگذاریش مشکلی پیش اومد."}
          </p>
          <button
            type="button"
            className="px-6 py-3 text-base font-semibold font-[inherit] text-white rounded-full border border-white/30 bg-white/20 cursor-pointer transition-[background-color,transform] duration-200 hover:bg-white/[0.28] hover:scale-[1.03] active:scale-[0.98]"
            onClick={() => {
              setError(null);
              setRetryCount((c) => c + 1);
            }}
            aria-label="تلاش مجدد"
          >
            تلاش مجدد
          </button>
        </div>
      </div>
    );
  }

  const isSliding = Boolean(slideLayers);
  const authorDisplayStory = slideLayers?.outgoing ?? story;
  const completingAnim = progressCompleteRef.current;
  const visibilityTitle =
    currentVisibilityMode === "public"
      ? "نمایش به همه"
      : currentVisibilityMode === "doctors"
        ? "فقط پزشکان"
        : "فقط مخاطبین";

  const renderProgressSegment = (key, fillProps) => (
    <div key={key} className="flex-1 min-w-0">
      <div className="h-[3px] w-full rounded-sm bg-white/25 overflow-hidden">
        <div className={fillProps.className} style={fillProps.style} />
      </div>
    </div>
  );

  return (
    <div
      className={classNames(VIEWER_BASE, VIEWER_BG)}
      dir="rtl"
      style={{ "--story-slide-duration": `${STORY_SLIDE_MS}ms` }}
    >
      <div
        className="fixed top-0 left-0 right-0 z-[11] flex items-center gap-1 h-1 px-2 box-border bg-transparent pt-[env(safe-area-inset-top,0px)]"
        role="presentation"
        aria-hidden
      >
        {playlistActive && storyPlaylist ? (
          storyPlaylist.map((sid, idx) =>
            renderProgressSegment(
              sid,
              getSegmentFillProps({
                segmentKey: String(sid),
                isPast: idx < currentPlaylistIndex,
                isCurrent: idx === currentPlaylistIndex,
                paused,
                durationMs: STORY_DURATION_MS,
                completingAnim,
              }),
            ),
          )
        ) : authorStories.length > 0 ? (
          authorStories.map((s, idx) =>
            renderProgressSegment(
              s.id,
              getSegmentFillProps({
                segmentKey: String(s.id),
                isPast: idx < currentIndexInAuthor,
                isCurrent: idx === currentIndexInAuthor,
                paused,
                durationMs: STORY_DURATION_MS,
                completingAnim,
              }),
            ),
          )
        ) : (
          renderProgressSegment("single", {
            className: classNames(FILL_BASE, FILL_ACTIVE, paused && "[animation-play-state:paused]"),
            style: { animationDuration: `${STORY_DURATION_MS / 1000}s` },
          })
        )}
      </div>
      <div className={CLOSE_BTN_CLS} role="button" onClick={() => navigate(-1)} tabIndex={0} aria-label="بستن">
        ×
      </div>
      <StoryDialog open={isVisibilityInfoOpen} onClose={() => setIsVisibilityInfoOpen(false)} title={visibilityTitle}>
        <p className="m-0 text-sm leading-7">
          {currentVisibilityMode === "public"
            ? "این استوری برای همهٔ کاربران پلتفرم قابل مشاهده است."
            : currentVisibilityMode === "doctors"
              ? "این استوری فقط برای کاربرانی نمایش داده می‌شود که امکان گذاشتن استوری دارند (پزشکان)."
              : "این استوری تنها به کاربرانی نمایش داده می‌شود که گفتگوی مشترکی با شما داشته‌اند. استوری‌های دارای محتوای آموزشی و جذاب برای همگان شانس بیشتری برای نمایش به همه کاربران دارند."}
        </p>
      </StoryDialog>
      <StoryDialog open={isLikersModalOpen} onClose={() => setIsLikersModalOpen(false)} title="لایک‌کنندگان">
        {likersLoading ? (
          <p className="m-0 text-slate-500">در حال بارگذاری…</p>
        ) : likers.length === 0 ? (
          <p className="m-0 text-slate-500">هنوز کسی لایک نکرده است.</p>
        ) : (
          <ul className="m-0 p-0 list-none">
            {likers.map((u) => {
              const ring = getLikerStoryRing(u.remote_id);
              const likerPic = u.remote_id != null
                ? `https://pic.paziresh24.com/api/image/${u.remote_id}`
                : null;
              // کلاس پایه‌ی story-viewer-liker-avatar-wrap در styles/avatar-online-dot.css (overflow/clip حلقه) استفاده می‌شود
              const wrapClass = storyRingWrapClass(ring, "story-viewer-liker-avatar-wrap relative shrink-0 rounded-full box-border");
              return (
                <li key={u.remote_id} className="p-0 border-b border-slate-100 last:border-b-0">
                  <button
                    type="button"
                    className="flex items-center w-full gap-3 py-2.5 rounded-lg border-0 bg-transparent text-inherit font-[inherit] text-start cursor-pointer transition-colors hover:bg-slate-50"
                    onClick={() => handleLikerClick(u)}
                    aria-label={u.full_name}
                  >
                    <div className={wrapClass}>
                      <UserAvatar
                        className="w-10 h-10 rounded-full bg-transparent shadow-[0_1px_4px_rgba(0,0,0,0.15)]"
                        remoteId={u.remote_id}
                        fullName={u.full_name}
                        avatarUrl={likerPic}
                        style={{ width: 40, height: 40, fontSize: 14 }}
                      />
                      {isOnline(u.remote_id) && (
                        <span
                          className="avatar-online-dot absolute bottom-0 start-0 w-2.5 h-2.5 rounded-full bg-green-500 border-2 border-white box-border"
                          aria-hidden
                        />
                      )}
                    </div>
                    <span className="flex-1 min-w-0 text-[0.95rem] font-medium text-start">{u.full_name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </StoryDialog>
      <StoryDialog open={isStoryPostBlockModalOpen} onClose={closeStoryPostBlockModal} bare>
        <div className={SBM_CLS}>
        {storyPostBlockLoading ? (
          <div className="px-4 py-9 text-center text-[rgba(243,245,248,0.58)]">در حال بارگذاری…</div>
        ) : (
          <>
            <header className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center min-w-0 gap-3">
                <span
                  className="grid shrink-0 place-items-center w-11 h-11 rounded-[14px] text-[#ff8f82] border border-[rgba(232,93,76,0.28)] bg-[linear-gradient(145deg,rgba(232,93,76,0.28),rgba(232,93,76,0.08))] shadow-[0_8px_20px_rgba(232,93,76,0.15)]"
                  aria-hidden
                >
                  <IconBlockBan />
                </span>
                <div className="min-w-0">
                  <h2 className="m-0 text-[1.08rem] font-extrabold tracking-[-0.01em] text-[#f3f5f8]">بلاک انتشار استوری</h2>
                  <p className="m-0 mt-1 text-[0.82rem] leading-normal text-[rgba(243,245,248,0.58)] truncate">
                    {story?.author_full_name
                      ? `محدود کردن ${story.author_full_name}`
                      : "محدود کردن انتشار استوری این کاربر"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="shrink-0 w-[34px] h-[34px] border-0 rounded-[11px] bg-white/[0.06] text-white/70 text-[1.35rem] leading-none cursor-pointer transition-colors hover:bg-white/[0.12] hover:text-white"
                onClick={closeStoryPostBlockModal}
                aria-label="بستن"
              >
                ×
              </button>
            </header>

            {authorStoryPostBlocked && authorStoryPostBlock?.reason && (
              <div className="mb-3.5 px-3.5 py-3 rounded-[14px] border border-[rgba(232,93,76,0.28)] bg-[rgba(232,93,76,0.16)]">
                <span className="inline-block mb-1 text-[0.72rem] font-extrabold tracking-[0.02em] text-[#ff9b8f]">بلاک فعال</span>
                <p className="m-0 text-[0.9rem] leading-[1.65] text-[#ffe3df] whitespace-pre-wrap">{authorStoryPostBlock.reason}</p>
              </div>
            )}

            <label className="flex flex-col gap-1.5 mb-4">
              <span className="text-[0.86rem] font-bold text-[rgba(243,245,248,0.92)]">توضیح برای کاربر</span>
              <span className="mb-0.5 text-[0.76rem] leading-normal text-[rgba(243,245,248,0.58)]">
                این متن هنگام افزودن استوری به کاربر نمایش داده می‌شود
              </span>
              <textarea
                className="w-full box-border resize-y min-h-24 m-0 px-3.5 py-3 rounded-[14px] border border-white/10 bg-black/[0.28] text-[#f3f5f8] font-[inherit] leading-[1.7] outline-none transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-[rgba(243,245,248,0.35)] focus:border-[rgba(232,93,76,0.55)] focus:shadow-[0_0_0_3px_rgba(232,93,76,0.18)] focus:bg-black/[0.36]"
                value={blockReasonDraft}
                onChange={(e) => setBlockReasonDraft(e.currentTarget.value)}
                rows={4}
                maxLength={1000}
                placeholder="مثلاً: به‌خاطر نقض قوانین تصاویر…"
              />
            </label>

            <div className="flex flex-col gap-1.5 mb-4">
              <span className="text-[0.86rem] font-bold text-[rgba(243,245,248,0.92)]">مدت بلاک</span>
              <div className="grid grid-cols-2 gap-2 mt-1 max-[420px]:gap-[7px]" role="radiogroup" aria-label="مدت بلاک">
                {STORY_POST_BLOCK_DURATION_OPTIONS.map((opt) => {
                  const selected = blockDurationDraft === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={classNames(
                        "flex flex-col items-start gap-0.5 px-3.5 py-3 rounded-[14px] border text-inherit font-[inherit] text-start cursor-pointer transition-[border-color,background,transform,box-shadow] duration-150",
                        selected
                          ? "-translate-y-px bg-[linear-gradient(160deg,rgba(232,93,76,0.22),rgba(232,93,76,0.08))] shadow-[0_0_0_1px_rgba(232,93,76,0.2),0_8px_18px_rgba(232,93,76,0.12)]"
                          : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06] hover:border-white/[0.18]",
                        selected && (opt.value === "permanent" ? "border-[rgba(255,120,90,0.75)]" : "border-[rgba(232,93,76,0.65)]"),
                      )}
                      onClick={() => setBlockDurationDraft(opt.value)}
                    >
                      <span className="text-[0.92rem] font-bold">{opt.label}</span>
                      <span className={classNames("text-[0.72rem]", selected ? "text-[rgba(255,210,200,0.8)]" : "text-[rgba(243,245,248,0.58)]")}>{opt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-start gap-3 mb-1 px-3.5 py-3 rounded-[14px] border border-white/10 bg-white/[0.03] cursor-pointer transition-[border-color,background-color] duration-150 hover:bg-white/[0.06] hover:border-white/[0.16]">
              <input
                type="checkbox"
                className="peer absolute w-0 h-0 opacity-0 pointer-events-none"
                checked={blockDeleteStoriesDraft}
                onChange={(e) => setBlockDeleteStoriesDraft(e.currentTarget.checked)}
              />
              <span
                className="relative shrink-0 w-5 h-5 mt-0.5 rounded-md border-2 border-white/[0.28] bg-black/20 transition-[border-color,background-color] duration-150 peer-checked:border-[rgba(232,93,76,0.8)] peer-checked:bg-[rgba(232,93,76,0.35)] peer-checked:after:content-[''] peer-checked:after:absolute peer-checked:after:left-[5px] peer-checked:after:top-px peer-checked:after:w-[5px] peer-checked:after:h-2.5 peer-checked:after:border-solid peer-checked:after:border-white peer-checked:after:border-0 peer-checked:after:border-r-2 peer-checked:after:border-b-2 peer-checked:after:rotate-45 peer-focus-visible:shadow-[0_0_0_3px_rgba(232,93,76,0.25)]"
                aria-hidden
              />
              <span className="flex flex-col min-w-0 gap-[3px] text-start">
                <span className="text-[0.88rem] font-bold text-[rgba(243,245,248,0.95)]">حذف همه استوری‌های فعال</span>
                <span className="text-[0.76rem] leading-[1.55] text-[rgba(243,245,248,0.58)]">
                  استوری‌های در حال نمایش این کاربر همزمان با بلاک پاک می‌شوند
                </span>
              </span>
            </label>

            <footer className="flex items-center justify-between gap-2.5 pt-1 mt-1 max-[420px]:flex-wrap">
              {authorStoryPostBlocked ? (
                <button
                  type="button"
                  className={classNames(SBM_BTN_CLS, SBM_BTN_GHOST_CLS)}
                  disabled={storyPostBlockSaving}
                  onClick={handleRemoveStoryPostBlock}
                >
                  برداشتن بلاک
                </button>
              ) : (
                <button type="button" className={classNames(SBM_BTN_CLS, SBM_BTN_GHOST_CLS)} onClick={closeStoryPostBlockModal}>
                  انصراف
                </button>
              )}
              <button
                type="button"
                className={classNames(
                  SBM_BTN_CLS,
                  "ms-auto text-white bg-[linear-gradient(135deg,#f06a58_0%,#d44538_100%)] shadow-[0_10px_24px_rgba(212,69,56,0.35)] enabled:hover:brightness-105 max-[420px]:w-full max-[420px]:ms-0",
                )}
                disabled={storyPostBlockSaving}
                onClick={handleSaveStoryPostBlock}
              >
                {storyPostBlockSaving
                  ? "در حال ذخیره…"
                  : authorStoryPostBlocked
                    ? "به‌روزرسانی بلاک"
                    : "بلاک کردن"}
              </button>
            </footer>
          </>
        )}
        </div>
      </StoryDialog>
      <div className="absolute z-10 flex items-center justify-between flex-nowrap gap-3 pointer-events-none [&>*]:pointer-events-auto bottom-[calc(38px+env(safe-area-inset-bottom,0px))] left-[calc(16px+env(safe-area-inset-left,0px))] right-[calc(16px+env(safe-area-inset-right,0px))]">
        {(isAuthor || isAdmin) && (
          <div className="flex items-center flex-nowrap gap-2">
            {isAuthor && (
              <span
                className={classNames(
                  "inline-flex items-center justify-center p-2 rounded-full border cursor-pointer transition-[transform,opacity] duration-150 hover:scale-[1.08] hover:opacity-95",
                  VISIBILITY_BADGE_CLS[currentVisibilityMode],
                )}
                title={`${visibilityTitle} — کلیک برای توضیح`}
                role="button"
                tabIndex={0}
                onClick={() => setIsVisibilityInfoOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setIsVisibilityInfoOpen(true);
                  }
                }}
                aria-label={visibilityTitle}
              >
                {currentVisibilityMode === "public" ? <IconGlobe /> : <IconUsers />}
              </span>
            )}
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] text-white/95 whitespace-nowrap rounded-full border-0 bg-black/40 cursor-pointer hover:bg-black/55"
              onClick={() => {
                const count = typeof story.view_count === "number" ? story.view_count : 0;
                toast(`استوری شما ${count} بار دیده شده است`, { duration: 3000 });
              }}
              title="تعداد بینندگان"
              aria-label="تعداد بینندگان"
            >
              <span className="font-semibold">{typeof story.view_count === "number" ? story.view_count : 0}</span>
              <span className="inline-flex items-center justify-center opacity-90" aria-hidden><IconEye /></span>
            </button>
            {isAdmin && (
              <PopMenu
                width={220}
                renderTrigger={({ toggle }) => (
                  <button
                    type="button"
                    onClick={toggle}
                    className={classNames(
                      "inline-flex items-center justify-center shrink-0 h-[30px] px-3 text-[11px] font-semibold rounded-[10px] border cursor-pointer hover:brightness-105",
                      VISIBILITY_MENU_BTN_CLS[currentVisibilityMode],
                    )}
                  >
                    {visibilityLabelMap[currentVisibilityMode] || "حالت نمایش"}
                  </button>
                )}
              >
                {[
                  ["public", "نمایش برای همه"],
                  ["contacts", "فقط مخاطبین"],
                  ["doctors", "نمایش برای پزشکان"],
                ].map(([mode, label]) => (
                  <PopMenuItem
                    key={mode}
                    onClick={() => handleSetVisibility(mode)}
                    className={classNames(
                      "!text-xs",
                      VISIBILITY_OPTION_CLS[mode],
                      currentVisibilityMode === mode && "font-semibold bg-[rgba(148,163,184,0.12)]",
                    )}
                    rightSection={currentVisibilityMode === mode ? <IconCheck /> : null}
                  >
                    {label}
                  </PopMenuItem>
                ))}
              </PopMenu>
            )}
            <PopMenu
              width={200}
              renderTrigger={({ toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  aria-label="منوی استوری"
                  className="flex items-center justify-center w-[34px] h-[34px] rounded-lg border-0 bg-black/45 text-white cursor-pointer hover:bg-black/60"
                >
                  <IconDotsVertical />
                </button>
              )}
            >
              {isAuthor && <PopMenuItem onClick={() => navigate("/stories/create")}>افزودن استوری جدید</PopMenuItem>}
              {isAdmin && Number(story?.author_remote_id) > 0 && (
                <PopMenuItem className="text-orange-600" onClick={openStoryPostBlockModal}>
                  بلاک انتشار استوری
                </PopMenuItem>
              )}
              <PopMenuItem className="text-red-600" onClick={handleDelete}>
                حذف استوری
              </PopMenuItem>
            </PopMenu>
          </div>
        )}
        <div className="relative z-[2] flex items-center justify-center shrink-0 gap-2 p-0">
          {isAuthor ? (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[0.95rem] font-semibold font-[inherit] text-white/95 rounded-full border-0 bg-black/45 cursor-pointer shadow-[0_2px_8px_rgba(0,0,0,0.25)] transition-[background-color,transform] duration-200 hover:bg-black/55 hover:scale-[1.03]"
              onClick={handleLikeCountClick}
              title="مشاهده لایک‌کنندگان"
              aria-label="تعداد لایک‌ها"
            >
              <span className="min-w-[1.2em] text-center">{typeof story.like_count === "number" ? story.like_count : 0}</span>
              <span className="inline-flex text-[#fda4af]" aria-hidden><IconHeart filled /></span>
            </button>
          ) : (
            <button
              type="button"
              className={classNames(
                "flex items-center justify-center w-11 h-11 rounded-full border-0 cursor-pointer shadow-[0_2px_8px_rgba(0,0,0,0.25)] transition-[background-color,color,transform] duration-200 hover:scale-[1.08]",
                story.viewer_has_liked ? "text-[#fda4af] bg-black/50 hover:bg-black/60" : "text-white/95 bg-black/45 hover:bg-black/55",
              )}
              onClick={handleLikeClick}
              title={story.viewer_has_liked ? "حذف لایک" : "لایک"}
              aria-label={story.viewer_has_liked ? "حذف لایک" : "لایک"}
            >
              <IconHeart filled={!!story.viewer_has_liked} />
            </button>
          )}
        </div>
      </div>
      {paused && (
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[8] flex items-center justify-center w-[72px] h-[72px] rounded-full bg-black/50 text-white/95 pointer-events-none"
          aria-hidden
        >
          <IconPause />
        </div>
      )}
      <div
        ref={canvasWrapRef}
        className={classNames(
          "relative flex flex-1 items-stretch justify-center w-full min-h-0 box-border touch-none",
          "min-[769px]:px-4 min-[769px]:items-center",
          isSliding && "pointer-events-none",
        )}
        onClick={handleCanvasClick}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          const dirElement = e.currentTarget.closest("[dir]");
          const isRtl = (dirElement?.getAttribute("dir") || document.dir || "ltr").toLowerCase() === "rtl";
          if (e.key === " " || e.key === "Spacebar") {
            e.preventDefault();
            togglePause();
          } else if (e.key === "Enter") {
            e.preventDefault();
            togglePause();
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            if (isRtl) goToNext();
            else goToPrev();
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            if (isRtl) goToPrev();
            else goToNext();
          }
        }}
        aria-label={paused ? "شروع مجدد" : "توقف"}
      >
        <button
          type="button"
          className={NAV_BTN_CLS + " end-auto start-0"}
          onClick={goToPrev}
          disabled={!hasPrevForNav}
          aria-label="استوری قبل"
          title="استوری قبل"
        >
          <span className="text-5xl font-light leading-none" aria-hidden>‹</span>
        </button>
        <button
          type="button"
          className={NAV_BTN_CLS + " start-auto end-0"}
          onClick={goToNext}
          aria-label={hasNextForNav ? "استوری بعد" : "بستن و بازگشت"}
          title={hasNextForNav ? "استوری بعد" : "بستن"}
        >
          <span className="text-5xl font-light leading-none" aria-hidden>›</span>
        </button>
        <div
          className="relative z-[1] flex flex-col flex-1 w-full min-h-0 min-[769px]:max-w-[400px] min-[769px]:flex-[0_1_auto] min-[769px]:max-h-[min(88vh,720px)] min-[769px]:aspect-[9/16] min-[769px]:self-center"
          ref={canvasFrameRef}
        >
          <StoryAuthorBar story={authorDisplayStory} onAuthorClick={handleStoryAuthorClick} />
          {slideLayers ? (
            <div className="relative flex-1 w-full min-h-0 overflow-hidden">
              <div className={classNames(SLIDE_LAYER_BASE_CLS, SLIDE_LAYER_CLS[`out-${slideLayers.direction}`])}>
                <StoryCanvas
                  story={slideLayers.outgoing}
                  loadedImageUrls={loadedImageUrls}
                  onImageLoad={handleStoryImageLoad}
                  onButtonClick={handleStoryButtonClick}
                />
              </div>
              <div className={classNames(SLIDE_LAYER_BASE_CLS, SLIDE_LAYER_CLS[`in-${slideLayers.direction}`])}>
                <StoryCanvas
                  story={slideLayers.incoming}
                  loadedImageUrls={loadedImageUrls}
                  onImageLoad={handleStoryImageLoad}
                  onButtonClick={handleStoryButtonClick}
                />
              </div>
            </div>
          ) : (
            <StoryCanvas
              story={story}
              loadedImageUrls={loadedImageUrls}
              onImageLoad={handleStoryImageLoad}
              onButtonClick={handleStoryButtonClick}
            />
          )}
        </div>
      </div>
    </div>
  );
}
