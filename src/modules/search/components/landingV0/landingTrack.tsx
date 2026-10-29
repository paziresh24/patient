import { splunkInstance } from '@/common/services/splunk';
import { useRouter } from 'next/router';
import { ReactNode, useEffect, useRef } from 'react';
import { LANDING_CONFIG_VERSION } from './landingContent';
import { CtaStyle, LandingArm } from './landingVariant';

/** Which arm and landing an event belongs to; sent with every event of this module. */
/** `cta`: the card-button style of the visitor (landingVariant `ctaStyle`), on every event of the new landing. */
export type LandingCtx = { variant: LandingArm; template: string; city: string; cta?: CtaStyle };

const send = (type: string, event: Record<string, unknown>) =>
  splunkInstance('search').sendEvent({ group: 'search_landing', type, event: { config_version: LANDING_CONFIG_VERSION, ...event } });

/**
 * The last click on the landing, kept for the tab: if the visitor comes back to the same landing (Back) the
 * return is sent as `landing_back`, with how long they stayed away. Per block: clicks that came back quickly
 * are the ones whose destination disappointed (owner, 2026-10-29: «کانورژن کلیک روی هر باکس و بک زدن»).
 */
const LAST_CLICK = 'dr56_last_click';
/** A return after this long is a new visit, not a Back. */
export const BACK_WINDOW_MS = 30 * 60 * 1000;
/** The landing's address without the open-sheet marker (`?sheets=…` while the areas sheet is open on mobile). */
export const landingAddress = (pathname: string, search: string) => {
  const q = new URLSearchParams(search);
  q.delete('sheets');
  const rest = q.toString();
  return pathname + (rest ? `?${rest}` : '');
};
const here = () => landingAddress(window.location.pathname, window.location.search);

/** Keeps a click that leaves the landing, for `landing_back` (track does it; «نزدیک من» once its address is known). */
export const rememberClick = (event: Record<string, unknown>) => {
  if (typeof window === 'undefined' || !event.target_url) return;
  try {
    window.sessionStorage.setItem(LAST_CLICK, JSON.stringify({ event, from: here(), at: Date.now(), y: window.scrollY }));
  } catch {
    // Private mode without storage: no back measurement for this visitor.
  }
};

export const track = (type: string, event: Record<string, unknown>) => {
  send(type, event);
  // Only a click that leaves the landing can come back (a chip that opens a sheet, a refused «نزدیک من» cannot).
  if (type === 'landing_item_click') rememberClick(event);
};

/**
 * Called when the landing is on screen again; `viaBack` = the browser's Back/Forward brought it (popstate, a
 * bfcache restore or a back_forward load), not a fresh visit through a link.
 */
export const reportBack = (viaBack: boolean, now = Date.now()): number | undefined => {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = window.sessionStorage.getItem(LAST_CLICK);
    if (!raw) return undefined;
    const last = JSON.parse(raw) as { event: Record<string, unknown>; from: string; at: number; y?: number };
    const expired = now - last.at > BACK_WINDOW_MS;
    // Somewhere else (the page the click opened): keep it for the return, unless it is too old to be one.
    if (last.from !== here()) {
      if (expired) window.sessionStorage.removeItem(LAST_CLICK);
      return undefined;
    }
    window.sessionStorage.removeItem(LAST_CLICK);
    if (!viaBack || expired) return undefined;
    const { block_id, item_type, item_id, item_position, target_url, tab, variant, template, city, cta, specialty } = last.event;
    // `cta` and `specialty` too: a Back is split by the card-button style and by the random row's specialty
    send('landing_back', {
      variant,
      template,
      city,
      cta,
      specialty,
      block_id,
      item_type,
      item_id,
      item_position,
      target_url,
      tab,
      away_ms: now - last.at,
    });
    return last.y;
  } catch {
    // Storage or JSON trouble: skip this one.
    return undefined;
  }
};

/**
 * Back from a list opened inside the same search page (a symptom, «مشاهدهٔ همه») lands at the top: KeepAlivePages
 * keeps the scroll only across pages (its saved position is overwritten by the list's own on the way back). Put
 * the visitor at the row they left, a few times while the rows draw from the cache, unless they scroll first.
 */
const restoreScroll = (y: number | undefined) => {
  if (!y) return;
  let moved = false;
  const stop = () => (moved = true);
  window.addEventListener('wheel', stop, { once: true, passive: true });
  window.addEventListener('touchstart', stop, { once: true, passive: true });
  window.addEventListener('keydown', stop, { once: true });
  window.addEventListener('mousedown', stop, { once: true });
  [0, 300, 800].forEach(ms =>
    setTimeout(() => {
      // eslint-disable-next-line no-undef -- DOM lib type; this repo's eslint env predates it
      if (!moved && Math.abs(window.scrollY - y) > 40) window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
    }, ms),
  );
};

// The search page is kept alive and the landing may not remount on Back: a popstate just before the route
// settles is what tells a Back from a link.
let lastPopAt = 0;
if (typeof window !== 'undefined') window.addEventListener('popstate', () => (lastPopAt = Date.now()));
const cameBack = () => {
  if (Date.now() - lastPopAt < 5000) return true;
  try {
    const nav = window.performance?.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined;
    // A full load through Back (no bfcache): only while this load is young.
    return nav?.type === 'back_forward' && window.performance.now() < 15000;
  } catch {
    return false;
  }
};

/** Sends `landing_back` whenever the landing comes back on screen through Back (see reportBack). */
export const useBackReport = (active: boolean) => {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    restoreScroll(reportBack(cameBack()));
    const onRoute = () => restoreScroll(reportBack(cameBack()));
    const onShow = (e: PageTransitionEvent) => e.persisted && reportBack(true);
    router?.events?.on('routeChangeComplete', onRoute);
    window.addEventListener('pageshow', onShow);
    return () => {
      router?.events?.off('routeChangeComplete', onRoute);
      window.removeEventListener('pageshow', onShow);
    };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
};

/** `landing_block_impression`: at least half of the block on screen for one second, once. */
export const Impression = ({
  ctx,
  blockId,
  position,
  className,
  extra,
  children,
}: {
  ctx: LandingCtx;
  blockId: string;
  position: number;
  className?: string;
  /** More fields of the impression (the random row's specialty). */
  extra?: Record<string, unknown>;
  children: ReactNode;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          timer = setTimeout(() => {
            track('landing_block_impression', { ...ctx, block_id: blockId, position, ...extra });
            observer.disconnect();
          }, 1000);
        } else if (timer) clearTimeout(timer);
      },
      { threshold: 0.5 },
    );
    observer.observe(node);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [blockId, position]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
};
