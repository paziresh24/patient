/**
 * فرم نوشتن یا ویرایش اطلاعیه. ادمین یا عضو فهرست نویسنده‌ها (announcement_authors).
 * خروجیِ ادمین مستقیم منتشر می‌شود. خروجیِ نویسنده‌ی تیم اول «منتظر تأیید» می‌ماند، و ویرایشِ
 * نویسنده روی خبرِ منتشرشده هم آن را دوباره به صف تأیید می‌برد.
 * ویرایش با ?edit=<id> باز می‌شود تا با تازه کردن صفحه هم فرم پر بماند.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { SettingsActionRow, SettingsDone, SettingsInput, SettingsRadio, SettingsRow, SettingsSection } from "@/common/components/settings/settingsList";
import { RowSwitch, RowsSkeleton, SettingsTextArea } from "@/modules/doctorHome/components/profileSettings/chatSettingsUi";
import { useLocation, useNavigate, useSearchParams } from "../router";
import { createAnnouncement, fetchAnnouncements, fetchCanWriteAnnouncement, updateAnnouncement } from "../api/announcements";
import { openConfirmModal, usePageBack } from "../utils/modals";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
import { AnnouncementsSubpage, SUBPAGE_DENIED_CLASS } from "./AnnouncementsHeader";

const AUDIENCE_OPTIONS = [
  { value: "all", label: "همه" },
  { value: "doctors", label: "فقط درمانگران" },
  { value: "patients", label: "فقط کاربران" },
];

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const FEED_PATH = "/chats/announcements";

export default function CreateAnnouncementPage() {
  const navigate = useNavigate();
  const pageBack = usePageBack(FEED_PATH);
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
  const imageInputRef = useRef(null);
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
  const dirty = isEdit
    ? !!editing && (title !== (editing.title || "") || body !== (editing.body || "") || audience !== (editing.audience || "all") || !!imageFile)
    : !!(title.trim() || body.trim() || imageFile);
  const goBack = () => {
    if (!dirty) {
      pageBack();
      return;
    }
    openConfirmModal({
      title: isEdit ? "تغییرات ذخیره نشده" : "پیش‌نویس ذخیره نمی‌شود",
      children: isEdit ? "از این صفحه بیرون بروید؟ تغییراتی که داده‌اید از بین می‌رود." : "از این صفحه بیرون بروید؟ چیزی که نوشته‌اید از بین می‌رود.",
      labels: { confirm: "خروج", cancel: "ادامه‌ی نوشتن" },
      confirmProps: { color: "red" },
      leaving: true,
      onConfirm: pageBack,
    });
  };

  if (permission === null || (isEdit && !editing && !editMissing)) {
    return (
      <AnnouncementsSubpage title={pageTitle} onBack={goBack}>
        <RowsSkeleton rows={4} />
      </AnnouncementsSubpage>
    );
  }
  if (!permission.can_write && !permission.is_admin) {
    return (
      <AnnouncementsSubpage title={pageTitle} onBack={goBack}>
        <p className={SUBPAGE_DENIED_CLASS}>اجازه‌ی نوشتن اطلاعیه را ندارید.</p>
      </AnnouncementsSubpage>
    );
  }
  if (isEdit && editMissing) {
    return (
      <AnnouncementsSubpage title={pageTitle} onBack={goBack}>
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
    <AnnouncementsSubpage title={pageTitle} onBack={goBack}>
      <SettingsDone
        label={isEdit ? "ذخیره‌ی تغییرات" : permission.needs_approval ? "فرستادن برای تأیید" : "انتشار"}
        loading={submitting}
        onClick={handleSubmit}
      />
      <p className="m-0 px-4 text-[12.5px] leading-5 text-[#767c86]">
        {permission.needs_approval
          ? "این اطلاعیه مستقیم منتشر نمی‌شود. اول ادمین باید تأییدش کند."
          : isEdit
            ? "تغییرات همان لحظه برای همه دیده می‌شود. ویرایش دوباره اعلان نمی‌فرستد."
            : "این اطلاعیه مستقیم برای همه‌ی مخاطبانش فرستاده می‌شود. پیش از انتشار، متن و مخاطب را دوباره نگاه کنید."}
      </p>

      <SettingsSection title="عنوان" footer={triedSubmit && missingTitle ? "عنوان را بنویسید." : undefined}>
        <SettingsInput
          aria-label="عنوان"
          value={title}
          onValueChange={setTitle}
          placeholder="مثلاً نسخه‌ی تازه‌ی اپلیکیشن"
          maxLength={255}
          aria-invalid={triedSubmit && missingTitle}
        />
      </SettingsSection>

      <SettingsSection title="متن اطلاعیه" footer={triedSubmit && missingBody ? "متن اطلاعیه را بنویسید." : undefined}>
        <SettingsTextArea
          aria-label="متن اطلاعیه"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="متن کامل خبر را بنویسید..."
          rows={6}
          aria-invalid={triedSubmit && missingBody}
        />
      </SettingsSection>

      <SettingsSection title="عکس (اختیاری)">
        {currentImage && (
          <div className="relative mx-[18px] mb-1 mt-1 self-start leading-[0]">
            <img className="block max-h-[220px] max-w-[220px] rounded-xl" src={currentImage} alt="" />
            {imageFile && (
              <button
                type="button"
                className="absolute left-1.5 top-1.5 flex h-[26px] w-[26px] items-center justify-center rounded-full bg-slate-900/60 text-white before:absolute before:-inset-2 before:content-['']"
                onClick={() => setImageFile(null)}
                aria-label="برداشتن عکس"
              >
                <X size={15} aria-hidden />
              </button>
            )}
          </div>
        )}
        <SettingsActionRow
          icon={ImagePlus}
          title={currentImage ? "عوض کردن عکس" : "افزودن عکس به اطلاعیه"}
          onClick={() => imageInputRef.current?.click()}
        />
      </SettingsSection>
      <input ref={imageInputRef} type="file" accept="image/*" onChange={handlePickImage} hidden />

      <SettingsSection title="مخاطب این اطلاعیه" dividers={false}>
        <div role="radiogroup" aria-label="مخاطب این اطلاعیه">
          {AUDIENCE_OPTIONS.map((opt) => (
            <SettingsRow
              key={opt.value}
              title={opt.label}
              onClick={() => setAudience(opt.value)}
              end={<SettingsRadio checked={audience === opt.value} />}
            />
          ))}
        </div>
      </SettingsSection>

      {!isEdit && (
        <SettingsSection
          footer={
            notifyPush
              ? "کسانی که اعلان پذیرش۲۴ را روشن کرده‌اند، همین الان یک اعلان روی گوشی یا مرورگر می‌گیرند."
              : "خبر فقط داخل پذیرش۲۴ دیده می‌شود، بدون اعلان روی گوشی یا مرورگر."
          }
        >
          <SettingsRow
            title="برای این خبر اعلان هم فرستاده شود"
            onClick={() => setNotifyPush(!notifyPush)}
            end={<RowSwitch checked={notifyPush} label="برای این خبر اعلان هم فرستاده شود" onChange={setNotifyPush} />}
          />
        </SettingsSection>
      )}
    </AnnouncementsSubpage>
  );
}
