import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { SideBar } from '@/modules/dashboard/layouts/sidebar';
import { DoctorReviewsV2Page, REVIEWS_V2_PATH, loginUrlFor } from '@/modules/doctorReviewsV2';
import { readRequestSessionToken } from '@/modules/patient/utils/buildRaviMyReviewsHandoff';
import { GetServerSidePropsContext } from 'next/types';
import { ReactElement } from 'react';

/** «نظرات بیماران» طرح ۲ — native page next to the current /dashboard/reviews (which is untouched). No flags: any signed-in doctor sees it. */
export const ReviewsV2Page = () => (
  <>
    <Seo title="نظرات بیماران" noIndex />
    <div className="flex md:h-[calc(100vh-80px)] flex-grow w-full overflow-y-auto bg-[#f2f3f5]">
      <DoctorReviewsV2Page />
    </div>
  </>
);

ReviewsV2Page.getLayout = function getLayout(page: ReactElement) {
  return (
    <LayoutWithHeaderAndFooter {...page.props.config} showFooter={false}>
      <SideBar className="hidden md:flex">{page}</SideBar>
    </LayoutWithHeaderAndFooter>
  );
};

export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => {
    if (!readRequestSessionToken(context.req.cookies)) {
      return { redirect: { destination: loginUrlFor(REVIEWS_V2_PATH), permanent: false } };
    }
    return { props: { query: context.query } };
  }),
);

export default ReviewsV2Page;
