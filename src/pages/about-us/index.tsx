import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import AboutUs from '@/modules/legal/views/aboutUs';
import { GetServerSideProps, GetServerSidePropsContext } from 'next';
import { ReactElement } from 'react';

const CANONICAL_URL = 'https://www.paziresh24.com/about-us/';

const AboutUsPage = () => {
  return (
    <>
      <Seo
        title="درباره ما"
        description="درباره پذیرش۲۴ — داستان تیمی از یزد که از سال ۱۳۹۴ برای دسترسی آسان‌تر بیماران به درمان تلاش می‌کند."
        canonicalUrl={CANONICAL_URL}
      />
      <AboutUs />
    </>
  );
};

AboutUsPage.getLayout = function getLayout(page: ReactElement) {
  return (
    <LayoutWithHeaderAndFooter
      {...page.props.config}
      shouldShowPromoteApp={false}
      showBottomNavigation={false}
      className="bg-[#F2F2F2]"
    >
      {page}
    </LayoutWithHeaderAndFooter>
  );
};

export const getServerSideProps: GetServerSideProps = withServerUtils(async (context: GetServerSidePropsContext) => {
  return {
    props: {
      query: context.query,
    },
  };
});

export default AboutUsPage;
