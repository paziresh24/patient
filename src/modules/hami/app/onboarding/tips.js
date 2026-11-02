/**
 * فهرست راهنماهای «تازه‌ها». هر راهنمای تازه = یک ردیف اینجا.
 *  id        شناسه‌ی ثابت (دیده‌شدن با همین در حافظه‌ی دستگاه ثبت می‌شود)
 *  selector  عنصری که راهنما رویش نشان داده می‌شود (اگر نبود یا دیده نمی‌شد، رد می‌شود)
 *  text      متن کوتاه، یا تابعی از ctx
 *  page      "chat" | "list"
 *  audience  (ctx) => bool، چه کسی ببیند
 *  addedAt   تاریخ افزوده شدن
 *  legacyKey اگر این کلید قدیمی در حافظه بود، راهنما دیده‌شده حساب می‌شود
 *  release   اگر true باشد، حتی با خاموش بودن حالت آزمایشی «تازه‌ها» برای همه نشان داده می‌شود
 * متن بی‌نقش (حامی پیام‌رسان است): «طرف گفت‌وگو» یا اسم خود آدم.
 */
export const LEGACY_CHAT_INFO_KEY = "hami_onboard_chat_info_v1";

export const TIPS = [
  {
    id: "chat-info-pill",
    legacyKey: LEGACY_CHAT_INFO_KEY,
    selector: ".chat-header__info-pill",
    text: "اطلاعات نوبت و کد پیگیری حالا اینجاست، لمس کنید",
    page: "chat",
    audience: () => true,
    addedAt: "2026-10-10",
  },
  {
    id: "voice-call-button",
    legacyKey: LEGACY_CHAT_INFO_KEY,
    selector: ".chat-header__btn--voice-call",
    text: (ctx) => (ctx.otherName ? `تماس با ${ctx.otherName} از اینجا` : "تماس از اینجا"),
    page: "chat",
    audience: () => true,
    addedAt: "2026-10-10",
  },
  {
    id: "vardast-in-menu",
    // فقط وقتی وردست برای همین کاربر هست (سرصفحه این نشانه را می‌گذارد)
    selector: ".chat-header__btn--more[data-vardast-available]",
    text: "وردست حالا داخل این منوست",
    page: "chat",
    audience: () => true,
    addedAt: "2026-10-14",
  },
  {
    id: "p24-system-messages",
    selector: ".message-item--p24-system .message-item__bubble, .message-item__system-bubble--stacked",
    text: "پیام‌هایی که سامانه می‌فرستد، با نام پذیرش۲۴ می‌آیند",
    page: "chat",
    audience: () => true,
    addedAt: "2026-10-14",
  },
  {
    id: "appointment-line",
    selector: ".chat-header__appt-line",
    text: "زمان نوبت، زیر نام طرف گفت‌وگو",
    page: "chat",
    audience: () => true,
    addedAt: "2026-10-14",
  },
  {
    id: "national-code-in-sheet",
    selector: ".chat-header__btn--more",
    text: "کد ملی طرف گفت‌وگو هم در اطلاعات نوبت هست",
    page: "chat",
    // همان شرط سرور برای فرستادن کد ملی: گیرنده‌ی نوبتِ ویزیت آنلاین
    audience: (ctx) => !!ctx.isBookingReceiver,
    addedAt: "2026-10-14",
  },
  {
    id: "patient-insurance-and-cancel",
    release: true,
    selector: ".chat-header__info-pill",
    text: "بیمه‌ی پایه و تکمیلی بیمار و دکمه‌ی لغو نوبت حالا داخل اطلاعات نوبت است، لمس کنید",
    page: "chat",
    // همان شرط سرور: پزشکِ گیرنده‌ی نوبتِ ویزیت آنلاین
    audience: (ctx) => !!ctx.isBookingReceiver,
    addedAt: "2026-10-24",
  },
];
