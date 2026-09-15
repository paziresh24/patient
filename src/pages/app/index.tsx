import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import AppDownload from '@/modules/appDownload/views/appDownload';
import { GetServerSideProps, GetServerSidePropsContext } from 'next';
import { ReactElement } from 'react';

const CANONICAL_URL = 'https://www.paziresh24.com/app/';

const AppDownloadPage = () => (
  <>
    <Seo
      title="دانلود اپلیکیشن نوبت دهی پزشکان پذیرش24"
      description="با نرم افزار نوبت دهی پزشکان پذیرش24، در سریعترین زمان نوبت دلخواه خود را دریافت کرده و از خدمات بهترین اپلیکیشن سلامت کشور بهره‌مند شوید."
      canonicalUrl={CANONICAL_URL}
    />
    <AppDownload />
  </>
);

AppDownloadPage.getLayout = function getLayout(page: ReactElement) {
  return (
    <LayoutWithHeaderAndFooter {...page.props.config} shouldShowPromoteApp={false} showBottomNavigation={false} className="bg-[#F2F3F5]">
      {page}
    </LayoutWithHeaderAndFooter>
  );
};

export const getServerSideProps: GetServerSideProps = withServerUtils(async (context: GetServerSidePropsContext) => ({
  props: { query: context.query },
}));

export default AppDownloadPage;
