import Link from 'next/link';
import type { SimilarDoctorsData } from '@/modules/profile/functions/getSimilarDoctorsInCity';

/**
 * Server-rendered "same specialty, same city" links on the profile page.
 * Named doctors appear only when the profile allows recommending other doctors (decided server-side);
 * the listing link (/s/{city}/{specialty}/) is always shown.
 */
export const SimilarDoctorsLinks = ({ data }: { data?: SimilarDoctorsData | null }) => {
  if (!data?.listUrl) return null;
  const doctors = data.doctors ?? [];
  const allLabel = [doctors.length ? 'همه پزشکان' : 'پزشکان', data.groupName, data.cityName ? `در ${data.cityName}` : '']
    .filter(Boolean)
    .join(' ');

  if (!doctors.length) {
    return (
      <nav aria-label={allLabel} className="flex flex-col p-4 bg-white md:rounded-lg">
        <Link href={data.listUrl} prefetch={false} className="text-sm font-medium text-primary">
          {allLabel}
        </Link>
      </nav>
    );
  }

  const title = data.cityName ? `پزشکان مشابه در ${data.cityName}` : 'پزشکان مشابه';
  return (
    <nav aria-label={title} className="flex flex-col p-4 space-y-3 bg-white md:rounded-lg">
      <h2 className="text-sm font-bold">{title}</h2>
      <ul className="flex flex-col space-y-2 text-sm">
        {doctors.map(doctor => (
          <li key={doctor.url}>
            <Link href={doctor.url} prefetch={false} className="hover:underline">
              {doctor.name}
            </Link>
            {doctor.expertise && <span className="text-xs text-slate-500"> — {doctor.expertise}</span>}
          </li>
        ))}
      </ul>
      <Link href={data.listUrl} prefetch={false} className="text-sm font-medium text-primary">
        {allLabel}
      </Link>
    </nav>
  );
};

export default SimilarDoctorsLinks;
