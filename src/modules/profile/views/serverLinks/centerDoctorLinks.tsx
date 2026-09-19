import Link from 'next/link';
import type { CenterDoctorLink } from '@/modules/profile/functions/getCenterDoctorLinks';

/**
 * Server-rendered list of the centre's doctors as real <a href="/dr/<slug>/"> links.
 * The interactive list only renders 20 doctors, and only after JS; this keeps all of them crawlable.
 * `doctors` comes from getCenterDoctorLinks (same search query and visibility filters as that list).
 */
export const CenterDoctorLinks = ({ centerName, doctors }: { centerName?: string; doctors?: CenterDoctorLink[] }) => {
  const items = (doctors ?? []).filter(doctor => typeof doctor?.url === 'string' && doctor.url.startsWith('/dr/'));
  if (!items.length) return null;
  const heading = `پزشکان ${centerName || 'این مرکز'}`;

  return (
    <nav aria-label={heading} className="flex flex-col px-4 space-y-2 md:px-0">
      <h2 className="text-sm font-bold">{heading}</h2>
      <ul className="flex flex-wrap text-xs gap-x-3 gap-y-1 text-slate-600">
        {items.map(doctor => (
          <li key={doctor.url}>
            <Link href={doctor.url} prefetch={false} title={doctor.expertise || undefined} className="hover:underline">
              {doctor.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
};

export default CenterDoctorLinks;
