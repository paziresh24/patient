import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import NotFoundContent from '@/common/components/notFound/NotFoundContent';
import { isRulesPreviewOn } from '@/modules/legal/utils/rulesPreview';
import Rules from '@/modules/legal/views/rules';
import { Smart404Gate } from '@/modules/smart404/Smart404Gate';
import { GetServerSideProps } from 'next';
import { useEffect, useState } from 'react';

const CANONICAL_URL = 'https://www.paziresh24.com/rules/';

/** The new rules page, shown only in a browser that opted in with `?rules_preview=1`. */
const RulesPreview = () => (
  <LayoutWithHeaderAndFooter shouldShowPromoteApp={false} showBottomNavigation={false} className="bg-[#F2F2F2]">
    <Seo
      title="قوانین و مقررات پذیرش۲۴"
      description="قوانین و مقررات نوبت‌دهی آنلاین، ویزیت آنلاین و انتشار نظر در پذیرش۲۴، و قوانین ویژه پزشکان و مراکز درمانی."
      canonicalUrl={CANONICAL_URL}
      noIndex
    />
    <Rules />
  </LayoutWithHeaderAndFooter>
);

const RulesPage = () => {
  // Server render and first hydration are always the 404 page; the flag is read only after mount.
  const [preview, setPreview] = useState(false);
  useEffect(() => setPreview(isRulesPreviewOn()), []);

  if (preview) return <RulesPreview />;

  // Same tree as src/pages/_error.tsx renders for a 404 today.
  return (
    <Smart404Gate statusCode={404} withLayout>
      <LayoutWithHeaderAndFooter>
        <NotFoundContent source="site" />
      </LayoutWithHeaderAndFooter>
    </Smart404Gate>
  );
};

// Until the page is approved, /rules/ stays a 404 for everyone (crawlers included), whatever the flag.
export const getServerSideProps: GetServerSideProps = async context => {
  context.res.statusCode = 404;
  return { props: {} };
};

export default RulesPage;
