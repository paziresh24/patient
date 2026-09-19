import Link from 'next/link';

type CenterDoctor = { display_name?: string; name?: string; family?: string; slug?: string; expertises?: any[] };

/**
 * Plain server-rendered list of every doctor of the centre as real <a href="/dr/<slug>/"> links.
 * The interactive list only renders 20 doctors, and only after JS; this keeps all of them crawlable.
 * Data comes from the slugProfile SSR props — no extra request.
 */
export const CenterDoctorLinks = ({ centerName, doctors }: { centerName?: string; doctors?: CenterDoctor[] }) => {
  const seen = new Set<string>();
  const items = (doctors ?? []).filter(doctor => {
    const slug = doctor?.slug?.trim();
    if (!slug || seen.has(slug)) return false;
    seen.add(slug);
    return true;
  });
  if (!items.length) return null;
  const heading = `پزشکان ${centerName || 'این مرکز'}`;

  return (
    <nav aria-label={heading} className="flex flex-col px-4 space-y-2 md:px-0">
      <h2 className="text-sm font-bold">{heading}</h2>
      <ul className="flex flex-wrap text-xs gap-x-3 gap-y-1 text-slate-600">
        {items.map(doctor => {
          const name = (doctor.display_name ?? [doctor.name, doctor.family].filter(Boolean).join(' ')).trim();
          const expertise = doctor.expertises?.[0]?.alias_title;
          return (
            <li key={doctor.slug}>
              <Link href={`/dr/${doctor.slug}/`} prefetch={false} title={expertise || undefined} className="hover:underline">
                {name || doctor.slug}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default CenterDoctorLinks;
