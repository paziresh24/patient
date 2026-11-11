import { ComponentType } from 'react';
import { useDoctorAppGuard } from '@/modules/dashboard/hooks/useDoctorAppGuard';
import { useNativeDoctorPanelState } from '../hooks';
import { NATIVE_PANEL_TITLES, NativePanelKey } from '../constants';
import { PanelShell } from './panelShell';
import { useSecretarySession } from '../secretary/useSecretarySession';
import { canSecretaryOpen } from '../secretary/scopes';

interface DoctorPanelRouteProps {
  menuKey: NativePanelKey;
  Page: ComponentType;
  /** the page the route used to show (providers iframe) when the user is not on the latest app */
  Fallback: ComponentType<any>;
  pageProps: any;
}

/** One drapp menu route: the native page in the latest app, the old iframe page everywhere else. */
export const DoctorPanelRoute = ({ menuKey, Page, Fallback, pageProps }: DoctorPanelRouteProps) => {
  const { native, ready } = useNativeDoctorPanelState();
  const access = useDoctorAppGuard('/dashboard/profile');
  const { ready: secretaryReady, isSecretary, scopes } = useSecretarySession(true);
  // a patient who typed a doctor-only url is sent to his profile; nothing of the panel renders meanwhile
  if (access !== 'allow') return null;
  // wait for the flag so the providers iframe never flashes in the latest app
  if (!ready || !secretaryReady) return <PanelShell title={NATIVE_PANEL_TITLES[menuKey]} config={pageProps?.config}>{null}</PanelShell>;
  if (isSecretary) {
    // secretaries only ever see native pages, and only the ones their scopes open
    return (
      <PanelShell title={NATIVE_PANEL_TITLES[menuKey]} config={pageProps?.config}>
        {canSecretaryOpen(menuKey, scopes) ? <Page /> : <div className="p-6 text-center text-sm text-slate-500">شما به این بخش دسترسی ندارید.</div>}
      </PanelShell>
    );
  }
  if (native) {
    return (
      <PanelShell title={NATIVE_PANEL_TITLES[menuKey]} config={pageProps?.config}>
        <Page />
      </PanelShell>
    );
  }
  return <Fallback {...pageProps} forcedKeys={['drapp', menuKey]} />;
};
