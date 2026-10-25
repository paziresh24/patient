/**
 * صفحه‌ی خبرها: فهرست اطلاعیه‌های پذیرش۲۴ که برای این کاربر منتشر شده.
 * با باز شدن هر کارت، علامتِ خوانده‌شده برای آن ثبت می‌شود.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "../router";
import { deleteAnnouncement, fetchAnnouncements, fetchCanWriteAnnouncement, markAnnouncementRead } from "../api/announcements";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
import Paziresh24Logo from "./icons/Paziresh24Logo";
import AnnouncementReactions from "./AnnouncementReactions";
import "./AnnouncementsPage.css";

function ShareIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

// خودِ متن و عکس اطلاعیه به اشتراک گذاشته می‌شود، نه لینک صفحه (صفحه برای غیرعضو باز نمی‌شود).
async function shareAnnouncement(item) {
  const text = `${item.title}\n\n${item.body}\n\nپذیرش۲۴`;
  let files;
  if (item.image_url) {
    try {
      const res = await fetch(item.image_url);
      const blob = await res.blob();
      const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
      files = [new File([blob], `paziresh24-${item.id}.${ext}`, { type: blob.type || "image/jpeg" })];
    } catch {
      files = undefined;
    }
  }
  if (navigator.share) {
    try {
      if (files && navigator.canShare?.({ files, text })) {
        await navigator.share({ title: item.title, text, files });
      } else {
        await navigator.share({ title: item.title, text });
      }
      return;
    } catch (err) {
      if (err?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    showSuccessToast("متن اطلاعیه کپی شد.");
  } catch {
    showErrorToast("اشتراک‌گذاری روی این دستگاه ممکن نشد.");
  }
}

function formatDateFa(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" });
  } catch {
    return "";
  }
}

const AUDIENCE_LABEL = {
  all: "برای همه",
  doctors: "برای درمانگران",
  patients: "برای کاربران",
};

export default function AnnouncementsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [canWrite, setCanWrite] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [myRemoteId, setMyRemoteId] = useState(null);
  const [menuFor, setMenuFor] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchAnnouncements()
      .then((list) => {
        if (cancelled) return;
        setItems(list);
        const unseen = list.filter((a) => !a.seen_by_viewer);
        unseen.forEach((a) => markAnnouncementRead(a.id).catch(() => {}));
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || "دریافت اطلاعیه‌ها ناموفق بود.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    fetchCanWriteAnnouncement()
      .then((data) => {
        if (cancelled) return;
        setCanWrite(!!data.can_write);
        setIsAdmin(!!data.is_admin);
        setMyRemoteId(data.remote_id ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleReactionChange = (itemId, updatedReactions) => {
    setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, reactions: updatedReactions } : it)));
  };

  const canManage = (item) => isAdmin || (myRemoteId != null && Number(item.author_remote_id) === Number(myRemoteId));

  const handleDelete = async (item) => {
    setMenuFor(null);
    if (!window.confirm("این اطلاعیه برای همه حذف شود؟")) return;
    try {
      await deleteAnnouncement(item.id);
      setItems((prev) => prev.filter((it) => it.id !== item.id));
      showSuccessToast("اطلاعیه حذف شد.");
    } catch (err) {
      showErrorToast(err?.message || "حذف اطلاعیه ناموفق بود.");
    }
  };

  return (
    <div className="announcements-page" dir="rtl" onClick={() => menuFor && setMenuFor(null)}>
      <header className="announcements-page__header">
        <button type="button" className="announcements-page__back" onClick={() => navigate(-1)} aria-label="بازگشت">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <span className="announcements-page__title">اطلاع‌رسانی پذیرش۲۴</span>
        <div className="announcements-page__header-actions">
          {isAdmin && (
            <button
              type="button"
              className="announcements-page__manage-btn"
              onClick={() => navigate("/chats/announcements/manage")}
              title="صف تأیید و نویسنده‌ها"
            >
              مدیریت
            </button>
          )}
          {canWrite && (
            <button
              type="button"
              className="announcements-page__compose-btn"
              onClick={() => navigate("/chats/announcements/create")}
            >
              + اطلاعیه تازه
            </button>
          )}
        </div>
      </header>

      {loading && <p className="announcements-page__hint">در حال بارگذاری...</p>}
      {error && <p className="announcements-page__error">{error}</p>}
      {!loading && !error && items.length === 0 && (
        <p className="announcements-page__hint">هنوز اطلاعیه‌ای منتشر نشده.</p>
      )}

      <div className="announcements-page__feed">
        {items.map((item) => (
          <article key={item.id} className="announcement-post">
            <div className="announcement-post__top">
              <span className="announcement-post__logo">
                <Paziresh24Logo size={16} />
              </span>
              <b className="announcement-post__author">پذیرش۲۴</b>
              <span className="announcement-post__verify" aria-hidden>
                ✔
              </span>
              <span className="announcement-post__chip">{AUDIENCE_LABEL[item.audience] || item.audience}</span>
              {canManage(item) && (
                <div className="announcement-post__menu">
                  <button
                    type="button"
                    className="announcement-post__menu-btn"
                    aria-label="گزینه‌ها"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuFor(menuFor === item.id ? null : item.id);
                    }}
                  >
                    ⋮
                  </button>
                  {menuFor === item.id && (
                    <div className="announcement-post__menu-list" onClick={(e) => e.stopPropagation()}>
                      <button type="button" onClick={() => navigate("/chats/announcements/create", { state: { edit: item } })}>
                        ویرایش
                      </button>
                      <button type="button" className="is-danger" onClick={() => handleDelete(item)}>
                        حذف
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
            <p className="announcement-post__title">{item.title}</p>
            <p className="announcement-post__body">{item.body}</p>
            {item.image_url && (
              <a href={item.image_url} target="_blank" rel="noopener noreferrer">
                <img className="announcement-post__image" src={item.image_url} alt="" loading="lazy" />
              </a>
            )}
            <div className="announcement-post__foot">
              <div className="announcement-post__meta">
                <span className="announcement-post__time">{formatDateFa(item.published_at)}</span>
                <span className="announcement-post__views">👁 {Number(item.view_count || 0).toLocaleString("fa-IR")}</span>
              </div>
              <div className="announcement-post__actions">
                <AnnouncementReactions
                  announcementId={item.id}
                  reactions={item.reactions}
                  onChange={(updated) => handleReactionChange(item.id, updated)}
                />
                <button
                  type="button"
                  className="announcement-post__share-btn"
                  onClick={() => shareAnnouncement(item)}
                  aria-label="اشتراک‌گذاری"
                  title="اشتراک‌گذاری"
                >
                  <ShareIcon />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
