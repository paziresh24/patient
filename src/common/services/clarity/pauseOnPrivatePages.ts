/**
 * Clarity (loaded by GTM) records the page and watches every DOM change. In the messenger and the call screens
 * that means the patient's and doctor's own words, and it cost about 250 ms of every 4 s of scrolling on a phone.
 * It is stopped there and started again when the user leaves (start without a config reuses the tag's config).
 */
type ClarityFn = ((...args: unknown[]) => void) & { v?: string };

export function isClarityFreePath(pathname: string): boolean {
  return pathname.startsWith('/_/chats') || pathname.startsWith('/_/calls');
}

let stopped = false;
let waitTimer: ReturnType<typeof setInterval> | null = null;

function clarity(): ClarityFn | undefined {
  return typeof window === 'undefined' ? undefined : ((window as unknown as { clarity?: ClarityFn }).clarity);
}

/** Call on every route; a page that must not be recorded stops Clarity once it has loaded (GTM loads it late). */
export function syncClarityForPath(pathname: string): void {
  if (typeof window === 'undefined') return;
  if (waitTimer) {
    clearInterval(waitTimer);
    waitTimer = null;
  }
  if (isClarityFreePath(pathname)) {
    if (stopped) return;
    const tryStop = () => {
      const c = clarity();
      if (!c?.v) return false; // the real script is not there yet (only GTM's queue stub, or nothing)
      try {
        c('stop');
        stopped = true;
      } catch {
        /* Clarity unavailable: nothing to stop */
      }
      return true;
    };
    if (tryStop()) return;
    let tries = 0;
    waitTimer = setInterval(() => {
      tries += 1;
      if (tryStop() || tries > 60) {
        if (waitTimer) clearInterval(waitTimer);
        waitTimer = null;
      }
    }, 1000);
    return;
  }
  if (!stopped) return;
  stopped = false;
  try {
    clarity()?.('start');
  } catch {
    /* ignore */
  }
}
