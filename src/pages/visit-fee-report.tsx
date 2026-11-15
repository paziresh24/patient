import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { VisitFeeReportPage } from '@/modules/visitFeeReport/visitFeeReportPage';
import { GetServerSidePropsContext } from 'next';
import { ReactElement } from 'react';

/** گزارش مبلغ پرداختی در مطب. فقط با لاگین (ورود در سمت کاربر، مثل «نظرات من»)؛ صفحه user-independent است تا کش withCSR امن بماند. */
const VisitFeeReport = () => (
  <>
    <Seo title="گزارش مبلغ پرداختی در مطب" noIndex />
    <VisitFeeReportPage />
  </>
);

VisitFeeReport.getLayout = function getLayout(page: ReactElement) {
  return (
    <LayoutWithHeaderAndFooter shouldShowPromoteApp={false} showBottomNavigation={false} {...page.props.config} showFooter={false}>
      {page}
    </LayoutWithHeaderAndFooter>
  );
};

export const getServerSideProps = withCSR(withServerUtils(async (_context: GetServerSidePropsContext) => ({ props: {} })));

export default VisitFeeReport;
