/* Lazy Plasmic parts of the home island (the suggestion request, the city picker, instant results) see the same
 * environment the box sees: this bridge re-provides the island's `$ctx` and actions to @plasmicapp/host's contexts and
 * the island's react-query client — what SearchGlobalContextsProvider and the island's providers gave them before.
 * Loaded with those parts only. §۳.۲۸ */
import { GrowthBookProvider } from '@growthbook/growthbook-react';
import { DataContext, GlobalActionsContext } from '@plasmicapp/host';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { growthbook } from '@/common/growthbook/client';
import { getIslandQueryClient } from './islandQueryClient';
import { getBridgeActions, useLeanEnv } from './leanEnv';

export const LeanBridge = ({ children }: { children: ReactNode }) => {
  const env = useLeanEnv();
  return (
    <QueryClientProvider client={getIslandQueryClient()}>
      <GrowthBookProvider growthbook={growthbook}>
        <DataContext.Provider value={env}>
          <GlobalActionsContext.Provider value={getBridgeActions() as any}>{children}</GlobalActionsContext.Provider>
        </DataContext.Provider>
      </GrowthBookProvider>
    </QueryClientProvider>
  );
};

export default LeanBridge;
