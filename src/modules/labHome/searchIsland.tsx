/**
 * The lab home's search box island: the same box `/` renders (Suggestion → the native SearchBox), thin. What it needs to
 * hydrate is the box itself, the search store and the hint; Plasmic, react-query, GrowthBook, the user store, Splunk,
 * the city picker (react-aria, vaul) and the suggestion request come from lazy chunks after the first contact with the
 * box or idle, with calls made before that queued and replayed in order (search/view/suggestion/lean, §۳.۲۸).
 */
import useResponsive from '@/common/hooks/useResponsive';
import { HomeSuggestion } from '@/modules/search/view/suggestion/lean/homeSuggestion';
import { releaseIsland, retainIsland } from '@/modules/search/view/suggestion/lean/leanEnv';
import { preloadIslandParts } from '@/modules/search/view/suggestion/lean/leanRuntime';
import leanPlasmic from '@/modules/search/view/suggestion/lean/leanPlasmic.module.css';
import { useEffect, useState } from 'react';

/** Suggestion's wrapper class with the island's `className` (`!p-0`, plus the phone border), as the site's twMerge
 * `classNames` computes them (checked in searchIsland.spec.tsx). */
export const WRAPPER_CLASS = {
  desktop: 'w-full lg:w-[50rem] py-2 px-2 md:px-0 !p-0',
  mobile:
    'w-full lg:w-[50rem] py-2 px-2 md:px-0 !p-0 [&>div]:border-2 [&>div]:rounded-lg [&>div>div>div]:rounded-lg [&>div>div>div>div>div>div]:rounded-none [&>div>div>div]:border-0 [&>div]:border-primary',
};

const idle = (fn: () => void) => {
  const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: { timeout: number }) => number);
  if (typeof ric === 'function') {
    const id = ric(fn, { timeout: 2000 });
    return () => (window as any).cancelIdleCallback?.(id);
  }
  const id = setTimeout(fn, 1500);
  return () => clearTimeout(id);
};

const SearchIsland = ({ onReady }: { onReady?: () => void }) => {
  const { isMobile } = useResponsive();
  const [defaultInputValue, setDefaultInputValue] = useState('');
  useEffect(() => {
    retainIsland();
    // the box's phone layer is portaled to <body>: Plasmic's base CSS has to reach it there
    document.body.classList.add(leanPlasmic.scope);
    onReady?.();
    const cancel = idle(preloadIslandParts);
    return () => {
      cancel();
      releaseIsland();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <HomeSuggestion
      defaultInputValue={defaultInputValue}
      setDefaultInputValue={setDefaultInputValue}
      wrapperClassName={isMobile ? WRAPPER_CLASS.mobile : WRAPPER_CLASS.desktop}
    />
  );
};

export default SearchIsland;
