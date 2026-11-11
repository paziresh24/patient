import Loading from '@/common/components/atom/loading';
import AppBar from '@/common/components/layouts/appBar';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import useIsNewAppShell from '@/common/hooks/useIsNewAppShell';
import useResponsive from '@/common/hooks/useResponsive';
import { splunkInstance } from '@/common/services/splunk';
import classNames from '@/common/utils/classNames';
import { buildDashboardEmbedSrc, getKnownDrappEmbedSrc } from '@/modules/dashboard/constants/knownEmbedSrc';
import { SideBar } from '@/modules/dashboard/layouts/sidebar';
import { PanelShell } from '@/modules/doctorPanel/components/panelShell';
import { SecretaryGate } from '@/modules/doctorPanel/components/secretaryGate';
import { useNativeDoctorPanel } from '@/modules/doctorPanel/hooks';
import MyPatientsPage from '@/modules/doctorPanel/pages/myPatients';
import { Report } from '@/modules/hamdast/components/report';
import { doctorJobTitleAttr } from '@/common/utils/doctorIdentity';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useDoctorAppGuard } from '@/modules/dashboard/hooks/useDoctorAppGuard';
import { GetServerSidePropsContext } from 'next/types';
import { useEffect, useRef, useState } from 'react';

const APPOINTMENTS_EMBED_SRC = getKnownDrappEmbedSrc('drapp', 'appointments')!;

export const Dashboard = (props: any) => {
  const user = useUserInfoStore(state => state.info);
  const [isAppLoading, setIsAppLoading] = useState(true);
  const iframeRef = useRef<any>(null);
  const sessionStartTime = useRef<any>(null);
  const { isMobile } = useResponsive();
  const isNewApp = useIsNewAppShell();
  const nativePanel = useNativeDoctorPanel();
  const access = useDoctorAppGuard('/dashboard/profile');

  useEffect(() => {
    sessionStartTime.current = Date.now();

    if (user?.id) {
      splunkInstance('dashboard').sendEvent({
        group: 'hamdast-insight',
        type: 'active-users',
        event: {
          data: {
            user_id: user.id,
            job_title: doctorJobTitleAttr(user),
            menu_key: 'appointments',
            app_key: 'drapp',
            menu_id: '9ctuac0ipcer0l7',
            app_id: 'suu4wxzcleelp4v',
          },
        },
      });
    }

    return () => {
      const sessionEndTime = Date.now();
      const sessionDuration = sessionEndTime - sessionStartTime.current;
      if (user?.id) {
        splunkInstance('dashboard').sendEvent({
          group: 'hamdast-insight',
          type: 'session-duration',
          event: {
            data: {
              user_id: user.id,
              job_title: doctorJobTitleAttr(user),
              menu_key: 'appointments',
              app_key: 'drapp',
              menu_id: '9ctuac0ipcer0l7',
              app_id: 'suu4wxzcleelp4v',
              duration: sessionDuration,
            },
          },
        });
      }
    };
  }, [user?.id]);

  useEffect(() => {
    setTimeout(() => {
      setIsAppLoading(false);
    }, 6000);
  }, []);

  if (access !== 'allow') return null;

  if (nativePanel) {
    return (
      <PanelShell title="مراجعین من" config={props.config}>
        <SecretaryGate menuKey="appointments">
          <MyPatientsPage />
        </SecretaryGate>
      </PanelShell>
    );
  }

  return (
    <LayoutWithHeaderAndFooter
      {...props.config}
      shouldShowPromoteApp={false}
      showFooter={false}
      showHeader={!isMobile}
      className="!h-svh !min-h-svh !max-h-svh:"
    >
      <AppBar
        title={'مراجعین من'}
        className="md:hidden"
        // A bottom-nav tab in the new app: no back button there.
        backButton={!isNewApp}
        actionButton={<Report app_key={'drapp'} page_key={'appointments'} />}
      />
      <SideBar className="hidden md:flex">
        <div className="flex flex-grow flex-col w-full">
          <Seo title={'مراجعین من'} noIndex />
          <div className="flex md:h-[calc(100vh-80px)] items-center justify-center overflow-y-auto h-full flex-col flex-grow w-full relative">
            {isAppLoading && (
              <div className="w-full bg-white justify-center flex items-center h-full flex-grow">
                <Loading />
              </div>
            )}
            {user?.id && (
              <iframe
                ref={iframeRef}
                onLoad={() => setIsAppLoading(false)}
                className={classNames('w-full h-full flex-grow', { hidden: isAppLoading })}
                src={buildDashboardEmbedSrc(APPOINTMENTS_EMBED_SRC, user.id)}
                allow="microphone; camera; fullscreen; clipboard-write;"
                sandbox="allow-forms allow-modals allow-downloads allow-orientation-lock allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-presentation allow-same-origin allow-scripts allow-top-navigation allow-top-navigation-by-user-activation allow-top-navigation-to-custom-protocols allow-storage-access-by-user-activation"
              />
            )}
          </div>
        </div>
      </SideBar>
    </LayoutWithHeaderAndFooter>
  );
};

export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => {
    return {
      props: {
        query: context.query,
      },
    };
  }),
);

export default Dashboard;
