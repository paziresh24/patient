import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { SideBar } from '@/modules/dashboard/layouts/sidebar';
import classNames from '@/common/utils/classNames';
import { LoadingApps } from '@/modules/dashboard/components/loading';
import { DoctorReviewsPage, useNativeReviews } from '@/modules/doctorReviews';
import { buildRaviDocsideHandoffSrc } from '@/modules/patient/utils/buildRaviDocsideHandoff';
import { GetServerSidePropsContext } from 'next/types';
import { ReactElement, useRef, useState } from 'react';

/** Everyone outside the native-reviews list: ravi docside in an iframe, as before. */
const LegacyReviews = () => {
  const [isAppLoading, setIsAppLoading] = useState(true);
  const iframe = useRef<any>(null);

  return (
    <div className="flex md:h-[calc(100vh-80px)] items-center justify-center overflow-y-auto flex-grow w-full relative">
      {isAppLoading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-white">
          <LoadingApps />
        </div>
      )}
      <iframe
        ref={iframe}
        onLoad={() => setIsAppLoading(false)}
        className={classNames('w-full h-full', { hidden: isAppLoading })}
        src={buildRaviDocsideHandoffSrc()}
        referrerPolicy="no-referrer"
      />
    </div>
  );
};

export const BazaarPage = () => {
  const { native, pending } = useNativeReviews();
  return (
    <>
      <Seo title="نظرات پروفایل من" noIndex />
      {pending ? (
        <div className="flex flex-grow items-center justify-center">
          <LoadingApps />
        </div>
      ) : native ? (
        <div className="flex md:h-[calc(100vh-80px)] flex-grow w-full overflow-y-auto bg-slate-100">
          <DoctorReviewsPage />
        </div>
      ) : (
        <LegacyReviews />
      )}
    </>
  );
};

BazaarPage.getLayout = function getLayout(page: ReactElement) {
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

export default BazaarPage;
