import "./ChatsEmptyPane.css";

/** Placeholder when no conversation is selected in desktop split layout */
export default function ChatsEmptyPane() {
  return (
    <div className="chats-empty-pane" dir="rtl" aria-label="انتخاب گفتگو">
      <div className="chats-empty-pane__content">
        <div className="chats-empty-pane__logo-wrap" aria-hidden="true">
          <img src="/hami-logo.svg" alt="" className="chats-empty-pane__logo" width={56} height={56} />
        </div>
        <p className="chats-empty-pane__subtitle">یک گفتگو را از لیست انتخاب کنید</p>
        <p className="chats-empty-pane__hint">پیام‌های شما در این بخش نمایش داده می‌شوند</p>
      </div>
    </div>
  );
}
