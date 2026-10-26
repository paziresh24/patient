import type { NextApiRequest, NextApiResponse } from 'next';
import { searchClient } from '@/common/apis/client';
import { AREAS_INDEX_PATH, areaSitemapUrls, buildAreasSitemap } from '@/modules/search/functions/areasSitemap';

/**
 * Served as `/sitemap-areas.xml` (rewrite in next.config.js). Fail-open: if the index cannot be read the
 * answer is a valid EMPTY urlset with a short cache, never a 5xx — a crawler that gets an error drops
 * the sitemap for days, an empty one just tries again soon.
 */
export default async function handler(_req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  try {
    const { data } = await searchClient.get(AREAS_INDEX_PATH, { timeout: 8000, withCredentials: false });
    // A 200 that yields no URL is more likely a deploy mismatch than «no areas»: cache it briefly, not for hours.
    res.setHeader(
      'Cache-Control',
      areaSitemapUrls(data).length > 0 ? 'public, s-maxage=21600, stale-while-revalidate=86400' : 'public, s-maxage=300',
    );
    return res.status(200).send(buildAreasSitemap(data));
  } catch {
    res.setHeader('Cache-Control', 'public, s-maxage=300');
    return res.status(200).send(buildAreasSitemap(null));
  }
}
