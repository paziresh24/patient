import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { GetServerSidePropsContext } from 'next/types';

/** Server props shared by every messenger page (site config for the layout; everything else is client-side). */
export const getHamiServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => ({
    props: {
      query: context.query,
    },
  })),
);
