import { getImageUrl } from '@/common/utils/getImageUrl';
import { useSearch } from '@/modules/search/hooks/useSearch';
import { getSpecialtyIcon } from '@/modules/search/functions/specialtyIcon';
import getConfig from 'next/config';
import { useRouter } from 'next/router';

const { publicRuntimeConfig } = getConfig();

type LandingItem = { title?: string; image?: string; url?: string };

/** Landing results (a city with no specialty) on home: one grouped card, like an iOS settings list. */
export const HomeSpecialtyList = ({ cityName }: { cityName?: string }) => {
  const router = useRouter();
  const { result } = useSearch();
  const items = (result as unknown as LandingItem[]).filter(item => item?.url && item?.title);
  if (!items.length) return null;

  // The API titles end with the city («متخصص قلب و عروق کرج»); home already shows the city.
  const stripCity = (title: string) => (cityName ? title.replace(new RegExp(`\\s*${cityName}\\s*$`), '') : title).trim();

  return (
    <section className="flex w-full flex-col gap-2">
      <h2 className="px-1 text-sm font-semibold text-slate-500">تخصص‌ها</h2>
      <ul className="w-full overflow-hidden rounded-2xl bg-white">
        {items.map(item => (
          <li key={item.url} className="border-b border-slate-100 last:border-b-0">
            <button
              type="button"
              className="flex w-full items-center gap-3 px-3 py-2.5 text-right active:bg-slate-50"
              onClick={() => router.push(item.url!)}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                {getSpecialtyIcon(item.url) || item.image ? (
                  <img
                    src={getSpecialtyIcon(item.url) ?? getImageUrl(item.image, publicRuntimeConfig.CDN_BASE_URL)}
                    alt=""
                    width={40}
                    height={40}
                    loading="lazy"
                    decoding="async"
                    className="h-10 w-10 object-contain"
                  />
                ) : null}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{stripCity(item.title!)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default HomeSpecialtyList;
