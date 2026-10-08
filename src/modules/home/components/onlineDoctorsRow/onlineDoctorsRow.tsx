import { useSearch } from '@/common/apis/services/search/search';
import { splunkInstance } from '@/common/services/splunk';
import ProductCard from '.plasmic/ProductCard';
import { useRouter } from 'next/router';

type ConsultDoctor = {
  id: string;
  slug?: string;
  prefix?: string;
  title?: string;
  image?: string;
  url?: string;
  display_expertise?: string;
  satisfaction?: number;
  rates_count?: number;
  price?: string;
  badges?: unknown[];
  actions?: { title?: string; url?: string; outline?: boolean; top_title?: string }[];
};

const track = (type: string, slug?: string) =>
  splunkInstance('search').sendEvent({ group: 'apphome_online_doctors', type, event: { slug: slug ?? '' } });

/**
 * App home: online-visit doctors rendered with the search page's own ProductCard
 * and the same field mapping as its «پیشنهاد ویزیت آنلاین پذیرش24» card
 * (PlasmicSearchResults → searchConsultResponse), so the home stays one product
 * with search. Goal (owner, 2026-10-01): more online-visit bookings.
 * A single recommendation, with the full list available through «مشاهده همه».
 */
export const OnlineDoctorsRow = () => {
  const router = useRouter();
  const { data } = useSearch({ route: 'ir', query: { turn_type: 'consult', limit: 1 } });
  const doctors: ConsultDoctor[] = data?.search?.result ?? [];

  if (!doctors.length) return null;

  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold leading-7 text-slate-800">پیشنهاد ویزیت آنلاین</h2>
        <button
          type="button"
          className="-my-2 -ml-2 shrink-0 rounded-lg px-2 py-3 text-sm text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          onClick={() => {
            track('click-all');
            router.push('/s/?turn_type=consult&ref=apphome_online_doctors');
          }}
        >
          مشاهده همه
        </button>
      </div>
      {doctors.map(doctor => (
        <div key={doctor.id} onClickCapture={() => track('click-card', doctor.slug)}>
          <ProductCard
            title={[doctor.prefix, doctor.title].filter(Boolean).join(' ')}
            subTitle={doctor.display_expertise}
            avatarSrc={doctor.image}
            avatarAltText={[doctor.prefix, doctor.title, doctor.display_expertise].filter(Boolean).join(' ')}
            avatarRingColor="blue"
            satisfactionPercent={doctor.satisfaction}
            rateCount={doctor.rates_count}
            price={doctor.price}
            badges={doctor.badges}
            actionButtons={doctor.actions}
            url={{ href: doctor.url, title: [doctor.prefix, doctor.title].filter(Boolean).join(' ') }}
          />
        </div>
      ))}
    </section>
  );
};

export default OnlineDoctorsRow;
