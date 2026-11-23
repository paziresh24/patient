import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { SideBar } from '@/modules/dashboard/layouts/sidebar';
import { DoctorReviewsPage } from '@/modules/doctorReviews';
import { GetServerSidePropsContext } from 'next/types';
import { ReactElement } from 'react';

export const BazaarPage = () => (
  <>
    <Seo title="نظرات پروفایل من" noIndex />
    <div className="flex md:h-[calc(100vh-80px)] flex-grow w-full overflow-y-auto bg-slate-100">
      <DoctorReviewsPage />
    </div>
  </>
);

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
