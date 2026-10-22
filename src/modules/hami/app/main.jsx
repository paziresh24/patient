import { ENV } from "./env";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { MantineProvider } from "@mantine/core";
import { ModalsProvider } from "@mantine/modals";
import { Notifications } from "@mantine/notifications";
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
// طرح تازه (صاف، به سبک تلگرام) همیشه از همین‌جا بار می‌شود، مستقل از بقیه‌ی فایل‌ها
import "./utils/betaComposer";
import "./api/client"; // fetch interceptor: 401 -> NEED_LOGIN_EVENT (مودال ورود)
import "./index.css";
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
import { hydrateAppDataCache } from "./utils/appDataCache";
import { bootstrapPendingSendQueue } from "./utils/pendingSendQueue";
import { applySplitListPaneWidthCssVar } from "./utils/splitListPaneWidth";
import { BOOT_SHELL_READY_EVENT } from "./utils/bootShell";
import { initPwaServiceWorker } from "./pwa/pwaUpdate";
import {
  clearStaleBundleReloadGuard,
  initStaleBundleRecovery,
} from "./utils/staleBundleRecovery";

// گفتگوهای ذخیره‌شده‌ی گوشی پیش از اولین نمایش خوانده می‌شوند تا چت بی‌لودینگ باز شود.
// اگر خواندن کند بود، بیشتر از ۶۰۰ میلی‌ثانیه منتظر نمی‌مانیم.
// صفحه‌ی زنگِ WebView اپ: مستقل و سبک، بدون ورود، بدون سرویس‌ورکر و بدون بار کامل اپ
const isNativeRingingPage = /(^|\/)calls\/ringing\/?$/.test(window.location.pathname);

// جواب‌دادن از اپ (?call=…&answer=1): کتابخانه‌ی تماس همین حالا بار شود، نه بعد از پذیرفتن
if (new URLSearchParams(window.location.search).get("answer") === "1") {
  import("livekit-client").catch(() => {});
}

const appDataCacheReady = Promise.race([
  hydrateAppDataCache().catch(() => {}),
  new Promise((resolve) => setTimeout(resolve, 600)),
]);
if (!isNativeRingingPage) {
  bootstrapPendingSendQueue();
  applySplitListPaneWidthCssVar();
  initStaleBundleRecovery();
  initPwaServiceWorker();
}

if (ENV.PROD && !("serviceWorker" in navigator)) {
  console.warn(
    "[PWA] Service workers unavailable. Use HTTPS (not plain HTTP on a custom domain)."
  );
}

const modalClassNames = {
  header: "app-confirm-modal-header",
  title: "app-confirm-modal-title",
  body: "app-confirm-modal-body",
  content: "app-confirm-modal-content",
  close: "app-confirm-modal-close",
};

const rootElement = document.getElementById("root");
const bootLoaderElement = document.getElementById("boot-loader");

if (bootLoaderElement) {
  let dismissed = false;
  const dismissBootLoader = () => {
    if (dismissed) return;
    dismissed = true;
    bootLoaderElement.classList.add("boot-loader--exit");
    const remove = () => bootLoaderElement.remove();
    bootLoaderElement.addEventListener("transitionend", remove, { once: true });
    window.setTimeout(remove, 400);
  };
  // Only clear recovery guard after a real successful boot — not the 4s fallback.
  window.addEventListener(
    BOOT_SHELL_READY_EVENT,
    () => {
      clearStaleBundleReloadGuard();
      dismissBootLoader();
    },
    { once: true }
  );
  window.setTimeout(dismissBootLoader, 4000);
}

if (isNativeRingingPage) {
  document.documentElement.classList.add("nrs-page");
  bootLoaderElement?.remove();
  import("./voiceCall/NativeRingingScreen").then((mod) => {
    const NativeRingingScreen = mod.default;
    createRoot(rootElement).render(<NativeRingingScreen />);
  });
} else appDataCacheReady.then(() => {
  createRoot(rootElement).render(
    <StrictMode>
      <MantineProvider theme={{ dir: "rtl", fontFamily: "IRANSansXV, Tahoma, sans-serif" }}>
        <Notifications
          position="bottom-center"
          dir="rtl"
          zIndex={100100}
        />
        <ModalsProvider
          modalProps={{
            classNames: modalClassNames,
            radius: "md",
            size: "sm",
          }}
        >
          <BrowserRouter unstable_useTransitions={false}>
            <AppErrorBoundary>
              <App />
            </AppErrorBoundary>
          </BrowserRouter>
        </ModalsProvider>
      </MantineProvider>
    </StrictMode>
  );
});

// نشانِ نسخه: نامِ فایلِ برنامه را عوض می‌کند تا مرورگرهایی که 404ِ نسخه‌ی قبل را ذخیره کرده‌اند، فایلِ تازه بگیرند.
window.__HAMI_BUILD__ = "2026-10-11-assets-404";
