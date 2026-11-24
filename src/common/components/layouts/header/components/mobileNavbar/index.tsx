/* eslint-disable @next/next/no-html-link-for-pages */
import { useGetMegaMenu } from '@/common/apis/services/general/getMegaMenu';
import { useSupportLink } from '@/modules/hami/supportLink';
import HumbuggerMenu from '@/common/components/icons/humbuggerMenu';
import useCustomize from '@/common/hooks/useCustomize';
import SupportButtonBamdad from '@/modules/bamdad/components/suppoortButton';
import ButtonSuggestion from '@/modules/search/view/suggestion/button';
import dynamic from 'next/dynamic';
import { preloadDynamic } from '@/common/utils/preloadDynamic';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { useClickAway } from 'react-use';
import { articleMenus, consultMenus, developersMenu, medicalCenterMenu, withDoctorMenu, withUserMenu } from '../../data/links';
import { sendMenuEvent } from './menuEvents';
import { useMenuV2 } from './menuV2';
import HeaderLogo from '../logo/logo';
import UserProfile from '../userProfile';
const Sidebar = dynamic(() => import('./sidebar'));
const SidebarV2 = dynamic(() => import('./sidebar/v2/sidebarV2'));
export const preloadMobileNavbar = () => Promise.all([preloadDynamic(Sidebar), import('./sidebar/sidebar').then(m => m.preloadSidebar())]);
// Lazy: rendered only for signed-in users, but a static import put the whole launcher's CSS/JS on every page.
const LauncherBlockNotifications = dynamic(() => import('.plasmic/LauncherBlockNotifications'));
// «ویزیت آنلاین سازمانی»: signed-in users only, and it renders for one account (corporate/rollout.ts).
const CorporateHeaderMark = dynamic<{ size?: 'mobile' | 'desktop' }>(
  () => import('@/modules/corporate/live').then(m => m.CorporateHeaderMark),
  { ssr: false },
);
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
  const menuV2 = useMenuV2();
  const SidebarComponent = menuV2 ? SidebarV2 : Sidebar;

  // Redesigned menu (owner preview only): same links, wording «ویزیت آنلاین درمانگر» and short pill titles («دکتر آنلاین X» → «X»).
  const consultMenuItemsV2 = consultMenus.map((item, index) =>
    index === 0
      ? { ...item, title: 'ویزیت آنلاین با درمانگر', highlight: true }
      : { ...item, title: item.title.replace(/^دکتر آنلاین\s*/, '').trim() },
  );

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

  const sidebarMenuV2 = sidebarMenu.map(menu =>
    menu.id === 1
      ? { ...menu, title: 'ویزیت آنلاین درمانگر', sub_menu: consultMenuItemsV2 }
      : {
          ...menu,
          title: menu.title.replace('تخصص ها', 'تخصص‌ها').replace('مجله سلامتی', 'مجلهٔ سلامت').replace('توسعه دهندگان', 'توسعه‌دهندگان'),
        },
  );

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
          {(customize.showSideBar || !!customize.menuNavigation?.length) &&
            (menuV2 ? (
              <button
                type="button"
                aria-label="باز کردن منو"
                aria-haspopup="dialog"
                aria-expanded={open}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-slate-700 transition-colors active:bg-slate-100"
                onClick={() => setOpen(true)}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M4 6.5H20M4 12H20M10 17.5H20" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                </svg>
              </button>
            ) : (
              <div
                className="flex items-center justify-center w-8 h-8"
                onClick={() => {
                  sendMenuEvent('menu_open');
                  setOpen(true);
                }}
              >
                <HumbuggerMenu />
              </div>
            ))}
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
        <SidebarComponent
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
              : menuV2
              ? sidebarMenuV2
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
