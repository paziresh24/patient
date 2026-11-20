import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import NotFoundContent from '@/common/components/notFound/NotFoundContent';
import { isRulesPreviewOn } from '@/modules/legal/utils/rulesPreview';
import { Smart404Gate } from '@/modules/smart404/Smart404Gate';
import { GetServerSideProps } from 'next';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

// Loaded only in a browser that opted in, so the page's own chunk stays the 404 page for everyone else.
const RulesPreview = dynamic(() => import('@/modules/legal/views/rulesPreview'), { ssr: false, loading: () => null });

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
