import { useRouter } from 'next/router';
import { WidgetSize } from './types';

const SIZES: WidgetSize[] = ['small', 'medium', 'large', 'wide', 'square'];
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The query both widget pages share: id (launcher widget), size (launcher size), sample (design data), kind. */
export const useWidgetQuery = () => {
  const { query, isReady } = useRouter();
  const size = one(query.size) as WidgetSize | undefined;
  return {
    isReady,
    kind: one(query.kind),
    widgetId: one(query.id),
    size: size && SIZES.includes(size) ? size : undefined,
    /** Development only: draw from local sample data (?sample=done|next). */
    sample: one(query.sample) === 'next' ? ('next' as const) : one(query.sample) === 'done' ? ('done' as const) : undefined,
    carried: { id: one(query.id), size: one(query.size), sample: one(query.sample) },
    /** Everything in the query, one value each (saved widget settings among it). */
    all: Object.fromEntries(Object.entries(query).map(([k, v]) => [k, one(v)])) as Record<string, string | undefined>,
  };
};
