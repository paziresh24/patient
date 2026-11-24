/* Lazy Plasmic parts of the home island (the suggestion request, the city picker, instant results) see the same
 * environment the box sees: this bridge re-provides the island's `$ctx` and actions to @plasmicapp/host's contexts and
 * the island's react-query client — what SearchGlobalContextsProvider and the island's providers gave them before
 * (GrowthBook's React provider too, for the Plasmic subtrees: leanBridgeGrowthbook.tsx).
 * Loaded with those parts only. §۳.۲۸ */
import { DataContext, GlobalActionsContext } from '@plasmicapp/host';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { getIslandQueryClient } from './islandQueryClient';
import { getBridgeActions, useLeanEnv } from './leanEnv';

export const LeanBridge = ({ children }: { children: ReactNode }) => {
  const env = useLeanEnv();
  return (
    <QueryClientProvider client={getIslandQueryClient()}>
      <DataContext.Provider value={env}>
        <GlobalActionsContext.Provider value={getBridgeActions() as any}>{children}</GlobalActionsContext.Provider>
      </DataContext.Provider>
    </QueryClientProvider>
  );
};

export default LeanBridge;
