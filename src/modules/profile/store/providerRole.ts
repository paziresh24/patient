import { create } from 'zustand';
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
