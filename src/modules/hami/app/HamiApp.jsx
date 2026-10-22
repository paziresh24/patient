/**
 * The Hami messenger as a part of the site (it used to be a separate app inside an iframe).
 * Entry that replaces the old src/main.jsx: providers, styles and start-up work. Client only.
 */
import { useEffect, useState } from "react";
import { BrowserRouter, useLocation } from "react-router-dom";
import { MantineProvider } from "@mantine/core";
import { ModalsProvider } from "@mantine/modals";
import { Notifications } from "@mantine/notifications";
// In a cascade layer, so the site's own (unlayered) CSS always wins over Mantine's reset.
import "@mantine/core/styles.layer.css";
import "@mantine/notifications/styles.layer.css";
import "./utils/betaComposer";
import "./api/client"; // fetch interceptor: 401 -> NEED_LOGIN_EVENT (login modal)
import "./index.css";
import "./App.css";
import "./styles/edge-blur-scrim.css";
import "./styles/motion.css";
import "./styles/bootShellSync.css";
import "./components/AppBootScreen.css";
import "./styles/story-ring.css";
import "./styles/avatar-online-dot.css";
import "./MantineModals.css";
import "./styles/app-sheet-modal.css";
import "./styles/settings-shell.css";
import App from "./App.jsx";
import AppErrorBoundary from "./components/AppErrorBoundary";
import HamiStyles from "./HamiStyles";
import { hydrateAppDataCache } from "./utils/appDataCache";
import { bootstrapPendingSendQueue } from "./utils/pendingSendQueue";
import { applySplitListPaneWidthCssVar } from "./utils/splitListPaneWidth";

import { HAMI_MOUNT } from "./utils/hamiPaths";

// Tells the page around the messenger where it is (it decides bottom navigation and the assistant).
function RouteReporter({ onRouteChange }) {
  const { pathname } = useLocation();
  useEffect(() => {
    onRouteChange?.(pathname);
  }, [pathname, onRouteChange]);
  return null;
}

const modalClassNames = {
  header: "app-confirm-modal-header",
  title: "app-confirm-modal-title",
  body: "app-confirm-modal-body",
  content: "app-confirm-modal-content",
  close: "app-confirm-modal-close",
};

const theme = { dir: "rtl", fontFamily: "inherit" };

export default function HamiApp({ onRouteChange }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.documentElement.classList.add("beta-flat");
    bootstrapPendingSendQueue();
    applySplitListPaneWidthCssVar();
    // Chats saved on the phone are read before the first paint, but never wait for more than 600 ms.
    let alive = true;
    Promise.race([
      hydrateAppDataCache().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 600)),
    ]).then(() => alive && setReady(true));
    return () => {
      alive = false;
      document.documentElement.classList.remove("beta-flat");
    };
  }, []);

  if (!ready) return <HamiStyles />;

  return (
    <>
      <HamiStyles />
      <div className="hami-root">
        <MantineProvider theme={theme}>
          <Notifications position="bottom-center" dir="rtl" zIndex={100100} />
          <ModalsProvider modalProps={{ classNames: modalClassNames, radius: "md", size: "sm" }}>
            <BrowserRouter basename={HAMI_MOUNT} unstable_useTransitions={false}>
              <RouteReporter onRouteChange={onRouteChange} />
              <AppErrorBoundary>
                <App />
              </AppErrorBoundary>
            </BrowserRouter>
          </ModalsProvider>
        </MantineProvider>
      </div>
    </>
  );
}
