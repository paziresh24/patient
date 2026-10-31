/**
 * صفحه‌ی مدیریت اطلاعیه (ادمین): صف تأیید اطلاعیه‌های نویسنده‌های تیم + فهرست
 * نویسنده‌ها (افزودن با شماره موبایل، حذف).
 */
import { useEffect, useState } from "react";
import { SettingsButton, SettingsInput, SettingsRow, SettingsSection } from "@/common/components/settings/settingsList";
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
import { AnnouncementsSubpage, SUBPAGE_DENIED_CLASS } from "./AnnouncementsHeader";

const AUDIENCE_LABEL = { all: "برای همه", doctors: "برای درمانگران", patients: "برای کاربران" };

const HINT = "m-0 px-[18px] py-3 text-[14px] leading-6 text-[#767c86]";
const REMOVE_BTN = "shrink-0 px-1 py-2 text-[13px] text-red-500 disabled:opacity-50";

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
      <SettingsSection
        title={pending.length > 0 ? `صف تأیید (${pending.length.toLocaleString("fa-IR")})` : "صف تأیید"}
      >
        {pending.length === 0 && <p className={HINT}>چیزی در صف تأیید نیست.</p>}
        {pending.map((item) => (
          <div key={item.id} className="border-b border-black/[0.08] px-[18px] py-3 last:border-b-0">
            <p className="m-0 mb-1 text-[12.5px] leading-5 text-[#767c86]">
              {AUDIENCE_LABEL[item.audience] || item.audience} · {formatPendingDate(item.created_at)}
            </p>
            <p className="m-0 mb-1 text-[15px] font-medium leading-6 text-[#222]">{item.title}</p>
            <p className="m-0 mb-2.5 whitespace-pre-wrap text-[14px] leading-7 text-[#222]">{item.body}</p>
            {item.image_url && (
              <img className="mb-2.5 block max-h-[220px] max-w-[220px] rounded-xl" src={item.image_url} alt="" loading="lazy" />
            )}
            <div className="flex gap-2">
              <SettingsButton className="!h-10 flex-[2]" disabled={busyId === item.id} onClick={() => handleApprove(item.id)}>
                تأیید و انتشار
              </SettingsButton>
              <SettingsButton
                variant="plain"
                className="!h-10 flex-1 !bg-[#F2F2F2] !text-red-500"
                disabled={busyId === item.id}
                onClick={() => handleReject(item.id)}
              >
                رد
              </SettingsButton>
            </div>
          </div>
        ))}
      </SettingsSection>

      <SettingsSection title="نویسنده‌های تیم" footer="نوشته‌ی این افراد بعد از تأیید شما منتشر می‌شود.">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAddAuthor();
          }}
        >
          <SettingsInput
            type="tel"
            inputMode="numeric"
            aria-label="شماره موبایل"
            placeholder="شماره موبایل"
            value={mobileInput}
            onValueChange={setMobileInput}
            end={
              <button type="submit" className="px-1 py-2 text-[14px] font-medium text-primary disabled:opacity-40" disabled={addingAuthor || !mobileInput.trim()}>
                افزودن
              </button>
            }
          />
        </form>
        {authors.length === 0 && <p className={HINT}>هنوز کسی اضافه نشده.</p>}
        {authors.map((a) => (
          <SettingsRow
            key={a.remote_id}
            title={a.full_name || `کاربر ${toPersianDigits(a.remote_id)}`}
            subtitle={a.mobile ? <span dir="ltr">{toPersianDigits(a.mobile)}</span> : undefined}
            end={
              <button type="button" className={REMOVE_BTN} disabled={busyId === `author-${a.remote_id}`} onClick={() => handleRemoveAuthor(a)}>
                حذف
              </button>
            }
          />
        ))}
      </SettingsSection>
    </AnnouncementsSubpage>
  );
}
