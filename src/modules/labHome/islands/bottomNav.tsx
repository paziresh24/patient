/**
 * The mobile bottom bar: today's `BottomNavigationSlot` (server frame draws both bars, CSS picks; then the docked
 * one), with what it reads — react-query (turns count, chats badge) and the login modal for private tabs.
 */
import { BottomNavigationSlot } from '@/common/components/layouts/bottomNavigation/floatingBottomNavigation';
import { growthbook } from '@/common/growthbook/client';
import { LoginModalProvider } from '@/modules/login/context/loginModal';
import { GrowthBookProvider } from '@growthbook/growthbook-react';
import { QueryClientProvider } from '@tanstack/react-query';
import { leanQueryClient } from './queryClient';

const BottomNavIsland = () => (
  <QueryClientProvider client={leanQueryClient()}>
    <GrowthBookProvider growthbook={growthbook}>
      <LoginModalProvider>
        <BottomNavigationSlot />
      </LoginModalProvider>
    </GrowthBookProvider>
  </QueryClientProvider>
);
export default BottomNavIsland;

export const preload = () =>
  import('@/common/components/layouts/bottomNavigation/floatingBottomNavigation').then(m => m.preloadBottomNavigation());
