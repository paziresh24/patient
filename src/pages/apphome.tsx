import Loading from '@/common/components/atom/loading';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import useApplication from '@/common/hooks/useApplication';
import { useDoctorHomeRedirectLoading } from '@/common/hooks/useDoctorHomeRedirectLoading';
import { ensureAppLaunchShell } from '@/common/utils/appLaunchShell';
import { warmAppShell } from '@/common/utils/warmAppShell';
import { hideAppSplash, shouldRenderAppSplash } from '@/common/utils/appSplash';
import { isDoctorDeviceCached, shouldRedirectCachedDoctorHome } from '@/common/utils/doctorDeviceCache';
import { splunkInstance } from '@/common/services/splunk';
import { useFeatureIsOn } from '@growthbook/growthbook-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { GetServerSidePropsContext } from 'next/types';
import { ComponentProps, ReactElement, useEffect, useState } from 'react';

const pageLoading = (
  <div data-doctor-boot-loading className="flex min-h-[50vh] flex-grow items-center justify-center">
    <Loading />
  </div>
);

// The app splash stays up until the content chunk arrives, so the spinner never shows at app launch.
const ApphomePatientContent = dynamic(
  async () => {
    const mod = await import('@/modules/home/views/apphomePatientContent');
    hideAppSplash();
    return mod;
  },
  { loading: () => pageLoading },
);
const ApphomeLegacyContent = dynamic(
  async () => {
    const mod = await import('@/modules/home/views/apphomeLegacyContent');
    hideAppSplash();
    return mod;
  },
  { loading: () => pageLoading },
);

const NEW_HOME_FEATURE = 'apphome::new-home';

const ApphomeLayout = ({ children, config }: { children: ReactElement; config?: Partial<ComponentProps<typeof LayoutWithHeaderAndFooter>> }) => {
  const showNewHome = useFeatureIsOn(NEW_HOME_FEATURE);
  return (
    <LayoutWithHeaderAndFooter
      shouldShowBrand={false}
      shouldShowPromoteApp={false}
      {...config}
      {...(showNewHome && { showHeader: false })}
      showFooter={false}
    >
      {children}
    </LayoutWithHeaderAndFooter>
  );
};

const Home = () => {
  const isApplication = useApplication();
  const { query, isReady, ...router } = useRouter();
  const showHealthAssistantsButton = useFeatureIsOn('home-page::health-assistants-button');
  const showNewHome = useFeatureIsOn(NEW_HOME_FEATURE);
  const [cachedDoctorBoot] = useState(() =>
    typeof window !== 'undefined' ? shouldRedirectCachedDoctorHome() : false,
  );
  const doctorHomeRedirectLoading = useDoctorHomeRedirectLoading();
  const showBootLoading = cachedDoctorBoot || doctorHomeRedirectLoading;

  useEffect(() => {
    if (isReady && isApplication) {
      try {
        if (query.platform) localStorage.setItem('app:platform', query.platform as string);
        if (query.version_code) localStorage.setItem('app:version_code', query.version_code as string);
        if (query.version_name) localStorage.setItem('app:version_name', query.version_name as string);
        if (query.download_source) localStorage.setItem('app:download_source', query.download_source as string);
      } catch {
        // storage blocked (webview/private mode): platform hints are best-effort only
      }
    }
  }, [isReady, query, isApplication]);

  // App launch URL only: install the launch shell off the critical path; it applies from the next launch.
  useEffect(() => {
    if (!isReady || !shouldRenderAppSplash('/apphome', query)) return;
    const register = () => ensureAppLaunchShell({ isDoctorDevice: isDoctorDeviceCached() });
    if (document.readyState === 'complete') {
      const timer = window.setTimeout(register, 3000);
      return () => window.clearTimeout(timer);
    }
    const onLoad = () => window.setTimeout(register, 3000);
    window.addEventListener('load', onLoad, { once: true });
    return () => window.removeEventListener('load', onLoad);
  }, [isReady, query.application]);

  useEffect(() => {
    if (showBootLoading) return;

    splunkInstance('homepage').sendEvent({
      group: 'home-page-load',
      type: 'home-page-load',
      event: {
        features: {
          'health-assistants-button': showHealthAssistantsButton,
        },
      },
    });
    // a missing build manifest rejects every prefetch; it is healed by ensureBuildManifest, not here
    void router.prefetch('/s/[[...params]]').catch(() => undefined);
    warmAppShell(router);
  }, [showBootLoading, router, showHealthAssistantsButton]);

  if (showBootLoading) {
    return (
      <>
        <Seo title="اپلیکیشن پذیرش24" noIndex />
        {pageLoading}
      </>
    );
  }

  return (
    <>
      <Seo title="اپلیکیشن پذیرش24" noIndex />
      {showNewHome ? <ApphomePatientContent /> : <ApphomeLegacyContent />}
    </>
  );
};

Home.getLayout = function getLayout(page: ReactElement) {
  return (
    <ApphomeLayout config={page.props.config}>{page}</ApphomeLayout>
  );
};

/**
 * Keep a data-fetching export so next-translate preserves page statics like getLayout.
 * Intentionally does NOT call GrowthBook (CDN-friendly / fast TTFB).
 */
export const getServerSideProps = withCSR(async (context: GetServerSidePropsContext) => {
  // Static shell, same for everyone: CDN may share it. 15m = the Arvan rule for /apphome (seq 698).
  context.res.setHeader('Cache-Control', 'public, s-maxage=900');
  return { props: {} };
});

export default Home;
