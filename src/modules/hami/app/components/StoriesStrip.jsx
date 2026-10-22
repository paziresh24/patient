/**
 * Horizontal strip of unseen stories + "Add story" when user can post.
 * آواتار کاربران از مسیر مستقیم pic.paziresh24.com استفاده می‌کند.
 */

import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useCurrentUser } from "../context/CurrentUserContext";
import { useStories } from "../context/StoriesContext";
import UserAvatar from "./UserAvatar";
import { storyRingWrapClass } from "../utils/storyRingClass";
import { isBrowserOffline } from "../utils/offline";
import StoriesStripSkeleton from "./skeleton/StoriesStripSkeleton";
import cn from "@/common/utils/classNames";
import { STORIES_ENABLED } from "../constants/features";

const ITEM_CLASS =
  "flex shrink-0 min-w-16 cursor-pointer flex-col items-center gap-1 rounded-[14px] border border-transparent bg-transparent p-[5px] transition duration-200 [-webkit-tap-highlight-color:transparent] hover:border-black/5 hover:bg-slate-50 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] active:scale-[0.97]";
const LABEL_CLASS =
  "max-w-16 truncate text-[10px] font-semibold leading-tight text-slate-500";

export default function StoriesStrip() {
  if (!STORIES_ENABLED) return null;
  return <StoriesStripContent />;
}

function StoriesStripContent() {
  const navigate = useNavigate();
  const { remoteId: currentUserRemoteId } = useCurrentUser();
  const { stories, canPost, loading, loaded } = useStories();
  const [avatarImages, setAvatarImages] = useState({});

  const authorsList = useMemo(() => {
    const byAuthor = {};
    const authorOrder = [];
    stories.forEach((s) => {
      const aid = s.author_remote_id;
      if (aid == null) return;
      if (!byAuthor[aid]) {
        byAuthor[aid] = [];
        authorOrder.push(aid);
      }
      byAuthor[aid].push(s);
    });
    return authorOrder.map((authorId) => {
      const authorStories = byAuthor[authorId] || [];
      const sorted = [...authorStories].sort(
        (a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0)
      );
      const firstUnseen = sorted.find((s) => s.seen_by_viewer === false);
      const entryStoryId = firstUnseen ? firstUnseen.id : (sorted[0]?.id ?? null);
      const seen = authorStories.every((s) => s.seen_by_viewer === true);
      const first = sorted[0];
      const entryStory = sorted.find((s) => s.id === entryStoryId) || first;
      return {
        author_remote_id: Number(authorId),
        author_full_name: first?.author_full_name || `کاربر ${authorId}`,
        entryStoryId,
        seen,
        storyCount: sorted.length,
        is_public: entryStory?.is_public ?? first?.is_public,
      };
    });
  }, [stories]);

  const myStoryEntry = useMemo(() => {
    if (currentUserRemoteId == null) return null;
    return authorsList.find(
      (a) => Number(a.author_remote_id) === Number(currentUserRemoteId)
    ) || null;
  }, [authorsList, currentUserRemoteId]);

  const otherAuthors = useMemo(() => {
    if (currentUserRemoteId == null) return authorsList;
    return authorsList.filter(
      (a) => Number(a.author_remote_id) !== Number(currentUserRemoteId)
    );
  }, [authorsList, currentUserRemoteId]);

  useEffect(() => {
    if (isBrowserOffline()) return;
    if (!authorsList.length) return;
    setAvatarImages((prev) => {
      const next = { ...prev };
      authorsList.forEach((a) => {
        if (!a.author_remote_id) return;
        if (next[a.author_remote_id] === undefined || !next[a.author_remote_id]) {
          next[a.author_remote_id] = `https://pic.paziresh24.com/api/image/${a.author_remote_id}`;
        }
      });
      return next;
    });
  }, [authorsList]);

  if (loading && !loaded) {
    return <StoriesStripSkeleton />;
  }

  if (!canPost && authorsList.length === 0) return null;

  return (
    <div className="stories-strip m-0 w-full shrink-0 bg-transparent pb-1.5" dir="rtl">
      <div className="stories-strip-inner flex gap-2.5 overflow-x-auto border-b border-black/[0.06] bg-white px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&_.hami-story-ring>:not(.avatar-online-dot)]:border-2 [&_.hami-story-ring>:not(.avatar-online-dot)]:[--hami-story-ring-inner-edge:#ffffff]">
        {canPost && (
          <div
            className={ITEM_CLASS + " relative"}
          >
            <div className="relative flex items-center justify-center">
              <button
                type="button"
                className="rounded-full border-none bg-transparent p-0 leading-[0] transition-transform duration-150 hover:scale-[1.02] active:scale-[0.97]"
                onClick={() => {
                  if (myStoryEntry?.entryStoryId) {
                    navigate(`/stories/${myStoryEntry.entryStoryId}`, { state: { storyListFromStrip: stories } });
                    return;
                  }
                  navigate("/stories/create");
                }}
                aria-label={myStoryEntry ? "مشاهده استوری من" : "افزودن استوری"}
              >
                <div className={storyRingWrapClass(
                  myStoryEntry && !myStoryEntry.seen ? "unseen" : "seen",
                  "!relative [&.hami-story-ring--seen]:bg-gradient-to-br [&.hami-story-ring--seen]:from-slate-100 [&.hami-story-ring--seen]:to-slate-200"
                )}>
                  <div className="size-12 overflow-hidden rounded-full bg-white shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
                    <UserAvatar
                      remoteId={currentUserRemoteId}
                      fullName="استوری من"
                      avatarUrl={
                        currentUserRemoteId != null
                          ? (avatarImages[currentUserRemoteId] ?? `https://pic.paziresh24.com/api/image/${currentUserRemoteId}`)
                          : null
                      }
                      style={{ width: 48, height: 48, fontSize: 18 }}
                    />
                  </div>
                </div>
              </button>
              {myStoryEntry && (
                <button
                  type="button"
                  className="group/plus absolute -bottom-4 -start-[18px] z-[2] flex size-11 items-center justify-center border-none bg-transparent p-0 [-webkit-tap-highlight-color:transparent]"
                  onClick={() => navigate("/stories/create")}
                  aria-label="افزودن استوری جدید"
                >
                  <span className="pointer-events-none flex size-[26px] shrink-0 items-center justify-center rounded-full border-2 border-white/85 bg-gradient-to-br from-[#4f73fc] to-primary text-white shadow-[0_2px_8px_rgba(56,97,251,0.28),inset_0_1px_0_rgba(255,255,255,0.35)] transition duration-150 group-hover/plus:brightness-[1.06] group-active/plus:scale-[0.94] group-active/plus:brightness-[1.06]" aria-hidden>
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14" fill="none">
                      <path d="M7 2.5v9M2.5 7h9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </span>
                </button>
              )}
            </div>
            <span className={LABEL_CLASS}>استوری من</span>
          </div>
        )}
        {otherAuthors.map((a) => {
          const label = a.author_full_name;
          const avatarUrl =
            avatarImages[a.author_remote_id] ??
            `https://pic.paziresh24.com/api/image/${a.author_remote_id}`;
          if (!a.entryStoryId) return null;
          return (
            <button
              key={a.author_remote_id}
              type="button"
              className={cn(ITEM_CLASS, a.seen && "[&>span]:text-slate-400")}
              onClick={() => navigate(`/stories/${a.entryStoryId}`, { state: { storyListFromStrip: stories } })}
              aria-label={label}
            >
              <div className={storyRingWrapClass(a.seen ? "seen" : "unseen")}>
                <UserAvatar
                  remoteId={a.author_remote_id}
                  fullName={a.author_full_name}
                  avatarUrl={avatarUrl}
                  style={{ width: 48, height: 48, fontSize: 18 }}
                />
              </div>
              <span className={LABEL_CLASS}>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
