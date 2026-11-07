import { useEffect, useState } from "react";
import Modal from "@/common/components/atom/modal";
import { useLocation } from "./router";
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
import { cancelScheduledClose, scheduleCloseWhenIdle } from "./api/wsShared";
import GlobalExternalAlerts, { ExternalPushPreviewAnchor } from "./components/GlobalExternalAlerts";
import ConnectionStatusBar from "./components/ConnectionStatusBar";
import PushSubscriptionSync from "./components/PushSubscriptionSync";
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

/**
 * Everything the messenger's screens share (auth, user, presence, calls, …). The screens themselves
 * are Next pages (pages/_/chats, pages/_/chats/[id], …) rendered as children; this stays mounted
 * between them through the pages' shared layout.
 */
export default function App({ children }) {
  const [showTwoFaModal, setShowTwoFaModal] = useState(false);

  // Leaving the messenger for another page of the site: stop counting as «online» so the phone gets notifications.
  useEffect(() => {
    cancelScheduledClose();
    return () => scheduleCloseWhenIdle();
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
      <ShareTargetListener />
      <NotificationNavigation />
      <BootShellFallback />
      <GlobalExternalAlerts>
      <VoiceCallProvider>
      <PresenceProvider>
        <TypingProvider>
        <DoctorProfileProvider>
        <UserProfileModalProvider>
        <StoriesProvider>
        <div className="app-layout">
          <Modal
            isOpen={showTwoFaModal}
            onClose={() => {}}
            dismissible={false}
            name="two-fa"
            noHeader
            fullScreen
            bodyClassName="!p-0"
          >
            <div aria-label="احراز هویت دو مرحله‌ای">
              <TwoFaVerifyForm onSuccess={() => window.location.reload()} />
            </div>
          </Modal>
          <main className="app-window">
            <ConnectionStatusBar placement="fixed" />
            <ExternalPushPreviewAnchor variant="app" />
            <PageTransition>
              {children}
            </PageTransition>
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
