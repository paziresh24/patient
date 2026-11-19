/**
 * A part of the lab home that is server HTML only, never hydrated: getServerSideProps renders it
 * (server/renderStatic.tsx — its code never reaches the browser) and leaves the HTML in a server-only map
 * under a request key; here the server writes it out, and on the client the same wrapper renders with an
 * empty innerHTML, which React keeps as the server's DOM.
 */
export type StaticPartName = 'header' | 'logo' | 'shortcuts' | 'seo' | 'promote' | 'footer' | 'bottomNav';

type Store = Map<string, Record<string, string>>;
export const labStaticStore = (): Store => ((globalThis as any).__labHomeStatic ??= new Map());

export const StaticPart = ({ part, staticKey, className }: { part: StaticPartName; staticKey: string; className?: string }) => {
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
};
