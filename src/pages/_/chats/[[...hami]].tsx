import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { ChatRecoveryDock } from '@/modules/hami/chatRecovery/RecoveryDock';
import { ChatAssistantDrawer } from '@/modules/hami/components/chatAssistantDrawer';
import { ChatAssistantPanel } from '@/modules/hami/components/chatAssistantPanel';
import { NativeChatsSkeleton } from '@/modules/hami/components/nativeChatsSkeleton';
import { decideHamiFront, HAMI_FLAG_WAIT_MS, HAMI_NATIVE_FLAG, parseForce } from '@/modules/hami/hamiFront';
import { getHamiChatIdFromRoute, isHamiMainChatsRoute } from '@/modules/hami/hamiRoutes';
import LegacyIframeChatsPage from '@/modules/hami/legacyIframeChatsPage';
import { getFloatingNavInset } from '@/common/components/layouts/bottomNavigation/floatingBottomNavigation';
import useIsNewAppShell from '@/common/hooks/useIsNewAppShell';
import { useFeatureIsOn, useGrowthBook } from '@growthbook/growthbook-react';
import dynamic from 'next/dynamic';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { GetServerSidePropsContext } from 'next/types';
import { useCallback, useEffect, useState } from 'react';

// The messenger is part of this site now (it used to be the standalone Hami site in an iframe).
// Client only: it is a single-page app with its own router that owns everything under /_/chats.
const loadHamiApp = () => import('@/modules/hami/app/HamiApp');
// The messenger's first frame, the same one HamiApp keeps until its list is ready (no second skeleton).
const isChatDetailPath = () => typeof window !== 'undefined' && /\/_\/chats\/[^/]+/.test(window.location.pathname);
const HamiApp = dynamic(loadHamiApp, {
  ssr: false,
  loading: () => <NativeChatsSkeleton chatDetail={isChatDetailPath()} />,
});
// Who saw the messenger last time very likely sees it again: start downloading it while the
// GrowthBook flag is still on its way, instead of only after it arrives.
const LAST_FRONT_KEY = 'hami:last-front';

export const ChatsPage = (props: any) => {
  const router = useRouter();
  const [route, setRoute] = useState<string | null>(null);
  const isFloatingNav = useIsNewAppShell();

  const handleRouteChange = useCallback((pathname: string) => setRoute(pathname), []);

  // Native front end only behind the GrowthBook flag; otherwise the old iframe, untouched.
  const growthbook = useGrowthBook();
  const flagOn = useFeatureIsOn(HAMI_NATIVE_FLAG);
  const [waitedOut, setWaitedOut] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaitedOut(true), HAMI_FLAG_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  const force = router.query.legacy === '1' ? false : parseForce(router.query.native, process.env.NEXT_PUBLIC_HAMI_NATIVE_FRONT);
  const front = router.isReady ? decideHamiFront({ force, flagsReady: !!growthbook?.ready, flagOn, waitedOut }) : 'pending';
  useEffect(() => {
    try {
      if (localStorage.getItem(LAST_FRONT_KEY) === 'native' || force === true) loadHamiApp();
    } catch {
      // storage unavailable
    }
  }, [force]);
  useEffect(() => {
    if (front === 'pending') return;
    try {
      localStorage.setItem(LAST_FRONT_KEY, front);
    } catch {
      // storage unavailable
    }
  }, [front]);

  if (front === 'legacy') return <LegacyIframeChatsPage {...props} />;

  const chatId = route ? getHamiChatIdFromRoute(route) : null;
  const showBottomNavigation = route === null || isHamiMainChatsRoute(route);
  // New app: the floating nav overlays the page, so the messenger runs full height under it and pads its list.
  const underNav = isFloatingNav && showBottomNavigation;

  return (
    <>
    {/* Android Chrome: the keyboard shrinks the page (like Telegram) instead of panning the header off-screen */}
    <Head>
      <meta
        name="viewport"
        content="viewport-fit=cover, width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, interactive-widget=resizes-content"
      />
    </Head>
    <LayoutWithHeaderAndFooter
      {...props.config}
      shouldShowPromoteApp={false}
      showFooter={false}
      showHeader={false}
      showBottomNavigation={showBottomNavigation}
      fullBleedUnderBottomNav={underNav}
      className="!h-svh !min-h-svh !max-h-svh:"
    >
      <Seo title={'گفت‌وگو‌ها'} noIndex />
      <div
        className="relative flex md:h-[calc(100vh-80px)] h-full w-full flex-grow flex-col items-center justify-center overflow-hidden"
        style={{ ['--hami-bottom-inset' as string]: `${underNav ? getFloatingNavInset() : 0}px` }}
      >
        <ChatAssistantDrawer
          isActive={!!chatId}
          chatId={chatId}
          panelContent={({ isOpen, hasChatWidget, isWidgetsLoading }) => (
            <ChatAssistantPanel isOpen={isOpen} chatId={chatId} hasChatWidget={hasChatWidget} isWidgetsLoading={isWidgetsLoading} />
          )}
        >
          {front === 'native' ? <HamiApp onRouteChange={handleRouteChange} /> : <NativeChatsSkeleton chatDetail={isChatDetailPath()} />}
        </ChatAssistantDrawer>
        <ChatRecoveryDock chatId={chatId} active={!!chatId} onInteractiveChange={() => undefined} />
      </div>
    </LayoutWithHeaderAndFooter>
    </>
  );
};

export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => {
    return {
      props: {
        query: context.query,
      },
    };
  }),
);

export default ChatsPage;
