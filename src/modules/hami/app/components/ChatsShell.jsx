import { useEffect } from "react";
import { useMatch } from "../router";
import { useDoctorProfile } from "../context/DoctorProfileContext";
import { AudioPlayerProvider } from "../context/AudioPlayerContext";
import GlobalAudioPlayerEngine from "./GlobalAudioPlayerEngine";
import { CHATS_LIST_PAGE_TITLE, setDocumentTitle } from "../utils/pageTitle";
import { useDesktopSplitLayout } from "../hooks/useMediaQuery";
import { useSplitListPaneWidth } from "../hooks/useSplitListPaneWidth";
import TicketsSidebar from "./TicketsSidebar";
import ChatsEmptyPane from "./ChatsEmptyPane";
import cn from "@/common/utils/classNames";
// shared wallpaper tokens (.chats-shell__wallpaper, .chat-page--list); move to the shared css registry, then drop this line

// صفحه‌های تنظیمات که در پنل گفت‌وگوی دسکتاپ پر می‌شوند (فرزند مستقیم main)
const SETTINGS_PAGES = ".cl-settings,.auto-reply-page,.si-playground,.si-sim,.two-fa-page,.notif-settings-page,.quick-chat-page";
const SETTINGS_SCROLL = ".cl-settings__scroll,.auto-reply-page__content,.two-fa-page__content,.notif-settings-page__content,.quick-chat-page__content";

const DETAIL_CLASS = cn(
  "chats-shell__detail relative h-full min-h-0 min-w-0 flex-[1_1_auto] overflow-hidden bg-transparent",
  // والپیپر فقط روی shell؛ ChatPage شفاف می‌ماند تا گوشه گرد هماهنگ بماند
  "[&_.chat-page]:absolute [&_.chat-page]:inset-0 [&_.chat-page]:!h-full [&_.chat-page]:w-full [&_.chat-page]:min-h-0 [&_.chat-page]:max-h-none [&_.chat-page]:![background:transparent]",
  "[&_.chat-page__body]:bg-transparent [&_.chat-page__list]:bg-transparent [&_.chats-empty-pane]:![background:transparent]",
  `[&>:is(${SETTINGS_PAGES})]:absolute [&>:is(${SETTINGS_PAGES})]:inset-0 [&>:is(${SETTINGS_PAGES})]:h-full [&>:is(${SETTINGS_PAGES})]:w-full`,
  `[&>:is(${SETTINGS_PAGES})]:min-h-0 [&>:is(${SETTINGS_PAGES})]:max-h-none [&>:is(${SETTINGS_PAGES})]:overflow-hidden`,
  `[&>:is(${SETTINGS_PAGES})]:flex [&>:is(${SETTINGS_PAGES})]:flex-col [&>:is(${SETTINGS_PAGES})]:rounded-[var(--chats-shell-inner-radius,14px)]`,
  `[&>:is(${SETTINGS_PAGES})_:is(${SETTINGS_SCROLL})]:min-h-0 [&>:is(${SETTINGS_PAGES})_:is(${SETTINGS_SCROLL})]:flex-[1_1_auto]`
);

const LIST_CLASS = cn(
  "chats-shell__list relative isolate z-[2] h-full min-h-0 w-[var(--chats-list-pane-width,380px)] min-w-0 max-w-none flex-[0_0_var(--chats-list-pane-width,380px)] overflow-hidden overflow-x-clip bg-transparent [contain:layout_paint]",
  "[border-end-end-radius:var(--chats-shell-inner-radius)] [border-start-end-radius:var(--chats-shell-inner-radius)]",
  // پس‌زمینه خاکستری لیست
  "before:pointer-events-none before:absolute before:inset-0 before:z-0 before:bg-slate-100 before:content-[''] before:[border-end-end-radius:inherit] before:[border-start-end-radius:inherit]",
  // خط جداکننده روی لبه — بالاتر از محتوا تا زیر خط نرود
  "after:pointer-events-none after:absolute after:inset-0 after:z-[5] after:border-e after:border-slate-200 after:content-[''] after:[border-end-end-radius:inherit] after:[border-start-end-radius:inherit]"
);

const LIST_PAGE_CLASS = cn(
  "chat-page chat-page--list relative z-[1] box-border !h-full min-h-0 max-h-none w-full min-w-0 max-w-full overflow-hidden overflow-x-clip ![background:transparent]",
  "[&_.tickets-sidebar--pane]:w-full [&_.tickets-sidebar--pane]:min-w-0 [&_.tickets-sidebar--pane]:max-w-full [&_.tickets-sidebar--pane]:pe-0",
  "[&_.header-user__dropdown]:max-w-[min(260px,calc(100%-12px))]",
  "[&_.stories-strip]:min-w-0 [&_.stories-strip]:max-w-full [&_.stories-strip-inner]:min-w-0 [&_.stories-strip-inner]:max-w-full"
);

const RESIZE_HANDLE_CLASS =
  "absolute inset-y-0 -end-[5px] z-[12] m-0 w-[10px] cursor-col-resize touch-none border-none bg-transparent p-0 outline-none focus-visible:shadow-[inset_0_0_0_2px_rgba(56,97,251,0.35)] " +
  "before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 before:bg-slate-900/10 before:transition-[background-color,width] before:duration-150 before:content-[''] " +
  "hover:before:w-0.5 hover:before:bg-primary/[0.55] focus-visible:before:w-0.5 focus-visible:before:bg-primary/[0.55]";

/**
 * Layout shell for /chats routes.
 * Mobile (<1081px): single-pane — the page's own screen (list, chat or settings).
 * Desktop (≥1081px): split-pane — list (right) + chat/settings/placeholder (left).
 */
export default function ChatsShell({ children }) {
  const isDesktopSplit = useDesktopSplitLayout();
  const settingsMatch = useMatch("/chats/settings/*");
  const announcementsMatch = useMatch("/chats/announcements/*");
  const chatMatch = useMatch("/chats/:id");
  const isSettingsPane = !!settingsMatch || !!announcementsMatch;
  const currentTicketId = isSettingsPane ? null : (chatMatch?.params?.id ?? null);
  const showDetailOutlet = isSettingsPane || !!currentTicketId;
  const { setHasAssigneeTicket } = useDoctorProfile();
  const {
    shellRef,
    listWidth,
    isResizing,
    onResizePointerDown,
    onResizeDoubleClick,
    listWidthMin,
    listWidthMax,
  } = useSplitListPaneWidth(isDesktopSplit);

  useEffect(() => {
    if (isDesktopSplit && !currentTicketId && !isSettingsPane) {
      setDocumentTitle(CHATS_LIST_PAGE_TITLE);
    }
  }, [isDesktopSplit, currentTicketId, isSettingsPane]);

  if (!isDesktopSplit) {
    return (
      <AudioPlayerProvider>
        <GlobalAudioPlayerEngine />
        {children}
      </AudioPlayerProvider>
    );
  }

  return (
    <AudioPlayerProvider>
    <GlobalAudioPlayerEngine />
    <div
      ref={shellRef}
      className={cn(
        "chats-shell--split chats-shell__wallpaper !bg-none !bg-slate-100 flex h-full min-h-0 w-full flex-[1_1_auto] flex-row overflow-hidden [--chats-shell-inner-radius:14px] [background-attachment:scroll] [@media(min-width:1400px)]:[--chats-shell-inner-radius:16px]",
        isResizing && "cursor-col-resize select-none [&_*]:!cursor-col-resize [&_.chats-shell__detail]:pointer-events-none [&_.chats-shell__list]:pointer-events-none"
      )}
      dir="rtl"
      style={{ "--chats-list-pane-width": `${listWidth}px` }}
    >
      <aside className={LIST_CLASS} aria-label="لیست گفت‌وگوها">
        <div
          className={cn(RESIZE_HANDLE_CLASS, isResizing && "before:w-0.5 before:bg-primary/[0.55]")}
          role="separator"
          aria-orientation="vertical"
          aria-label="تغییر عرض لیست گفت‌وگوها"
          aria-valuemin={listWidthMin}
          aria-valuemax={listWidthMax}
          aria-valuenow={Math.round(listWidth)}
          tabIndex={0}
          onPointerDown={onResizePointerDown}
          onDoubleClick={onResizeDoubleClick}
        />
        <div className={LIST_PAGE_CLASS}>
          <TicketsSidebar
            isOpen
            onClose={null}
            currentTicketId={currentTicketId}
            mode="pane"
            onHasAssigneeTicketChange={setHasAssigneeTicket}
          />
        </div>
      </aside>
      <main
        className={cn(DETAIL_CLASS, !!settingsMatch && "bg-slate-100 rounded-[var(--chats-shell-inner-radius,14px)]")}
        aria-label={announcementsMatch ? "اطلاع‌رسانی" : isSettingsPane ? "تنظیمات" : "گفت‌وگو"}>
        {showDetailOutlet ? children : <ChatsEmptyPane />}
      </main>
    </div>
    </AudioPlayerProvider>
  );
}
