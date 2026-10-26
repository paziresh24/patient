/**
 * صفحه‌ی مدیریت اطلاعیه (ادمین): صف تأیید اطلاعیه‌های نویسنده‌های تیم + فهرست
 * نویسنده‌ها (افزودن با شماره موبایل، حذف).
 */
import { useEffect, useState } from "react";
import Button from "@/common/components/atom/button";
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
import { toPersianDigits } from "../utils/persianDate";
import { AnnouncementsSubpage, SUBPAGE_CARD_CLASS, SUBPAGE_DENIED_CLASS } from "./AnnouncementsHeader";

const AUDIENCE_LABEL = { all: "برای همه", doctors: "برای درمانگران", patients: "برای کاربران" };

const SECTION = `${SUBPAGE_CARD_CLASS} !gap-2.5`;
const SECTION_TITLE = "m-0 flex items-center gap-1.5 text-[13px] font-bold text-slate-600";
const HINT = "m-0 text-[12.5px] text-slate-400";
const ROW_CARD = "rounded-xl border border-slate-900/[0.06] bg-white";
const DANGER_SOFT_BTN =
  "cursor-pointer border-0 bg-red-600/10 font-bold text-red-600 [font-family:inherit] disabled:cursor-not-allowed disabled:opacity-50";

function formatPendingDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("fa-IR-u-ca-persian", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" });
}

export default function AnnouncementManagePage() {
  const navigate = useNavigate();
  const [permission, setPermission] = useState(null); // { can_write, is_admin, needs_approval }
  const isAdmin = !!permission?.is_admin;
  const [pending, setPending] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [mobileInput, setMobileInput] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [addingAuthor, setAddingAuthor] = useState(false);
  const goBack = () => navigate("/chats/announcements");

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

  if (permission === null) {
    return (
      <AnnouncementsSubpage title="مدیریت اطلاع‌رسانی" subtitle="در حال بارگذاری..." onBack={goBack}>
        {null}
      </AnnouncementsSubpage>
    );
  }
  if (!isAdmin) {
    return (
      <AnnouncementsSubpage title="مدیریت اطلاع‌رسانی" subtitle="اطلاع‌رسانی پذیرش۲۴" onBack={goBack}>
        <p className={SUBPAGE_DENIED_CLASS}>این صفحه فقط برای ادمین است.</p>
      </AnnouncementsSubpage>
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
    if (!window.confirm("این اطلاعیه رد شود؟ منتشر نمی‌شود.")) return;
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
    // ارقام فارسی/عربی را به انگلیسی برگردان تا شماره‌ی تایپ‌شده با صفحه‌کلید فارسی هم پیدا شود.
    const mobile = mobileInput
      .trim()
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[\s-]/g, "");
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

  async function handleRemoveAuthor(author) {
    const remoteId = author.remote_id;
    const name = author.full_name || "این نفر";
    if (!window.confirm(`اجازه‌ی نوشتن اطلاعیه از ${name} گرفته شود؟`)) return;
    setBusyId(`author-${remoteId}`);
    try {
      await removeAnnouncementAuthor(remoteId);
      showSuccessToast("اجازه‌ی نوشتن گرفته شد.");
      reloadAuthors();
    } catch (err) {
      showErrorToast(err?.message || "حذف ناموفق بود.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AnnouncementsSubpage title="مدیریت اطلاع‌رسانی" subtitle="صف تأیید و نویسنده‌ها" onBack={goBack}>
      <section className={SECTION}>
        <h2 className={SECTION_TITLE}>
          صف تأیید
          {pending.length > 0 && (
            <span className="rounded-full bg-primary px-[7px] py-px text-[11px] font-bold text-white">{pending.length.toLocaleString("fa-IR")}</span>
          )}
        </h2>
        {pending.length === 0 && <p className={HINT}>چیزی در صف تأیید نیست.</p>}
        {pending.map((item) => (
          <div key={item.id} className={`${ROW_CARD} px-3.5 py-3`}>
            <div className="mb-1.5 flex items-center gap-2 text-[11px] text-slate-400">
              <span className="rounded-full bg-primary/10 px-[7px] py-px text-[10px] font-semibold text-primary">
                {AUDIENCE_LABEL[item.audience] || item.audience}
              </span>
              <span>{formatPendingDate(item.created_at)}</span>
            </div>
            <p className="m-0 mb-1 text-[13.5px] font-bold text-slate-800">{item.title}</p>
            <p className="m-0 mb-2.5 whitespace-pre-wrap text-[13px] leading-[1.8] text-slate-600">{item.body}</p>
            {item.image_url && (
              <img className="mb-2.5 block max-h-[220px] max-w-[220px] rounded-xl" src={item.image_url} alt="" loading="lazy" />
            )}
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                className="flex-1 rounded-[10px] font-bold"
                disabled={busyId === item.id}
                onClick={() => handleApprove(item.id)}
              >
                تأیید و انتشار
              </Button>
              <button
                type="button"
                className={`${DANGER_SOFT_BTN} h-10 flex-1 rounded-[10px] text-[12.5px]`}
                disabled={busyId === item.id}
                onClick={() => handleReject(item.id)}
              >
                رد
              </button>
            </div>
          </div>
        ))}
      </section>

      <section className={SECTION}>
        <h2 className={SECTION_TITLE}>نویسنده‌های تیم</h2>
        <p className={HINT}>نوشته‌ی این افراد بعد از تأیید شما منتشر می‌شود.</p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            handleAddAuthor();
          }}
        >
          <input
            type="tel"
            inputMode="numeric"
            className="min-w-0 flex-1 rounded-xl border border-slate-900/10 bg-white px-3 py-[9px] text-[13px] [font-family:inherit] focus:border-primary/50 focus:outline-none"
            placeholder="شماره موبایل"
            value={mobileInput}
            onChange={(e) => setMobileInput(e.target.value)}
            dir="ltr"
          />
          <Button type="submit" size="sm" className="rounded-xl font-bold" disabled={addingAuthor || !mobileInput.trim()}>
            {addingAuthor ? "..." : "افزودن"}
          </Button>
        </form>
        {authors.length === 0 && <p className={HINT}>هنوز کسی اضافه نشده.</p>}
        {authors.map((a) => (
          <div key={a.remote_id} className={`${ROW_CARD} flex items-center justify-between px-3 py-[9px] text-[13px] text-slate-700`}>
            <span>
              {a.full_name || `کاربر ${toPersianDigits(a.remote_id)}`}
              {a.mobile ? (
                // خودش ltr است، پس فاصله از اسمِ سمت راست با margin-right
                <span className="mr-2 text-[12px] text-slate-400" dir="ltr">
                  {toPersianDigits(a.mobile)}
                </span>
              ) : null}
            </span>
            <button
              type="button"
              className={`${DANGER_SOFT_BTN} rounded-lg px-2.5 py-[5px] text-[11.5px]`}
              disabled={busyId === `author-${a.remote_id}`}
              onClick={() => handleRemoveAuthor(a)}
            >
              حذف
            </button>
          </div>
        ))}
      </section>
    </AnnouncementsSubpage>
  );
}
