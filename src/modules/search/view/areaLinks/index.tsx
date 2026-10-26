import Text from '@/common/components/atom/text';
import useIsNewAppShell from '@/common/hooks/useIsNewAppShell';
import { useRouter } from 'next/router';
import { cleanListingPath, listingNames, parentListingPath, usableAreaLinks } from '../../functions/areaPages';
import { useSearch } from '../../hooks/useSearch';

const faNumber = (n: number) => n.toLocaleString('fa-IR');

/**
 * DR-43. Parent listing (`/s/tehran/<specialty>/`): «{تخصص} در محله‌های {شهر}» — plain crawlable links to
 * the neighbourhood pages. Area page: a link up to the whole city and the OpenStreetMap credit the
 * boundaries' licence (ODbL) asks for. A quiet block under the SEO box, server-rendered; renders nothing
 * unless the API sent `area` / `area_links`.
 */
export const AreaLinks = () => {
  const { area, areaLinks, seoInfo } = useSearch();
  const { asPath } = useRouter();
  const isApp = useIsNewAppShell();

  if (isApp) return null;

  if (area) {
    const names = listingNames((seoInfo as any)?.jsonld, true, area.name_fa);
    return (
      <section data-testid="area-page-footer" className="flex flex-col pb-5 space-y-2">
        <a href={parentListingPath(asPath)} className="text-sm font-medium text-primary">
          {/* the CMS crumb is sometimes already «پوست و مو در تهران» — don't say the city twice */}
          {names ? `همهٔ پزشکان ${names.group.endsWith(names.city) ? names.group : `${names.group} ${names.city}`}` : 'همهٔ پزشکان این تخصص در شهر'}
        </a>
        <Text fontSize="xs" className="text-slate-500">
          مرز محله‌ها: © OpenStreetMap contributors
        </Text>
      </section>
    );
  }

  // Only the clean listing carries the block: ?page=N / filtered / sorted variants canonical to it, so repeating the links there adds nothing.
  if (asPath.includes('?')) return null;

  const links = usableAreaLinks(areaLinks, cleanListingPath(asPath));
  if (links.length === 0) return null;
  const names = listingNames((seoInfo as any)?.jsonld, false);

  return (
    <section data-testid="area-links" className="flex flex-col pb-5 space-y-3" aria-label="محله‌ها">
      <Text as="h2" fontWeight="bold" fontSize="sm">
        {names ? `${names.group} در محله‌های ${names.city}` : 'محله‌ها'}
      </Text>
      <ul className="flex flex-wrap gap-2">
        {links.map(link => (
          <li key={link.slug}>
            <a href={link.href} className="inline-block px-3 py-1.5 text-sm bg-white border rounded-full border-slate-200 text-slate-700 hover:border-primary">
              {link.name_fa}
              <span className="text-slate-400"> ({faNumber(link.count)})</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default AreaLinks;
