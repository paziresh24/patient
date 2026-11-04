import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { GetServerSidePropsContext } from 'next/types';
import { Dashboard } from '../[...key]';
import { DoctorPanelRoute } from '@/modules/doctorPanel/components/doctorPanelRoute';
import VacationPage from '@/modules/doctorPanel/pages/vacation';

export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => ({
    props: {
      query: context.query,
    },
  })),
);

export default function VacationRoute(props: any) {
  return <DoctorPanelRoute menuKey="vacation" Page={VacationPage} Fallback={Dashboard} pageProps={props} />;
}
