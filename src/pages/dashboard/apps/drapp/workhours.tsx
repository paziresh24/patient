import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { GetServerSidePropsContext } from 'next/types';
import { Dashboard } from '../[...key]';
import { DoctorPanelRoute } from '@/modules/doctorPanel/components/doctorPanelRoute';
import WorkhoursPage from '@/modules/doctorPanel/pages/workhours';

export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => ({
    props: {
      query: context.query,
    },
  })),
);

export default function WorkhoursRoute(props: any) {
  return <DoctorPanelRoute menuKey="workhours" Page={WorkhoursPage} Fallback={Dashboard} pageProps={props} />;
}
