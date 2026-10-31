import { SettingsRow, SettingsSection } from "@/common/components/settings/settingsList";
import { RowSwitch } from "@/modules/doctorHome/components/profileSettings/chatSettingsUi";
import ReportViolationIcon from "./icons/ReportViolationIcon";
import BlockUserIcon from "./icons/BlockUserIcon";

const COPY = {
  report: {
    title: "گزارش تخلف به تیم حامی",
    description:
      "پیام مرتبط به‌صورت محرمانه برای بررسی ثبت می‌شود. طرف مقابل از گزارش مطلع نمی‌شود.",
    previewLabel: "پیام ثبت‌شده در گزارش",
    icon: ReportViolationIcon,
  },
  block: {
    title: "مسدود کردن این کاربر",
    description:
      "از ارسال پیام در تمام گفتگوهای مشترک جلوگیری می‌شود. دلیل مسدودیت به کاربر نشان داده می‌شود.",
    icon: BlockUserIcon,
  },
};

export default function ViolationCompanionAction({
  variant,
  enabled,
  onEnabledChange,
  disabled = false,
  messagePreview = "",
  children = null,
}) {
  const config = COPY[variant];
  if (!config) return null;

  const previewText = (messagePreview || "").toString().trim();

  return (
    <>
      <SettingsSection title="اقدام تکمیلی (اختیاری)" footer={config.description} dividers={false}>
        <SettingsRow
          icon={config.icon}
          iconColor="bg-red-500"
          title={config.title}
          onClick={disabled ? undefined : () => onEnabledChange(!enabled)}
          end={<RowSwitch checked={enabled} disabled={disabled} label={config.title} onChange={onEnabledChange} />}
        />
      </SettingsSection>
      {enabled && variant === "report" && previewText && (
        <SettingsSection title={config.previewLabel}>
          <p className="m-0 max-h-[4.4em] overflow-hidden px-[18px] pb-2.5 pt-1 text-[14px] leading-6 text-[#222]">
            {previewText.slice(0, 180)}
            {previewText.length > 180 ? "…" : ""}
          </p>
        </SettingsSection>
      )}
      {enabled && children}
    </>
  );
}
