import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { SideBar } from '@/modules/dashboard/layouts/sidebar';
import { AnswerQualityPage } from '@/modules/doctorReviews/answerQuality/AnswerQualityPage';
import { GetServerSidePropsContext } from 'next/types';
import { ReactElement } from 'react';

const DoctorAnswerQuality = () => (
  <>
    <Seo title="کیفیت پاسخگویی در ویزیت آنلاین" noIndex />
    <div className="flex md:h-[calc(100vh-80px)] w-full flex-grow overflow-y-auto bg-slate-50">
      <AnswerQualityPage />
    </div>
  </>
);

DoctorAnswerQuality.getLayout = function getLayout(page: ReactElement) {
  return (
    <LayoutWithHeaderAndFooter {...page.props.config} showFooter={false}>
      <SideBar className="hidden md:flex">{page}</SideBar>
    </LayoutWithHeaderAndFooter>
  );
};

export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => ({ props: { query: context.query } })),
);

export default DoctorAnswerQuality;
