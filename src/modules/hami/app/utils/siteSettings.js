import Router from "next/router";

/** Messenger settings/profile live in the site's own profile page (`/_/profile?screen=…`), not in the messenger. */
export const SITE_SETTINGS_SCREEN = {
  "/chats/settings/auto-reply": "autoReply",
  "/chats/settings/smart-assistant": "smartAssistant",
  "/chats/settings/chat-lifecycle": "chatClose",
  "/chats/settings/two-factor": "twoFactor",
  "/chats/settings/notifications": "notifications",
  "/chats/settings/chat": "chat",
  "/chats/settings/quick-chat": "chat",
};

export function siteProfileUrl(screen) {
  return screen ? `/_/profile?screen=${screen}` : "/_/profile";
}

export function openSiteProfile(screen, { replace = false } = {}) {
  const url = siteProfileUrl(screen);
  return replace ? Router.replace(url) : Router.push(url);
}
