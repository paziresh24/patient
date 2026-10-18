import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import JabazCheckoutView from '@/modules/jabaz/components/checkout/checkoutView';
import { jabazGetLayout } from '@/modules/jabaz/page';
import type { GetServerSidePropsContext } from 'next';

/** «جاباز» TP3 — subscription checkout. Renders only for the rollout user (the view checks the local state). */
const JabazCheckoutPage = () => (
  <>
    <Seo title="اشتراک صف ثبت نوبت" noIndex />
    <JabazCheckoutView />
  </>
);

JabazCheckoutPage.getLayout = jabazGetLayout;
export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => ({ props: { query: context.query } })),
);
export default JabazCheckoutPage;
