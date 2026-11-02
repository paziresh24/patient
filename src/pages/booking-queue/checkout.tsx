import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import DabbehCheckoutView from '@/modules/dabbeh/components/checkout/checkoutView';
import { dabbehGetLayout } from '@/modules/dabbeh/page';
import type { GetServerSidePropsContext } from 'next';

/** «دبّه» TP3 — subscription checkout. Renders only for the rollout user (the view checks the local state). */
const DabbehCheckoutPage = () => (
  <>
    <Seo title="اشتراک صف ثبت نوبت" noIndex />
    <DabbehCheckoutView />
  </>
);

DabbehCheckoutPage.getLayout = dabbehGetLayout;
export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => ({ props: { query: context.query } })),
);
export default DabbehCheckoutPage;
