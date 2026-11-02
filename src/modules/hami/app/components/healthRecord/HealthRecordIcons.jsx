/** آیکون‌های خطی پرونده‌ی سلامت، هم‌وزن آیکون‌های فهرست گفت‌وگوی حامی. */

const PATHS = {
  photo: (
    <>
      <rect x="3" y="5" width="18" height="15" rx="3" />
      <circle cx="12" cy="12.5" r="3.5" />
      <path d="M8 5l1.5-2h5L16 5" />
    </>
  ),
  medication: (
    <>
      <rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-40 12 12.5)" />
      <path d="m9.2 9.7 4.6 5.5" />
    </>
  ),
  measurement: <path d="M3 12h4l2.5-6 4 12 2.5-6H21" />,
  condition: (
    <>
      <path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z" />
    </>
  ),
  vaccine: (
    <>
      <path d="m18 2 4 4M16 4l4 4M14.5 5.5l4 4-9 9H5.5v-4z" />
      <path d="m9 11 2 2M11.5 8.5l2 2M2 22l3.5-3.5" />
    </>
  ),
  note: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M9 11h7M9 15h5" />
    </>
  ),
  visit: (
    <>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
    </>
  ),
};

export function EntryIcon({ kind, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {PATHS[kind] || PATHS.note}
    </svg>
  );
}
