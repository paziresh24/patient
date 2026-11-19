/* What `Suggestion` does with the old suggestion API on the home page, for the home island (lazy chunk, mounted at
 * idle / first contact): the same `useSearchSuggestion` request (react-query, the island's client) for the debounced
 * store text and city, and the same Splunk `suggestion_view` (2 s debounce) when it answers while the box is open with
 * a text in the store. Renders nothing. §۳.۲۸ */
import { QueryClientProvider } from '@tanstack/react-query';
import debounce from 'lodash/debounce';
import { useCallback, useEffect, useState } from 'react';
import { useDebounce } from 'react-use';
import { useSearchSuggestion } from '@/common/apis/services/search/suggestion';
import suggestionEvents from '../../../functions/suggestionEvents';
import { useSearchStore } from '../../../store/search';
import { Section } from '../../../types/suggestion';
import { getIslandQueryClient } from './islandQueryClient';

const HomeSuggestionData = () => {
  const isOpenSuggestion = useSearchStore(state => state.isOpenSuggestion);
  const userSearchValue = useSearchStore(state => state.userSearchValue);
  const city = useSearchStore(state => state.city);
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState(userSearchValue ?? '');
  useDebounce(
    () => {
      setDebouncedSearchTerm(userSearchValue);
    },
    350,
    [userSearchValue],
  );
  const searchSuggestion = useSearchSuggestion(
    {
      query: debouncedSearchTerm,
      ...(city?.id !== '-1' && { city_id: city?.id }),
    },
    {
      keepPreviousData: true,
    },
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sendSuggestionViewEvent = useCallback(
    debounce(({ item, cityName, userSearchValue }: { item: Section[]; cityName: string; userSearchValue: string }) => {
      suggestionEvents.view({
        cityName: cityName,
        item,
        userSearchValue,
      });
    }, 2000),
    [],
  );
  useEffect(() => {
    if (searchSuggestion.data && isOpenSuggestion) {
      if (userSearchValue)
        sendSuggestionViewEvent({
          item: searchSuggestion.data,
          cityName: city.name,
          userSearchValue,
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchSuggestion.data, isOpenSuggestion]);
  return null;
};

const HomeSuggestionDataRoot = () => (
  <QueryClientProvider client={getIslandQueryClient()}>
    <HomeSuggestionData />
  </QueryClientProvider>
);

export default HomeSuggestionDataRoot;
