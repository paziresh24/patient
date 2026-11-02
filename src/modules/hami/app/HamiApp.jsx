/**
 * The Hami messenger as a part of the site (it used to be a separate app inside an iframe).
 * Entry that replaces the old src/main.jsx: providers, styles and start-up work. Client only.
 */
import { useEffect, useState } from "react";
import "./utils/betaComposer";
import "./api/client"; // fetch interceptor: 401 -> NEED_LOGIN_EVENT (login modal)
import "./index.css";
import "./App.css";
import "./styles/motion.css";
import "./styles/motion-telegram.css";
import "./styles/bootShellSync.css";
import "./components/AppBootScreen.css";
import "./styles/story-ring.css";
import "./styles/avatar-online-dot.css";
import "./styles/app-sheet-modal.css";
import App from "./App.jsx";
import AppErrorBoundary from "./components/AppErrorBoundary";
import HamiStyles from "./HamiStyles";
import { RouteChatsSkeleton } from "../components/nativeChatsSkeleton";
import { hydrateAppDataCache } from "./utils/appDataCache";
import { warmPazireshAvatarCache } from "./utils/pazireshAvatarLoader";
import { bootstrapPendingSendQueue } from "./utils/pendingSendQueue";
import { applySplitListPaneWidthCssVar } from "./utils/splitListPaneWidth";
import { startAutoEnter } from "./utils/autoEnter";
import { startMicroFx } from "./utils/microFx";

/** The messenger's shared shell; children is the current screen (a Next page). */
export default function HamiApp({ children }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.documentElement.classList.add("beta-flat");
    bootstrapPendingSendQueue();
    applySplitListPaneWidthCssVar();
    // Chats and avatars saved on the phone are read before the first paint, but never wait for more than 600 ms.
    let alive = true;
    // already started with the page (app/boot.js): usually done before this chunk even arrived
    Promise.race([
      Promise.all([hydrateAppDataCache().catch(() => {}), warmPazireshAvatarCache().catch(() => {})]),
      new Promise((resolve) => setTimeout(resolve, 600)),
    ]).then(() => alive && setReady(true));
    return () => {
      alive = false;
      document.documentElement.classList.remove("beta-flat");
    };
  }, []);

  // the safety net of motion: whatever appears without an entrance of its own gets one
  useEffect(() => {
    if (!ready) return undefined;
    const root = document.querySelector(".hami-root");
    const stopEnter = startAutoEnter(root);
    const stopFx = startMicroFx(root);
    return () => {
      stopEnter();
      stopFx();
    };
  }, [ready]);

  // keep the page's first frame up while saved chats are read (it used to be a blank white page)
  if (!ready)
    return (
      <>
        <HamiStyles />
        <RouteChatsSkeleton />
      </>
    );

  return (
    <>
      <HamiStyles />
      <div className="hami-root">
        <AppErrorBoundary>
          <App>{children}</App>
        </AppErrorBoundary>
      </div>
    </>
  );
}
