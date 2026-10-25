// Client-only screen of the messenger (its modules read window on import); loaded by its Next page.
import { useRouter } from "next/router";
import ChatsShell from "../app/components/ChatsShell";
import OwnerTrustAdminPage from "../app/components/OwnerTrustAdminPage";
import SiteSettingsRedirect from "../app/components/SiteSettingsRedirect";
import SmartIntakePlaygroundPage from "../app/components/SmartIntakePlaygroundPage";
import { Navigate } from "../app/router";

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

function SettingsScreen() {
  const { query } = useRouter();
  const screen = [].concat(query.screen ?? []).join("/");
  if (screen === "auto-reply/playground") return <SmartIntakePlaygroundPage />;
  if (screen === "owner-trust") return <OwnerTrustAdminPage />;
  if (SITE_SCREENS[screen]) return <SiteSettingsRedirect screen={SITE_SCREENS[screen]} />;
  return <Navigate to="/chats" replace />;
}

export default function ChatsSettingsScreen() {
  return (
    <ChatsShell>
      <SettingsScreen />
    </ChatsShell>
  );
}
