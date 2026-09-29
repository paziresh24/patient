import type { QueryClient } from '@tanstack/react-query';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';

/**
 * Header data the search card already has. `image` is the card's URL verbatim, so the header's
 * first frame is a browser-cache hit. Not seeded: the card's view count (a rounded string such as
 * "2K" — the profile shows "2.7K", and Intl formatting a string gave "NaN") and its rate (the profile
 * may hide rates the card shows); both get a placeholder until their piece arrives.
 */
export type ProfileSeed = { display_name: string; image?: string; expertiseText?: string };

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Header data for an instant first frame, taken from a search result the user just tapped. */
export const getProfileSeedFromSearch = (queryClient: QueryClient, slug: string): ProfileSeed | null => {
  const wanted = decode(slug);
  for (const [, data] of queryClient.getQueriesData([ServerStateKeysEnum.Search])) {
    const results = (data as any)?.search?.result;
    if (!Array.isArray(results)) continue;
    const hit = results.find((r: any) => r?.type === 'doctor' && typeof r?.slug === 'string' && decode(r.slug) === wanted);
    if (hit?.display_name) {
      return {
        display_name: hit.display_name,
        image: typeof hit.image === 'string' && hit.image ? hit.image : undefined,
        expertiseText: hit.display_expertise,
      };
    }
  }
  return null;
};
