import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import DabbehReceiptView from '@/modules/dabbeh/components/receipt/receiptView';
import { dabbehGetLayout } from '@/modules/dabbeh/page';
import dynamic from 'next/dynamic';
import type { GetServerSidePropsContext } from 'next';

const DabbehTestTools = dynamic(() => import('@/modules/dabbeh/components/testTools/testTools'), { ssr: false });

/** «دبّه» TP4 — receipt of joining a queue. Renders only for the rollout user (the view checks the local state). */
const DabbehReceiptPage = () => (
  <>
    <Seo title="رسید صف انتظار" noIndex />
    <DabbehReceiptView />
    <DabbehTestTools placement="top" />
  </>
);

DabbehReceiptPage.getLayout = dabbehGetLayout;
export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => ({ props: { query: context.query } })),
);
export default DabbehReceiptPage;
