import useCustomize from '@/common/hooks/useCustomize';
import useIsNewAppShell from '@/common/hooks/useIsNewAppShell';
import classNames from '@/common/utils/classNames';
import { ReactElement } from 'react';
import { BottomNavigationSlot, BottomNavigationSuppressor } from './bottomNavigation/floatingBottomNavigation';
import Header from './header';
import NewAppHeaderBar from './newAppHeaderBar';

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
  const isNewApp = useIsNewAppShell();

  return (
    <div data-app-layout="" className={classNames({ 'pb-[calc(4rem_+_env(safe-area-inset-bottom))] md:pb-0': showBottomNavigation })}>
      {customize.showHeader &&
        showHeader &&
        (isNewApp ? (
          <NewAppHeaderBar />
        ) : (
          <div data-site-header className="contents">
            <Header shouldShowBrand={customize.showBrandLogoInHomePage || shouldShowBrand} shouldShowPromoteApp={shouldShowPromoteApp} />
          </div>
        ))}
      {children}
      {showBottomNavigation ? <BottomNavigationSlot /> : <BottomNavigationSuppressor />}
    </div>
  );
};
