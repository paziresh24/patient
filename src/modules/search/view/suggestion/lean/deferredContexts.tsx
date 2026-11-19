/* The real providers of the home island (lazy chunk, see leanEnv.ts): the generated SearchGlobalContextsProvider with
 * what the island wrapped around it before (react-query, GrowthBook's React provider, the login modal), in a React root of
 * its own at the end of <body>. A probe hands their `$ctx` and actions to the island. Nothing of it is visible: the
 * embedded CSS it renders is the one the island already drew, and the login / Hamdast modals render here when opened,
 * as they did inside the island. Its own root is outside Next's tree, so Next's router is provided again (the live
 * singleton: the Hamdast provider and the login modal read it). §۳.۲۸ */
import { GrowthBookProvider } from '@growthbook/growthbook-react';
import { useDataEnv, useGlobalActions } from '@plasmicapp/host';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import singletonRouter from 'next/router';
import { createRoot } from 'react-dom/client';
import { growthbook } from '@/common/growthbook/client';
import { LoginModalProvider } from '@/modules/login/context/loginModal';
import SearchGlobalContextsProvider from '.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider';
import { useIsomorphicLayoutEffect } from '../searchBox/boxState';
import { getIslandQueryClient } from './islandQueryClient';

type Capture = (env: Record<string, any>, actions: Record<string, any>) => void;

const Probe = ({ onCapture }: { onCapture: Capture }) => {
  const env = useDataEnv() ?? {};
  const actions = useGlobalActions();
  useIsomorphicLayoutEffect(() => onCapture(env, actions), [env, actions]);
  return null;
};

export const DeferredContexts = ({ onCapture }: { onCapture: Capture }) => (
  <RouterContext.Provider value={singletonRouter as any}>
    <QueryClientProvider client={getIslandQueryClient()}>
      <GrowthBookProvider growthbook={growthbook}>
        <LoginModalProvider>
          <SearchGlobalContextsProvider>
            <Probe onCapture={onCapture} />
          </SearchGlobalContextsProvider>
        </LoginModalProvider>
      </GrowthBookProvider>
    </QueryClientProvider>
  </RouterContext.Provider>
);

export const mountDeferredContexts = (onCapture: Capture, session: number) => {
  const container = document.createElement('div');
  container.setAttribute('data-search-island-contexts', String(session));
  document.body.appendChild(container);
  const root = createRoot(container);
  root.render(<DeferredContexts onCapture={onCapture} />);
  return () => {
    root.unmount();
    container.remove();
  };
};
