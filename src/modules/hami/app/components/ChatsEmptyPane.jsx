/** Placeholder when no conversation is selected in desktop split layout */
export default function ChatsEmptyPane() {
  return (
    <div
      className="chats-empty-pane box-border flex h-full min-h-0 items-center justify-center px-6 py-8 bg-[radial-gradient(ellipse_70%_50%_at_50%_20%,rgba(56,97,251,0.06),transparent_70%),linear-gradient(180deg,#f8fafc_0%,#f1f5f9_100%)]"
      dir="rtl"
      aria-label="انتخاب گفتگو"
    >
      <div className="flex max-w-[320px] flex-col items-center text-center">
        <div
          className="mb-5 flex h-24 w-24 items-center justify-center rounded-3xl border border-white/70 bg-[linear-gradient(145deg,rgba(255,255,255,0.95),rgba(236,246,255,0.88))] shadow-[0_4px_20px_rgba(56,97,251,0.08),inset_0_1px_0_rgba(255,255,255,0.9)]"
          aria-hidden="true"
        >
          <img src="/hami-logo.svg" alt="" className="h-14 w-14 object-contain" width={56} height={56} />
        </div>
        <p className="m-0 mb-1.5 text-base font-semibold text-slate-800">یک گفتگو را از لیست انتخاب کنید</p>
        <p className="m-0 text-sm font-medium leading-normal text-slate-400">پیام‌های شما در این بخش نمایش داده می‌شوند</p>
      </div>
    </div>
  );
}
