/**
 * Which front end serves /_/chats: the messenger built into this site («native») or the old
 * standalone Hami site in an iframe («legacy»). Everything native hides behind the GrowthBook
 * flag below; flag off (or flags never arriving) = exactly what users had before.
 */
export const HAMI_NATIVE_FLAG = 'hami:native-front';

/** How long we wait for GrowthBook before falling back to the old iframe. */
export const HAMI_FLAG_WAIT_MS = 3000;

export type HamiFront = 'pending' | 'native' | 'legacy';

interface Input {
  /** ?native=1 / ?native=0 on the URL (QA), or the build-time switch for local dev. */
  force: boolean | null;
  flagsReady: boolean;
  flagOn: boolean;
  waitedOut: boolean;
}

export const decideHamiFront = ({ force, flagsReady, flagOn, waitedOut }: Input): HamiFront => {
  if (force !== null) return force ? 'native' : 'legacy';
  if (flagsReady) return flagOn ? 'native' : 'legacy';
  return waitedOut ? 'legacy' : 'pending';
};

export const parseForce = (query: unknown, buildSwitch: string | undefined): boolean | null => {
  const raw = Array.isArray(query) ? query[0] : query;
  if (raw === '1') return true;
  if (raw === '0') return false;
  return buildSwitch === '1' ? true : null;
};
