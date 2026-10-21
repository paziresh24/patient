import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { Wrapper } from '@/modules/dashboard/components/wrapper';
import { SideBar } from '@/modules/dashboard/layouts/sidebar';
import { GetServerSidePropsContext } from 'next/types';
import { ReactElement } from 'react';
import Appointments from '../patient/appointments';

export const AppointmentsPage = ({ serverTime }: { serverTime?: number }) => {
  return (
    <div className="flex md:h-[calc(100vh-80px)] items-center justify-center overflow-y-auto flex-grow w-full relative">
      <Wrapper>
        <Appointments serverTime={serverTime} />
      </Wrapper>
    </div>
  );
};

AppointmentsPage.getLayout = function getLayout(page: ReactElement) {
  return (
    <LayoutWithHeaderAndFooter {...page.props.config} showFooter={false}>
      <SideBar className="hidden md:flex">{page}</SideBar>
    </LayoutWithHeaderAndFooter>
  );
};

export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => {
    // serverTime below is per request: this document must never be cached (useServerClock)
    context.res.setHeader('Cache-Control', 'private, no-cache, no-store, max-age=0, must-revalidate');
    return {
      props: {
        query: context.query,
        serverTime: Math.floor(Date.now() / 1000),
      },
    };
  }),
);

export default AppointmentsPage;
