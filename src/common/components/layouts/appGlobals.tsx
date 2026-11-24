/**
 * What every page ran in `_app` around the page (network status, app update, GrowthBook, RUM, attribution, GTM,
 * push, token upgrade…), unchanged — shared by the full app (fullApp.tsx) and the lean home's session island, so
 * the lean `/` does exactly the same after it is interactive. docs/performance.md §۳.۳۰
 */
import { syncClarityForPath } from '@/common/services/clarity/pauseOnPrivatePages';
import { captureFirstTouchAttribution } from "@/common/analytics/attribution";
import { ensureBuildManifest } from "@/common/utils/buildManifestRecovery";
import useApplication from "@/common/hooks/useApplication";
import useCustomize from "@/common/hooks/useCustomize";
import { useNetworkStatus } from "@/common/hooks/useNetworkStatus";
import useServerQuery from "@/common/hooks/useServerQuery";
import { getCookie } from "cookies-next";
import getConfig from "next/config";
import { useAppUpdate } from "@/common/hooks/useAppUpdate";
import { NextRouter, useRouter } from "next/router";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { useSharedEffect } from "@/common/hooks/useSharedEffect";
import { useUserInfoStore } from "@/modules/login/store/userInfo";
import axios from "axios";
import { useNotificationPermission } from "@/common/hooks/useNotificationPermission";
import { useNativePushAutoLink } from "@/modules/doctorHome/hooks/useNativePushAutoLink";
import { useAppInstallReport } from "@/modules/doctorHome/hooks/useAppInstallReport";
import { MetrikaScript } from "@/common/components/layouts/MetrikaScript";
import { setRumUser } from "@/common/services/rum/elastic/ids";
import * as Sentry from "@sentry/nextjs";
import { scheduleGozargahTokenUpgrade } from "@/modules/login/utils/gozargahTokenUpgrade";
import { growthbook, isEnabledGrowthbook } from "@/common/growthbook/client";
import { hideAppSplash } from "@/common/utils/appSplash";

const { publicRuntimeConfig } = getConfig();
function updateGrowthBookURL() {
  growthbook.setURL(window.location.href);
}

export interface AppGlobalOptions {
  /**
   * When GTM (and Metrika, same gate) may load, instead of the next idle moment. The lean home passes "its boot work
   * is done, or the visitor's first interaction" (labHome/bootSettled.ts). docs/performance.md §۳.۳۱
   */
  gtmGate?: () => Promise<void>;
}

export function useAppGlobalEffects(router: NextRouter, pageProps: any, options: AppGlobalOptions = {}) {
  useNetworkStatus();
  useAppUpdate(router);
  const isApplication = useApplication();
  const { asPath } = useRouter();
  const isLogin = useUserInfoStore(state => state.isLogin);
  const user = useUserInfoStore(state => state.info);
  const [isGtmReady, setIsGtmReady] = useState(false);
  const gtmEnabledRef = useRef(false);
  // The app's call screens over the lock screen (ringing, lock-screen call) talk to the app's bridge and may use the
  // microphone: no third-party script runs there.
  const isAppCallScreen = router.pathname === "/_/calls/ringing" || router.pathname === "/_/calls/lock";
  const isGtmDisabled =
    String(publicRuntimeConfig.DESABLED_GTM).toLowerCase() === "true" || isAppCallScreen;
  // no session recording in the messenger and the call screens (private words, and it slows scrolling)
  useEffect(() => {
    syncClarityForPath(router.pathname);
  }, [router.pathname]);
  useEffect(() => {
    void captureFirstTouchAttribution();
    ensureBuildManifest();
  }, []);
  useEffect(() => {
    if (isEnabledGrowthbook) {
      growthbook.loadFeatures({
        autoRefresh: true,
        skipCache: router.query.skipFlagsCache === "true"
      });
      growthbook.setAttributes({
        ...growthbook.getAttributes(),
        id: getCookie("terminal_id")
      });
      router.events.on("routeChangeComplete", updateGrowthBookURL);
    }
    return () => {
      if (growthbook.ready)
        router.events.off("routeChangeComplete", updateGrowthBookURL);
    };
  }, [router.query]);
  useEffect(() => {
    growthbook.setAttributes({
      ...growthbook.getAttributes(),
      url: location.href,
      host: location.host,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
    });
  }, [asPath]);
  useEffect(() => {
    useCustomize.getState().setCustomize(pageProps?.themeConfing);
    useServerQuery.getState().setQueries(pageProps?.query);
  }, [pageProps?.query, pageProps?.themeConfing]);
  useEffect(() => {
    // PERF (DR-08 §۱۱): این side-effect-only import قبلاً بالای فایل و استاتیک بود، یعنی همیشه در
    // شاخه‌ی مشترکِ webpack هر صفحه bundle/execute می‌شد — حتی برای بازدیدهای غیر-PWA که
    // src/firebase/analytics.ts هیچ‌وقت واقعاً از آن استفاده نمی‌کند. دینامیک+deferred کردنش (بعد از
    // mount، نه در مسیرِ رندرِ بحرانی) هزینه‌ی main-thread را از مسیرِ بارگذاریِ اولیه‌ی هر صفحه حذف
    // می‌کند؛ گیتِ داخلیِ isPWA()/IS_FIREBASE_ENABLE در خودِ ماژول حفظ شده (رفتار عوض نشده).
    import("@/firebase/analytics");
  }, []);
  // one per page load (useSharedEffect.ts): the lean home's island hands it to the full app mid-navigation
  useSharedEffect("elastic-rum-routes", () => {
    let off: (() => void) | undefined;
    let stopped = false;
    // Dynamic so the Elastic RUM SDK stays out of the initial chunk.
    if (isAppCallScreen) return undefined;
    import("@/common/services/rum/elastic")
      .then(rum => {
        if (stopped || !rum.initElasticRum(router.pathname)) return;
        const onStart = () => rum.startRouteChange();
        const onDone = () => rum.endRouteChange(router.pathname);
        const onError = () => rum.endRouteChange(router.pathname, true);
        router.events.on("routeChangeStart", onStart);
        router.events.on("routeChangeComplete", onDone);
        router.events.on("routeChangeError", onError);
        off = () => {
          router.events.off("routeChangeStart", onStart);
          router.events.off("routeChangeComplete", onDone);
          router.events.off("routeChangeError", onError);
        };
      })
      .catch(() => undefined);
    return () => {
      stopped = true;
      off?.();
    };
  });
  useEffect(() => {
    // user.id on RUM events (APM is behind SSO + IP allowlist); queued until the agent starts.
    setRumUser(isLogin ? user?.id : undefined);
    Sentry.setUser(isLogin && user?.id ? { id: String(user.id) } : null);
  }, [isLogin, user?.id]);
  useEffect(() => {
    // /apphome hides the app splash itself once its content chunk arrives; any other page
    // the app lands on (e.g. the doctor-home redirect) is ready as soon as it mounts.
    if (router.pathname !== "/apphome") hideAppSplash();
  }, [router.pathname]);
  useEffect(() => {
    if (
      isLogin &&
      (isApplication ||
        ("Notification" in window && Notification?.permission === "granted"))
    ) {
      window.najvaUserSubscribed = function (najva_user_token: string) {
        axios.post(
          `${publicRuntimeConfig.API_GATEWAY_BASE_URL}/v1/notification/subscribers`,
          {
            user_id: user.id,
            subscriber_token: najva_user_token
          }
        );
      };
    }
  }, [isLogin, isApplication]);

  // Auto-subscribe نوتیفیکشن در صورت login و وجود دسترسی
  useNativePushAutoLink(isLogin);
  useAppInstallReport(isLogin);
  useNotificationPermission({
    autoSubscribe: isLogin // فقط وقتی login است auto-subscribe کند
  });

  // Silent gozargah_token RS256 refresh for sessions that still only have legacy cookies.
  useEffect(() => {
    if (!isLogin) return;
    scheduleGozargahTokenUpgrade();
  }, [isLogin]);

  useEffect(() => {
    if (isGtmDisabled || gtmEnabledRef.current) return;
    const isDoctorPage =
      router.pathname === "/dr/[slug]" || router.asPath.startsWith("/dr/");
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let idleId: any;
    const enable = () => {
      if (gtmEnabledRef.current) return;
      gtmEnabledRef.current = true;
      setIsGtmReady(true);
    };
    const onInteract = () => enable();
    const cleanup = () => {
      if (timeoutId) clearTimeout(timeoutId);
      if (idleId && typeof (window as any).cancelIdleCallback === "function")
        (window as any).cancelIdleCallback(idleId);
      window.removeEventListener("pointerdown", onInteract);
      window.removeEventListener("keydown", onInteract);
      window.removeEventListener("touchstart", onInteract);
      window.removeEventListener("scroll", onInteract);
    };
    if (options.gtmGate) {
      let cancelled = false;
      options.gtmGate().then(() => !cancelled && enable(), () => !cancelled && enable());
      return () => {
        cancelled = true;
      };
    }
    if (isDoctorPage) {
      window.addEventListener("pointerdown", onInteract, {
        passive: true,
        once: true
      });
      window.addEventListener("keydown", onInteract, {
        passive: true,
        once: true
      });
      window.addEventListener("touchstart", onInteract, {
        passive: true,
        once: true
      });
      window.addEventListener("scroll", onInteract, {
        passive: true,
        once: true
      });
      timeoutId = setTimeout(enable, 10000);
    } else {
      const ric = (window as any).requestIdleCallback as
        | undefined
        | ((
            cb: () => void,
            opts?: {
              timeout: number;
            }
          ) => any);
      if (typeof ric === "function")
        idleId = ric(enable, {
          timeout: 2000
        });
      else timeoutId = setTimeout(enable, 1500);
    }
    return cleanup;
  }, [router.pathname, router.asPath, isGtmDisabled, options.gtmGate]);
  return { isApplication, isAppCallScreen, isGtmDisabled, isGtmReady };
}

/** GTM (it loads Clarity and GA) and Yandex Metrika (same gate), injected once `useAppGlobalEffects` says so. */
export const GtmScript = ({
  isGtmDisabled,
  isGtmReady,
  isAppCallScreen,
}: {
  isGtmDisabled: boolean;
  isGtmReady: boolean;
  isAppCallScreen: boolean;
}) => {
  const gtmId = "GTM-P5RPLDP";
  return (
    <>
      {!isGtmDisabled && isGtmReady && (
        <Script
          id="gtm-script"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`
          }}
        />
      )}
      {!isAppCallScreen && <MetrikaScript ready={!isGtmDisabled && isGtmReady} />}
    </>
  );
};
