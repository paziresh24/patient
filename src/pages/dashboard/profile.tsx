import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import classNames from '@/common/utils/classNames';
import { SideBar } from '@/modules/dashboard/layouts/sidebar';
import { useIsDoctor } from '@/common/hooks/useIsDoctor';
import { GetServerSidePropsContext } from 'next/types';
import { ReactElement, useEffect, useState } from 'react';
import Loading from '@/common/components/atom/loading';

const DOCTOR_PROFILE_IFRAME_SRC = 'https://providers.paziresh24.com/app/profile';

export const AppointmentsPage = () => {
  const [isAppLoading, setIsAppLoading] = useState(true);
  const isDoctor = useIsDoctor();
  // Forward the outer page's query string and hash to the upstream app (deep links like ?section=insurances).
  // Read on the client only: the hash is invisible to SSR.
  const [forwardedSuffix, setForwardedSuffix] = useState<string | null>(null);

  useEffect(() => {
    setForwardedSuffix(`${window.location.search}${window.location.hash}`);
  }, []);

  return (
    <div className="flex md:h-[calc(100vh-80px)] items-center justify-center overflow-y-auto flex-grow w-full relative">
      {isDoctor ? (
        <>
          <Seo title="ویرایش پروفایل" noIndex />
          {isAppLoading && (
            <div className="w-full bg-white justify-center flex items-center h-full flex-grow">
              <Loading />
            </div>
          )}
          {forwardedSuffix !== null && (
            <iframe
              onLoad={() => setIsAppLoading(false)}
              className={classNames('w-full h-full', { hidden: isAppLoading })}
              src={`${DOCTOR_PROFILE_IFRAME_SRC}${forwardedSuffix}`}
            />
          )}
        </>
      ) : (
        <>
          <Seo title="ویرایش پروفایل" noIndex />
          {isAppLoading && (
            <div className="w-full bg-white justify-center flex items-center h-full flex-grow">
              <Loading />
            </div>
          )}
          {forwardedSuffix !== null && (
            <iframe
              onLoad={() => setIsAppLoading(false)}
              className={classNames('w-full h-full', { hidden: isAppLoading })}
              src={`https://profile.paziresh24.com${forwardedSuffix}`}
            />
          )}
        </>
      )}
    </div>
  );
};

AppointmentsPage.getLayout = function getLayout(page: ReactElement) {
  return (
    <LayoutWithHeaderAndFooter {...page.props.config} showFooter={false}>
      <SideBar className="hidden md:flex">{page}</SideBar>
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

export default AppointmentsPage;
