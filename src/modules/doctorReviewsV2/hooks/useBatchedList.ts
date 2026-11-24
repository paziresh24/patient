import { useCallback, useEffect, useState } from 'react';
import { BATCH_SIZE, canLoadMore, needsServerPage, nextLimit, triggerIndex } from '../utils/batching';

interface Options<T> {
  /** The list after filters. */
  items: T[];
  /** Changing it (a new filter) starts over with the first batch. */
  resetKey: string;
  hasNextPage: boolean;
  isFetching: boolean;
  fetchNextPage: () => unknown;
}

/**
 * Infinite scroll in batches of 10: the first 10 show, and when the 8th of the last batch is seen the next 10 show.
 * When the filtered list is shorter than the wanted count, the next server page is fetched until a batch can be filled.
 */
export const useBatchedList = <T>({ items, resetKey, hasNextPage, isFetching, fetchNextPage }: Options<T>) => {
  const [limit, setLimit] = useState(BATCH_SIZE);
  const [node, setNode] = useState<Element | null>(null);

  useEffect(() => setLimit(BATCH_SIZE), [resetKey]);

  useEffect(() => {
    if (needsServerPage(items.length, limit, hasNextPage) && !isFetching) void fetchNextPage();
  }, [items.length, limit, hasNextPage, isFetching, fetchNextPage]);

  const shown = items.slice(0, limit);
  const hasMore = canLoadMore(items.length, limit, hasNextPage);
  const index = triggerIndex(shown.length, hasMore);

  // armed only once the current batch is full: while the next server page is still loading the same card stays in view
  const armed = items.length >= limit;

  useEffect(() => {
    if (!node || !armed || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          observer.disconnect();
          setLimit(current => (current === limit ? nextLimit(current) : current));
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, limit, armed]);

  const set = useCallback((element: Element | null) => setNode(element), []);

  return { shown, hasMore, triggerRef: { index, set } };
};
