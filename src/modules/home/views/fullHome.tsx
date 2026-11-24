/**
 * The full home page — what `/` rendered for everybody before the lean home (docs/performance.md §۳.۳۰), unchanged:
 * the layout + <head> that used to be `Home.getLayout`, the doctor view switcher / redirect loading, the body.
 * `/` renders it for client-side navigations, partner hosts, English, and whenever the lean home hands over
 * (doctors, the app's web view).
 */
import Loading from '@/common/components/atom/loading';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import { useDoctorHomeRedirectLoading } from '@/common/hooks/useDoctorHomeRedirectLoading';
import { useIsomorphicLayoutEffect } from '@/common/hooks/useIsomorphicLayoutEffect';
// Direct paths, not the `@/modules/doctorHome` barrel: the barrel also re-exports the doctor feed,
// the secretary feed and the launcher, and webpack cannot drop them from this page (the package has no
// `sideEffects: false`), so every patient on the home page loaded the whole doctor dashboard (~90KB).
// docs/performance.md §۳.۲۳
import { DoctorViewSwitcher } from '@/modules/doctorHome/components/doctorViewSwitcher';
import { useDoctorViewRouteGuard } from '@/modules/doctorHome/hooks/useDoctorViewRouteGuard';
import { useDoctorViewSwapActive } from '@/modules/doctorHome/hooks/useDoctorViewSwapActive';
import { useIsNewDoctorLauncherLoading } from '@/modules/doctorHome/hooks/useNewDoctorLauncher';
import dynamic from 'next/dynamic';
import { useSearchStore } from '@/modules/search/store/search';
import { HomeSeo } from './homeSeo';

const HomePageBody = dynamic(() => import('@/modules/home/views/homePageBody'), {
  loading: () => (
    <div data-doctor-boot-loading className="flex min-h-[50vh] flex-grow items-center justify-center">
      <Loading />
    </div>
  ),
});

const HomeContent = ({ fragmentComponents }: any) => {
  const swapActive = useDoctorViewSwapActive();
  const doctorLauncherLoading = useIsNewDoctorLauncherLoading();
  const showRedirectLoading = useDoctorHomeRedirectLoading();
  const setIsOpenSuggestion = useSearchStore(state => state.setIsOpenSuggestion);

  useDoctorViewRouteGuard();

  useIsomorphicLayoutEffect(() => {
    setIsOpenSuggestion(false);
  }, [setIsOpenSuggestion]);

  const showSwitcher = swapActive || doctorLauncherLoading;

  return (
    <>
      {showSwitcher && (
        <div className="bg-white">
          <DoctorViewSwitcher className="px-0 pb-1 pt-3" />
        </div>
      )}
      {showRedirectLoading ? (
        <div data-doctor-boot-loading className="flex min-h-[50vh] flex-grow items-center justify-center">
          <Loading />
        </div>
      ) : (
        <HomePageBody fragmentComponents={fragmentComponents} />
      )}
    </>
  );
};

/** Was `Home.getLayout(page)`: same layout, same props. */
const FullHome = (props: any) => (
  <LayoutWithHeaderAndFooter shouldShowBrand={false} {...props.config}>
    <HomeSeo query={props.query} host={props.host} />
    <HomeContent {...props} />
  </LayoutWithHeaderAndFooter>
);

export default FullHome;
