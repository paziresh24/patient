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
import "./StoriesStrip.css";
import { STORIES_ENABLED } from "../constants/features";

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
    <div className="stories-strip" dir="rtl">
      <div className="stories-strip-inner">
        {canPost && (
          <div
            className={`stories-strip-item stories-strip-add${myStoryEntry ? " stories-strip-add--active" : ""}`}
          >
            <div className="stories-strip-add-outer-wrap">
              <button
                type="button"
                className="stories-strip-add-view"
                onClick={() => {
                  if (myStoryEntry?.entryStoryId) {
                    navigate(`/stories/${myStoryEntry.entryStoryId}`, { state: { storyListFromStrip: stories } });
                    return;
                  }
                  navigate("/stories/create");
                }}
                aria-label={myStoryEntry ? "مشاهده استوری من" : "افزودن استوری"}
              >
                <div className={["stories-strip-add-outer", storyRingWrapClass(myStoryEntry && !myStoryEntry.seen ? "unseen" : "seen")].filter(Boolean).join(" ")}>
                  <div className="stories-strip-add-avatar-wrap">
                    <UserAvatar
                      className="stories-strip-avatar"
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
                  className="stories-strip-add-plus"
                  onClick={() => navigate("/stories/create")}
                  aria-label="افزودن استوری جدید"
                >
                  <span className="stories-strip-add-plus-badge" aria-hidden>
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14" fill="none">
                      <path d="M7 2.5v9M2.5 7h9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </span>
                </button>
              )}
            </div>
            <span className="stories-strip-label">استوری من</span>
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
              className={`stories-strip-item${a.seen ? " stories-strip-item--seen" : ""}`}
              onClick={() => navigate(`/stories/${a.entryStoryId}`, { state: { storyListFromStrip: stories } })}
              aria-label={label}
            >
              <div className={storyRingWrapClass(a.seen ? "seen" : "unseen")}>
                <UserAvatar
                  className="stories-strip-avatar"
                  remoteId={a.author_remote_id}
                  fullName={a.author_full_name}
                  avatarUrl={avatarUrl}
                  style={{ width: 48, height: 48, fontSize: 18 }}
                />
              </div>
              <span className="stories-strip-label">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
