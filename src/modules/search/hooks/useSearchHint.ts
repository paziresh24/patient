import { isNativeWebView } from '@/common/utils/isNativeWebView';
import { isPWA } from '@/common/utils/isPwa';
import { getCookie } from 'cookies-next';
import getConfig from 'next/config';
import { useEffect, useState } from 'react';
import { HINT_CONTROL, HINT_ROTATE_MS, HintArm, hintArm, hintPlaceholder, nextHintStep, parseHintPercent } from '../functions/searchHint';

const { publicRuntimeConfig } = getConfig() ?? {};

/** The visitor's arm on the home page; the same hash gives the same answer on every call. `null` = outside the experiment. */
export const decideHomeHintArm = (): HintArm | null =>
  hintArm({
    terminalId: getCookie('terminal_id') as string | undefined,
    percent: parseHintPercent(publicRuntimeConfig?.SEARCH_HOME_HINT_PERCENT),
    isApp: isPWA() || isNativeWebView(),
  });

const prefersReducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The search box hint.
 *  - not the home page ⇒ always «جستجو در پذیرش۲۴»;
 *  - home page ⇒ the visitor's arm, decided after mount (the first paint keeps today's hint, no layout jump);
 *  - `keep` ⇒ leave the page's own hint (the app home).
 * The rotation stops while the box is focused, open or has text, and stays on the first example when the visitor asks for less motion.
 */
export const useSearchHint = ({ scope, paused }: { scope: 'home' | 'keep' | 'other'; paused: boolean }): { placeholder: string | undefined; arm: HintArm | null } => {
  const [arm, setArm] = useState<HintArm | null>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (scope === 'home') setArm(decideHomeHintArm());
  }, [scope]);

  // The box keeps showing its hint while it is focused and empty, and the Plasmic focus callback does not fire on
  // desktop click (seen in the browser 2026-10-31). Ask the document at each tick instead of tracking focus events:
  // on mobile the focused overlay input is unmounted when it closes and no blur is sent, so a remembered flag
  // would stay "focused" for good (review 2026-10-31). The box ids are searchInput / searchInput23.
  useEffect(() => {
    if (scope !== 'home' || arm !== 'rotating' || paused || prefersReducedMotion()) return;
    const id = setInterval(() => {
      if (document.activeElement?.id?.startsWith('searchInput')) return;
      setStep(nextHintStep);
    }, HINT_ROTATE_MS);
    return () => clearInterval(id);
  }, [scope, arm, paused]);

  if (scope === 'other') return { placeholder: HINT_CONTROL, arm: null };
  if (scope === 'keep') return { placeholder: undefined, arm: null };
  return { placeholder: hintPlaceholder({ arm, step }), arm };
};
