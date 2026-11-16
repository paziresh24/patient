import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { VisitFeeV2Page } from '@/modules/visitFeeV2/visitFeeV2Page';
import { GetServerSidePropsContext } from 'next';
import { useRouter } from 'next/router';
import { ReactElement } from 'react';

/** صفحهٔ پرداخت و برگشت از درگاهِ «آزادسازی حق ویزیت» (فقط نوبت‌های مطب‌هایی که لوتولی rollout کرده به این‌جا می‌آیند). */
const VisitFee = () => {
  const { query } = useRouter();
  return (
    <>
      <Seo title="پرداخت حق ویزیت" noIndex />
      <VisitFeeV2Page centerId={String(query.centerId ?? '')} bookId={String(query.bookId ?? '')} />
    </>
  );
};

VisitFee.getLayout = function getLayout(page: ReactElement) {
  return (
    <LayoutWithHeaderAndFooter shouldShowPromoteApp={false} showBottomNavigation={false} {...page.props.config} showFooter={false}>
      {page}
    </LayoutWithHeaderAndFooter>
  );
};

export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => ({ props: { query: context.query } })),
);

export default VisitFee;
