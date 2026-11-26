import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { SideBar } from '@/modules/dashboard/layouts/sidebar';
import { DoctorReviewsV2Page } from '@/modules/doctorReviewsV2';
import { GetServerSidePropsContext } from 'next/types';
import { ReactElement } from 'react';

export const BazaarPage = () => (
  <>
    <Seo title="نظرات پروفایل من" noIndex />
    <div className="flex md:h-[calc(100vh-80px)] flex-grow w-full overflow-y-auto bg-[#f2f3f5]">
      <DoctorReviewsV2Page loginRedirectPath="/dashboard/reviews" />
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
