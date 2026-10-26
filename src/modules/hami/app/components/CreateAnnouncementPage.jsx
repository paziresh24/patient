/**
 * فرم نوشتن یا ویرایش اطلاعیه. ادمین یا عضو فهرست نویسنده‌ها (announcement_authors).
 * خروجیِ ادمین مستقیم منتشر می‌شود. خروجیِ نویسنده‌ی تیم اول «منتظر تأیید» می‌ماند، و ویرایشِ
 * نویسنده روی خبرِ منتشرشده هم آن را دوباره به صف تأیید می‌برد.
 * ویرایش با ?edit=<id> باز می‌شود تا با تازه کردن صفحه هم فرم پر بماند.
 */
import { useEffect, useMemo, useState } from "react";
import classNames from "@/common/utils/classNames";
import Button from "@/common/components/atom/button";
import { useLocation, useNavigate, useSearchParams } from "../router";
import { createAnnouncement, fetchAnnouncements, fetchCanWriteAnnouncement, updateAnnouncement } from "../api/announcements";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
import { AnnouncementsSubpage, SUBPAGE_CARD_CLASS, SUBPAGE_DENIED_CLASS } from "./AnnouncementsHeader";

const AUDIENCE_OPTIONS = [
  { value: "all", label: "همه" },
  { value: "doctors", label: "فقط درمانگران" },
  { value: "patients", label: "فقط کاربران" },
];

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const FEED_PATH = "/chats/announcements";

const FIELD = "flex flex-col gap-1.5";
const FIELD_LABEL = "text-[12px] font-bold text-slate-600";
const INPUT =
  "resize-none rounded-xl border border-slate-900/10 bg-white px-[13px] py-[11px] text-[13.5px] text-slate-800 [font-family:inherit] focus:border-primary/50 focus:shadow-[0_0_0_3px_rgba(56,97,251,0.12)] focus:outline-none aria-[invalid=true]:border-red-600/55";
const FIELD_ERROR = "text-[11.5px] text-red-600";

export default function CreateAnnouncementPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const stateEdit = useLocation().state?.edit || null;
  const editId = searchParams.get("edit") || (stateEdit ? String(stateEdit.id) : null);
  const [editing, setEditing] = useState(stateEdit);
  const [editMissing, setEditMissing] = useState(false);
  const [permission, setPermission] = useState(null); // { can_write, is_admin, needs_approval }
  const [title, setTitle] = useState(stateEdit?.title || "");
  const [body, setBody] = useState(stateEdit?.body || "");
  const [audience, setAudience] = useState(stateEdit?.audience || "all");
  const [imageFile, setImageFile] = useState(null);
  const [notifyPush, setNotifyPush] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [triedSubmit, setTriedSubmit] = useState(false);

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

  // با تازه کردن صفحه state از بین می‌رود: اطلاعیه را از فید پیدا کن.
  useEffect(() => {
    if (!editId || editing) return undefined;
    let cancelled = false;
    fetchAnnouncements()
      .then((list) => {
        if (cancelled) return;
        const found = list.find((a) => String(a.id) === String(editId));
        if (!found) {
          setEditMissing(true);
          return;
        }
        setEditing(found);
        setTitle(found.title || "");
        setBody(found.body || "");
        setAudience(found.audience || "all");
      })
      .catch(() => {
        if (!cancelled) setEditMissing(true);
      });
    return () => {
      cancelled = true;
    };
  }, [editId, editing]);

  const imagePreview = useMemo(() => (imageFile ? URL.createObjectURL(imageFile) : null), [imageFile]);
  useEffect(() => () => imagePreview && URL.revokeObjectURL(imagePreview), [imagePreview]);

  const isEdit = !!editId;
  const pageTitle = isEdit ? "ویرایش اطلاعیه" : "نوشتن اطلاعیه‌ی تازه";
  const goBack = () => navigate(FEED_PATH);

  if (permission === null || (isEdit && !editing && !editMissing)) {
    return (
      <AnnouncementsSubpage title={pageTitle} subtitle="در حال بارگذاری..." onBack={goBack}>
        {null}
      </AnnouncementsSubpage>
    );
  }
  if (!permission.can_write && !permission.is_admin) {
    return (
      <AnnouncementsSubpage title={pageTitle} subtitle="اطلاع‌رسانی پذیرش۲۴" onBack={goBack}>
        <p className={SUBPAGE_DENIED_CLASS}>اجازه‌ی نوشتن اطلاعیه را ندارید.</p>
      </AnnouncementsSubpage>
    );
  }
  if (isEdit && editMissing) {
    return (
      <AnnouncementsSubpage title={pageTitle} subtitle="اطلاع‌رسانی پذیرش۲۴" onBack={goBack}>
        <p className={SUBPAGE_DENIED_CLASS}>این اطلاعیه پیدا نشد. شاید حذف شده باشد.</p>
      </AnnouncementsSubpage>
    );
  }

  const missingTitle = !title.trim();
  const missingBody = !body.trim();
  const canSubmit = !missingTitle && !missingBody && !submitting;

  function handlePickImage(e) {
    const file = e.target.files?.[0] || null;
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showErrorToast("فقط عکس می‌شود گذاشت.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      showErrorToast("حجم عکس باید کمتر از ۱۰ مگابایت باشد.");
      return;
    }
    setImageFile(file);
  }

  async function handleSubmit() {
    setTriedSubmit(true);
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      if (isEdit) {
        const updated = await updateAnnouncement(editing.id, { title: title.trim(), body: body.trim(), audience, imageFile });
        if (updated?.status === "pending_approval") {
          showSuccessToast("تغییرات برای تأیید ادمین فرستاده شد. تا تأیید، این اطلاعیه در فید دیده نمی‌شود.");
        } else {
          showSuccessToast("اطلاعیه ویرایش شد.");
        }
        navigate(FEED_PATH, { replace: true });
        return;
      }
      await createAnnouncement({ title: title.trim(), body: body.trim(), audience, imageFile, notifyPush });
      showSuccessToast(
        permission.needs_approval
          ? "اطلاعیه برای تأیید ادمین فرستاده شد. بعد از تأیید منتشر می‌شود."
          : "اطلاعیه منتشر شد."
      );
      navigate(FEED_PATH, { replace: true });
    } catch (err) {
      showErrorToast(err?.message || (isEdit ? "ویرایش اطلاعیه ناموفق بود." : "ارسال اطلاعیه ناموفق بود."));
    } finally {
      setSubmitting(false);
    }
  }

  const currentImage = imagePreview || (isEdit ? editing?.image_url : null);

  return (
    <AnnouncementsSubpage title={pageTitle} subtitle="اطلاع‌رسانی پذیرش۲۴" onBack={goBack}>
      <p className="m-0 rounded-xl border border-amber-200 bg-amber-50 px-3 py-[9px] text-[11.5px] leading-[1.8] text-amber-800">
        {permission.needs_approval
          ? "این اطلاعیه مستقیم منتشر نمی‌شود. اول ادمین باید تأییدش کند."
          : isEdit
            ? "تغییرات همان لحظه برای همه دیده می‌شود. ویرایش دوباره اعلان نمی‌فرستد."
            : "این اطلاعیه مستقیم برای همه‌ی مخاطبانش فرستاده می‌شود. پیش از انتشار، متن و مخاطب را دوباره نگاه کنید."}
      </p>

      <div className={SUBPAGE_CARD_CLASS}>
        <label className={FIELD}>
          <span className={FIELD_LABEL}>عنوان</span>
          <input
            type="text"
            className={INPUT}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="مثلاً نسخه‌ی تازه‌ی اپلیکیشن"
            maxLength={255}
            aria-invalid={triedSubmit && missingTitle}
          />
          {triedSubmit && missingTitle && <small className={FIELD_ERROR}>عنوان را بنویسید.</small>}
        </label>

        <label className={FIELD}>
          <span className={FIELD_LABEL}>متن اطلاعیه</span>
          <textarea
            className={INPUT}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="متن کامل خبر را بنویسید..."
            rows={6}
            aria-invalid={triedSubmit && missingBody}
          />
          {triedSubmit && missingBody && <small className={FIELD_ERROR}>متن اطلاعیه را بنویسید.</small>}
        </label>

        <div className={FIELD}>
          <span className={FIELD_LABEL}>عکس (اختیاری)</span>
          {currentImage && (
            <div className="relative self-start leading-[0]">
              <img className="block max-h-[220px] max-w-[220px] rounded-xl" src={currentImage} alt="" />
              {imageFile && (
                <button
                  type="button"
                  className="absolute left-1.5 top-1.5 h-[26px] w-[26px] cursor-pointer rounded-full border-0 bg-slate-900/60 text-[18px] leading-none text-white"
                  onClick={() => setImageFile(null)}
                  aria-label="برداشتن عکس"
                >
                  ×
                </button>
              )}
            </div>
          )}
          <label className="cursor-pointer rounded-xl border-[1.5px] border-dashed border-primary/35 bg-primary/[0.08] p-4 text-center text-[12.5px] font-semibold text-primary">
            {imageFile ? `عوض کردن عکس (${imageFile.name})` : currentImage ? "عوض کردن عکس" : "افزودن عکس به اطلاعیه"}
            <input type="file" accept="image/*" onChange={handlePickImage} hidden />
          </label>
        </div>

        <div className={FIELD}>
          <span className={FIELD_LABEL}>مخاطب این اطلاعیه</span>
          <div className="flex flex-wrap gap-2" role="radiogroup">
            {AUDIENCE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={audience === opt.value}
                className={classNames(
                  "cursor-pointer rounded-full border-[1.5px] px-3.5 py-[7px] text-[12.5px] font-semibold [font-family:inherit]",
                  audience === opt.value ? "border-primary bg-primary text-white" : "border-slate-900/10 bg-white text-slate-600"
                )}
                onClick={() => setAudience(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {!isEdit && (
          <div className={FIELD}>
            <label className="flex cursor-pointer items-center gap-2 text-[13px] text-slate-800">
              <input
                type="checkbox"
                className="h-[17px] w-[17px] cursor-pointer accent-primary"
                checked={notifyPush}
                onChange={(e) => setNotifyPush(e.target.checked)}
              />
              <span>برای این خبر اعلان هم فرستاده شود</span>
            </label>
            <p className="m-0 text-[12px] text-slate-400">
              {notifyPush
                ? "کسانی که اعلان حامی را روشن کرده‌اند، همین الان یک اعلان روی گوشی یا مرورگر می‌گیرند."
                : "خبر فقط داخل حامی دیده می‌شود، بدون اعلان روی گوشی یا مرورگر."}
            </p>
          </div>
        )}
      </div>

      <Button type="button" block className="rounded-xl font-bold" disabled={submitting} onClick={handleSubmit}>
        {submitting
          ? "در حال ارسال..."
          : isEdit
            ? "ذخیره‌ی تغییرات"
            : permission.needs_approval
              ? "فرستادن برای تأیید"
              : "انتشار"}
      </Button>
    </AnnouncementsSubpage>
  );
}
