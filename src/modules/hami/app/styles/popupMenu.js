// Telegram popup menu (long-press on a message/chat, the ⋮ menu): white card, soft shadow,
// one-line 48px rows with a 15px label and a grey 22px icon. Shared so every menu in the messenger looks the same.
export const POPUP_MENU =
  "overflow-hidden rounded-xl border-0 bg-white py-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.28),0_2px_8px_rgba(0,0,0,0.14)] [direction:rtl]";
export const POPUP_MENU_ITEM =
  "flex h-12 w-full min-w-0 cursor-pointer items-center gap-4 whitespace-nowrap border-0 bg-transparent px-4 text-start font-[inherit] text-[15px] font-normal text-slate-900 transition-colors [direction:rtl] enabled:hover:bg-slate-100 enabled:active:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 [&_svg]:h-[22px] [&_svg]:w-[22px] [&_svg]:shrink-0 [&_svg]:text-slate-500";
export const POPUP_MENU_ITEM_DANGER = `${POPUP_MENU_ITEM} !text-red-600 [&_svg]:!text-red-600 enabled:hover:bg-red-50 enabled:active:bg-red-50`;
