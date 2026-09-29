import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { BookingSkeleton, CentersSkeleton, ProfileHeadSkeleton, type HeadSeed } from '@/modules/profile/components/ProfileSectionSkeleton';
import { getProfileSeedFromSearch } from '@/modules/profile/utils/profileSeedFromSearch';

/** A tap counts as the start of the navigation it triggers for this long. */
const TAP_TO_ROUTE_START_MS = 3000;

/** `/dr/<slug>/…` → the slug (still URL-encoded), else null. */
export const profileSlugFromUrl = (url: string): string | null => {
  const match = /^\/dr\/([^/?#]+)/.exec(url);
  return match ? match[1] : null;
};

type Preview = { slug: string; seed: HeadSeed | null; headerHtml: string };

/**
 * Instant first frame for search → profile on mobile.
 *
 * Next renders the new route inside a React transition. On a mid-range phone (CPU ×4) that render
 * competes with third-party scripts reacting to the URL change and only commits after ~5s (when the
 * transition expires) — all that time the user saw the search page, then a dimmed 3-dot overlay.
 * Instead, the moment the tapped navigation starts, this paints what the profile's first frame will
 * be: the site header, the profile head filled from the tapped card (name, the card's already-cached
 * photo, chips) and the booking/address skeletons, at the exact positions of the real page
 * (measured at 412px). When the profile commits, the search page — and this layer with it — is
 * hidden (keep-alive), so the real page simply takes its place.
 *
 * Only for taps (push navigations): Back/Forward to a cached profile renders without skeletons,
 * so no preview there. Decorative only (`aria-hidden`, no pointer events) — nothing on it can be
 * clicked or tracked. Below `lg`; desktop keeps the slow-navigation overlay.
 */
export const ProfileNavigationPreview = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    let tappedPath: string | null = null;
    let tappedAt = 0;
    const onClick = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? (event.target.closest('a[href]') as HTMLAnchorElement | null) : null;
      if (!anchor) return;
      try {
        const url = new URL(anchor.href, location.href);
        if (url.origin !== location.origin) return;
        tappedPath = url.pathname;
        tappedAt = Date.now();
      } catch {
        tappedPath = null;
      }
    };
    const onStart = (url: string) => {
      const slug = profileSlugFromUrl(url);
      const path = url.split(/[?#]/)[0];
      const tapped = !!tappedPath && Date.now() - tappedAt < TAP_TO_ROUTE_START_MS && decodeURI(tappedPath) === decodeURI(path);
      // Already visited this doctor: the profile renders straight from the query cache, so a
      // skeleton preview would only flash over data we already have.
      let cached = false;
      if (slug) {
        let decoded = slug;
        try {
          decoded = decodeURIComponent(slug);
        } catch {}
        cached = queryClient
          .getQueryCache()
          .findAll(['profilePiece', 'centers'])
          .some(q => (q.queryKey[2] === decoded || q.queryKey[2] === slug) && q.state.data !== undefined);
      }
      if (!slug || !tapped || cached || window.matchMedia?.('(min-width: 1024px)').matches) {
        setPreview(null);
        return;
      }
      const header = document.querySelector('header');
      setPreview({
        slug,
        seed: getProfileSeedFromSearch(queryClient, slug),
        headerHtml: header?.outerHTML ?? '',
      });
    };
    const onDone = () => setPreview(null);
    document.addEventListener('click', onClick, { capture: true, passive: true });
    router.events.on('routeChangeStart', onStart);
    router.events.on('routeChangeComplete', onDone);
    router.events.on('routeChangeError', onDone);
    return () => {
      document.removeEventListener('click', onClick, { capture: true });
      router.events.off('routeChangeStart', onStart);
      router.events.off('routeChangeComplete', onDone);
      router.events.off('routeChangeError', onDone);
    };
  }, [router.events, queryClient]);

  if (!preview) return null;
  return (
    <div
      className="lg:hidden fixed inset-0 z-[39] overflow-hidden bg-[#f2f3f5] pointer-events-none"
      aria-hidden="true"
      data-profile-preview=""
    >
      {preview.headerHtml && <div dangerouslySetInnerHTML={{ __html: preview.headerHtml }} />}
      <div className="flex flex-col gap-3">
        <ProfileHeadSkeleton seed={preview.seed} />
        <div className="h-[427px]">
          <BookingSkeleton />
        </div>
        <div className="h-[663px]">
          <CentersSkeleton />
        </div>
      </div>
    </div>
  );
};
