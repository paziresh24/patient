/**
 * The full home's chunk (fullHome.tsx), behind next/dynamic: the lean `/` never downloads it. One shared loader so
 * the full app can start it as soon as a client-side navigation to `/` starts (the page chunk and this one then
 * load in parallel, and `preload()` makes the first render synchronous). docs/performance.md §۳.۳۰
 */
import Loading from '@/common/components/atom/loading';
import dynamic from 'next/dynamic';

export const FullHome = dynamic(
  () => {
    // its own lazy body, in parallel instead of after this chunk
    void import('@/modules/home/views/homePageBody');
    return import('@/modules/home/views/fullHome');
  },
  {
    loading: () => (
      <div data-doctor-boot-loading className="flex min-h-[50vh] flex-grow items-center justify-center">
        <Loading />
      </div>
    ),
  },
);

export const preloadFullHome = (): Promise<unknown> =>
  (FullHome as unknown as { preload?: () => Promise<unknown> }).preload?.() ?? import('@/modules/home/views/fullHome');
