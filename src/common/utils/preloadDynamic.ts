import type { ComponentType } from 'react';

/**
 * `next/dynamic` components render `loading` (null) on their first render unless their loader already ran
 * (`preload()`), even when the module is in memory. Server-rendered HTML that hydrates later (the lean home's
 * islands, docs/performance.md §۳.۳۰) must not meet that empty first render — it is a hydration mismatch. The
 * LoadableComponent's `preload` sits on the forwardRef's `render` function.
 */
export const preloadDynamic = (...components: ComponentType<any>[]): Promise<unknown> =>
  Promise.all(
    components.map(component => {
      const c = component as unknown as { preload?: () => Promise<unknown>; render?: { preload?: () => Promise<unknown> } };
      return (c.preload ?? c.render?.preload)?.() ?? Promise.resolve();
    }),
  );
