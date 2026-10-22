import { lazy, Suspense, useEffect, useState } from "react";
import { Routes, Route, Navigate, useParams, useLocation, useNavigate } from "react-router-dom";
import { notifyBootShellReady } from "./utils/bootShell";
import AuthGate from "./components/AuthGate";
import { CurrentUserProvider, useCurrentUser } from "./context/CurrentUserContext";
import { PresenceProvider } from "./context/PresenceContext";
import { TypingProvider } from "./context/TypingContext";
import { DoctorProfileProvider } from "./context/DoctorProfileContext";
import { UserProfileModalProvider } from "./context/UserProfileModalContext";
import { StoriesProvider } from "./context/StoriesContext";
import ChatsListPage from "./components/ChatsListPage";
import ChatsShell from "./components/ChatsShell";
import TwoFaVerifyForm from "./components/TwoFaVerifyForm";
import { NEED_TWO_FA_EVENT } from "./api/client";
import GlobalExternalAlerts, { ExternalPushPreviewAnchor } from "./components/GlobalExternalAlerts";
import ConnectionStatusBar from "./components/ConnectionStatusBar";
import PushSubscriptionSync from "./components/PushSubscriptionSync";
import NativePushRegistration from "./components/NativePushRegistration";
import ShareTargetListener from "./components/ShareTargetListener";
import PageTransition from "./components/motion/PageTransition";
import VoiceCallProvider from "./voiceCall/VoiceCallProvider";
import NotificationNavigation from "./push/NotificationNavigation";

// Every page except the chat list loads on demand: the list is what people see first, and the
// messenger's CSS (about 900 KB) and code for settings, stories and the rest should not block it.
function lazyPage(load) {
  const Page = lazy(load);
  Page.preload = load;
  return Page;
}
const ChatPage = lazyPage(() => import("./components/ChatPage"));
const ChatSettingsPage = lazyPage(() => import("./components/ChatSettingsPage"));
const ProfilePage = lazyPage(() => import("./components/ProfilePage"));
const UserProfilePage = lazyPage(() => import("./components/UserProfilePage"));
const HealthRecordPage = lazyPage(() => import("./components/healthRecord/HealthRecordPage"));
const AutoReplySettingsPage = lazyPage(() => import("./components/AutoReplySettingsPage"));
const SmartAssistantSettingsPage = lazyPage(() => import("./components/SmartAssistantSettingsPage"));
const SmartIntakePlaygroundPage = lazyPage(() => import("./components/SmartIntakePlaygroundPage"));
const ChatLifecycleSettingsPage = lazyPage(() => import("./components/ChatLifecycleSettingsPage"));
const TwoFactorSettingsPage = lazyPage(() => import("./components/TwoFactorSettingsPage"));
const QuickChatSettingsPage = lazyPage(() => import("./components/QuickChatSettingsPage"));
const NotificationSettingsPage = lazyPage(() => import("./components/NotificationSettingsPage"));
const OwnerTrustAdminPage = lazyPage(() => import("./components/OwnerTrustAdminPage"));
const StoriesPage = lazyPage(() => import("./components/StoriesPage"));
const StoryViewer = lazyPage(() => import("./components/StoryViewer"));
const CreateStory = lazyPage(() => import("./components/CreateStory"));
const CallRoomPage = lazyPage(() => import("./voiceCall/CallRoomPage"));

function BootShellFallback() {
  const location = useLocation();

  useEffect(() => {
    const isChatsListHome = location.pathname === "/" || location.pathname === "/chats";
    if (isChatsListHome) return;
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => notifyBootShellReady());
    });
    return () => cancelAnimationFrame(frame);
  }, [location.pathname]);

  return null;
}

function ClarityIdentify() {
  const { remoteId } = useCurrentUser();

  useEffect(() => {
    if (!remoteId) return;
    if (typeof window !== "undefined" && window.clarity) {
      try {
        window.clarity("identify", String(remoteId));
        window.clarity("set", "remote_id", String(remoteId));
      } catch (_) {
        // Swallow errors to avoid impacting the app if Clarity is unavailable
      }
    }
  }, [remoteId]);

  return null;
}

function RedirectTicketsToChats() {
  const { id } = useParams();
  return <Navigate to={`/chats/${id}`} replace />;
}

function NativeTelegramBackBehavior() {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!window.Capacitor?.isNativePlatform?.()) return;
    const inChatRoute = /^\/chats\/[^/]+/.test(location.pathname);
    if (!inChatRoute) return;

    let removeListener = null;
    let disposed = false;

    import("@capacitor/app")
      .then(({ App: CapacitorApp }) =>
        CapacitorApp.addListener("backButton", () => {
          if (window.history.state?.hamiOverlay) {
            window.history.back();
            return;
          }
          navigate("/chats");
        })
      )
      .then((listener) => {
        if (disposed) {
          listener?.remove?.();
          return;
        }
        removeListener = () => listener?.remove?.();
      })
      .catch(() => {
        // Fail silently to avoid impacting navigation if plugin import fails.
      });

    return () => {
      disposed = true;
      removeListener?.();
    };
  }, [location.pathname, navigate]);

  return null;
}

export default function App() {
  const [showTwoFaModal, setShowTwoFaModal] = useState(false);

  // Opening a chat is the next thing almost everyone does: fetch its code once the list has settled.
  useEffect(() => {
    const idle = window.requestIdleCallback || ((cb) => window.setTimeout(cb, 1500));
    const handle = idle(() => ChatPage.preload());
    return () => (window.cancelIdleCallback || window.clearTimeout)(handle);
  }, []);

  useEffect(() => {
    const isCapacitor = !!(window.Capacitor?.isNativePlatform());
    if (isCapacitor) {
      document.documentElement.classList.add("app-native-shell");
      document.body.classList.add("app-native-shell");
      import("./notifications/nativeNotifications").then(
        ({ requestNativeNotificationPermission }) => {
          requestNativeNotificationPermission();
        }
      );
    }
    return () => {
      document.documentElement.classList.remove("app-native-shell");
      document.body.classList.remove("app-native-shell");
    };
  }, []);

  useEffect(() => {
    const handler = () => setShowTwoFaModal(true);
    window.addEventListener(NEED_TWO_FA_EVENT, handler);
    return () => window.removeEventListener(NEED_TWO_FA_EVENT, handler);
  }, []);

  return (
    <AuthGate>
      <CurrentUserProvider>
      <ClarityIdentify />
      <PushSubscriptionSync />
      <NativePushRegistration />
      <ShareTargetListener />
      <NotificationNavigation />
      <BootShellFallback />
      <NativeTelegramBackBehavior />
      <GlobalExternalAlerts>
      <VoiceCallProvider>
      <PresenceProvider>
        <TypingProvider>
        <DoctorProfileProvider>
        <UserProfileModalProvider>
        <StoriesProvider>
        <div className="app-layout">
          {showTwoFaModal && (
            <div className="app-two-fa-overlay motion-overlay-enter" role="dialog" aria-modal="true" aria-label="احراز هویت دو مرحله‌ای">
              <div className="app-two-fa-overlay__backdrop motion-overlay-enter" />
              <div className="app-two-fa-overlay__content motion-content-enter">
                <TwoFaVerifyForm onSuccess={() => window.location.reload()} />
              </div>
            </div>
          )}
          <main className="app-window">
            <ConnectionStatusBar placement="fixed" />
            <ExternalPushPreviewAnchor variant="app" />
            <PageTransition>
              <Suspense fallback={null}>
              <Routes>
                <Route path="/" element={<Navigate to="/chats" replace />} />
                <Route path="/chats" element={<ChatsShell />}>
                  <Route index element={<ChatsListPage />} />
                  <Route path="settings/auto-reply" element={<AutoReplySettingsPage />} />
                  <Route path="settings/smart-assistant" element={<SmartAssistantSettingsPage />} />
                  <Route path="settings/auto-reply/playground" element={<SmartIntakePlaygroundPage />} />
                  <Route path="settings/chat-lifecycle" element={<ChatLifecycleSettingsPage />} />
                  <Route path="settings/two-factor" element={<TwoFactorSettingsPage />} />
                  <Route path="settings/notifications" element={<NotificationSettingsPage />} />
                  <Route path="settings/chat" element={<ChatSettingsPage />} />
                  <Route path="settings/quick-chat" element={<QuickChatSettingsPage />} />
                  <Route path="settings/owner-trust" element={<OwnerTrustAdminPage />} />
                  <Route path=":id" element={<ChatPage />} />
                </Route>
                <Route path="/calls/room" element={<CallRoomPage />} />
                <Route path="/chat-profile/:remoteId" element={<UserProfilePage />} />
                <Route path="/chat-profile" element={<ProfilePage />} />
                <Route path="/chat-health-record" element={<HealthRecordPage />} />
                <Route path="/settings/auto-reply" element={<Navigate to="/chats/settings/auto-reply" replace />} />
                <Route path="/settings/smart-assistant" element={<Navigate to="/chats/settings/smart-assistant" replace />} />
                <Route
                  path="/settings/auto-reply/playground"
                  element={<Navigate to="/chats/settings/auto-reply/playground" replace />}
                />
                <Route path="/settings/chat-lifecycle" element={<Navigate to="/chats/settings/chat-lifecycle" replace />} />
                <Route path="/settings/two-factor" element={<Navigate to="/chats/settings/two-factor" replace />} />
                <Route path="/settings/notifications" element={<Navigate to="/chats/settings/notifications" replace />} />
                <Route path="/settings/quick-chat" element={<Navigate to="/chats/settings/quick-chat" replace />} />
                <Route path="/settings/owner-trust" element={<Navigate to="/chats/settings/owner-trust" replace />} />
                <Route path="/stories" element={<StoriesPage />} />
                <Route path="/stories/create" element={<CreateStory />} />
                <Route path="/stories/:id" element={<StoryViewer />} />
                <Route path="/tickets" element={<Navigate to="/chats" replace />} />
                <Route path="/tickets/:id" element={<RedirectTicketsToChats />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
              </Suspense>
            </PageTransition>
            <div id="user-profile-modal-root" aria-hidden="true" />
          </main>
        </div>
        </StoriesProvider>
        </UserProfileModalProvider>
        </DoctorProfileProvider>
        </TypingProvider>
      </PresenceProvider>
      </VoiceCallProvider>
      </GlobalExternalAlerts>
      </CurrentUserProvider>
    </AuthGate>
  );
}
