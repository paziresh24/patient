import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import type { ReactElement } from 'react';

/** Same frame as the booking factor: header, no bottom navigation, no footer — a focused funnel. */
export const dabbehGetLayout = (page: ReactElement) => (
  <LayoutWithHeaderAndFooter shouldShowPromoteApp={false} showBottomNavigation={false} {...page.props.config} showFooter={false}>
    {page}
  </LayoutWithHeaderAndFooter>
);
