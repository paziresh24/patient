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
    // The page draws its own bar on phones; the site header is only for wide screens.
    <div className="contents [&_[data-site-header]]:hidden md:[&_[data-site-header]]:contents">
      <LayoutWithHeaderAndFooter {...page.props.config} className="bg-[#EFEFF4]" shouldShowPromoteApp={false} showHeader showFooter={false}>
        {page}
      </LayoutWithHeaderAndFooter>
    </div>
  );
};

/** Keep a data-fetching export so next-translate preserves getLayout (same as /_/). */
export const getStaticProps = async () => {
  return { props: {} };
};

export default Page;
