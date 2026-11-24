import * as Sentry from '@sentry/nextjs';
import Error from 'next/error';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import NotFoundContent from '@/common/components/notFound/NotFoundContent';
import { isAssetPath } from '@/common/components/notFound/isAssetPath';
import { Smart404Gate } from '@/modules/smart404/Smart404Gate';

const CustomErrorComponent = (props: any) => {
  return (
    <Smart404Gate statusCode={props.statusCode} withLayout>
      {props.statusCode === 404 && !props.bare ? (
        // The site's own 404 (header, footer, two ways out) instead of Next's bare white page
        <LayoutWithHeaderAndFooter>
          <NotFoundContent source="site" />
        </LayoutWithHeaderAndFooter>
      ) : (
        <Error statusCode={props.statusCode} />
      )}
    </Smart404Gate>
  );
};

CustomErrorComponent.getInitialProps = async (contextData: any) => {
  // Reports SSR and render errors (Sentry's official pages-router setup); awaited so the event is sent.
  await Sentry.captureUnderscoreErrorException(contextData);
  const props = await Error.getInitialProps(contextData);
  return { ...props, bare: isAssetPath(contextData?.req?.url ?? contextData?.asPath) };
};

export default CustomErrorComponent;
