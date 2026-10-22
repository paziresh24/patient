import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { ChatRecoveryDock } from '@/modules/hami/chatRecovery/RecoveryDock';
import { ChatAssistantDrawer } from '@/modules/hami/components/chatAssistantDrawer';
import { ChatAssistantPanel } from '@/modules/hami/components/chatAssistantPanel';
import { ChatsSkeleton } from '@/modules/hami/components/chatsSkeleton';
import { getHamiChatIdFromRoute, isHamiMainChatsRoute } from '@/modules/hami/hamiRoutes';
import LegacyIframeChatsPage from '@/modules/hami/legacyIframeChatsPage';
import { getFloatingNavInset } from '@/common/components/layouts/bottomNavigation/floatingBottomNavigation';
import useIsNewAppShell from '@/common/hooks/useIsNewAppShell';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { GetServerSidePropsContext } from 'next/types';
import { useCallback, useState } from 'react';

// The messenger is part of this site now (it used to be the standalone Hami site in an iframe).
// Client only: it is a single-page app with its own router that owns everything under /_/chats.
const HamiApp = dynamic(() => import('@/modules/hami/app/HamiApp'), {
  ssr: false,
  loading: () => <ChatsSkeleton chatDetail={false} />,
});

export const ChatsPage = (props: any) => {
  const router = useRouter();
  const [route, setRoute] = useState<string | null>(null);
  const isFloatingNav = useIsNewAppShell();

  const handleRouteChange = useCallback((pathname: string) => setRoute(pathname), []);

  if (router.query.legacy === '1') return <LegacyIframeChatsPage {...props} />;

  const chatId = route ? getHamiChatIdFromRoute(route) : null;
  const showBottomNavigation = route === null || isHamiMainChatsRoute(route);
  // New app: the floating nav overlays the page, so the messenger runs full height under it and pads its list.
  const underNav = isFloatingNav && showBottomNavigation;

  return (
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
          <HamiApp onRouteChange={handleRouteChange} />
        </ChatAssistantDrawer>
        <ChatRecoveryDock chatId={chatId} active={!!chatId} onInteractiveChange={() => undefined} />
      </div>
    </LayoutWithHeaderAndFooter>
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
