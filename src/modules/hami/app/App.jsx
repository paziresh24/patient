import { useEffect, useState } from "react";
import Router from "next/router";
import { useLocation, useNavigate } from "./router";
import { notifyBootShellReady } from "./utils/bootShell";
import AuthGate from "./components/AuthGate";
import { CurrentUserProvider, useCurrentUser } from "./context/CurrentUserContext";
import { PresenceProvider } from "./context/PresenceContext";
import { TypingProvider } from "./context/TypingContext";
import { DoctorProfileProvider } from "./context/DoctorProfileContext";
import { UserProfileModalProvider } from "./context/UserProfileModalContext";
import { StoriesProvider } from "./context/StoriesContext";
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

/**
 * Everything the messenger's screens share (auth, user, presence, calls, …). The screens themselves
 * are Next pages (pages/_/chats, pages/_/chats/[id], …) rendered as children; this stays mounted
 * between them through the pages' shared layout.
 */
export default function App({ children }) {
  const [showTwoFaModal, setShowTwoFaModal] = useState(false);

  // Opening a chat is the next thing almost everyone does: fetch its page once the list has settled.
  useEffect(() => {
    const idle = window.requestIdleCallback || ((cb) => window.setTimeout(cb, 1500));
    const handle = idle(() => Router.prefetch("/_/chats/0/").catch(() => {}));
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
              {children}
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
