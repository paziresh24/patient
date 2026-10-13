import useCustomize from '@/common/hooks/useCustomize';
import classNames from '@/common/utils/classNames';
import { ReactElement } from 'react';
import { BottomNavigationSlot } from './bottomNavigation/floatingBottomNavigation';
import Header from './header';

export const LayoutWithOutFooter = ({
  children,
  shouldShowBrand = true,
  shouldShowPromoteApp = true,
  showBottomNavigation = true,
  showHeader = true,
}: {
  children: ReactElement;
  shouldShowBrand?: boolean;
  shouldShowPromoteApp?: boolean;
  showBottomNavigation?: boolean;
  showHeader?: boolean;
}) => {
  const customize = useCustomize(state => state.customize);

  return (
    <div className={classNames({ 'pb-[calc(4rem_+_env(safe-area-inset-bottom))] md:pb-0': showBottomNavigation })}>
      {customize.showHeader && showHeader && (
        <Header shouldShowBrand={customize.showBrandLogoInHomePage || shouldShowBrand} shouldShowPromoteApp={shouldShowPromoteApp} />
      )}
      {children}
      {showBottomNavigation && <BottomNavigationSlot />}
    </div>
  );
};
