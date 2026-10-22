import { useEffect } from "react";
import { Outlet, useMatch } from "react-router-dom";
import { useDoctorProfile } from "../context/DoctorProfileContext";
import { AudioPlayerProvider } from "../context/AudioPlayerContext";
import GlobalAudioPlayerEngine from "./GlobalAudioPlayerEngine";
import { CHATS_LIST_PAGE_TITLE, setDocumentTitle } from "../utils/pageTitle";
import { useDesktopSplitLayout } from "../hooks/useMediaQuery";
import { useSplitListPaneWidth } from "../hooks/useSplitListPaneWidth";
import TicketsSidebar from "./TicketsSidebar";
import ChatsEmptyPane from "./ChatsEmptyPane";
import "./ChatsShell.css";

/**
 * Layout shell for /chats routes.
 * Mobile (<1081px): single-pane — list OR chat/settings via nested routes.
 * Desktop (≥1081px): split-pane — list (right) + chat/settings/placeholder (left).
 */
export default function ChatsShell() {
  const isDesktopSplit = useDesktopSplitLayout();
  const settingsMatch = useMatch("/chats/settings/*");
  const chatMatch = useMatch("/chats/:id");
  const isSettingsPane = !!settingsMatch;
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
        <Outlet />
      </AudioPlayerProvider>
    );
  }

  return (
    <AudioPlayerProvider>
    <GlobalAudioPlayerEngine />
    <div
      ref={shellRef}
      className={`chats-shell chats-shell--split chats-shell__wallpaper${isResizing ? " chats-shell--resizing" : ""}${isSettingsPane ? " chats-shell--settings" : ""}`}
      dir="rtl"
      style={{ "--chats-list-pane-width": `${listWidth}px` }}
    >
      <aside className="chats-shell__list" aria-label="لیست گفتگوها">
        <div
          className="chats-shell__resize-handle"
          role="separator"
          aria-orientation="vertical"
          aria-label="تغییر عرض لیست گفتگوها"
          aria-valuemin={listWidthMin}
          aria-valuemax={listWidthMax}
          aria-valuenow={Math.round(listWidth)}
          tabIndex={0}
          onPointerDown={onResizePointerDown}
          onDoubleClick={onResizeDoubleClick}
        />
        <div className="chat-page chat-page--list">
          <TicketsSidebar
            isOpen
            onClose={null}
            currentTicketId={currentTicketId}
            mode="pane"
            onHasAssigneeTicketChange={setHasAssigneeTicket}
          />
        </div>
      </aside>
      <main className="chats-shell__detail" aria-label={isSettingsPane ? "تنظیمات" : "گفتگو"}>
        {showDetailOutlet ? <Outlet /> : <ChatsEmptyPane />}
      </main>
    </div>
    </AudioPlayerProvider>
  );
}
