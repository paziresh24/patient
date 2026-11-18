// Client-only screen of the messenger: the chat list, a chat, or a chat setting — one page, so
// moving between them never leaves it. The list stays mounted (hidden) while a chat is open, like
// Telegram: going back shows it at once, where it was.
import { useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import ChatsShell from "../app/components/ChatsShell";
import ChatsListPage from "../app/components/ChatsListPage";
import ChatPage from "../app/components/ChatPage";
import SiteSettingsRedirect from "../app/components/SiteSettingsRedirect";
import { matchPath, Navigate, useLocation } from "../app/router";
import { useDesktopSplitLayout } from "../app/hooks/useMediaQuery";
import { CHATS_LIST_PAGE_TITLE, setDocumentTitle } from "../app/utils/pageTitle";
import { isSupportMode } from "../app/support/mode";
import { ChatsNotificationsSheet } from "@/modules/doctorHome/components/chatsNotificationsSheet";

const SupportNewRequest = dynamic(() => import("../app/support/SupportNewRequest"), { ssr: false });
const SmartIntakePlaygroundPage = dynamic(() => import("../app/components/SmartIntakePlaygroundPage"), { ssr: false });
const OwnerTrustAdminPage = dynamic(() => import("../app/components/OwnerTrustAdminPage"), { ssr: false });
const AnnouncementsPage = dynamic(() => import("../app/components/AnnouncementsPage"), { ssr: false });
const CreateAnnouncementPage = dynamic(() => import("../app/components/CreateAnnouncementPage"), { ssr: false });
const AnnouncementManagePage = dynamic(() => import("../app/components/AnnouncementManagePage"), { ssr: false });

// /chats/settings/<screen>: most of the messenger's settings live on the site's settings pages now.
const SITE_SCREENS = {
  "auto-reply": "autoReply",
  "smart-assistant": "smartAssistant",
  "chat-lifecycle": "chatClose",
  "two-factor": "twoFactor",
  notifications: "notifications",
  chat: "chat",
  "quick-chat": "chat",
};

// /chats/announcements[/create|/manage]: Paziresh24's news feed, a pane like a chat
function AnnouncementsScreen({ screen, split }) {
  const page =
    screen === "create" ? <CreateAnnouncementPage /> : screen === "manage" ? <AnnouncementManagePage /> : screen ? null : <AnnouncementsPage />;
  if (!page) return <Navigate to="/chats/announcements" replace />;
  return <div className={split ? "absolute inset-0 overflow-hidden" : "fixed inset-0 z-10 overflow-hidden"}>{page}</div>;
}

function SettingsScreen({ screen }) {
  if (screen === "auto-reply/playground") return <SmartIntakePlaygroundPage />;
  if (screen === "owner-trust") return <OwnerTrustAdminPage />;
  if (SITE_SCREENS[screen]) return <SiteSettingsRedirect screen={SITE_SCREENS[screen]} />;
  return <Navigate to="/chats" replace />;
}

export default function ChatsScreen() {
  const { pathname } = useLocation();
  const isDesktopSplit = useDesktopSplitLayout();
  const settings = matchPath("/chats/settings/*", pathname);
  const announcements = settings ? null : matchPath("/chats/announcements/*", pathname) || matchPath("/chats/announcements", pathname);
  // support: /chats/new is the new-request form, not a chat with the id «new»
  const newRequest = isSupportMode() && !settings && !announcements ? matchPath("/chats/new", pathname) : null;
  const chat = settings || announcements || newRequest ? null : matchPath("/chats/:id", pathname);

  const detail = newRequest ? (
    <div className={isDesktopSplit ? "absolute inset-0 overflow-hidden" : "fixed inset-0 z-10 overflow-hidden"}>
      <SupportNewRequest />
    </div>
  ) : settings ? (
    <SettingsScreen screen={settings.params["*"]} />
  ) : announcements ? (
    <AnnouncementsScreen screen={announcements.params?.["*"] || ""} split={isDesktopSplit} />
  ) : chat ? (
    <ChatPage />
  ) : null;
  const onList = !detail;

  // One element for the life of the screen: React skips the whole list on every route change
  // (opening a chat, going back, chat to chat) instead of re-rendering it behind the chat.
  const list = useMemo(() => <ChatsListPage />, []);
  useEffect(() => {
    if (onList) setDocumentTitle(CHATS_LIST_PAGE_TITLE);
  }, [onList]);

  // Desktop: the shell shows its own list next to the detail pane.
  if (isDesktopSplit)
    return (
      <ChatsShell>
        {detail}
        <ChatsNotificationsSheet active={onList} />
      </ChatsShell>
    );

  return (
    <ChatsShell>
      {/* the open chat is a fixed layer over it; the list keeps its layout (and scroll) and is only hidden */}
      <div style={{ display: "contents", visibility: detail ? "hidden" : undefined }} aria-hidden={detail ? true : undefined}>
        {list}
      </div>
      {detail}
      <ChatsNotificationsSheet active={onList} />
    </ChatsShell>
  );
}
