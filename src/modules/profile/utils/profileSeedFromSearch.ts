import type { QueryClient } from '@tanstack/react-query';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';

export type ProfileSeed = { display_name: string; image?: string; expertiseText?: string; pageView?: string };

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
      return { display_name: hit.display_name, image: hit.image, expertiseText: hit.display_expertise, pageView: hit.view };
    }
  }
  return null;
};
