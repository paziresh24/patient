/**
 * The widget icons (the app's res/drawable/p24_wi_*): the site's own icon family (common/icons — 24 grid, 1.5 stroke,
 * round caps), so a preview and the quick-action settings show the same glyph the phone draws.
 */
const CAL = 'M8 2v3M16 2v3M3.5 9.09h17M8 3.5h8c3.5 0 5 2 5 5V17c0 3-1.5 5-5 5H8c-3.5 0-5-2-5-5V8.5c0-3 1.5-5 5-5Z';
export const WIDGET_ICON_PATHS: Record<string, string> = {
  refresh: 'M20.5 12a8.5 8.5 0 1 1-2.49-6.01M20.5 4v4.5H16',
  appointments: `${CAL}M8.5 13.5h.01M12 13.5h.01M15.5 13.5h.01M8.5 17h.01M12 17h.01`,
  leave: `${CAL}m10.2 13.3 3.6 3.6M13.8 13.3l-3.6 3.6`,
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM15.71 15.18l-3.1-1.85c-.54-.32-.98-1.09-.98-1.72V7.51',
  chat:
    'M18.47 16.83l.39 3.16c.1.83-.79 1.41-1.5.98l-4.19-2.49c-.46 0-.91-.03-1.35-.09.74-.87 1.18-1.97 1.18-3.16 0-2.84-2.46-5.14-5.5-5.14-1.16 0-2.23.33-3.12.91-.03-.25-.04-.5-.04-.76C4.34 5.69 8.29 2 13.17 2S22 5.69 22 10.24c0 2.7-1.39 5.09-3.53 6.59ZM13 15.23c0 1.19-.44 2.29-1.18 3.16-.99 1.2-2.56 1.97-4.32 1.97l-2.61 1.55c-.44.27-1 .1-.94-.61l.25-1.97C2.86 18.4 2 16.91 2 15.23c0-1.76.94-3.31 2.38-4.23.89-.58 1.96-.91 3.12-.91 3.04 0 5.5 2.3 5.5 5.14Z',
  star:
    'M13.73 3.51l1.76 3.52c.24.49.88.96 1.42 1.05l3.19.53c2.04.34 2.52 1.82 1.05 3.28l-2.48 2.48c-.42.42-.65 1.23-.52 1.81l.71 3.07c.56 2.43-.73 3.37-2.88 2.1l-2.99-1.77c-.54-.32-1.43-.32-1.98 0l-2.99 1.77c-2.14 1.27-3.44.32-2.88-2.1l.71-3.07c.13-.58-.1-1.39-.52-1.81L3.85 11.4c-1.46-1.46-.99-2.94 1.05-3.28l3.19-.53c.53-.09 1.17-.56 1.41-1.05l1.76-3.52c.96-1.91 2.52-1.91 3.47-.01Z',
  search: 'M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM21 21l-2.5-2.5',
};

/** A path the server sends (spec icon «path») wins; the local map is the fallback for older templates. */
export const WidgetIcon = ({ name, path, size = 20, className }: { name?: string; path?: string; size?: number; className?: string }) => {
  const safe = path && /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]{1,4000}$/.test(path) ? path : undefined;
  const d = safe ?? (name ? WIDGET_ICON_PATHS[name] : undefined);
  if (!d) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={className}>
      <path d={d} stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};
