import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import JabazReceiptView from '@/modules/jabaz/components/receipt/receiptView';
import { jabazGetLayout } from '@/modules/jabaz/page';
import dynamic from 'next/dynamic';
import type { GetServerSidePropsContext } from 'next';

const JabazTestTools = dynamic(() => import('@/modules/jabaz/components/testTools/testTools'), { ssr: false });

/** «جاباز» TP4 — receipt of joining a queue. Renders only for the rollout user (the view checks the local state). */
const JabazReceiptPage = () => (
  <>
    <Seo title="رسید صف انتظار" noIndex />
    <JabazReceiptView />
    <JabazTestTools placement="top" />
  </>
);

JabazReceiptPage.getLayout = jabazGetLayout;
export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => ({ props: { query: context.query } })),
);
export default JabazReceiptPage;
