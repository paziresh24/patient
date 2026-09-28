import type { ProfilePieces } from '@/modules/profile/functions/profilePieces';
import type { ProfileSeed } from '@/modules/profile/utils/profileSeedFromSearch';
import type { RevealState, SectionId } from '@/modules/profile/utils/sectionReadiness';

/**
 * The page is a client-fetch shell (rendered progressively in the browser) whenever SSR did not
 * deliver the profile. Full SSR renders and SSR error pages stay as today.
 */
export function isProgressiveProfileShell(p: {
  shouldFetchOnClient: boolean;
  hasInformation: boolean;
  isSsrErrorPage: boolean;
}): boolean {
  return !p.isSsrErrorPage && (p.shouldFetchOnClient || !p.hasInformation);
}

/**
 * Per-position in-order reveal (same rule as `revealInOrder`, but ids may repeat —
 * e.g. several Hamdast 'widgets' blocks — so the result is indexed by position, not id).
 */
export function revealSectionStates(order: SectionId[], ready: (id: SectionId) => boolean): RevealState[] {
  let open = true;
  return order.map(id => {
    open = open && ready(id);
    return open ? 'decided' : 'pending';
  });
}

type HeadArgs = { displayName?: any; imageUrl?: any; serviceList?: any; pageViewCount?: any; [k: string]: any };

/** Header args with search-seed fallbacks for values whose piece is still pending. */
export function progressiveHeadArgs<T extends HeadArgs>(args: T, seed: ProfileSeed | null, pieces: ProfilePieces): T {
  if (!seed) return args;
  const seedServices = String(seed.expertiseText ?? '')
    .split('|')
    .map(s => s.trim())
    .filter(Boolean);
  return {
    ...args,
    // Until the name piece arrives the assembled display_name is a slug-derived fallback
    // («دکتر-…-1» → «دکتر … 1»); the seed is the real name, so it must win — else the header
    // shows the wrong text and re-wraps when the name lands (CLS).
    displayName: pieces.fullName === undefined ? seed.display_name : args.displayName ?? seed.display_name,
    imageUrl: args.imageUrl || seed.image,
    serviceList: pieces.expertise === undefined && seedServices.length > 0 ? seedServices : args.serviceList,
    pageViewCount: args.pageViewCount ?? (pieces.pageView === undefined ? seed.pageView : undefined),
  };
}
