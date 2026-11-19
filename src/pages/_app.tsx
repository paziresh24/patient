import "../../.plasmic/plasmic/hamdast_khedmat/plasmic.css"; // plasmic-import: 666TdydnqTmUJpihDvjWrt/projectcss
// CSS of components _app used to import statically, in their old place in the stylesheet (cascade unchanged). §۳.۲۳
import "../styles/appCssOrder";
import "react-photo-view/dist/react-photo-view.css";
import "../styles/globals.css";
// The per-project plasmic.css files are not imported: components use the identical
// plasmic.module.css; these are the only unhashed classes they reference. docs/performance.md §۳.۱۱
import "../styles/plasmic-project-globals.css";
// شیت گارد ویزیت آنلاین (پورت نلسون‌فرانت) — pages-router ایمپورت CSS سراسری را فقط از _app می‌پذیرد
import "../modules/doctorHome/components/onlineVisitGuardChats.css";
import type { AppProps, NextWebVitalsMetric } from "next/app";
import dynamic from "next/dynamic";
import getConfig from "next/config";
import Head from "next/head";

/**
 * Lean split (lab, perf-ref/rsc-home-plan.md): a page marked `Component.lean = true` gets only itself —
 * no GrowthBook client, react-query, Plasmic global contexts, login/doctor gates, toasts, keep-alive…
 * Every other page renders exactly the tree it had before, now in `fullApp` (loaded through next/dynamic:
 * rendered on the server and its chunk preloaded before hydration, so nothing changes for them).
 */
const FullApp = dynamic(() => import("@/common/components/layouts/fullApp"));

type LeanComponent = AppProps["Component"] & { lean?: boolean };

function MyApp(props: AppProps) {
  const Component = props.Component as LeanComponent;
  if (Component.lean) {
    return (
      <>
        <Head>
          <meta
            name="viewport"
            content="viewport-fit=cover, width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=5.0"
          />
        </Head>
        <Component {...props.pageProps} />
      </>
    );
  }
  return <FullApp {...(props as any)} />;
}

export function reportWebVitals(metric: NextWebVitalsMetric) {
  const { publicRuntimeConfig } = getConfig();
  if (metric.label === "custom" || !publicRuntimeConfig.IS_PRODUCTION) return;
  // DR-08 §۱۷ — مقصد و صفحاتِ مجاز در `webVitals.ts` تعریف شده (فعلاً فقط صفحاتِ جستجو).
  import("@/common/services/rum/webVitals").then(m => m.sendWebVital(metric));
}

export default MyApp;
