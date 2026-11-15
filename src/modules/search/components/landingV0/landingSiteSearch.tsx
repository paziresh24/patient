import SearchGlobalContextsProvider from '.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider';
import SearchResultQs from '.plasmic/SearchResultQs';
import SearchResultSimple from '.plasmic/SearchResultSimple';
import { useFeatureIsOn } from '@growthbook/growthbook-react';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { useDebounce } from 'react-use';

/**
 * Our link (owner 2026-11-15): what the visitor types in the symptoms sheet is the site's own search box, the same two
 * blocks the header box shows while typing — the query suggestions (`SearchResultQs`) and, behind the same flag and
 * length, the instant results (`SearchResultSimple`) — with their own taps, history and links.
 */
export const LandingSiteSearch = ({
  query,
  citySlug,
  cityId,
  onLeave,
}: {
  query: string;
  citySlug?: string;
  cityId?: string;
  onLeave: () => void;
}) => {
  const router = useRouter();
  const [terms, setTerms] = useState(query);
  useDebounce(() => setTerms(query), 250, [query]);
  const instant = useFeatureIsOn('is_instant_search_enabled') && terms.trim().length >= 3;
  // a tap on a suggestion goes to its page: close the sheet as the route changes
  useEffect(() => {
    router?.events?.on('routeChangeStart', onLeave);
    return () => router?.events?.off('routeChangeStart', onLeave);
  }, [router, onLeave]);
  const slug = citySlug && citySlug !== 'ir' ? citySlug : '';
  return (
    <div className="flex flex-col -mx-4" data-testid="landing-site-search">
      <SearchGlobalContextsProvider>
        <>
          <SearchResultQs terms={terms} citySlug={slug} />
          {instant && <SearchResultSimple inputValue={terms} cityEnSlug={slug || undefined} cityId={cityId} />}
        </>
      </SearchGlobalContextsProvider>
    </div>
  );
};

export default LandingSiteSearch;
