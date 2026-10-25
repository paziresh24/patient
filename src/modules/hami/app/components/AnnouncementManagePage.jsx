/**
 * صفحه‌ی مدیریت اطلاعیه (ادمین): صف تأیید اطلاعیه‌های نویسنده‌های تیم + فهرست
 * نویسنده‌ها (افزودن با شماره موبایل، حذف).
 */
import { useEffect, useState } from "react";
import { useNavigate } from "../router";
import {
  fetchPendingAnnouncements,
  approveAnnouncement,
  rejectAnnouncement,
  fetchAnnouncementAuthors,
  addAnnouncementAuthor,
  removeAnnouncementAuthor,
  fetchCanWriteAnnouncement,
} from "../api/announcements";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
import "./AnnouncementManagePage.css";

export default function AnnouncementManagePage() {
  const navigate = useNavigate();
  const [permission, setPermission] = useState(null); // { can_write, is_admin, needs_approval }
  const isAdmin = !!permission?.is_admin;
  const [pending, setPending] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [mobileInput, setMobileInput] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [addingAuthor, setAddingAuthor] = useState(false);

  function reloadPending() {
    fetchPendingAnnouncements()
      .then(setPending)
      .catch(() => {});
  }

  function reloadAuthors() {
    fetchAnnouncementAuthors()
      .then(setAuthors)
      .catch(() => {});
  }

  useEffect(() => {
    let cancelled = false;
    fetchCanWriteAnnouncement()
      .then((data) => {
        if (!cancelled) setPermission(data);
      })
      .catch(() => {
        if (!cancelled) setPermission({ can_write: false, is_admin: false, needs_approval: false });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    reloadPending();
    reloadAuthors();
  }, [isAdmin]);

  if (permission === null) return null;
  if (!isAdmin) {
    return (
      <div className="announcement-manage-page announcement-manage-page--denied" dir="rtl">
        <p>این صفحه فقط برای ادمین است.</p>
        <button type="button" onClick={() => navigate("/chats/announcements")}>
          بازگشت
        </button>
      </div>
    );
  }

  async function handleApprove(id) {
    setBusyId(id);
    try {
      await approveAnnouncement(id);
      showSuccessToast("اطلاعیه منتشر شد.");
      reloadPending();
    } catch (err) {
      showErrorToast(err?.message || "تأیید ناموفق بود.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(id) {
    setBusyId(id);
    try {
      await rejectAnnouncement(id);
      showSuccessToast("اطلاعیه رد شد.");
      reloadPending();
    } catch (err) {
      showErrorToast(err?.message || "رد کردن ناموفق بود.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddAuthor() {
    const mobile = mobileInput.trim();
    if (!mobile) return;
    setAddingAuthor(true);
    try {
      await addAnnouncementAuthor(mobile);
      showSuccessToast("اجازه‌ی نوشتن اطلاعیه داده شد.");
      setMobileInput("");
      reloadAuthors();
    } catch (err) {
      showErrorToast(err?.message || "افزودن نویسنده ناموفق بود.");
    } finally {
      setAddingAuthor(false);
    }
  }

  async function handleRemoveAuthor(remoteId) {
    setBusyId(remoteId);
    try {
      await removeAnnouncementAuthor(remoteId);
      showSuccessToast("اجازه‌ی نوشتن گرفته شد.");
      reloadAuthors();
    } catch (err) {
      showErrorToast(err?.message || "جذف ناموفق بود.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="announcement-manage-page" dir="rtl">
      <header className="announcement-manage-page__header">
        <button type="button" className="announcement-manage-page__back" onClick={() => navigate(-1)} aria-label="بازگشت">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <span className="announcement-manage-page__title">مدیریت اطلاع‌رسانی</span>
      </header>

      <div className="announcement-manage-page__body">
        <section className="announcement-manage-page__section">
          <h2>صف تأیید {pending.length > 0 && <span className="announcement-manage-page__count">{pending.length.toLocaleString("fa-IR")}</span>}</h2>
          {pending.length === 0 && <p className="announcement-manage-page__hint">چیزی در صف تأیید نیست.</p>}
          {pending.map((item) => (
            <div key={item.id} className="announcement-manage-page__pending-card">
              <p className="announcement-manage-page__pending-title">{item.title}</p>
              <p className="announcement-manage-page__pending-body">{item.body}</p>
              <div className="announcement-manage-page__pending-actions">
                <button type="button" disabled={busyId === item.id} onClick={() => handleApprove(item.id)} className="announcement-manage-page__approve">
                  تأیید و انتشار
                </button>
                <button type="button" disabled={busyId === item.id} onClick={() => handleReject(item.id)} className="announcement-manage-page__reject">
                  رد
                </button>
              </div>
            </div>
          ))}
        </section>

        <section className="announcement-manage-page__section">
          <h2>نویسنده‌های تیم</h2>
          <div className="announcement-manage-page__add-row">
            <input
              type="text"
              placeholder="شماره موبایل"
              value={mobileInput}
              onChange={(e) => setMobileInput(e.target.value)}
              dir="ltr"
            />
            <button type="button" disabled={addingAuthor || !mobileInput.trim()} onClick={handleAddAuthor}>
              افزودن
            </button>
          </div>
          {authors.length === 0 && <p className="announcement-manage-page__hint">هنوز کسی اضافه نشده.</p>}
          {authors.map((a) => (
            <div key={a.remote_id} className="announcement-manage-page__author-row">
              <span>{a.full_name || `کاربر ${a.remote_id}`}{a.mobile ? ` — ${a.mobile}` : ""}</span>
              <button type="button" disabled={busyId === a.remote_id} onClick={() => handleRemoveAuthor(a.remote_id)}>
                جذف
              </button>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
