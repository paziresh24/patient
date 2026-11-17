/* eslint-disable @next/next/no-html-link-for-pages */
import { useGetMegaMenu } from '@/common/apis/services/general/getMegaMenu';
import { useSupportLink } from '@/modules/hami/supportLink';
import HumbuggerMenu from '@/common/components/icons/humbuggerMenu';
import useCustomize from '@/common/hooks/useCustomize';
import SupportButtonBamdad from '@/modules/bamdad/components/suppoortButton';
import ButtonSuggestion from '@/modules/search/view/suggestion/button';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { useClickAway } from 'react-use';
import { articleMenus, consultMenus, developersMenu, medicalCenterMenu, withDoctorMenu, withUserMenu } from '../../data/links';
import HeaderLogo from '../logo/logo';
import UserProfile from '../userProfile';
const Sidebar = dynamic(() => import('./sidebar'));
// Lazy: rendered only for signed-in users, but a static import put the whole launcher's CSS/JS on every page.
const LauncherBlockNotifications = dynamic(() => import('.plasmic/LauncherBlockNotifications'));
// «ویزیت آنلاین سازمانی»: signed-in users only, and it renders for one account (corporate/rollout.ts).
const CorporateHeaderMark = dynamic<{ size?: 'mobile' | 'desktop' }>(() => import('@/modules/corporate/live').then(m => m.CorporateHeaderMark), { ssr: false });
import { useUserInfoStore } from '@/modules/login/store/userInfo';

interface MobileNavbarProps {
  shouldShowBrand?: boolean;
  showSearchSuggestionButton?: boolean;
}
const MobileNavbar = (props: MobileNavbarProps) => {
  const isLogin = useUserInfoStore(state => state.isLogin);
  const supportLink = useSupportLink();
  const { shouldShowBrand = true, showSearchSuggestionButton = false } = props;
  const [open, setOpen] = useState(false);
  const [expertiseItems, setExpertiseItems] = useState([]);
  const ref = useRef(null);
  const router = useRouter();
  const menuItemExpertise = useGetMegaMenu();
  const customize = useCustomize(state => state.customize);

  const sidebarMenu = [
    {
      id: 1,
      title: 'مشاوره آنلاین پزشکی',
      sub_menu: consultMenus,
    },
    {
      id: 2,
      title: 'تخصص ها',
      sub_menu: expertiseItems,
    },
    {
      id: 3,
      title: 'مجله سلامتی',
      sub_menu: articleMenus,
    },
    {
      id: 4,
      title: 'برای بیماران',
      sub_menu: withUserMenu,
    },
    {
      id: 5,
      title: 'برای پزشکان',
      sub_menu: withDoctorMenu,
    },
    {
      id: 6,
      title: 'مراکز درمانی',
      sub_menu: medicalCenterMenu,
    },
    {
      id: 7,
      title: 'توسعه دهندگان',
      sub_menu: developersMenu,
    },
    {
      id: 8,
      title: 'پشتیبانی',
      sub_menu: [
        {
          title: 'پشتیبانی',
          link: supportLink,
        },
      ],
    },
  ];

  useClickAway(ref, () => {
    setOpen(false);
  });
  useEffect(() => {
    const closeSidebar = () => setOpen(false);
    router.events.on('routeChangeStart', closeSidebar);
    return () => {
      router.events.off('routeChangeStart', closeSidebar);
    };
  }, [router.events]);
  useEffect(() => {
    if (menuItemExpertise.isSuccess) {
      setExpertiseItems(menuItemExpertise.data.data.result);
    }
  }, [menuItemExpertise.status]);
  return (
    <div ref={ref} className="block w-full text-sm z-infinity md:hidden">
      <div className="relative flex items-center justify-between max-w-screen-xl mx-auto">
        {shouldShowBrand && (
          <div className="absolute hidden justify-center items-center pwa:flex right-0 w-full -z-10">
            <Link href="/" shallow prefetch={false}>
              <HeaderLogo
                showPartnerLogo={customize.showPartnerLogoInPrimaryPlace}
                partnerLogo={customize.partnerLogo}
                brandType="compact"
                size="mobile"
              />
            </Link>
          </div>
        )}
        <div className="flex flex-row items-center gap-2">
          {(customize.showSideBar || !!customize.menuNavigation?.length) && (
            <div className="flex items-center justify-center w-8 h-8" onClick={() => setOpen(true)}>
              <HumbuggerMenu />
            </div>
          )}
          {shouldShowBrand && (
            <Link href="/" shallow prefetch={false} className="pwa:hidden">
              <HeaderLogo
                showPartnerLogo={customize.showPartnerLogoInPrimaryPlace}
                partnerLogo={customize.partnerLogo}
                brandType={customize.headerBrandLogoType}
                size="mobile"
              />
            </Link>
          )}
          {customize.showPartnerLogoInPrimaryPlace && <hr className="h-8 border border-dashed rounded-full border-slate-300" />}
          <HeaderLogo
            showPartnerLogo={!customize.showPartnerLogoInPrimaryPlace}
            partnerLogo={customize.partnerLogo}
            brandType={customize.headerBrandLogoType}
            size="mobile"
          />
          {isLogin && shouldShowBrand && !customize.showPartnerLogoInPrimaryPlace && <CorporateHeaderMark />}
        </div>

        <div className="flex items-center space-s-3">
          <SupportButtonBamdad />
          {showSearchSuggestionButton && <ButtonSuggestion />}
          {isLogin && (
            <div>
              <LauncherBlockNotifications />
            </div>
          )}
          {customize.showUserProfile && <UserProfile />}
        </div>
        <Sidebar
          menus={
            customize.menuNavigation?.length
              ? customize.menuNavigation?.map((menu, index) => ({
                  id: index,
                  title: menu.label,
                  sub_menu:
                    menu.type == 'sub_menu'
                      ? menu.items?.map(item => ({ title: item.label, link: item.link, newTab: item.newTab })) ?? []
                      : [{ title: menu.label, link: menu.link, newTab: menu.newTab }],
                }))
              : sidebarMenu
          }
          closeSidebar={() => setOpen(false)}
          isOpen={open}
        />
      </div>
    </div>
  );
};

export default MobileNavbar;
