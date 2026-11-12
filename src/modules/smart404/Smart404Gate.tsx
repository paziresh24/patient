import dynamic from 'next/dynamic';
import { ReactNode } from 'react';
import { useSmart404Flag } from './flag';

const Smart404Page = dynamic(() => import('./view/Smart404Page'), { ssr: false, loading: () => null });

export const SMART404_STATUSES = [404, 410];

/**
 * The smart 404 preview in place of `children` (today's error page) — only in a browser that opened `?smart404=1`, only
 * for a missing page (404/410), only after mount. Everyone else gets `children`, byte for byte.
 */
export const Smart404Gate = ({
  statusCode,
  withLayout,
  children,
}: {
  statusCode?: number;
  /** `_error` has no layout of its own; the profile pages already draw the site header and footer */
  withLayout: boolean;
  children: ReactNode;
}) => {
  const on = useSmart404Flag();
  if (!on || !SMART404_STATUSES.includes(Number(statusCode))) return <>{children}</>;
  return <Smart404Page statusCode={Number(statusCode)} withLayout={withLayout} />;
};

export default Smart404Gate;
