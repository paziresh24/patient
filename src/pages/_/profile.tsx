import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import DoctorProfileSettings from '@/modules/doctorHome/components/doctorProfileSettings';
import { ReactElement } from 'react';

/** Doctor «پروفایل» tab of the new app's floating nav (see doctorProfileSettings). */
const Page = () => (
  <>
    <Seo title="پروفایل" noIndex />
    <DoctorProfileSettings />
  </>
);

Page.getLayout = function getLayout(page: ReactElement) {
  return (
    <LayoutWithHeaderAndFooter
      {...page.props.config}
      className="bg-[#EFEFF4]"
      shouldShowPromoteApp={false}
      showHeader={false}
      showFooter={false}
    >
      {page}
    </LayoutWithHeaderAndFooter>
  );
};

/** Keep a data-fetching export so next-translate preserves getLayout (same as /_/). */
export const getStaticProps = async () => {
  return { props: {} };
};

export default Page;
