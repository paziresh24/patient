import Logo from "@/common/components/atom/logo";
import { SETTINGS_PAGE_BG } from "@/common/components/settings/settingsList";
import cn from "@/common/utils/classNames";

/** Placeholder when no conversation is selected in desktop split layout */
export default function ChatsEmptyPane() {
  return (
    <div
      className={cn("chats-empty-pane box-border flex h-full min-h-0 items-center justify-center px-6 py-8", SETTINGS_PAGE_BG)}
      dir="rtl"
      aria-label="انتخاب گفت‌وگو"
    >
      <div className="flex max-w-[320px] flex-col items-center text-center">
        <div
          className="mb-5 flex h-24 w-24 items-center justify-center rounded-2xl bg-white"
          aria-hidden="true"
        >
          <Logo type="compact" width={56} height={56} />
        </div>
        <p className="m-0 mb-1.5 text-base font-medium text-slate-900">یک گفت‌وگو را از لیست انتخاب کنید</p>
        <p className="m-0 text-sm leading-normal text-slate-500">پیام‌های شما در این بخش نمایش داده می‌شوند</p>
      </div>
    </div>
  );
}
