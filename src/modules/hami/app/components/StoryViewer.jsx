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
import { Button, Menu, ActionIcon, Modal } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import UserAvatar from "./UserAvatar";
import { storyRingWrapClass } from "../utils/storyRingClass";
import "./StoryViewer.css";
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
      className:
        "story-viewer-progress-segment-fill story-viewer-progress-segment-fill--completing",
      style: {
        transform: `scaleX(${completingAnim.toScale})`,
        transition: `transform ${STORY_PROGRESS_COMPLETE_MS}ms ease-out`,
        animation: "none",
      },
    };
  }
  if (isPast) {
    return {
      className: "story-viewer-progress-segment-fill",
      style: { transform: "scaleX(1)", animation: "none" },
    };
  }
  if (isCurrent) {
    return {
      className: `story-viewer-progress-segment-fill${paused ? "" : " story-viewer-progress-segment-fill--active"}`,
      style: { animationDuration: `${durationMs / 1000}s` },
    };
  }
  return {
    className: "story-viewer-progress-segment-fill",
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
  const cls = [
    "story-viewer__text-block",
    bold && "story-viewer__text-block--bold",
    center && "story-viewer__text-block--center",
    `story-viewer__text-block--${size}`,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div key={i} className={cls}>
      <span>{text}</span>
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
      className="story-viewer__author story-viewer__author--fixed"
      onPointerDown={stopBubble}
      onPointerUp={stopBubble}
      onClick={handleAuthorClick}
      aria-label={`پروفایل ${story.author_full_name || "فرستنده"}`}
    >
      <UserAvatar
        className="story-viewer__author-avatar"
        remoteId={story.author_remote_id}
        fullName={story.author_full_name || String(story.author_remote_id)}
        avatarUrl={`https://pic.paziresh24.com/api/image/${story.author_remote_id}`}
        style={{ width: 32, height: 32, fontSize: 12 }}
      />
      {story.author_full_name && (
        <span className="story-viewer__author-name">{story.author_full_name}</span>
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
    <div className={`story-viewer__canvas story-viewer__canvas--bg-${background}`}>
      {imageUrl && (
        <div
          className={`story-viewer__canvas-image${imageReady ? " story-viewer__canvas-image--ready" : " story-viewer__canvas-image--loading"}`}
        >
          <div
            className="story-viewer__canvas-image-bg"
            style={{ backgroundImage: `url(${imageUrl})` }}
            aria-hidden
          />
          <img
            src={imageUrl}
            alt=""
            onLoad={() => onImageLoad(story.id, imageUrl)}
          />
        </div>
      )}
      <div className="story-viewer__canvas-body">
        <div className="story-viewer__canvas-texts">
          {textBlocks.map(renderStoryTextBlock)}
        </div>
        {hasButton && buttonDisplayLabel && (
          <button
            type="button"
            className="story-viewer__canvas-button-pill"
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
        notifications.show({ message: "خطا در به‌روزرسانی نمایش استوری", color: "red" });
      });
  };

  const handleDelete = () => {
    if (!story?.id || (!isAuthor && !isAdmin)) return;
    if (!window.confirm("آیا از حذف این استوری اطمینان دارید؟")) return;
    deleteStory(story.id)
      .then(() => {
        notifications.show({ message: "استوری حذف شد", color: "green" });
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
      .catch(() => notifications.show({ message: "خطا در حذف استوری", color: "red" }));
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
        notifications.show({ message: "خطا در دریافت وضعیت بلاک", color: "red" });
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
      notifications.show({ message: "لطفاً دلیل بلاک را بنویسید", color: "orange" });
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
      notifications.show({
        message:
          deletedCount > 0
            ? `کاربر بلاک شد و ${deletedCount} استوری فعال حذف شد`
            : "کاربر از انتشار استوری بلاک شد",
        color: "green",
      });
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
      notifications.show({ message: toUserMessage(err?.message, "خطا در بلاک کردن"), color: "red" });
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
      notifications.show({ message: "بلاک برداشته شد", color: "green" });
      closeStoryPostBlockModal();
    } catch (err) {
      notifications.show({ message: toUserMessage(err?.message, "خطا در برداشتن بلاک"), color: "red" });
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
      .catch(() => notifications.show({ message: "خطا در ثبت لایک", color: "red" }));
  };

  const handleLikeCountClick = () => {
    if (!story?.id || !isAuthor) return;
    setIsLikersModalOpen(true);
    setLikersLoading(true);
    setLikers([]);
    setLikerStoryStates({});
    fetchStoryLikers(story.id)
      .then(setLikers)
      .catch(() => notifications.show({ message: "خطا در دریافت لایک‌کنندگان", color: "red" }))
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
      <div className="story-viewer story-viewer--loading">
        <div className="story-viewer-close" role="button" onClick={() => navigate(-1)} tabIndex={0} aria-label="بستن">
          ×
        </div>
        <div className="story-viewer-spinner" aria-label="در حال بارگذاری" />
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
      <div className="story-viewer story-viewer--error">
        <div className="story-viewer-close" role="button" onClick={() => navigate(-1)} tabIndex={0} aria-label="بستن">
          ×
        </div>
        <div className="story-viewer-error-card">
          <span className="story-viewer-error-emoji" aria-hidden>
            {isConnectionError ? "📡" : "😕"}
          </span>
          <h2 className="story-viewer-error-title">
            {isConnectionError ? "قطع شدیم" : "نشد بارگذاری"}
          </h2>
          <p className="story-viewer-error-text">
            {isConnectionError
              ? "یه لحظه صبر کن و دوباره امتحان کن."
              : "استوری پیدا نشد یا در بارگذاریش مشکلی پیش اومد."}
          </p>
          <button
            type="button"
            className="story-viewer-error-back"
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

  return (
    <div
      className={`story-viewer${paused ? " story-viewer--paused" : ""}${isSliding ? " story-viewer--sliding" : ""}`}
      dir="rtl"
      style={{ "--story-slide-duration": `${STORY_SLIDE_MS}ms` }}
    >
      <div
        className="story-viewer-progress-wrap"
        role="presentation"
        aria-hidden
      >
        {playlistActive && storyPlaylist ? (
          storyPlaylist.map((sid, idx) => {
            const isPast = idx < currentPlaylistIndex;
            const isCurrent = idx === currentPlaylistIndex;
            const fillProps = getSegmentFillProps({
              segmentKey: String(sid),
              isPast,
              isCurrent,
              paused,
              durationMs: STORY_DURATION_MS,
              completingAnim,
            });
            return (
              <div key={sid} className="story-viewer-progress-segment">
                <div className="story-viewer-progress-segment-track">
                  <div
                    className={fillProps.className}
                    style={fillProps.style}
                  />
                </div>
              </div>
            );
          })
        ) : authorStories.length > 0 ? (
          authorStories.map((s, idx) => {
            const isPast = idx < currentIndexInAuthor;
            const isCurrent = idx === currentIndexInAuthor;
            const fillProps = getSegmentFillProps({
              segmentKey: String(s.id),
              isPast,
              isCurrent,
              paused,
              durationMs: STORY_DURATION_MS,
              completingAnim,
            });
            return (
              <div key={s.id} className="story-viewer-progress-segment">
                <div className="story-viewer-progress-segment-track">
                  <div
                    className={fillProps.className}
                    style={fillProps.style}
                  />
                </div>
              </div>
            );
          })
        ) : (
          <div className="story-viewer-progress-segment">
            <div className="story-viewer-progress-segment-track">
              <div
                className="story-viewer-progress-segment-fill story-viewer-progress-segment-fill--active"
                style={{ animationDuration: `${STORY_DURATION_MS / 1000}s` }}
              />
            </div>
          </div>
        )}
      </div>
      <div className="story-viewer-close" role="button" onClick={() => navigate(-1)} tabIndex={0} aria-label="بستن">
        ×
      </div>
      <Modal
        opened={isVisibilityInfoOpen}
        onClose={() => setIsVisibilityInfoOpen(false)}
        title={
          currentVisibilityMode === "public"
            ? "نمایش به همه"
            : currentVisibilityMode === "doctors"
              ? "فقط پزشکان"
              : "فقط مخاطبین"
        }
        centered
      >
        <p>
          {currentVisibilityMode === "public"
            ? "این استوری برای همهٔ کاربران پلتفرم قابل مشاهده است."
            : currentVisibilityMode === "doctors"
              ? "این استوری فقط برای کاربرانی نمایش داده می‌شود که امکان گذاشتن استوری دارند (پزشکان)."
              : "این استوری تنها به کاربرانی نمایش داده می‌شود که گفتگوی مشترکی با شما داشته‌اند. استوری‌های دارای محتوای آموزشی و جذاب برای همگان شانس بیشتری برای نمایش به همه کاربران دارند."}
        </p>
      </Modal>
      <Modal
        opened={isLikersModalOpen}
        onClose={() => setIsLikersModalOpen(false)}
        title="لایک‌کنندگان"
        centered
      >
        {likersLoading ? (
          <p className="story-viewer-likers-loading">در حال بارگذاری…</p>
        ) : likers.length === 0 ? (
          <p className="story-viewer-likers-empty">هنوز کسی لایک نکرده است.</p>
        ) : (
          <ul className="story-viewer-likers-list">
            {likers.map((u) => {
              const ring = getLikerStoryRing(u.remote_id);
              const likerPic = u.remote_id != null
                ? `https://pic.paziresh24.com/api/image/${u.remote_id}`
                : null;
              const wrapClass = storyRingWrapClass(ring, "story-viewer-liker-avatar-wrap");
              return (
                <li key={u.remote_id}>
                  <button
                    type="button"
                    className="story-viewer-liker-row"
                    onClick={() => handleLikerClick(u)}
                    aria-label={u.full_name}
                  >
                    <div className={wrapClass}>
                      <UserAvatar
                        className="story-viewer-liker-avatar"
                        remoteId={u.remote_id}
                        fullName={u.full_name}
                        avatarUrl={likerPic}
                        style={{ width: 40, height: 40, fontSize: 14 }}
                      />
                      {isOnline(u.remote_id) && <span className="avatar-online-dot" aria-hidden />}
                    </div>
                    <span className="story-viewer-liker-name">{u.full_name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Modal>
      <Modal
        opened={isStoryPostBlockModalOpen}
        onClose={closeStoryPostBlockModal}
        centered
        dir="rtl"
        withCloseButton={false}
        padding={0}
        radius="lg"
        size="md"
        classNames={{
          content: "story-block-modal__content",
          body: "story-block-modal__body",
          overlay: "story-block-modal__overlay",
        }}
      >
        {storyPostBlockLoading ? (
          <div className="story-block-modal">
            <div className="story-block-modal__loading">در حال بارگذاری…</div>
          </div>
        ) : (
          <div className="story-block-modal">
            <header className="story-block-modal__header">
              <div className="story-block-modal__header-main">
                <span className="story-block-modal__icon" aria-hidden>
                  <IconBlockBan />
                </span>
                <div className="story-block-modal__titles">
                  <h2 className="story-block-modal__title">بلاک انتشار استوری</h2>
                  <p className="story-block-modal__subtitle">
                    {story?.author_full_name
                      ? `محدود کردن ${story.author_full_name}`
                      : "محدود کردن انتشار استوری این کاربر"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="story-block-modal__close"
                onClick={closeStoryPostBlockModal}
                aria-label="بستن"
              >
                ×
              </button>
            </header>

            {authorStoryPostBlocked && authorStoryPostBlock?.reason && (
              <div className="story-block-modal__active">
                <span className="story-block-modal__active-label">بلاک فعال</span>
                <p className="story-block-modal__active-reason">{authorStoryPostBlock.reason}</p>
              </div>
            )}

            <label className="story-block-modal__field">
              <span className="story-block-modal__label">توضیح برای کاربر</span>
              <span className="story-block-modal__hint">
                این متن هنگام افزودن استوری به کاربر نمایش داده می‌شود
              </span>
              <textarea
                className="story-block-modal__textarea"
                value={blockReasonDraft}
                onChange={(e) => setBlockReasonDraft(e.currentTarget.value)}
                rows={4}
                maxLength={1000}
                placeholder="مثلاً: به‌خاطر نقض قوانین تصاویر…"
              />
            </label>

            <div className="story-block-modal__field">
              <span className="story-block-modal__label">مدت بلاک</span>
              <div className="story-block-modal__durations" role="radiogroup" aria-label="مدت بلاک">
                {STORY_POST_BLOCK_DURATION_OPTIONS.map((opt) => {
                  const selected = blockDurationDraft === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`story-block-modal__duration${selected ? " story-block-modal__duration--selected" : ""}${opt.value === "permanent" ? " story-block-modal__duration--permanent" : ""}`}
                      onClick={() => setBlockDurationDraft(opt.value)}
                    >
                      <span className="story-block-modal__duration-label">{opt.label}</span>
                      <span className="story-block-modal__duration-hint">{opt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="story-block-modal__checkbox-row">
              <input
                type="checkbox"
                className="story-block-modal__checkbox-input"
                checked={blockDeleteStoriesDraft}
                onChange={(e) => setBlockDeleteStoriesDraft(e.currentTarget.checked)}
              />
              <span className="story-block-modal__checkbox-box" aria-hidden />
              <span className="story-block-modal__checkbox-text">
                <span className="story-block-modal__checkbox-title">حذف همه استوری‌های فعال</span>
                <span className="story-block-modal__checkbox-hint">
                  استوری‌های در حال نمایش این کاربر همزمان با بلاک پاک می‌شوند
                </span>
              </span>
            </label>

            <footer className="story-block-modal__footer">
              {authorStoryPostBlocked ? (
                <button
                  type="button"
                  className="story-block-modal__btn story-block-modal__btn--ghost"
                  disabled={storyPostBlockSaving}
                  onClick={handleRemoveStoryPostBlock}
                >
                  برداشتن بلاک
                </button>
              ) : (
                <button
                  type="button"
                  className="story-block-modal__btn story-block-modal__btn--ghost"
                  onClick={closeStoryPostBlockModal}
                >
                  انصراف
                </button>
              )}
              <button
                type="button"
                className="story-block-modal__btn story-block-modal__btn--danger"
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
          </div>
        )}
      </Modal>
      <div className="story-viewer-bottom-bar">
        {(isAuthor || isAdmin) && (
          <div className="story-viewer-actions-bar">
            {isAuthor && (
              <span
                className={`story-viewer-visibility-badge story-viewer-visibility-badge--${currentVisibilityMode}`}
                title={
                  currentVisibilityMode === "public"
                    ? "نمایش به همه — کلیک برای توضیح"
                    : currentVisibilityMode === "doctors"
                      ? "فقط پزشکان — کلیک برای توضیح"
                      : "فقط مخاطبین — کلیک برای توضیح"
                }
                role="button"
                tabIndex={0}
                onClick={() => setIsVisibilityInfoOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setIsVisibilityInfoOpen(true);
                  }
                }}
                aria-label={
                  currentVisibilityMode === "public"
                    ? "نمایش به همه"
                    : currentVisibilityMode === "doctors"
                      ? "فقط پزشکان"
                      : "فقط مخاطبین"
                }
              >
                {currentVisibilityMode === "public" ? <IconGlobe /> : <IconUsers />}
              </span>
            )}
            <button
              type="button"
              className="story-viewer-view-count"
              onClick={() => {
                const count = typeof story.view_count === "number" ? story.view_count : 0;
                notifications.show({
                  message: `استوری شما ${count} بار دیده شده است`,
                  color: "gray",
                  autoClose: 3000,
                });
              }}
              title="تعداد بینندگان"
              aria-label="تعداد بینندگان"
            >
              <span className="story-viewer-view-count-num">{typeof story.view_count === "number" ? story.view_count : 0}</span>
              <span className="story-viewer-view-count-icon" aria-hidden><IconEye /></span>
            </button>
            {isAdmin && (
              <>
                <Menu position="bottom-end" shadow="md" width={220}>
                  <Menu.Target>
                    <Button
                      size="xs"
                      variant="filled"
                      className={`story-viewer-action-btn story-viewer-action-btn--visibility-menu story-viewer-action-btn--visibility-menu-${currentVisibilityMode}`}
                    >
                      {visibilityLabelMap[currentVisibilityMode] || "حالت نمایش"}
                    </Button>
                  </Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Item
                      onClick={() => handleSetVisibility("public")}
                      className={`story-viewer-visibility-option story-viewer-visibility-option--public${currentVisibilityMode === "public" ? " story-viewer-visibility-option--active" : ""}`}
                      rightSection={currentVisibilityMode === "public" ? <IconCheck /> : null}
                    >
                      نمایش برای همه
                    </Menu.Item>
                    <Menu.Item
                      onClick={() => handleSetVisibility("contacts")}
                      className={`story-viewer-visibility-option story-viewer-visibility-option--contacts${currentVisibilityMode === "contacts" ? " story-viewer-visibility-option--active" : ""}`}
                      rightSection={currentVisibilityMode === "contacts" ? <IconCheck /> : null}
                    >
                      فقط مخاطبین
                    </Menu.Item>
                    <Menu.Item
                      onClick={() => handleSetVisibility("doctors")}
                      className={`story-viewer-visibility-option story-viewer-visibility-option--doctors${currentVisibilityMode === "doctors" ? " story-viewer-visibility-option--active" : ""}`}
                      rightSection={currentVisibilityMode === "doctors" ? <IconCheck /> : null}
                    >
                      نمایش برای پزشکان
                    </Menu.Item>
                  </Menu.Dropdown>
                </Menu>
              </>
            )}
            <Menu position="bottom-end" shadow="md" width={200}>
              <Menu.Target>
                <ActionIcon
                  variant="filled"
                  color="dark"
                  size="lg"
                  className="story-viewer-menu-trigger"
                  aria-label="منوی استوری"
                >
                  <IconDotsVertical />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                {isAuthor && (
                  <Menu.Item onClick={() => navigate("/stories/create")}>
                    افزودن استوری جدید
                  </Menu.Item>
                )}
                {isAdmin && Number(story?.author_remote_id) > 0 && (
                  <Menu.Item color="orange" onClick={openStoryPostBlockModal}>
                    بلاک انتشار استوری
                  </Menu.Item>
                )}
                <Menu.Item color="red" onClick={handleDelete}>
                  حذف استوری
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </div>
        )}
        <div className="story-viewer__like-bar">
          {isAuthor ? (
            <button
              type="button"
              className="story-viewer__like-count-trigger"
              onClick={handleLikeCountClick}
              title="مشاهده لایک‌کنندگان"
              aria-label="تعداد لایک‌ها"
            >
              <span className="story-viewer__like-count-num">{typeof story.like_count === "number" ? story.like_count : 0}</span>
              <span className="story-viewer__like-count-icon" aria-hidden><IconHeart filled /></span>
            </button>
          ) : (
            <button
              type="button"
              className={`story-viewer__like-btn${story.viewer_has_liked ? " story-viewer__like-btn--liked" : ""}`}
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
        <div className="story-viewer-pause-icon" aria-hidden>
          <IconPause />
        </div>
      )}
      <div
        ref={canvasWrapRef}
        className="story-viewer__canvas-wrap"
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
          className="story-viewer__nav story-viewer__nav--prev"
          onClick={goToPrev}
          disabled={!hasPrevForNav}
          aria-label="استوری قبل"
          title="استوری قبل"
        >
          <span className="story-viewer__nav-icon" aria-hidden>‹</span>
        </button>
        <button
          type="button"
          className="story-viewer__nav story-viewer__nav--next"
          onClick={goToNext}
          aria-label={hasNextForNav ? "استوری بعد" : "بستن و بازگشت"}
          title={hasNextForNav ? "استوری بعد" : "بستن"}
        >
          <span className="story-viewer__nav-icon" aria-hidden>›</span>
        </button>
        <div className="story-viewer__canvas-frame" ref={canvasFrameRef}>
          <StoryAuthorBar story={authorDisplayStory} onAuthorClick={handleStoryAuthorClick} />
          {slideLayers ? (
            <div className="story-viewer__slide-stage">
              <div className={`story-viewer__slide-layer story-viewer__slide-layer--out-${slideLayers.direction}`}>
                <StoryCanvas
                  story={slideLayers.outgoing}
                  loadedImageUrls={loadedImageUrls}
                  onImageLoad={handleStoryImageLoad}
                  onButtonClick={handleStoryButtonClick}
                />
              </div>
              <div className={`story-viewer__slide-layer story-viewer__slide-layer--in-${slideLayers.direction}`}>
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
