import { useRouter } from 'next/router';
import { WidgetSize } from './types';

const SIZES: WidgetSize[] = ['small', 'medium', 'large'];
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
    sample: one(query.sample) === 'next' ? ('next' as const) : ('done' as const),
    carried: { id: one(query.id), size: one(query.size), sample: one(query.sample) },
  };
};
