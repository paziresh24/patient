import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { GetServerSidePropsContext } from 'next/types';
import { Dashboard } from '../[...key]';
import { DoctorPanelRoute } from '@/modules/doctorPanel/components/doctorPanelRoute';
import TariffsPage from '@/modules/doctorPanel/pages/tariffs';

export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => ({
    props: {
      query: context.query,
    },
  })),
);

export default function TariffsRoute(props: any) {
  return <DoctorPanelRoute menuKey="service" Page={TariffsPage} Fallback={Dashboard} pageProps={props} />;
}
