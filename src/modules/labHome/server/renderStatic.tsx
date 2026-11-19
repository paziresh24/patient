/* Server only (see staticPart.tsx). Renders today's home components to plain HTML with the providers they
 * read on the server, so the lab page looks exactly like `/` without shipping their code. */
import { renderToStaticMarkup } from 'react-dom/server';
import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import I18nProvider from 'next-translate/I18nProvider';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GrowthBook, GrowthBookProvider } from '@growthbook/growthbook-react';
import { PlasmicRootProvider } from '@plasmicapp/react-web';
import { ReactElement } from 'react';
import Header from '@/common/components/layouts/header';
import Footer from '@/common/components/layouts/footer';
import { BottomNavigationSlot } from '@/common/components/layouts/bottomNavigation/floatingBottomNavigation';
import Logo from '@/common/components/atom/logo';
import Text from '@/common/components/atom/text';
import Promote from '@/modules/home/components/promote';
import { Fragment2 } from '@/common/fragment/fragment2';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { LoginModalProvider } from '@/modules/login/context/loginModal';
import GlobalContextsProvider from '../../../../.plasmic/plasmic/paziresh_24/PlasmicGlobalContextsProvider';
import SearchGlobalContextsProvider from '../../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider';
import PlasmicHomePageShortcuts from '../../../../.plasmic/plasmic/paziresh_24_search/PlasmicHomePageShortcuts';

export type StaticPartName = 'header' | 'logo' | 'shortcuts' | 'seo' | 'promote' | 'footer' | 'bottomNav';
export interface StaticContext {
  lang: string;
  namespaces: Record<string, any>;
  router: any;
  flags: Record<string, boolean>;
}
export const STATIC_PARTS: StaticPartName[] = ['header', 'logo', 'shortcuts', 'seo', 'promote', 'footer', 'bottomNav'];

const parts: Record<StaticPartName, () => ReactElement> = {
  // data-site-header: hidden by CSS before hydration in the new app (globals.css) — as in the layout.
  header: () => (
    <div data-site-header className="contents">
      <Header shouldShowBrand={false} shouldShowPromoteApp />
    </div>
  ),
  logo: () => <Logo as="h1" home className="text-2xl md:text-3xl" width={55} />,
  shortcuts: () => (
    <SearchGlobalContextsProvider>
      <Fragment2 Component={PlasmicHomePageShortcuts} name="HomePageShortcuts" />
    </SearchGlobalContextsProvider>
  ),
  seo: () => (
    <div className="w-full max-w-screen-lg py-4 mx-auto text-center ">
      <Text fontWeight="semiBold" fontSize="sm" as="h2" className="text-slate-400">
        نوبت دهی پزشکی، سامانه نوبت دهی اینترنتی بیمارستان و پزشکان
      </Text>
    </div>
  ),
  promote: () => <Promote />,
  footer: () => <Footer />,
  bottomNav: () => <BottomNavigationSlot />,
};

export const renderStatic = (part: StaticPartName, ctx: StaticContext): string => {
  const growthbook = new GrowthBook({});
  growthbook.setForcedFeatures(new Map(Object.entries(ctx.flags)));
  // An anonymous visitor: the header draws its «ورود» button, not the pre-session skeleton. Synchronous
  // render, so the shared store is restored before any other request can read it.
  const userState = useUserInfoStore.getState();
  useUserInfoStore.setState({ pending: false, isLogin: false });
  try {
    return renderToStaticMarkup(
      <RouterContext.Provider value={ctx.router}>
        <I18nProvider lang={ctx.lang} namespaces={ctx.namespaces}>
          <GrowthBookProvider growthbook={growthbook}>
            <QueryClientProvider client={new QueryClient()}>
              <LoginModalProvider>
                <GlobalContextsProvider>
                  <PlasmicRootProvider disableLoadingBoundary>{parts[part]()}</PlasmicRootProvider>
                </GlobalContextsProvider>
              </LoginModalProvider>
            </QueryClientProvider>
          </GrowthBookProvider>
        </I18nProvider>
      </RouterContext.Provider>,
    );
  } finally {
    useUserInfoStore.setState({ pending: userState.pending, isLogin: userState.isLogin });
  }
};

const NAMESPACES = ['common', 'login', 'patient/common', 'search', 'home'];
/** All parts at once (getServerSideProps: this module is async-loaded on the server, so not callable in render). */
export const renderAllStatic = (input: { path: string; flags: Record<string, boolean> }): Record<string, string> => {
  const fs = require('fs');
  const path = require('path');
  const namespaces: Record<string, any> = {};
  for (const ns of NAMESPACES) {
    try {
      namespaces[ns] = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'locales', 'fa', `${ns}.json`), 'utf8'));
    } catch {}
  }
  const noop = () => undefined;
  const router = {
    pathname: '/', route: '/', asPath: '/', query: {}, basePath: '', locale: 'fa', locales: ['fa', 'en'],
    defaultLocale: 'fa', isReady: true, isFallback: false, isPreview: false, isLocaleDomain: false,
    push: async () => true, replace: async () => true, reload: noop, back: noop, forward: noop, prefetch: async () => undefined,
    beforePopState: noop, events: { on: noop, off: noop, emit: noop },
  };
  const ctx: StaticContext = { lang: 'fa', namespaces, router, flags: input.flags };
  return Object.fromEntries(STATIC_PARTS.map(part => [part, renderStatic(part, ctx)]));
};
