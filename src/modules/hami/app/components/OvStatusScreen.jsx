import { SettingsButton } from "@/common/components/settings/settingsList";

/**
 * قاب صفحه‌های گذرای ویزیت آنلاین چت‌اول (/chats/ov/start، finish، failed): یک خط وضعیت وسط صفحه
 * و در صورت نیاز دکمهٔ «تلاش دوباره». این صفحه‌ها بیمار را بلافاصله به گفت‌وگو می‌برند.
 */
export default function OvStatusScreen({ message, onRetry = null }) {
  return (
    <div
      className="fixed inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-white px-6 text-center text-[14px] leading-[1.7] text-slate-700"
      role="status"
      aria-live="polite"
      dir="rtl"
    >
      <p className="m-0">{message}</p>
      {onRetry ? (
        <SettingsButton className="max-w-[240px]" onClick={onRetry}>
          تلاش دوباره
        </SettingsButton>
      ) : null}
    </div>
  );
}
