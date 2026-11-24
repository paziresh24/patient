import { memo } from 'react';

/**
 * A part of the lean home that is server HTML only, never hydrated: getServerSideProps renders it
 * (server/renderStatic.tsx — its code never reaches the browser) and leaves the HTML in a server-only map
 * under a request key; here the server writes it out, and on the client the same wrapper renders with an
 * empty innerHTML, which React keeps as the server's DOM.
 */
export type StaticPartName = 'logo' | 'shortcuts' | 'seo' | 'promote';

type Store = Map<string, Record<string, string>>;
// eslint-disable-next-line no-undef -- server-only per-process store
export const labStaticStore = (): Store => ((globalThis as any).__labHomeStatic ??= new Map());

export const StaticPart = memo(function StaticPart({
  part,
  staticKey,
  className,
}: {
  part: StaticPartName;
  staticKey: string;
  className?: string;
}) {
  // Never changes on the client (props are stable, `memo`): React keeps the server's DOM.
  const html = typeof window === 'undefined' ? labStaticStore().get(staticKey)?.[part] ?? '' : '';
  return (
    <div
      data-static={part}
      className={className}
      style={className ? undefined : { display: 'contents' }}
      dangerouslySetInnerHTML={{ __html: html }}
      suppressHydrationWarning
    />
  );
});
