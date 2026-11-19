import { create } from 'zustand';
import { createContext, useContext } from 'react';
import type { VerifiedProviderRole } from '@/modules/profile/utils/providerRolePreview';

/**
 * The registry-verified role of the profile on screen (personal preview `?role_badge_navid=1` only).
 * The profile page writes it; the Plasmic service cards (they do not get the page's data) read it.
 * Keyed by slug so a card never shows the previous profile's role during client navigation.
 */
export const useProviderRoleStore = create<{
  slug?: string;
  role: VerifiedProviderRole | null;
  setRole: (slug: string | undefined, role: VerifiedProviderRole | null) => void;
}>(set => ({
  slug: undefined,
  role: null,
  setRole: (slug, role) => set({ slug, role }),
}));

/**
 * Same value, handed down by React context from the profile page on the very first render (server HTML included).
 * The store above is filled in a useEffect, i.e. only after hydration; the context lets the avatar label be in the
 * SSR HTML. Per-request (React tree), so no answer can leak between requests the way a module-global store could.
 */
export const ProviderRoleContext = createContext<{ slug?: string; role: VerifiedProviderRole | null } | null>(null);

/** The verified role for this slug: the page's context first (SSR), else the store (client navigation). */
export const useCurrentProviderRole = (slug?: string | null): VerifiedProviderRole | null => {
  const ctx = useContext(ProviderRoleContext);
  const fromStore = useProviderRoleStore(state => (slug && state.slug === slug ? state.role : null));
  if (ctx && slug && ctx.slug === slug) return ctx.role;
  return fromStore;
};
