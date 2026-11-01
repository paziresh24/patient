import { ReactNode } from 'react';
import { NativePanelKey } from '../constants';
import { canSecretaryOpen } from '../secretary/scopes';
import { useSecretarySession } from '../secretary/useSecretarySession';

/**
 * Wraps a native panel page. Nothing inside renders (so no request fires) until the gateway has said whether this user is
 * somebody's secretary; a secretary only gets the pages their grant opens, everyone else passes through untouched.
 */
export const SecretaryGate = ({ menuKey, children }: { menuKey: NativePanelKey; children: ReactNode }) => {
  const { ready, isSecretary, scopes } = useSecretarySession(true);
  if (!ready) return null;
  if (isSecretary && !canSecretaryOpen(menuKey, scopes)) {
    return <div className="p-6 text-center text-sm text-slate-500">شما به این بخش دسترسی ندارید.</div>;
  }
  return <>{children}</>;
};
