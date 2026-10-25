/**
 * فرم نوشتن اطلاعیه‌ی تازه. ادمین یا عضو فهرست نویسنده‌ها (announcement_authors).
 * خروجیِ ادمین مستقیم منتشر می‌شود؛ خروجیِ نویسنده‌ی تیم اول «منتظر تأیید» می‌ماند.
 */
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "../router";
import { createAnnouncement, fetchCanWriteAnnouncement, updateAnnouncement } from "../api/announcements";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
import "./CreateAnnouncementPage.css";

const AUDIENCE_OPTIONS = [
  { value: "all", label: "همه کاربران" },
  { value: "doctors", label: "فقط درمانگران" },
  { value: "patients", label: "فقط کاربران" },
];

export default function CreateAnnouncementPage() {
  const navigate = useNavigate();
  const editing = useLocation().state?.edit || null; // اطلاعیه‌ای که از منوی «ویرایش» آمده
  const [permission, setPermission] = useState(null); // { can_write, is_admin, needs_approval }
  const [title, setTitle] = useState(editing?.title || "");
  const [body, setBody] = useState(editing?.body || "");
  const [audience, setAudience] = useState(editing?.audience || "all");
  const [imageFile, setImageFile] = useState(null);
  const [notifyPush, setNotifyPush] = useState(false);
  const [submitting, setSubmitting] = useState(false);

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

  if (permission === null) return null;
  if (!permission.can_write && !permission.is_admin) {
    return (
      <div className="create-announcement-page create-announcement-page--denied" dir="rtl">
        <p>اجازه‌ی نوشتن اطلاعیه را ندارید.</p>
        <button type="button" onClick={() => navigate("/chats/announcements")}>
          بازگشت
        </button>
      </div>
    );
  }

  const canSubmit = title.trim().length > 0 && body.trim().length > 0 && !submitting;

  async function handleSubmit() {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      if (editing) {
        await updateAnnouncement(editing.id, { title: title.trim(), body: body.trim(), audience, imageFile });
        showSuccessToast("اطلاعیه ویرایش شد.");
        navigate("/chats/announcements");
        return;
      }
      await createAnnouncement({ title: title.trim(), body: body.trim(), audience, imageFile, notifyPush });
      showSuccessToast(
        permission.needs_approval
          ? "اطلاعیه برای تأیید ادمین ارسال شد. بعد از تأیید منتشر می‌شود."
          : "اطلاعیه منتشر شد."
      );
      navigate("/chats/announcements");
    } catch (err) {
      showErrorToast(err?.message || "ارسال اطلاعیه ناموفق بود.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="create-announcement-page" dir="rtl">
      <header className="create-announcement-page__header">
        <button type="button" className="create-announcement-page__back" onClick={() => navigate(-1)} aria-label="بازگشت">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <span className="create-announcement-page__title">{editing ? "ویرایش اطلاعیه" : "نوشتن اطلاعیه‌ی تازه"}</span>
      </header>

      <div className="create-announcement-page__body">
        <p className="create-announcement-page__note">
          {permission.needs_approval
            ? "این پیام بعد از نوشتن مستقیم منتشر نمی‌شود، اول باید ادمین تأیید کند."
            : "این پیام مستقیم برای گروهی از کاربرها ارسال می‌شود. قبل از انتشار، متن و مخاطب را دوباره چک کنید."}
        </p>

        <label className="create-announcement-page__field">
          <span>عنوان</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="مثلاً: نسخه‌ی جدید اپلیکیشن"
            maxLength={255}
          />
        </label>

        <label className="create-announcement-page__field">
          <span>متن اطلاعیه</span>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="متن کامل خبر را بنویسید..."
            rows={5}
          />
        </label>

        <label className="create-announcement-page__field">
          <span>عکس (اختیاری)</span>
          <label className="create-announcement-page__upload">
            📎 {imageFile ? imageFile.name : editing?.image_url ? "عوض کردن عکس" : "افزودن عکس به اطلاعیه"}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setImageFile(e.target.files?.[0] || null)}
              hidden
            />
          </label>
        </label>

        <div className="create-announcement-page__field">
          <span>مخاطب این اطلاعیه</span>
          <div className="create-announcement-page__chips">
            {AUDIENCE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`create-announcement-page__chip${audience === opt.value ? " is-selected" : ""}`}
                onClick={() => setAudience(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {!editing && (
          <>
        <label className="create-announcement-page__notify">
          <input
            type="checkbox"
            checked={notifyPush}
            onChange={(e) => setNotifyPush(e.target.checked)}
          />
          <span>برای این خبر نوتیفیکیشن هم فرستاده شود</span>
        </label>
        <p className="create-announcement-page__notify-hint">
          {notifyPush
            ? "کسانی که نوتیفیکیشن پذیرش۲۴ را فعال کرده‌اند، همین الان یک اعلان می‌گیرند."
            : "خبر فقط داخل اپ نشان داده می‌شود، بدون اعلان روی گوشی یا مرورگر."}
        </p>
          </>
        )}

        <button
          type="button"
          className="create-announcement-page__submit"
          disabled={!canSubmit}
          onClick={handleSubmit}
        >
          {submitting ? "در حال ارسال..." : editing ? "ذخیره‌ی تغییرات" : permission.needs_approval ? "ارسال برای تأیید" : "انتشار برای کاربرها"}
        </button>
      </div>
    </div>
  );
}
